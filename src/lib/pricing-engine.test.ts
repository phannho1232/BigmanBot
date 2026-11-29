import { describe, expect, it } from "vitest";

import {
  calculatePricing,
  compareAcrossPlatforms,
  createDefaultPricingInput,
  detectCategoryMatch,
  FEE_DATA_VERSION,
  formatPricingAiPrompt,
  getDefaultCategoryId,
  loadCategories,
  pricingHistoryToCsv,
  searchCategories,
} from "./pricing-engine";

describe("browser pricing engine", () => {
  it("loads all 3,696 official Shopee and TikTok categories from shared JSON data", () => {
    const categories = loadCategories();
    expect(FEE_DATA_VERSION).toBe("2026-09-15");
    expect(categories).toHaveLength(3696);
    expect(detectCategoryMatch("Áo polo nam thể thao", "shopee", "marketplace")?.category.level3.toLowerCase()).toContain("polo");
    expect(searchCategories("kem chống nắng", "shopee", "marketplace", 5).length).toBeGreaterThan(0);
  });

  it("matches exact Shopee, TikTok, and multi-platform calculations", () => {
    const input = {
      ...createDefaultPricingInput("shopee", "marketplace"),
      categoryId: getDefaultCategoryId("shopee", "marketplace"),
      costPerUnit: 85_000,
      packagingCost: 5_000,
      sellerDiscountRate: 10,
      affiliateRate: 8,
      marketingMode: "percent" as const,
      marketingValue: 12,
      taxMode: "household_revenue" as const,
      returnRate: 5,
      returnShippingCost: 25_000,
    };
    const res = calculatePricing(input, "target", 0, { mode: "margin", value: 20, roundingStep: 1_000 });
    expect(res.feasible).toBe(true);
    expect(res.targetPrice).toBe(290_000);
    expect(res.breakEvenPrice).toBe(186_000);
    expect(res.evaluation.expectedProfitPerOrder).toBe(49_649);

    const compared = compareAcrossPlatforms(input, "Áo polo nam", "target", 0, { mode: "margin", value: 20, roundingStep: 1_000 });
    expect(compared).toHaveLength(5);
    expect(compared.every((row) => row.result.feasible)).toBe(true);

    const prompt = formatPricingAiPrompt("Áo polo nam", input, "target", res);
    expect(prompt).toContain("memory/pricing-profile.md");
    expect(prompt).toContain("290.000 đ");

    const csv = pricingHistoryToCsv([
      {
        id: "h1",
        savedAt: "2026-11-29",
        productName: "=SUM(A1:A2)",
        mode: "target",
        auditPrice: 0,
        target: { mode: "margin", value: 20, roundingStep: 1_000 },
        input,
        result: res,
      },
    ]);
    expect(csv).toContain("\"'=SUM(A1:A2)\"");
  });
});
