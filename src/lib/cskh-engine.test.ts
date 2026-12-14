import { describe, expect, it } from "vitest";
import {
  appendTpbvskDisclaimer,
  createDefaultCskhStudioState,
  detectCskhBotContext,
  detectCustomerInquiryPriority,
  MANDATORY_TPBVSK_DISCLAIMER,
  parseCskhMemoryDoc,
  scanCskhMessageGuardrails,
  serializeCskhMemoryDoc,
} from "./cskh-engine";

describe("cskh-engine", () => {
  it("detects platform, industry, SLA targets, and asymmetric rival platform guardrails across 4 CSKH bots", () => {
    const ttKangnam = detectCskhBotContext({
      name: "CSKH · TikTok Kangnam",
      title: "CSKH & Tư Vấn Mỹ Phẩm TikTok Shop Kangnam",
    });
    expect(ttKangnam.platform).toBe("tiktok");
    expect(ttKangnam.industry).toBe("cosmetics");
    expect(ttKangnam.defaultSlaTargetPct).toBe(95);
    expect(ttKangnam.warehouseBotMention).toBe("@Kho Vận · TikTok Kangnam");

    const spEundan = detectCskhBotContext({
      name: "CSKH · Shopee Eundan",
      title: "CSKH & Tư Vấn TPBVSK Shopee Eundan",
    });
    expect(spEundan.platform).toBe("shopee");
    expect(spEundan.industry).toBe("tpbvsk");
    expect(spEundan.defaultSlaTargetPct).toBe(90);
    expect(spEundan.mandatoryTpbvskDisclaimer).toBe(MANDATORY_TPBVSK_DISCLAIMER);

    const shopeeSafeText =
      "Dạ Anh/Chị nhắn ngay tại Shopee Chat để nhận ưu đãi Shopee Voucher và Shopee Xu chính hãng ạ!";
    expect(scanCskhMessageGuardrails(shopeeSafeText, spEundan).clean).toBe(true);

    const shopeeRivalText = "Dạ bên TikTok Shop của shop đang có livestream rẻ hơn đó ạ.";
    const rivalOnShopee = scanCskhMessageGuardrails(shopeeRivalText, spEundan);
    expect(rivalOnShopee.canSendSafely).toBe(false);
    expect(rivalOnShopee.violations.some((v) => v.id === "zone_b_rival_platform")).toBe(true);

    const rivalOnTikTok = scanCskhMessageGuardrails(
      "Anh chị qua Shopee đặt cho nhanh nhé",
      ttKangnam,
    );
    expect(rivalOnTikTok.canSendSafely).toBe(false);
    expect(rivalOnTikTok.violations.some((v) => v.id === "zone_b_rival_platform")).toBe(true);
  });

  it("enforces Zone B phone/Zalo/off-payment blocks, cosmetics anti-medical claims, and TPBVSK disclaimer", () => {
    const ttRonas = detectCskhBotContext({ name: "CSKH · TikTok Ronas" });
    const badCosmetics =
      "Serum này đặc trị nám vĩnh viễn và trắng cấp tốc, kết bạn Zalo 0912.345.678 hoặc chuyển khoản riêng nhé!";
    const scanCos = scanCskhMessageGuardrails(badCosmetics, ttRonas);
    expect(scanCos.canSendSafely).toBe(false);
    const ids = scanCos.violations.map((v) => v.id);
    expect(ids).toContain("zone_b_phone");
    expect(ids).toContain("zone_b_external_channel");
    expect(ids).toContain("zone_b_off_payment");
    expect(ids).toContain("cos_medical_claim");
    expect(ids).toContain("cos_instant_bleach");

    const ttEundan = detectCskhBotContext({ name: "CSKH · TikTok Eundan" });
    const missingDisclaimerMsg =
      "Sản phẩm hỗ trợ tăng cường đề kháng hằng ngày cho người lớn.";
    const scanMissing = scanCskhMessageGuardrails(missingDisclaimerMsg, ttEundan);
    expect(scanMissing.missingTpbvskDisclaimer).toBe(true);
    expect(scanMissing.canSendSafely).toBe(false);

    const fixedMsg = appendTpbvskDisclaimer(missingDisclaimerMsg);
    const scanFixed = scanCskhMessageGuardrails(fixedMsg, ttEundan);
    expect(scanFixed.clean).toBe(true);
    expect(scanFixed.canSendSafely).toBe(true);

    const dangerousDose = appendTpbvskDisclaimer(
      "Quên uống thì hôm nay anh chị uống gấp đôi liều và bỏ thuốc tây đi nhé.",
    );
    const scanDose = scanCskhMessageGuardrails(dangerousDose, ttEundan);
    expect(scanDose.canSendSafely).toBe(false);
    expect(scanDose.violations.map((v) => v.id)).toContain("tpbvsk_replace_drug");
    expect(scanDose.violations.map((v) => v.id)).toContain("tpbvsk_double_dose");

    const safeNegatedAdvice =
      "Nếu quên 1 lần thì bỏ qua, tuyệt đối không uống gấp đôi để bù liều và sản phẩm không thay thế thuốc bác sĩ kê ạ!";
    expect(scanCskhMessageGuardrails(safeNegatedAdvice, ttEundan).clean).toBe(true);
  });

  it("triages customer inquiries into P0/P1/P2 and round-trips memory/cskh-studio.md cleanly", () => {
    expect(
      detectCustomerInquiryPriority("Thoa kem xong bị đỏ rát ngứa hai bên má", "cosmetics").priority,
    ).toBe("P0");
    expect(
      detectCustomerInquiryPriority("Uống xong bị sưng môi khó thở quá", "tpbvsk").priority,
    ).toBe("P0");
    expect(
      detectCustomerInquiryPriority("Mình đang mang thai 4 tháng uống được không", "tpbvsk")
        .priority,
    ).toBe("P1");
    expect(
      detectCustomerInquiryPriority("Hộp giao tới bị rách seal vỡ lọ rồi shop", "cosmetics")
        .priority,
    ).toBe("P1");

    const meta = { name: "CSKH · Shopee Eundan", title: "CSKH & Tư Vấn TPBVSK Shopee Eundan" };
    const initial = createDefaultCskhStudioState(meta);
    initial.sla.currentChatResponsePct = 94;
    const md = serializeCskhMemoryDoc(meta.name, initial, meta);
    expect(md).toContain("Hiện đạt 94%");
    const parsed = parseCskhMemoryDoc(md, meta);
    expect(parsed?.sla.currentChatResponsePct).toBe(94);
    expect(parsed?.tickets.length).toBe(initial.tickets.length);
  });
});
