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

vi.mock("@/state/store-select", () => ({
  useStoreDispatch: () => storeMock.dispatch,
}));

vi.mock("@/components/lazy-screens", async () => {
  const { PricingProWorkspace } = await import("./PricingProWorkspace");
  const { KocProWorkspace } = await import("./KocProWorkspace");
  const { WarehouseProWorkspace } = await import("./WarehouseProWorkspace");
  const { ReportProWorkspace } = await import("./ReportProWorkspace");
  const { CskhProWorkspace } = await import("./CskhProWorkspace");
  const { AdsProWorkspace } = await import("./AdsProWorkspace");
  return {
    PricingProWorkspace,
    KocProWorkspace,
    WarehouseProWorkspace,
    ReportProWorkspace,
    CskhProWorkspace,
    AdsProWorkspace,
  };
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

    const toChat = host.querySelector<HTMLButtonElement>('[data-bot-tool-switch="chat"]')!;
    flushSync(() => toChat.click());
    expect(host.querySelector("[data-fake-chat]")).not.toBeNull();
    expect(host.querySelector('[data-bot-tool-switch="tool"]')).not.toBeNull();

    const toTool = host.querySelector<HTMLButtonElement>('[data-bot-tool-switch="tool"]')!;
    flushSync(() => toTool.click());
    expect(host.querySelector('[data-bot-tool="ecommerce-pricing"]')).not.toBeNull();
  });

  it("keeps ordinary or similarly named bots without studio skills straight in ChatView", () => {
    const namedWithoutSkill = {
      ...plainBot,
      id: "bot-cskh-plain",
      threadId: "thread-cskh-plain",
      name: "Bộ Phận CSKH",
      title: "Trưởng Phòng Kho Vận & Trải Nghiệm Khách Hàng",
      soul: "Bạn là trưởng nhóm CSKH thông thường không cài studio skill.",
    };

    flushSync(() =>
      root.render(
        createElement(BotWorkspaceHost, {
          bot: namedWithoutSkill,
          children: createElement("div", { "data-fake-chat": "yes" }, "Plain Chat"),
        }),
      ),
    );

    expect(host.querySelector("[data-fake-chat]")).not.toBeNull();
    expect(host.querySelector("[data-bot-tool-switch]")).toBeNull();
  });

  it("opens Studio bots in Chat-first mode with a result board switch and multi-industry agriculture labels", () => {
    const agriWarehouseBot = {
      ...plainBot,
      id: "bot-kv-senviet",
      threadId: "thread-kv-senviet",
      name: "Kho Vận · Shopee Sen Việt",
      section: "Phòng Shopee · VTNN Sen Việt",
      title: "Đơn hàng, SLA & Hàng hoàn Shopee",
      soul: "Sử dụng warehouse-studio-sync cho VTNN SEN VIỆT (Đạm Cá Amino, Humic Acid, Magie Siêu Xanh).",
    };

    flushSync(() =>
      root.render(
        createElement(BotWorkspaceHost, {
          bot: agriWarehouseBot,
          children: createElement("div", { "data-fake-chat": "yes" }, "Agri Warehouse Chat"),
        }),
      ),
    );

    expect(host.querySelector("[data-fake-chat]")).not.toBeNull();
    expect(host.textContent).toContain("Bảng kết quả Kho");

    const openBoard = host.querySelector<HTMLButtonElement>('[data-bot-tool-switch="tool"]')!;
    flushSync(() => openBoard.click());
    expect(host.querySelector('[data-bot-tool="warehouse-management"]')).not.toBeNull();
    expect(host.querySelector('[data-studio-industry="agriculture"]')).not.toBeNull();
    expect(host.textContent).toContain("Vật tư nông nghiệp");
    expect(host.textContent).toContain("Quy cách (Xô / Bao)");
    expect(host.textContent).not.toContain("Màu / Size");

    const backToChat = host.querySelector<HTMLButtonElement>('[data-bot-tool-switch="chat"]')!;
    flushSync(() => backToChat.click());
    expect(host.querySelector("[data-fake-chat]")).not.toBeNull();
  });

  it("opens CSKH, Ads, KOC, and Report result boards on demand from Chat-first strip", () => {
    const bots = [
      {
        id: "bot-cskh-sv",
        name: "CSKH · TikTok Sen Việt",
        soul: "Dùng cskh-studio-sync cho VTNN Sen Việt.",
        expectedBtn: "Bảng kết quả CSKH",
        expectedAttr: "customer-care",
      },
      {
        id: "bot-ads-sv",
        name: "Quản Lý Quảng Cáo · Fanpage VTNN Sen Việt",
        soul: "Dùng ads-studio-sync cho VTNN Sen Việt.",
        expectedBtn: "Bảng kết quả Ads",
        expectedAttr: "ads-management",
      },
      {
        id: "bot-koc-sv",
        name: "Book KOC · TikTok Sen Việt",
        soul: "Dùng koc-studio-sync cho VTNN Sen Việt.",
        expectedBtn: "Bảng kết quả KOC",
        expectedAttr: "koc-booking",
      },
      {
        id: "bot-rep-sv",
        name: "Báo Cáo · Shopee Sen Việt",
        soul: "Dùng report-studio-sync cho VTNN Sen Việt.",
        expectedBtn: "Bảng báo cáo",
        expectedAttr: "daily-report",
      },
    ];

    for (const spec of bots) {
      flushSync(() =>
        root.render(
          createElement(BotWorkspaceHost, {
            bot: { ...plainBot, id: spec.id, threadId: `t-${spec.id}`, name: spec.name, soul: spec.soul },
            children: createElement("div", { "data-fake-chat": "yes" }, "Chat"),
          }),
        ),
      );
      expect(host.querySelector("[data-fake-chat]")).not.toBeNull();
      expect(host.textContent).toContain(spec.expectedBtn);
      const openBtn = host.querySelector<HTMLButtonElement>('[data-bot-tool-switch="tool"]')!;
      flushSync(() => openBtn.click());
      expect(host.querySelector(`[data-bot-tool="${spec.expectedAttr}"]`)).not.toBeNull();
      expect(host.querySelector('[data-studio-industry="agriculture"]')).not.toBeNull();
    }
  });
});
