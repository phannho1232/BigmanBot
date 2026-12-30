// @vitest-environment happy-dom
import { StrictMode, act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { setLocale } from "@/lib/i18n";
import type { UpdaterState } from "@/lib/updater";

const store = vi.hoisted(() => ({
  state: {
    welcomeOpen: false,
    tourOpen: false,
    liveCall: null as { status: string } | null,
  },
}));

vi.mock("@/state/store-select", () => ({
  useStoreSelector: (selector: (s: typeof store.state) => unknown) => selector(store.state),
}));

import { UpdateIndicator } from "./UpdateIndicator";
import { UpdatePopup } from "./UpdatePopup";

const listeners = new Set<(state: UpdaterState) => void>();
const install = vi.fn(async () => {});
const check = vi.fn(async () => {});
let host: HTMLDivElement;
let root: Root;

const emit = (state: UpdaterState) => act(async () => {
  for (const listener of listeners) listener(state);
});
const cards = () => document.querySelectorAll<HTMLElement>("[data-update-card]");
const card = () => cards()[0] ?? null;
const button = () => host.querySelector<HTMLButtonElement>("[data-update-indicator]");

beforeEach(async () => {
  setLocale("vi");
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  store.state = { welcomeOpen: false, tourOpen: false, liveCall: null };
  listeners.clear();
  install.mockClear();
  check.mockClear();
  (window as unknown as { ogb: unknown }).ogb = {
    updater: {
      onState: (callback: (state: UpdaterState) => void) => {
        listeners.add(callback);
        callback({ status: "idle" });
        return () => {
          listeners.delete(callback);
        };
      },
      install,
      check,
      getState: async () => ({ status: "idle" }),
    },
  };
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(createElement(StrictMode, null, createElement("div", null, createElement(UpdatePopup), createElement(UpdateIndicator)))));
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  delete (window as unknown as { ogb?: unknown }).ogb;
});

describe("UpdatePopup", () => {
  it("opens the centered popup automatically when a new version arrives and installs on Restart", async () => {
    expect(card()).toBeNull();
    await emit({ status: "downloading", version: "1.0.23", percent: 35 });
    expect(cards()).toHaveLength(1);
    expect(card()!.textContent).toContain("Có bản cập nhật mới");
    expect(card()!.textContent).toContain("Bigman Bot 1.0.23");
    expect(card()!.textContent).toContain("Để sau");

    await emit({ status: "downloaded", version: "1.0.23" });
    expect(cards()).toHaveLength(1);
    const restart = [...card()!.querySelectorAll("button")].find((node) => node.textContent?.includes("Khởi động lại để cập nhật"))!;
    await act(async () => restart.click());
    expect(install).toHaveBeenCalledOnce();
  });

  it("stays closed for the same version after Later, still opens from the corner button, and prompts again for a newer version", async () => {
    await emit({ status: "downloading", version: "1.0.23", percent: 20 });
    expect(cards()).toHaveLength(1);

    const later = [...card()!.querySelectorAll("button")].find((node) => node.textContent === "Để sau")!;
    await act(async () => later.click());
    expect(card()).toBeNull();

    await emit({ status: "downloaded", version: "1.0.23" });
    expect(card()).toBeNull();

    await act(async () => button()!.click());
    expect(cards()).toHaveLength(1);
    const close = [...card()!.querySelectorAll("button")].find((node) => node.textContent === "Để sau")!;
    await act(async () => close.click());
    expect(card()).toBeNull();

    await emit({ status: "downloading", version: "1.0.24", percent: 10 });
    expect(cards()).toHaveLength(1);
    expect(card()!.textContent).toContain("Bigman Bot 1.0.24");
  });

  it("waits until welcome, tour or a live call finishes before popping up", async () => {
    store.state = { welcomeOpen: true, tourOpen: false, liveCall: null };
    await act(async () => root.render(createElement(StrictMode, null, createElement("div", null, createElement(UpdatePopup), createElement(UpdateIndicator)))));
    await emit({ status: "downloaded", version: "1.0.23" });
    expect(card()).toBeNull();

    store.state = { welcomeOpen: false, tourOpen: false, liveCall: null };
    await act(async () => root.render(createElement(StrictMode, null, createElement("div", null, createElement(UpdatePopup), createElement(UpdateIndicator)))));
    expect(cards()).toHaveLength(1);
    expect(card()!.textContent).toContain("Bigman Bot 1.0.23");
  });
});
