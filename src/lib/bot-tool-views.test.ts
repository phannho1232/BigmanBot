import { describe, expect, it } from "vitest";

import { instantBotToolView } from "./bot-tool-views";
import { readyBot } from "./ready-bots";

describe("bot tool view registry", () => {
  it("matches Pricing Pro bots synchronously and leaves general bots in chat mode", () => {
    const pricing = readyBot("ecommerce-pricing")!;
    const assistant = readyBot("assistant")!;
    const manager = readyBot("tiktok-shop-manager")!;

    const view = instantBotToolView({ soul: pricing.soul, title: pricing.title });
    expect(view?.id).toBe("ecommerce-pricing");
    expect(view?.defaultToTool).toBe(true);

    expect(instantBotToolView({ soul: assistant.soul, title: assistant.title })).toBeNull();
    expect(instantBotToolView({ soul: manager.soul, title: manager.title })).toBeNull();

    const kocView = instantBotToolView({
      name: "Book KOC · TikTok Kangnam",
      title: "Booking KOC & Affiliate TikTok Shop Kangnam",
      soul: "Chuyên viên Book KOC",
    });
    expect(kocView?.id).toBe("koc-booking");
    expect(kocView?.defaultToTool).toBe(true);

    const warehouseView = instantBotToolView({
      name: "Kho Vận · Shopee Eundan",
      title: "Đơn Hàng, FEFO & Chia Tồn Đệm Shopee Eundan",
      soul: "Chuyên viên Kho Vận",
    });
    expect(warehouseView?.id).toBe("warehouse-management");
    expect(warehouseView?.defaultToTool).toBe(true);

    const reportTikTokView = instantBotToolView({
      name: "Báo Cáo · TikTok Kangnam",
      title: "Báo Cáo Chỉ Số Hàng Ngày TikTok Shop Kangnam",
      soul: "Chuyên viên Báo Cáo",
    });
    expect(reportTikTokView?.id).toBe("daily-report");
    expect(reportTikTokView?.defaultToTool).toBe(true);

    const reportShopeeView = instantBotToolView({
      name: "Báo Cáo · Shopee Eundan",
      title: "Báo Cáo Chỉ Số Hàng Ngày Shopee Eundan",
      soul: "Chuyên viên Báo Cáo Shopee",
    });
    expect(reportShopeeView?.id).toBe("daily-report");

    const cskhTikTokView = instantBotToolView({
      name: "CSKH · TikTok Kangnam",
      title: "CSKH & Tư Vấn Mỹ Phẩm TikTok Shop Kangnam",
      soul: "Chuyên viên CSKH",
    });
    expect(cskhTikTokView?.id).toBe("customer-care");
    expect(cskhTikTokView?.defaultToTool).toBe(true);

    const cskhShopeeView = instantBotToolView({
      name: "CSKH · Shopee Eundan",
      title: "CSKH & Tư Vấn TPBVSK Shopee Eundan",
      soul: "Chuyên viên CSKH Shopee",
    });
    expect(cskhShopeeView?.id).toBe("customer-care");

    expect(
      instantBotToolView({
        name: "Đăng Bài & Kiểm Soát Fanpage",
        title: "Đăng Bài / Reels, Ẩn Comment SĐT Chống Cướp Khách & Kiểm Soát 3 Fanpage",
        soul: "Phối hợp CSKH Fanpage",
      }),
    ).toBeNull();

    expect(
      instantBotToolView({
        name: "Trợ Lý Báo Cáo & Cảnh Báo Zalo",
        title: "Gửi Báo Cáo Tối & Cảnh Báo Khẩn Về Zalo",
        soul: "Tổng hợp từ Báo Cáo · TikTok Kangnam để bắn tin Zalo",
      }),
    ).toBeNull();

    expect(
      instantBotToolView({
        name: "Tổng Vận Hành",
        title: "Điều phối trung tâm",
        soul: "Quản lý Kho Vận · TikTok Kangnam, Book KOC · TikTok Kangnam và Báo Cáo · TikTok Kangnam",
      }),
    ).toBeNull();
  });
});
