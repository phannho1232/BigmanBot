import { describe, expect, it } from "vitest";
import {
  buildEffectiveLegalGuardrail,
  createDefaultKocStudioState,
  detectKocBotContext,
  parseKocMemoryDoc,
  serializeKocMemoryDoc,
} from "./koc-engine";

describe("koc-engine", () => {
  it("defaults to neutral multi-industry Zone B affiliate rules while activating cosmetics or TPBVSK firewalls when configured", () => {
    const generalTikTok = detectKocBotContext({ name: "Booking KOC TikTok" });
    expect(generalTikTok.platform).toBe("tiktok");
    expect(generalTikTok.adsBotMention).toBe("Bộ phận Quảng Cáo TikTok");
    expect(generalTikTok.lockedLegalFirewall).toContain("QUY TẮC NỘI DUNG AFFILIATE & VÙNG B SÀN");
    expect(generalTikTok.lockedLegalFirewall).not.toContain("LUẬT MỸ PHẨM");

    const defaultState = createDefaultKocStudioState({ name: "Booking KOC TikTok" });
    expect(defaultState.skus).toEqual([]);
    expect(defaultState.kocs).toEqual([]);

    const ttCosmetics = detectKocBotContext({
      name: "Book KOC · TikTok",
      soul: "Booking KOC ngành mỹ phẩm skincare",
    });
    expect(ttCosmetics.platform).toBe("tiktok");
    expect(ttCosmetics.lockedLegalFirewall).toContain("LUẬT MỸ PHẨM");

    const spTpbvsk = detectKocBotContext({
      name: "Book KOC · Shopee",
      soul: "Booking KOC ngành TPBVSK trên Shopee AMS",
    });
    expect(spTpbvsk.platform).toBe("shopee");
    expect(spTpbvsk.adsBotMention).toBe("Bộ phận Quảng Cáo Shopee");
    expect(spTpbvsk.lockedLegalFirewall).toContain("Thực phẩm này không phải là thuốc");
  });

  it("enforces locked legal firewall while preserving custom shop notes across round-trip serialization", () => {
    const meta = { name: "Book KOC · TikTok", soul: "Booking KOC TPBVSK" };
    const ctx = detectKocBotContext(meta);
    const initial = createDefaultKocStudioState(meta);
    initial.templates.customLegalNote = "Không quay nền tối và không nhắc tên đối thủ.";
    initial.templates.legalGuardrail = "";

    const doc = serializeKocMemoryDoc(meta.name, initial);
    const parsed = parseKocMemoryDoc(doc, meta);
    expect(parsed).not.toBeNull();
    expect(parsed?.templates.customLegalNote).toBe("Không quay nền tối và không nhắc tên đối thủ.");
    expect(parsed?.templates.legalGuardrail).toBe(
      buildEffectiveLegalGuardrail(ctx, "Không quay nền tối và không nhắc tên đối thủ."),
    );
    expect(parsed?.templates.legalGuardrail).toContain("Thực phẩm này không phải là thuốc");
  });
});
