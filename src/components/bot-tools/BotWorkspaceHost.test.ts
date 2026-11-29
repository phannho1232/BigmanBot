// @vitest-environment happy-dom
import { createElement } from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const storeMock = vi.hoisted(() => ({ dispatch: vi.fn(), state: { bots: [], config: null } }));

vi.mock("@/state/store", () => ({
  useStore: () => storeMock,
  api: vi.fn(async () => ({ skills: [] })),
}));

vi.mock("@/components/lazy-screens", async () => {
  const { PricingProWorkspace } = await import("./PricingProWorkspace");
  return { PricingProWorkspace };
});

const { BotWorkspaceHost } = await import("./BotWorkspaceHost");
const { readyBot } = await import("@/lib/ready-bots");

let host: HTMLElement;
let root: Root;

const pricingBot = {
  id: "bot-pricing-1",
  threadId: "thread-pricing-1",
  name: "Pricing Pro",
  title: readyBot("ecommerce-pricing")!.title,
  description: readyBot("ecommerce-pricing")!.description,
  soul: readyBot("ecommerce-pricing")!.soul,
  color: "teal" as const,
  mascotBody: "hexagon" as const,
  notifications: true,
  unread: false,
  messages: [],
  modelSelection: { instanceId: "claude", model: "opus" },
};

const plainBot = {
  ...pricingBot,
  id: "bot-plain-1",
  threadId: "thread-plain-1",
  name: "Assistant",
  soul: readyBot("assistant")!.soul,
};

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  storeMock.dispatch.mockReset();
});

afterEach(() => {
  flushSync(() => root.unmount());
  host.remove();
});

describe("BotWorkspaceHost", () => {
  it("opens Pricing Pro directly in the Pricing Workspace and toggles cleanly to Chat AI and back", () => {
    flushSync(() =>
      root.render(
        createElement(BotWorkspaceHost, {
          bot: pricingBot,
          children: createElement("div", { "data-fake-chat": "yes" }, "Fake Chat View"),
        }),
      ),
    );

    expect(host.querySelector('[data-bot-tool="ecommerce-pricing"]')).not.toBeNull();
    expect(host.querySelector("[data-fake-chat]")).toBeNull();
    expect(host.textContent).toContain("Tính Giá Bán & Tối Ưu Lợi Nhuận");
    expect(host.textContent).toContain("Shopee");
    expect(host.textContent).toContain("TikTok Shop");

    const toChat = host.querySelector<HTMLButtonElement>('[data-bot-tool-switch="chat"]')!;
    flushSync(() => toChat.click());
    expect(host.querySelector("[data-fake-chat]")).not.toBeNull();
    expect(host.querySelector('[data-bot-tool-switch="tool"]')).not.toBeNull();

    const toTool = host.querySelector<HTMLButtonElement>('[data-bot-tool-switch="tool"]')!;
    flushSync(() => toTool.click());
    expect(host.querySelector('[data-bot-tool="ecommerce-pricing"]')).not.toBeNull();
    expect(host.querySelector("[data-fake-chat]")).toBeNull();

    const sendBtn = [...host.querySelectorAll("button")].find((btn) => btn.textContent?.includes("Gửi AI phân tích"))!;
    flushSync(() => sendBtn.click());
    expect(host.querySelector("[data-fake-chat]")).not.toBeNull();
    expect(storeMock.dispatch).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "send",
        botId: pricingBot.id,
        threadId: pricingBot.threadId,
        text: expect.stringContaining("BÁO CÁO ĐỊNH GIÁ"),
      }),
    );
  });

  it("passes ordinary bots straight through to ChatView with no workspace switcher", () => {
    flushSync(() =>
      root.render(
        createElement(BotWorkspaceHost, {
          bot: plainBot,
          children: createElement("div", { "data-fake-chat": "yes" }, "Plain Chat"),
        }),
      ),
    );

    expect(host.querySelector("[data-fake-chat]")).not.toBeNull();
    expect(host.querySelector('[data-bot-tool="ecommerce-pricing"]')).toBeNull();
    expect(host.querySelector("[data-bot-tool-switch]")).toBeNull();
  });
});
