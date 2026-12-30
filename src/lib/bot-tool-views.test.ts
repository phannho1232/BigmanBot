import { describe, expect, it } from "vitest";

import { instantBotToolView } from "./bot-tool-views";
import { readyBot } from "./ready-bots";

describe("bot tool view registry", () => {
  it("matches all 7 E-Commerce Studio ReadyBots strictly by bundled skill and never hijacks bots by name alone", () => {
    const expectedViews: ReadonlyArray<[string, string]> = [
      ["ecommerce-pricing", "ecommerce-pricing"],
      ["ecommerce-koc", "koc-booking"],
      ["ecommerce-warehouse", "warehouse-management"],
      ["ecommerce-report", "daily-report"],
      ["ecommerce-cskh", "customer-care"],
      ["ecommerce-ads", "ads-management"],
      ["ecommerce-price-monitor", "price-monitoring"],
    ];

    for (const [readyId, viewId] of expectedViews) {
      const preset = readyBot(readyId)!;
      expect(preset, readyId).toBeDefined();
      const view = instantBotToolView({
        name: preset.name,
        title: preset.title,
        soul: preset.soul,
      });
      expect(view?.id, readyId).toBe(viewId);
      expect(view?.defaultToTool).toBe(readyId === "ecommerce-pricing");
    }

    const assistant = readyBot("assistant")!;
    const manager = readyBot("tiktok-shop-manager")!;
    expect(instantBotToolView({ soul: assistant.soul, title: assistant.title })).toBeNull();
    expect(instantBotToolView({ soul: manager.soul, title: manager.title })).toBeNull();

    for (const plainNamedBot of [
      {
        name: "Bộ Phận Kho Vận Shopee",
        title: "Quản Lý Tồn Kho & Đơn Hàng Thời Trang",
        soul: "Bạn là nhân viên kho vận hỗ trợ đối soát đơn hàng.",
      },
      {
        name: "Bộ Phận CSKH",
        title: "Trưởng Phòng Kho Vận & Trải Nghiệm Khách Hàng",
        soul: "Bạn hỗ trợ trả lời tin nhắn khách hàng.",
      },
      {
        name: "Book KOC",
        title: "Booking KOC & Affiliate TikTok Shop",
        soul: "Chuyên viên liên hệ Creator tự do.",
      },
      {
        name: "Quản Lý Quảng Cáo",
        title: "Tối ưu ngân sách Ads hàng ngày",
        soul: "Chuyên viên theo dõi quảng cáo.",
      },
      {
        name: "Báo Cáo Doanh Thu",
        title: "Báo Cáo Chỉ Số Hàng Ngày",
        soul: "Tổng hợp số liệu cuối ngày.",
      },
      {
        name: "Giám Sát Phá Giá",
        title: "Theo dõi giá bán trên sàn",
        soul: "Chuyên viên kiểm tra giá thị trường.",
      },
      {
        name: "Trợ Lý Báo Cáo & Cảnh Báo Zalo",
        title: "Gửi Báo Cáo Tối & Cảnh Báo Khẩn Về Zalo",
        soul: "Tổng hợp báo cáo từ các bộ phận để gửi tin nhắn Zalo.",
      },
      {
        name: "Tổng Vận Hành",
        title: "Điều phối trung tâm",
        soul: "Điều phối Kho Vận, CSKH, Book KOC, Quảng Cáo và Báo Cáo.",
      },
    ]) {
      expect(instantBotToolView(plainNamedBot), plainNamedBot.name).toBeNull();
    }
  });
});
