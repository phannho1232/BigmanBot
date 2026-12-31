import { describe, expect, it } from "vitest";
import {
  detectStudioIndustry,
  detectStudioPlatform,
  getCskhBoardLabels,
  getWarehouseBoardLabels,
} from "./studio-industry";

describe("studio-industry detection and labels", () => {
  it("detects agriculture, fashion, cosmetics, tpbvsk, and general cleanly", () => {
    expect(
      detectStudioIndustry({
        name: "CSKH · TikTok Sen Việt",
        section: "Phòng TikTok Shop · VTNN Sen Việt",
        soul: "Tư vấn Đạm Cá Amino 20L, Humic Acid 20kg, Magie Siêu Xanh 10kg.",
      }),
    ).toBe("agriculture");

    expect(
      detectStudioIndustry({
        name: "Bộ Phận CSKH",
        title: "CSKH Thời trang HP Fashion",
        soul: "Tư vấn chọn size váy đầm thời trang.",
      }),
    ).toBe("fashion");

    expect(
      detectStudioIndustry({
        name: "CSKH · TikTok Kangnam",
        soul: "Tư vấn skincare và mỹ phẩm chính hãng.",
      }),
    ).toBe("cosmetics");

    expect(
      detectStudioIndustry({
        name: "CSKH · Shopee Eundan",
        soul: "Tư vấn TPBVSK vitamin C.",
      }),
    ).toBe("tpbvsk");

    expect(
      detectStudioIndustry({
        name: "CSKH · Đồ Gia Dụng",
        soul: "Hỗ trợ khách hàng mua nồi chiên không dầu.",
      }),
    ).toBe("general");
  });

  it("detects platform across tiktok, shopee, facebook, and zalo", () => {
    expect(detectStudioPlatform({ name: "CSKH · Shopee Sen Việt" })).toBe("shopee");
    expect(detectStudioPlatform({ name: "CSKH · Sen Việt Phú Điền", section: "Phòng Facebook · Sen Việt Phú Điền" })).toBe("facebook");
    expect(detectStudioPlatform({ name: "CSKH & Báo Cáo · Zalo Sen Việt" })).toBe("zalo");
    expect(detectStudioPlatform({ name: "CSKH · TikTok Sen Việt" })).toBe("tiktok");
  });

  it("returns agriculture-specific labels without cosmetics or fashion wording", () => {
    const wh = getWarehouseBoardLabels("agriculture", "shopee");
    expect(wh.industryBadge).toBe("Vật tư nông nghiệp");
    expect(wh.specColLabel).toBe("Quy cách (Xô / Bao)");
    expect(wh.returnSealColLabel).toBe("Video khui hàng");
    expect(wh.returnReasonLabels.damaged_leak).toContain("Rò rỉ");

    const cskhFb = getCskhBoardLabels("agriculture", "facebook");
    expect(cskhFb.portalName).toContain("Meta Business Suite");
    expect(cskhFb.openPortalLabel).toBe("Mở Inbox Page");
  });
});
