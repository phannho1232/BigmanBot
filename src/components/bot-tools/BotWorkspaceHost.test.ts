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

  it("opens Book KOC bots directly in KocProWorkspace and keeps Tổng Vận Hành in ChatView", () => {
    const kocBot = {
      ...plainBot,
      id: "bot-koc-kn",
      threadId: "thread-koc-kn",
      name: "Book KOC · TikTok Kangnam",
      title: "Booking KOC & Affiliate TikTok Shop Kangnam",
      soul: "Bạn là chuyên viên Book KOC cho Mỹ phẩm Kangnam.",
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
    expect(host.querySelector('[aria-label="3 tầng chiến dịch KOC của gian hàng"]')).toBeNull();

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
      name: "Book KOC · Shopee Eundan",
      title: "Booking KOC Shopee AMS & Hoa Hồng Xtra Eundan",
      soul: "Bạn là chuyên gia Book KOC Shopee cho Eundan.",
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
      soul: "Quản lý CSKH · TikTok Kangnam, Book KOC · TikTok Kangnam, Báo Cáo.",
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

  it("opens Kho Vận bots directly in WarehouseProWorkspace with cross-channel Eundan buffer controls", () => {
    const warehouseBot = {
      ...plainBot,
      id: "bot-kv-sp-ed",
      threadId: "thread-kv-sp-ed",
      name: "Kho Vận · Shopee Eundan",
      title: "Đơn Hàng, FEFO & Chia Tồn Đệm Shopee Eundan",
      soul: "Quản lý tồn kho FEFO và Sao Quả Tạ Shopee Eundan.",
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
    expect(host.textContent).toContain("Quản Trị Kho Vận, Lô FEFO & Chống Sao Quả Tạ Shopee");
    expect(host.textContent).toContain("Cân đối tồn đệm 2 sàn");

    const toChat = host.querySelector<HTMLButtonElement>('[data-bot-tool-switch="chat"]')!;
    flushSync(() => toChat.click());
    expect(host.querySelector("[data-fake-chat]")).not.toBeNull();
    expect(host.textContent).toContain("Mở Bảng Kho Vận");

    const backToTool = host.querySelector<HTMLButtonElement>('[data-bot-tool-switch="tool"]')!;
    flushSync(() => backToTool.click());
    expect(host.querySelector('[data-bot-tool="warehouse-management"]')).not.toBeNull();
  });

  it("opens Báo Cáo bots directly in ReportProWorkspace while keeping Trợ Lý Báo Cáo & Cảnh Báo Zalo in ChatView", () => {
    const reportTikTokBot = {
      ...plainBot,
      id: "bot-rep-tt-kn",
      threadId: "thread-rep-tt-kn",
      name: "Báo Cáo · TikTok Kangnam",
      title: "Báo Cáo Chỉ Số Hàng Ngày TikTok Shop Kangnam",
      soul: "Tổng hợp Net GMV, CIR, MER cho Mỹ phẩm Kangnam.",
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
      id: "bot-rep-sp-ed",
      threadId: "thread-rep-sp-ed",
      name: "Báo Cáo · Shopee Eundan",
      title: "Báo Cáo Chỉ Số Hàng Ngày Shopee Eundan",
      soul: "Tổng hợp Net GMV, TACOS, Sao Quả Tạ Shopee Eundan.",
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
      soul: "Tổng hợp từ 4 bot Báo Cáo và bắn tin Zalo.",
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

  it("opens CSKH bots directly in CskhProWorkspace while keeping Fanpage bot in ChatView", () => {
    const cskhCosmeticsBot = {
      ...plainBot,
      id: "bot-cskh-tt-kn",
      threadId: "thread-cskh-tt-kn",
      name: "CSKH · TikTok Kangnam",
      title: "CSKH & Tư Vấn Mỹ Phẩm TikTok Shop Kangnam",
      soul: "Tư vấn da & kiểm duyệt luật mỹ phẩm Kangnam.",
    };

    flushSync(() =>
      root.render(
        createElement(BotWorkspaceHost, {
          bot: cskhCosmeticsBot,
          children: createElement("div", { "data-fake-chat": "yes" }, "CSKH Chat"),
        }),
      ),
    );

    expect(host.querySelector('[data-bot-tool="customer-care"]')).not.toBeNull();
    expect(host.querySelector("[data-fake-chat]")).toBeNull();
    expect(host.textContent).toContain("Trung Tâm Trực Ca CSKH, Tư Vấn Da & Kiểm Duyệt Luật Mỹ Phẩm");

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
        botId: cskhCosmeticsBot.id,
        threadId: cskhCosmeticsBot.threadId,
        text: expect.stringContaining("cskh-studio.mjs upsert-ticket"),
      }),
    );

    const cskhShopeeBot = {
      ...plainBot,
      id: "bot-cskh-sp-ed",
      threadId: "thread-cskh-sp-ed",
      name: "CSKH · Shopee Eundan",
      title: "CSKH & Tư Vấn TPBVSK Shopee Eundan",
      soul: "Tư vấn TPBVSK Vitamin C Eundan trên Shopee.",
    };
    flushSync(() =>
      root.render(
        createElement(BotWorkspaceHost, {
          bot: cskhShopeeBot,
          children: createElement("div", { "data-fake-chat": "yes" }, "Shopee CSKH Chat"),
        }),
      ),
    );
    expect(host.querySelector('[data-bot-tool="customer-care"]')).not.toBeNull();
    expect(host.textContent).toContain(
      "Trung Tâm Trực Ca CSKH, Tư Vấn TPBVSK & Chống Sao Quả Tạ Shopee",
    );

    const fanpageBot = {
      ...plainBot,
      id: "bot-fanpage",
      threadId: "thread-fanpage",
      name: "Đăng Bài & Kiểm Soát Fanpage",
      title: "Đăng Bài / Reels, Ẩn Comment SĐT Chống Cướp Khách & Kiểm Soát 3 Fanpage",
      soul: "Kiểm soát bình luận Fanpage theo luật First Comment.",
    };
    flushSync(() =>
      root.render(
        createElement(BotWorkspaceHost, {
          bot: fanpageBot,
          children: createElement("div", { "data-fake-chat": "yes" }, "Fanpage Chat"),
        }),
      ),
    );
    expect(host.querySelector("[data-fake-chat]")).not.toBeNull();
    expect(host.querySelector('[data-bot-tool="customer-care"]')).toBeNull();
  });
});
