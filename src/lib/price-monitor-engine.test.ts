import { describe, expect, it } from "vitest";
import {
  classifyViolationSeverity,
  createDefaultPriceMonitorState,
  evaluatePriceAgainstFloor,
  isShopWhitelisted,
  parsePriceMonitorMemoryDoc,
  serializePriceMonitorMemoryDoc,
} from "./price-monitor-engine";

describe("price-monitor-engine", () => {
  it("evaluates floor prices with tolerance and classifies severity accurately", () => {
    const ok = evaluatePriceAgainstFloor(220000, 220000, 0);
    expect(ok.isViolation).toBe(false);
    expect(ok.diffAmount).toBe(0);

    const withinTolerance = evaluatePriceAgainstFloor(214000, 220000, 3);
    expect(withinTolerance.isViolation).toBe(false);

    const low = evaluatePriceAgainstFloor(212000, 220000, 0);
    expect(low.isViolation).toBe(true);
    expect(low.diffAmount).toBe(8000);
    expect(low.diffPct).toBe(3.6);
    expect(low.severity).toBe("low");

    const medium = evaluatePriceAgainstFloor(200000, 220000, 0);
    expect(medium.isViolation).toBe(true);
    expect(medium.diffPct).toBe(9.1);
    expect(medium.severity).toBe("medium");

    const critical = evaluatePriceAgainstFloor(179000, 220000, 0);
    expect(critical.isViolation).toBe(true);
    expect(critical.diffAmount).toBe(41000);
    expect(critical.diffPct).toBe(18.6);
    expect(critical.severity).toBe("critical");

    expect(classifyViolationSeverity(15)).toBe("critical");
    expect(classifyViolationSeverity(5)).toBe("medium");
    expect(classifyViolationSeverity(4.9)).toBe("low");
  });

  it("matches whitelisted shops case-insensitively and respects platform scope", () => {
    const state = createDefaultPriceMonitorState();
    expect(isShopWhitelisted("Korea Eundan Official", state.whitelist, "shopee")).toBe(true);
    expect(isShopWhitelisted("  ronas official ", state.whitelist, "tiktok")).toBe(true);
    expect(isShopWhitelisted("Shop Phá Giá Tự Do", state.whitelist, "shopee")).toBe(false);

    const scoped = [
      ...state.whitelist,
      {
        id: "wl-dealer",
        shopName: "Đại Lý Minh Anh",
        brand: "Kangnam" as const,
        platform: "shopee" as const,
        role: "dealer" as const,
      },
    ];
    expect(isShopWhitelisted("Đại Lý Minh Anh", scoped, "shopee")).toBe(true);
    expect(isShopWhitelisted("Đại Lý Minh Anh", scoped, "tiktok")).toBe(false);
  });

  it("round-trips studio state cleanly through memory markdown", () => {
    const initial = createDefaultPriceMonitorState();
    initial.config.lastScanAt = "2026-12-22 16:30";
    initial.skus.push({
      id: "sku-real-1",
      brand: "Kangnam",
      name: "Kem Chống Nắng Kangnam 50ml",
      skuCode: "KN-KCN50",
      keywords: "kem chong nang kangnam 50ml",
      floorPrice: 350000,
      tolerancePct: 2,
      active: true,
    });

    const markdown = serializePriceMonitorMemoryDoc("Giám Sát Phá Giá Sàn TMĐT", initial);
    expect(markdown).toContain("Shopee, TikTok Shop");
    expect(markdown).toContain("Tổng SKU theo dõi: 1 SKU thật");

    const parsed = parsePriceMonitorMemoryDoc(markdown);
    expect(parsed).not.toBeNull();
    expect(parsed?.config.lastScanAt).toBe("2026-12-22 16:30");
    expect(parsed?.skus.some((s) => s.id === "sku-real-1")).toBe(true);
    expect(parsed?.whitelist.length).toBe(initial.whitelist.length);
  });
});
