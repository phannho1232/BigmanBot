import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// @ts-expect-error the skill's helper is plain JavaScript with no types
import { calculatePricing, DEFAULT_INPUT, detectCategoryMatch, evaluatePrice, FEE_DATA_VERSION, getDefaultCategoryId, loadCategories, searchCategories } from "../skills/ecommerce-pricing/scripts/pricing-calc.mjs";
import { admitSkillFiles } from "../shared/skill-files.ts";
import { parseSkillMd } from "../shared/skill-md.ts";
import { botSkillTemplateSchema } from "./new-bot-defaults.ts";
import { prepareSkillFolder } from "./skill-folder.ts";
import { loadBundledSkills, selectBundledSkills } from "./skill-library.ts";

const SKILL_DIR = join(process.cwd(), "skills", "ecommerce-pricing");
const SCRIPT_PATH = join(SKILL_DIR, "scripts", "pricing-calc.mjs");

describe("ecommerce-pricing skill bundle", () => {
  it("loads as a bundled skill with defaultEnabled false so unrelated bots never auto-mount it", () => {
    const skills = loadBundledSkills(join(process.cwd(), "skills"));
    const skill = skills.find((item) => item.manifest.id === "ecommerce-pricing");
    expect(skill).toBeDefined();
    expect(skill!.manifest.defaultEnabled).toBe(false);
    expect(selectBundledSkills("tính giá bán áo polo trên shopee", [], skills).map((s) => s.manifest.id))
      .not.toContain("ecommerce-pricing");
  });

  it("passes SKILL.md parsing, admitSkillFiles, scanSkillFolder, and botSkillTemplateSchema with zero warnings", () => {
    const skillMd = readFileSync(join(SKILL_DIR, "SKILL.md"), "utf8");
    const script = readFileSync(SCRIPT_PATH, "utf8");
    const shopee = readFileSync(join(SKILL_DIR, "data", "shopee-fees.json"), "utf8");
    const tiktok = readFileSync(join(SKILL_DIR, "data", "tiktok-fees.json"), "utf8");

    const parsed = parseSkillMd(skillMd);
    expect("error" in parsed).toBe(false);
    if ("error" in parsed) return;
    expect(parsed.name).toBe("ecommerce-pricing");

    const beside = [
      { path: "scripts/pricing-calc.mjs", content: script },
      { path: "data/shopee-fees.json", content: shopee },
      { path: "data/tiktok-fees.json", content: tiktok },
    ];
    const admitted = admitSkillFiles(beside);
    expect(admitted.refused).toEqual([]);
    expect(admitted.files).toHaveLength(3);

    const prepared = prepareSkillFolder([{ path: "SKILL.md", content: skillMd }, ...beside]);
    expect("error" in prepared).toBe(false);
    if ("error" in prepared) return;
    expect(prepared.warnings).toEqual([]);
    expect(prepared.skipped).toEqual([]);

    const validated = botSkillTemplateSchema.safeParse({
      name: parsed.name,
      description: parsed.description,
      warnings: [],
      source: "builtin:ecommerce-pricing",
      text: skillMd,
      enabled: true,
      files: beside,
    });
    expect(validated.success).toBe(true);
  });
});

describe("ecommerce-pricing engine", () => {
  it("loads all 3,696 official Shopee and TikTok Shop categories cleanly", () => {
    const categories = loadCategories();
    expect(FEE_DATA_VERSION).toBe("2026-09-15");
    expect(categories).toHaveLength(3696);
    expect(categories.filter((c: { platform: string }) => c.platform === "shopee")).toHaveLength(1656);
    expect(categories.filter((c: { platform: string }) => c.platform === "tiktok")).toHaveLength(2040);

    const matched = detectCategoryMatch("Áo polo nam cotton", "shopee", "marketplace");
    expect(matched?.category.level3.toLowerCase()).toContain("polo");
    expect(searchCategories("kem chống nắng", { platform: "shopee", limit: 5 }).length).toBeGreaterThan(0);
  });

  it("matches exact Shopee, Shopee Mall Freeship cap, TikTok Shop, and external channel calculations", () => {
    const shopee = calculatePricing(
      {
        ...DEFAULT_INPUT,
        platform: "shopee",
        shopType: "marketplace",
        categoryId: getDefaultCategoryId("shopee", "marketplace"),
        costPerUnit: 85_000,
        packagingCost: 5_000,
        sellerDiscountRate: 10,
        affiliateRate: 8,
        marketingMode: "percent",
        marketingValue: 12,
        taxMode: "household_revenue",
        returnRate: 5,
        returnShippingCost: 25_000,
      },
      "target",
      0,
      { mode: "margin", value: 20, roundingStep: 1_000 },
    );
    expect(shopee.feasible).toBe(true);
    expect(shopee.targetPrice).toBe(290_000);
    expect(shopee.breakEvenPrice).toBe(186_000);
    expect(shopee.evaluation.expectedProfitPerOrder).toBe(49_649);

    const mall = calculatePricing(
      {
        ...DEFAULT_INPUT,
        platform: "shopee",
        shopType: "mall",
        categoryId: getDefaultCategoryId("shopee", "mall"),
        costPerUnit: 600_000,
        packagingCost: 15_000,
        enabledProgramIds: ["shopee_freeship"],
        taxMode: "profit_based",
        profitTaxRate: 20,
        cancellationRate: 3,
        cancellationCost: 2_000,
        deliveryFailureRate: 4,
        returnRate: 6,
        returnShippingCost: 35_000,
        damageRate: 2,
      },
      "target",
      0,
      { mode: "fixed", value: 150_000, roundingStep: 1_000 },
    );
    expect(mall.feasible).toBe(true);
    expect(mall.targetPrice).toBe(1_195_000);
    expect(mall.breakEvenPrice).toBe(909_000);
    expect(mall.evaluation.fees.find((fee: { id: string; amount: number }) => fee.id === "shopee_freeship")?.amount).toBe(50_000);

    const tiktok = calculatePricing(
      {
        ...DEFAULT_INPUT,
        platform: "tiktok",
        shopType: "marketplace",
        categoryId: getDefaultCategoryId("tiktok", "marketplace"),
        costPerUnit: 95_000,
        packagingCost: 6_000,
        handlingCost: 3_000,
        buyerShippingFee: 18_000,
        platformDiscount: 20_000,
        sellerDiscountRate: 5,
        affiliateRate: 15,
        marketingMode: "fixed",
        marketingValue: 25_000,
        transactionOverride: 5,
        enabledProgramIds: ["tiktok_vxp"],
        taxMode: "household_revenue",
        taxableRevenueShare: 60,
        returnRate: 8,
        returnShippingCost: 22_000,
        nonRefundableReturnFee: 3_000,
      },
      "audit",
      299_000,
      { mode: "margin", value: 18, roundingStep: 1_000 },
    );
    expect(tiktok.feasible).toBe(true);
    expect(tiktok.breakEvenPrice).toBe(245_000);
    expect(tiktok.evaluation.expectedProfitPerOrder).toBe(28_030);
    expect(tiktok.evaluation.fees.find((fee: { id: string; amount: number }) => fee.id === "order")?.amount).toBe(3_000);
    expect(tiktok.evaluation.warnings.length).toBe(2);

    const external = calculatePricing(
      {
        ...DEFAULT_INPUT,
        platform: "external",
        externalChannel: "website",
        shopType: "marketplace",
        categoryId: "external-direct",
        costPerUnit: 120_000,
        packagingCost: 8_000,
        sellerShippingCost: 28_000,
        commissionOverride: 2.5,
        transactionOverride: 1.5,
        fixedFeeOverride: 5_000,
        taxMode: "manual",
        manualRevenueTaxRate: 3,
        marketingMode: "fixed",
        marketingValue: 45_000,
      },
      "target",
      0,
      { mode: "margin", value: 25, roundingStep: 500 },
    );
    expect(external.targetPrice).toBe(303_000);
    expect(external.breakEvenPrice).toBe(222_000);
    expect(external.evaluation.expectedProfitPerOrder).toBe(75_790);

    const lossCheck = evaluatePrice(
      { ...DEFAULT_INPUT, platform: "shopee", shopType: "marketplace", categoryId: getDefaultCategoryId("shopee", "marketplace"), costPerUnit: 100_000, returnRate: 5 },
      110_000,
    );
    expect(lossCheck.expectedProfitPerOrder).toBeLessThan(0);
    expect(lossCheck.warnings).toContain("Bạn có tỷ lệ trả hàng nhưng chưa nhập phí vận chuyển hoàn về.");
  });

  it("executes cleanly from the CLI for search, target, audit, compare-platforms, and discount-sweep", () => {
    const searchJson = JSON.parse(
      execFileSync(process.execPath, [SCRIPT_PATH, "--search", "áo polo", "--platform", "shopee", "--limit", "3", "--format", "json"], { encoding: "utf8" }),
    );
    expect(searchJson.results).toHaveLength(3);

    const targetJson = JSON.parse(
      execFileSync(
        process.execPath,
        [SCRIPT_PATH, "--mode", "target", "--platform", "tiktok", "--product", "polo shirt", "--cost", "85000", "--affiliate", "10", "--ads-percent", "10", "--target", "20", "--format", "json"],
        { encoding: "utf8" },
      ),
    );
    expect(targetJson.result.feasible).toBe(true);
    expect(targetJson.result.targetPrice).toBeGreaterThan(200_000);

    const compareJson = JSON.parse(
      execFileSync(
        process.execPath,
        [SCRIPT_PATH, "--compare-platforms", "--product", "áo polo", "--cost", "85000", "--target", "20", "--format", "json"],
        { encoding: "utf8" },
      ),
    );
    expect(compareJson.rows).toHaveLength(5);

    const sweepText = execFileSync(
      process.execPath,
      [SCRIPT_PATH, "--mode", "audit", "--price", "200000", "--discount-sweep", "0,10,25", "--platform", "shopee", "--product", "áo polo", "--cost", "120000"],
      { encoding: "utf8" },
    );
    expect(sweepText).toContain("Quét kịch bản giảm giá shop");
    expect(sweepText).toContain("LỖ");
  });
});
