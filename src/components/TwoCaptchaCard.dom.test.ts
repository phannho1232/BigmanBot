// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Bot, InstanceInfo } from "@/state/store";
import { t } from "@/lib/i18n";
import { TwoCaptchaCard } from "./TwoCaptchaCard";

const api = vi.hoisted(() => vi.fn());
vi.mock("@/state/store", () => ({ api }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const offline = { connected: false, enabled: false, revision: "", allowedBots: [], keySuffix: null, balance: null, checkedAt: null };
const online = { ...offline, connected: true, enabled: true, revision: "first", keySuffix: "1234", balance: 0, checkedAt: 1234 };
const onConnection = vi.fn();
let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  api.mockReset();
  onConnection.mockReset();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});
async function render() {
  await act(async () => root.render(createElement(TwoCaptchaCard, {
    bots: [{ id: "a", name: "Alpha" }, { id: "b", name: "Beta", modelSelection: { instanceId: "no" } },
      { id: "c", name: "Hidden", hidden: true }] as Bot[],
    instances: [{ instanceId: "no", capabilities: { agentsMcp: false } }] as InstanceInfo[],
    refreshKey: 0, onConnection,
  })));
}
const button = (title: string) => Array.from(host.querySelectorAll("button")).find(el => el.textContent === title)!;
const click = async (title: string) => act(async () => button(title).click());
const switches = () => Array.from(host.querySelectorAll<HTMLButtonElement>('[role="switch"]'));

it("connects with a masked field, grants only the selected bot and confirms removal", async () => {
  api.mockResolvedValueOnce(offline).mockResolvedValueOnce(online)
    .mockResolvedValueOnce({ ...online, revision: "second", allowedBots: ["a"] }).mockResolvedValueOnce(offline);
  await render();
  await click(t("connectors.action.connect"));
  const input = host.querySelector("input")!;
  expect(input.type).toBe("password");
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, " fixture-1234 ");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await click(t("twoCaptcha.connect"));
  expect(api).toHaveBeenLastCalledWith("/api/two-captcha/connect", expect.objectContaining({
    method: "POST", body: JSON.stringify({ apiKey: "fixture-1234", revision: "" }),
  }));
  expect(onConnection).toHaveBeenLastCalledWith(true);
  expect(host.innerHTML).not.toContain("fixture-1234");
  expect(host.textContent).toContain(t("twoCaptcha.zero"));
  expect(switches()).toHaveLength(3);
  expect(switches()[2]!.disabled).toBe(true);
  await act(async () => switches()[1]!.click());
  expect(api).toHaveBeenLastCalledWith("/api/two-captcha", expect.objectContaining({
    method: "PATCH", body: JSON.stringify({ botId: "a", allowed: true, revision: "first" }),
  }));
  expect(switches().map(el => el.getAttribute("aria-checked"))).toEqual(["true", "true", "false"]);
  await click(t("connectors.disconnect"));
  expect(api).toHaveBeenCalledTimes(3);
  await click(t("connectors.disconnect"));
  expect(api).toHaveBeenLastCalledWith("/api/two-captcha", expect.objectContaining({
    method: "DELETE", body: JSON.stringify({ revision: "second" }),
  }));
  expect(onConnection).toHaveBeenLastCalledWith(false);
});

it("hides admin controls from a restricted session", async () => {
  api.mockRejectedValueOnce({ status: 403 });
  await render();
  expect(host.childElementCount).toBe(0);
});

it("shows safe errors, reloads stale permissions, and disables refresh while paused", async () => {
  api.mockResolvedValueOnce(online).mockRejectedValueOnce({ body: { problem: "timeout", error: "private" } })
    .mockRejectedValueOnce({ body: { problem: "changed" } }).mockResolvedValueOnce({ ...online, enabled: false });
  await render();
  await click(t("twoCaptcha.manage"));
  await click(t("twoCaptcha.refresh"));
  expect(host.querySelector('[role="alert"]')!.textContent).toBe(t("twoCaptcha.timeout"));
  await act(async () => switches()[0]!.click());
  expect(host.textContent).toContain(t("twoCaptcha.changed"));
  await click(t("connectors.action.retry"));
  await click(t("twoCaptcha.manage"));
  expect(button(t("twoCaptcha.refresh")).disabled).toBe(true);
});
