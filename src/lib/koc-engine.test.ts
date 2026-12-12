import { describe, expect, it } from "vitest";
import {
  buildEffectiveLegalGuardrail,
  createDefaultKocStudioState,
  detectKocBotContext,
  parseKocMemoryDoc,
  serializeKocMemoryDoc,
} from "./koc-engine";

describe("koc-engine", () => {
  it("resolves platform, sibling Ads bot mention, and locked legal firewall for all 4 shops", () => {
    const ttKangnam = detectKocBotContext({ name: "Book KOC · TikTok Kangnam" });
    expect(ttKangnam.platform).toBe("tiktok");
    expect(ttKangnam.adsBotMention).toBe("@Quảng Cáo & Đăng Kênh · TikTok Kangnam");
    expect(ttKangnam.lockedLegalFirewall).toContain("LUẬT MỸ PHẨM");

    const ttRonas = detectKocBotContext({ name: "Book KOC · TikTok Ronas" });
    expect(ttRonas.platform).toBe("tiktok");
    expect(ttRonas.adsBotMention).toBe("@Quảng Cáo & Đăng Kênh · TikTok Ronas");
    expect(ttRonas.lockedLegalFirewall).toContain("LUẬT MỸ PHẨM");

    const ttEundan = detectKocBotContext({ name: "Book KOC · TikTok Eundan" });
    expect(ttEundan.platform).toBe("tiktok");
    expect(ttEundan.adsBotMention).toBe("@Quảng Cáo & Đăng Kênh · TikTok Eundan");
    expect(ttEundan.lockedLegalFirewall).toContain("Thực phẩm này không phải là thuốc");

    const spEundan = detectKocBotContext({ name: "Book KOC · Shopee Eundan" });
    expect(spEundan.platform).toBe("shopee");
    expect(spEundan.adsBotMention).toBe("@Quảng Cáo · Shopee Eundan");
    expect(spEundan.lockedLegalFirewall).toContain("Thực phẩm này không phải là thuốc");
  });

  it("enforces locked legal firewall while preserving custom shop notes across round-trip serialization", () => {
    const meta = { name: "Book KOC · TikTok Eundan" };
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
