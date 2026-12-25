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
  const { KocProWorkspace } = await import("./KocProWorkspace");
  const { WarehouseProWorkspace } = await import("./WarehouseProWorkspace");
  const { ReportProWorkspace } = await import("./ReportProWorkspace");
  const { CskhProWorkspace } = await import("./CskhProWorkspace");
  return {
    PricingProWorkspace,
    KocProWorkspace,
    WarehouseProWorkspace,
    ReportProWorkspace,
    CskhProWorkspace,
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
    expect(host.querySelector('[data-bot-tool="warehouse-management"]')).toBeNull();
    expect(host.querySelector('[data-bot-tool="customer-care"]')).toBeNull();
    expect(host.querySelector("[data-bot-tool-switch]")).toBeNull();
  });

  it("opens Book KOC Studio bots in KocProWorkspace and keeps Tổng Vận Hành in ChatView", () => {
    const kocBot = {
      ...plainBot,
      id: "bot-koc-tt",
      threadId: "thread-koc-tt",
      name: "Book KOC · TikTok Shop",
      title: readyBot("ecommerce-koc")!.title,
      soul: readyBot("ecommerce-koc")!.soul,
    };

    flushSync(() =>
      root.render(
        createElement(BotWorkspaceHost, {
          bot: kocBot,
          children: createElement("div", { "data-fake-chat": "yes" }, "KOC Chat"),
        }),
      ),
    );

    expect(host.querySelector('[data-bot-tool="koc-booking"]')).not.toBeNull();
    expect(host.querySelector("[data-fake-chat]")).toBeNull();
    expect(host.textContent).toContain("Quản Trị KOC & Affiliate TikTok Shop");
    expect(host.textContent).toContain("Mã Spark Ads");
    expect(host.textContent).not.toContain("Shopee AMS");

    const toChat = host.querySelector<HTMLButtonElement>('[data-bot-tool-switch="chat"]')!;
    flushSync(() => toChat.click());
    expect(host.querySelector("[data-fake-chat]")).not.toBeNull();
    expect(host.textContent).toContain("Mở Bảng Book KOC");

    const backToKoc = host.querySelector<HTMLButtonElement>('[data-bot-tool-switch="tool"]')!;
    flushSync(() => backToKoc.click());
    expect(host.querySelector('[data-bot-tool="koc-booking"]')).not.toBeNull();

    const huntBtn = [...host.querySelectorAll("button")].find((btn) =>
      btn.textContent?.includes("Giao AI quét KOC mới trên sàn"),
    )!;
    flushSync(() => huntBtn.click());
    expect(storeMock.dispatch).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "send",
        botId: kocBot.id,
        threadId: kocBot.threadId,
        text: expect.stringContaining("memory/koc-studio.md"),
      }),
    );

    const shopeeKocBot = {
      ...plainBot,
      id: "bot-koc-sp",
      threadId: "thread-koc-sp",
      name: "Book KOC · Shopee",
      title: "Booking KOC Shopee AMS & Hoa Hồng Xtra",
      soul: "Kỹ năng koc-studio-sync quản lý Affiliate Shopee AMS.",
    };
    flushSync(() =>
      root.render(
        createElement(BotWorkspaceHost, {
          bot: shopeeKocBot,
          children: createElement("div", { "data-fake-chat": "yes" }, "Shopee KOC Chat"),
        }),
      ),
    );
    expect(host.textContent).toContain("Quản Trị KOC & Tiếp Thị Liên Kết Shopee (AMS)");
    expect(host.textContent).toContain("Link Video / Sub_ID");
    expect(host.textContent).not.toContain("Mã Spark Ads");

    const chiefBot = {
      ...plainBot,
      id: "bot-chief",
      threadId: "thread-chief",
      name: "Tổng Vận Hành",
      title: "Điều Phối Trung Tâm 5 Phòng Ban",
      soul: "Điều phối CSKH, Book KOC, Kho Vận và Báo Cáo.",
    };
    flushSync(() =>
      root.render(
        createElement(BotWorkspaceHost, {
          bot: chiefBot,
          children: createElement("div", { "data-fake-chat": "yes" }, "Chief Chat"),
        }),
      ),
    );
    expect(host.querySelector("[data-fake-chat]")).not.toBeNull();
    expect(host.querySelector('[data-bot-tool="koc-booking"]')).toBeNull();
  });

  it("opens Kho Vận Studio bots in multi-industry WarehouseProWorkspace with clean empty defaults", () => {
    const warehouseBot = {
      ...plainBot,
      id: "bot-kv-sp",
      threadId: "thread-kv-sp",
      name: "Kho Vận · Shopee",
      title: "Quản Lý Tồn Kho Đa Sàn & Đơn Hàng Shopee",
      soul: `${readyBot("ecommerce-warehouse")!.soul}\nĐồng bộ POS chung 2 sàn.`,
    };

    flushSync(() =>
      root.render(
        createElement(BotWorkspaceHost, {
          bot: warehouseBot,
          children: createElement("div", { "data-fake-chat": "yes" }, "Warehouse Chat"),
        }),
      ),
    );

    expect(host.querySelector('[data-bot-tool="warehouse-management"]')).not.toBeNull();
    expect(host.querySelector("[data-fake-chat]")).toBeNull();
    expect(host.textContent).toContain("Quản Trị Kho Vận, Tồn Kho Đa Sàn & Chống Sao Quả Tạ Shopee");
    expect(host.textContent).toContain("Cân đối tồn đệm 2 sàn");

    const toChat = host.querySelector<HTMLButtonElement>('[data-bot-tool-switch="chat"]')!;
    flushSync(() => toChat.click());
    expect(host.querySelector("[data-fake-chat]")).not.toBeNull();
    expect(host.textContent).toContain("Mở Bảng Kho Vận");

    const backToTool = host.querySelector<HTMLButtonElement>('[data-bot-tool-switch="tool"]')!;
    flushSync(() => backToTool.click());
    expect(host.querySelector('[data-bot-tool="warehouse-management"]')).not.toBeNull();
  });

  it("opens Báo Cáo Studio bots in ReportProWorkspace while keeping Trợ Lý Báo Cáo & Cảnh Báo Zalo in ChatView", () => {
    const reportTikTokBot = {
      ...plainBot,
      id: "bot-rep-tt",
      threadId: "thread-rep-tt",
      name: "Báo Cáo · TikTok Shop",
      title: readyBot("ecommerce-report")!.title,
      soul: readyBot("ecommerce-report")!.soul,
    };

    flushSync(() =>
      root.render(
        createElement(BotWorkspaceHost, {
          bot: reportTikTokBot,
          children: createElement("div", { "data-fake-chat": "yes" }, "Report Chat"),
        }),
      ),
    );

    expect(host.querySelector('[data-bot-tool="daily-report"]')).not.toBeNull();
    expect(host.querySelector("[data-fake-chat]")).toBeNull();
    expect(host.textContent).toContain("Bảng Báo Cáo Điều Hành 60 Giây · TikTok Shop");
    expect(host.textContent).toContain("Chi Ads · CIR & MER");

    const toChat = host.querySelector<HTMLButtonElement>('[data-bot-tool-switch="chat"]')!;
    flushSync(() => toChat.click());
    expect(host.querySelector("[data-fake-chat]")).not.toBeNull();
    expect(host.textContent).toContain("Mở Bảng Báo Cáo");

    const backToTool = host.querySelector<HTMLButtonElement>('[data-bot-tool-switch="tool"]')!;
    flushSync(() => backToTool.click());
    expect(host.querySelector('[data-bot-tool="daily-report"]')).not.toBeNull();

    const pullBtn = [...host.querySelectorAll("button")].find((btn) =>
      btn.textContent?.includes("Giao AI tổng hợp số liệu hôm nay"),
    )!;
    flushSync(() => pullBtn.click());
    expect(storeMock.dispatch).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "send",
        botId: reportTikTokBot.id,
        threadId: reportTikTokBot.threadId,
        text: expect.stringContaining("report-studio.mjs set-metrics"),
      }),
    );

    const reportShopeeBot = {
      ...plainBot,
      id: "bot-rep-sp",
      threadId: "thread-rep-sp",
      name: "Báo Cáo · Shopee",
      title: "Báo Cáo Chỉ Số Hàng Ngày Shopee",
      soul: "Sử dụng report-studio-sync tổng hợp Net GMV, TACOS, Sao Quả Tạ Shopee.",
    };
    flushSync(() =>
      root.render(
        createElement(BotWorkspaceHost, {
          bot: reportShopeeBot,
          children: createElement("div", { "data-fake-chat": "yes" }, "Shopee Report Chat"),
        }),
      ),
    );
    expect(host.querySelector('[data-bot-tool="daily-report"]')).not.toBeNull();
    expect(host.textContent).toContain("Bảng Báo Cáo Điều Hành 60 Giây · Shopee");
    expect(host.textContent).toContain("Chi Shopee Ads · TACOS");

    const zaloBot = {
      ...plainBot,
      id: "bot-zalo",
      threadId: "thread-zalo",
      name: "Trợ Lý Báo Cáo & Cảnh Báo Zalo",
      title: "Gửi Báo Cáo Tối & Cảnh Báo Khẩn Về Zalo",
      soul: "Tổng hợp từ các bot Báo Cáo và bắn tin Zalo.",
    };
    flushSync(() =>
      root.render(
        createElement(BotWorkspaceHost, {
          bot: zaloBot,
          children: createElement("div", { "data-fake-chat": "yes" }, "Zalo Chat"),
        }),
      ),
    );
    expect(host.querySelector("[data-fake-chat]")).not.toBeNull();
    expect(host.querySelector('[data-bot-tool="daily-report"]')).toBeNull();
  });

  it("opens CSKH Studio bots in CskhProWorkspace for general, cosmetics, and TPBVSK shops", () => {
    const cskhGeneralBot = {
      ...plainBot,
      id: "bot-cskh-gen",
      threadId: "thread-cskh-gen",
      name: "CSKH · Shopee",
      title: readyBot("ecommerce-cskh")!.title,
      soul: readyBot("ecommerce-cskh")!.soul,
    };

    flushSync(() =>
      root.render(
        createElement(BotWorkspaceHost, {
          bot: cskhGeneralBot,
          children: createElement("div", { "data-fake-chat": "yes" }, "CSKH Chat"),
        }),
      ),
    );

    expect(host.querySelector('[data-bot-tool="customer-care"]')).not.toBeNull();
    expect(host.querySelector("[data-fake-chat]")).toBeNull();
    expect(host.textContent).toContain(
      "Trung Tâm Trực Ca CSKH, Đánh Giá 5 Sao & Chống Sao Quả Tạ Shopee",
    );

    const toChat = host.querySelector<HTMLButtonElement>('[data-bot-tool-switch="chat"]')!;
    flushSync(() => toChat.click());
    expect(host.querySelector("[data-fake-chat]")).not.toBeNull();
    expect(host.textContent).toContain("Mở Bảng CSKH");

    const backToTool = host.querySelector<HTMLButtonElement>('[data-bot-tool-switch="tool"]')!;
    flushSync(() => backToTool.click());
    expect(host.querySelector('[data-bot-tool="customer-care"]')).not.toBeNull();

    const scanInboxBtn = [...host.querySelectorAll("button")].find((btn) =>
      btn.textContent?.includes("Giao AI quét hộp thư Chat & Đánh giá trên sàn"),
    )!;
    flushSync(() => scanInboxBtn.click());
    expect(storeMock.dispatch).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "send",
        botId: cskhGeneralBot.id,
        threadId: cskhGeneralBot.threadId,
        text: expect.stringContaining("cskh-studio.mjs upsert-ticket"),
      }),
    );

    const cskhTpbvskBot = {
      ...plainBot,
      id: "bot-cskh-sp-tpbvsk",
      threadId: "thread-cskh-sp-tpbvsk",
      name: "CSKH · Shopee TPBVSK",
      title: "CSKH & Tư Vấn TPBVSK Shopee",
      soul: "Kỹ năng cskh-studio-sync tư vấn TPBVSK trên Shopee.",
    };
    flushSync(() =>
      root.render(
        createElement(BotWorkspaceHost, {
          bot: cskhTpbvskBot,
          children: createElement("div", { "data-fake-chat": "yes" }, "Shopee CSKH Chat"),
        }),
      ),
    );
    expect(host.querySelector('[data-bot-tool="customer-care"]')).not.toBeNull();
    expect(host.textContent).toContain(
      "Trung Tâm Trực Ca CSKH, Tư Vấn TPBVSK & Chống Sao Quả Tạ Shopee",
    );
  });
});
