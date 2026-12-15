import { describe, expect, it } from "vitest";
import {
  appendAdsTpbvskDisclaimer,
  campaignGroupOfFormat,
  campaignSkuIds,
  classifyShopeeKeyword,
  clearDemoAdsItems,
  combineMultiSkuMath,
  computeSkuBreakEven,
  createDefaultAdsStudioState,
  detectAdsBotContext,
  evaluateAdsCampaign,
  evaluateAdsWallet,
  evaluatePlatformPromoItem,
  MANDATORY_ADS_TPBVSK_DISCLAIMER,
  normalizeAdsStudioState,
  parseAdsMemoryDoc,
  scanAdsCreativeGuardrails,
  serializeAdsMemoryDoc,
  summarizeAdsPortfolio,
} from "./ads-engine";

describe("ads-engine", () => {
  it("resolves exact platform, dual TikTok Studio capability, and sibling mentions across all 4 Ads bots", () => {
    const ttKn = detectAdsBotContext({ name: "Quản Lý Quảng Cáo · TikTok Kangnam" });
    expect(ttKn.platform).toBe("tiktok");
    expect(ttKn.industry).toBe("cosmetics");
    expect(ttKn.supportsTikTokStudio).toBe(true);
    expect(ttKn.warehouseBotMention).toBe("@Kho Vận · TikTok Kangnam");
    expect(ttKn.kocBotMention).toBe("@Book KOC · TikTok Kangnam");
    expect(ttKn.promoBotMention).toBe("@Khuyến Mãi & Chiến Dịch Sàn");
    expect(ttKn.mandatoryTpbvskDisclaimer).toBeNull();

    const ttRn = detectAdsBotContext({ name: "Quản Lý Quảng Cáo · TikTok Ronas" });
    expect(ttRn.brandKey).toBe("ronas");
    expect(ttRn.supportsTikTokStudio).toBe(true);
    expect(ttRn.warehouseBotMention).toBe("@Kho Vận · TikTok Ronas");

    const ttEd = detectAdsBotContext({ name: "Quản Lý Quảng Cáo · TikTok Eundan" });
    expect(ttEd.platform).toBe("tiktok");
    expect(ttEd.industry).toBe("tpbvsk");
    expect(ttEd.supportsTikTokStudio).toBe(true);
    expect(ttEd.mandatoryTpbvskDisclaimer).toBe(MANDATORY_ADS_TPBVSK_DISCLAIMER);

    const spEd = detectAdsBotContext({ name: "Quản Lý Quảng Cáo · Shopee Eundan" });
    expect(spEd.platform).toBe("shopee");
    expect(spEd.industry).toBe("tpbvsk");
    expect(spEd.supportsTikTokStudio).toBe(false);
    expect(spEd.defaultTargetCirOrTacosPct).toBe(11);
    expect(spEd.warehouseBotMention).toBe("@Kho Vận · Shopee Eundan");
  });

  it("computes SKU break-even ROAS, target CPA, 3x CPA learning threshold, stock lock, and multi-SKU combined math", () => {
    const math = computeSkuBreakEven({
      id: "sku-1",
      skuCode: "KN-TSW-PEEL50",
      name: "Mặt Nạ Tosowoong 50ml",
      listPrice: 400_000,
      shopDiscountPct: 0,
      estimatedCogs: 120_000,
      platformAndAffiliateFeePct: 20,
      targetProfitMarginPct: 10,
      currentStock: 98,
      registrationCode: "212799/23/CBMP-QLD",
    });

    expect(math.netSellingPrice).toBe(400_000);
    expect(math.platformFeeAmount).toBe(80_000);
    expect(math.grossProfitBeforeAds).toBe(200_000);
    expect(math.grossMarginBeforeAdsPct).toBe(50);
    expect(math.breakEvenRoas).toBe(2);
    expect(math.targetCirPct).toBe(40);
    expect(math.targetScaleRoas).toBe(2.5);
    expect(math.targetCpa).toBe(160_000);
    expect(math.minLearningSpend3xCpa).toBe(480_000);
    expect(math.stockLockedForScale).toBe(false);

    const lowStockMath = computeSkuBreakEven({
      id: "sku-low",
      skuCode: "RN-STEMCELL-10X5",
      name: "Ronas Stem Cell",
      listPrice: 549_000,
      shopDiscountPct: 5,
      estimatedCogs: 198_000,
      platformAndAffiliateFeePct: 22,
      targetProfitMarginPct: 12,
      currentStock: 16,
      registrationCode: "276415/25/CBMP-QLD",
    });
    expect(lowStockMath.stockLockedForScale).toBe(true);

    const combined = combineMultiSkuMath([math, lowStockMath]);
    expect(combined?.stockLockedForScale).toBe(true);
    expect(combined?.breakEvenRoas).toBe(
      Math.max(math.breakEvenRoas ?? 0, lowStockMath.breakEvenRoas ?? 0),
    );
  });

  it("enforces 3x CPA learning guard, GMV Max vs Manual group, Target ROI warnings, and TikTok funnel diagnosis", () => {
    const ctx = detectAdsBotContext({ name: "Quản Lý Quảng Cáo · TikTok Kangnam" });
    const healthySku = computeSkuBreakEven({
      id: "kn-1",
      skuCode: "KN-TSW-PEEL50",
      name: "Tosowoong Peel Gel",
      listPrice: 400_000,
      shopDiscountPct: 0,
      estimatedCogs: 140_000,
      platformAndAffiliateFeePct: 20,
      targetProfitMarginPct: 10,
      currentStock: 98,
      registrationCode: "212799/23/CBMP-QLD",
    });

    expect(campaignGroupOfFormat("gmv_max")).toBe("gmv_max");
    expect(campaignGroupOfFormat("gmv_max_shopee")).toBe("gmv_max");
    expect(campaignGroupOfFormat("vsa")).toBe("manual");
    expect(campaignGroupOfFormat("search_ads")).toBe("manual");
    expect(campaignSkuIds({ skuId: "kn-1", skuIds: ["kn-1", "kn-2", "kn-1"] })).toEqual([
      "kn-1",
      "kn-2",
    ]);

    const learning = evaluateAdsCampaign(
      {
        id: "c1",
        name: "Learning Camp",
        format: "vsa",
        skuId: "kn-1",
        dailyBudget: 500_000,
        targetRoi: 1.5,
        spendToday: 120_000,
        adsGmvToday: 0,
        ordersToday: 0,
        hookRate3sPct: 30,
        ctrPct: 1.5,
        crPct: 2.0,
        note: "",
      },
      healthySku,
      ctx,
    );
    expect(learning.decision).toBe("learning");
    expect(learning.group).toBe("manual");
    expect(learning.targetRoiWarning).toBe("below_break_even");

    const kill = evaluateAdsCampaign(
      {
        id: "c2",
        name: "Losing Camp",
        format: "vsa",
        skuId: "kn-1",
        dailyBudget: 600_000,
        spendToday: 450_000,
        adsGmvToday: 400_000,
        ordersToday: 1,
        hookRate3sPct: 18,
        ctrPct: 1.5,
        crPct: 2.0,
        note: "",
      },
      healthySku,
      ctx,
    );
    expect(kill.decision).toBe("kill");
    expect(kill.funnelSymptom).toBe("weak_hook");

    const scale = evaluateAdsCampaign(
      {
        id: "c3",
        name: "Winning Camp",
        format: "gmv_max",
        skuId: "kn-1",
        dailyBudget: 800_000,
        targetRoi: 9.8,
        spendToday: 500_000,
        adsGmvToday: 2_500_000,
        ordersToday: 6,
        hookRate3sPct: 34,
        ctrPct: 1.9,
        crPct: 2.6,
        note: "",
      },
      healthySku,
      ctx,
    );
    expect(scale.decision).toBe("scale");
    expect(scale.group).toBe("gmv_max");
    expect(scale.funnelSymptom).toBe("healthy");
    expect(scale.targetRoiWarning).toBe("too_aggressive");

    const stockLocked = evaluateAdsCampaign(
      {
        id: "c4",
        name: "Low Stock Winner",
        format: "gmv_max",
        skuId: "kn-1",
        dailyBudget: 800_000,
        spendToday: 500_000,
        adsGmvToday: 2_500_000,
        ordersToday: 6,
        hookRate3sPct: 34,
        ctrPct: 1.9,
        crPct: 2.6,
        note: "",
      },
      { ...healthySku, stockLockedForScale: true },
      ctx,
    );
    expect(stockLocked.decision).toBe("stock_locked");
  });

  it("evaluates Ads Wallet balance thresholds and days-remaining runway accurately", () => {
    expect(
      evaluateAdsWallet({ balanceVnd: null, lowBalanceAlertVnd: 500_000, updatedAt: "" }, 800_000)
        .level,
    ).toBe("unscanned");

    const critical = evaluateAdsWallet(
      { balanceVnd: 80_000, lowBalanceAlertVnd: 500_000, updatedAt: "16:30" },
      800_000,
    );
    expect(critical.level).toBe("critical");
    expect(critical.estimatedDaysLeft).toBe(0.1);

    const low = evaluateAdsWallet(
      { balanceVnd: 420_000, lowBalanceAlertVnd: 500_000, updatedAt: "16:30" },
      300_000,
    );
    expect(low.level).toBe("low");
    expect(low.estimatedDaysLeft).toBe(1.4);

    const healthy = evaluateAdsWallet(
      { balanceVnd: 3_600_000, lowBalanceAlertVnd: 500_000, updatedAt: "16:30" },
      900_000,
    );
    expect(healthy.level).toBe("healthy");
    expect(healthy.estimatedDaysLeft).toBe(4);
  });

  it("enforces Anti-Loss Gate voucher stacking and Eundan shared POS buffer on platform promotions", () => {
    const spEdCtx = detectAdsBotContext({ name: "Quản Lý Quảng Cáo · Shopee Eundan" });
    const eundanSku = {
      id: "sp-ed-c60",
      skuCode: "SP-ED-60V",
      name: "Korea Eundan 60 viên",
      listPrice: 250_000,
      shopDiscountPct: 4,
      estimatedCogs: 105_000,
      platformAndAffiliateFeePct: 18,
      targetProfitMarginPct: 12,
      currentStock: 20,
      registrationCode: "27/2025/ĐKSP",
    };

    const lossPromo = evaluatePlatformPromoItem(
      {
        id: "p-loss",
        programName: "Flash Sale Săn Voucher",
        campaignType: "Flash Sale",
        scheduleWindow: "12:00 - 13:00",
        registrationDeadline: "Hôm nay",
        skuId: "sp-ed-c60",
        proposedPromoPrice: 149_000,
        stackedShopVoucherPct: 18,
        lockedStockQty: 10,
        status: "open_invite",
        note: "",
      },
      eundanSku,
      spEdCtx,
    );
    expect(lossPromo.verdict).toBe("blocked_loss");

    const stockBlockedPromo = evaluatePlatformPromoItem(
      {
        id: "p-stock",
        programName: "Mega Sale Eundan",
        campaignType: "Mega Campaign",
        scheduleWindow: "Cả ngày",
        registrationDeadline: "Thứ 6",
        skuId: "sp-ed-c60",
        proposedPromoPrice: 229_000,
        stackedShopVoucherPct: 4,
        lockedStockQty: 18,
        status: "open_invite",
        note: "",
      },
      eundanSku,
      spEdCtx,
    );
    expect(stockBlockedPromo.verdict).toBe("blocked_stock");
    expect(stockBlockedPromo.remainingStockAfterLock).toBe(2);

    const eligiblePromo = evaluatePlatformPromoItem(
      {
        id: "p-ok",
        programName: "Mega Sale Eundan",
        campaignType: "Mega Campaign",
        scheduleWindow: "Cả ngày",
        registrationDeadline: "Thứ 6",
        skuId: "sp-ed-c60",
        proposedPromoPrice: 229_000,
        stackedShopVoucherPct: 4,
        lockedStockQty: 12,
        status: "open_invite",
        note: "",
      },
      eundanSku,
      spEdCtx,
    );
    expect(eligiblePromo.verdict).toBe("eligible");
    expect(eligiblePromo.netProfitPerOrder).toBeGreaterThan(20_000);
  });

  it("classifies Shopee Search keywords into Brand Shield, Golden Winner, Money Burner, and Learning", () => {
    expect(
      classifyShopeeKeyword({
        id: "k1",
        keyword: "vitamin c eundan",
        matchType: "exact",
        isBrandKeyword: true,
        clicks: 40,
        spend: 80_000,
        orders: 4,
        gmv: 2_000_000,
      }).tier,
    ).toBe("brand_shield");

    expect(
      classifyShopeeKeyword({
        id: "k2",
        keyword: "vitamin c 1000mg hàn quốc",
        matchType: "broad",
        isBrandKeyword: false,
        clicks: 35,
        spend: 70_000,
        orders: 3,
        gmv: 1_500_000,
      }).tier,
    ).toBe("golden_winner");

    expect(
      classifyShopeeKeyword(
        {
          id: "k3",
          keyword: "viên sủi giảm cân",
          matchType: "broad",
          isBrandKeyword: false,
          clicks: 28,
          spend: 90_000,
          orders: 0,
          gmv: 0,
        },
        45_000,
      ).tier,
    ).toBe("money_burner");

    expect(
      classifyShopeeKeyword({
        id: "k4",
        keyword: "korea eundan 60v",
        matchType: "broad",
        isBrandKeyword: false,
        clicks: 8,
        spend: 16_000,
        orders: 0,
        gmv: 0,
      }).tier,
    ).toBe("learning");
  });

  it("scans cosmetics & TPBVSK creative copy for Zone B, rival platforms, medical claims, and mandatory disclaimer", () => {
    const ttCosmetics = detectAdsBotContext({ name: "Quản Lý Quảng Cáo · TikTok Kangnam" });
    const badCosmetics = scanAdsCreativeGuardrails(
      "Kem trị nám đặc trị trắng cấp tốc Before - After, nhắn Zalo 0912345678 hoặc qua Shopee mua rẻ hơn",
      ttCosmetics,
    );
    expect(badCosmetics.clean).toBe(false);
    expect(badCosmetics.violations.map((v) => v.id)).toEqual(
      expect.arrayContaining([
        "phone_number",
        "off_platform_contact",
        "rival_platform_on_tiktok",
        "cosmetics_medical_claim",
        "cosmetics_absolute_or_bleach",
        "cosmetics_before_after_blood",
      ]),
    );

    const spTpbvsk = detectAdsBotContext({ name: "Quản Lý Quảng Cáo · Shopee Eundan" });
    const missingDisc = scanAdsCreativeGuardrails(
      "Viên uống Korea Eundan Vitamin C 1000mg bổ sung Vitamin C, hỗ trợ chống oxy hóa mỗi sáng.",
      spTpbvsk,
    );
    expect(missingDisc.missingTpbvskDisclaimer).toBe(true);
    expect(missingDisc.clean).toBe(false);

    const fixedCopy = appendAdsTpbvskDisclaimer(
      "Viên uống Korea Eundan Vitamin C 1000mg bổ sung Vitamin C, hỗ trợ chống oxy hóa mỗi sáng.",
    );
    const cleanRes = scanAdsCreativeGuardrails(fixedCopy, spTpbvsk);
    expect(cleanRes.clean).toBe(true);
  });

  it("seeds all 18 real KN-04 SKUs with skuCode across 4 shops, backfills v1 cleared state cleanly, and round-trips markdown", () => {
    const kn = createDefaultAdsStudioState({ name: "Quản Lý Quảng Cáo · TikTok Kangnam" });
    const rn = createDefaultAdsStudioState({ name: "Quản Lý Quảng Cáo · TikTok Ronas" });
    const ttEd = createDefaultAdsStudioState({ name: "Quản Lý Quảng Cáo · TikTok Eundan" });
    const spEd = createDefaultAdsStudioState({ name: "Quản Lý Quảng Cáo · Shopee Eundan" });

    expect(kn.skus).toHaveLength(7);
    expect(rn.skus).toHaveLength(2);
    expect(ttEd.skus).toHaveLength(4);
    expect(spEd.skus).toHaveLength(5);

    for (const st of [kn, rn, ttEd, spEd]) {
      expect(st.wallet.balanceVnd).toBeNull();
      for (const sku of st.skus) {
        expect(Boolean(sku.skuCode && sku.skuCode.length >= 5)).toBe(true);
      }
    }

    const cleared = clearDemoAdsItems(kn);
    expect(cleared.skus).toHaveLength(7);
    expect(cleared.campaigns).toHaveLength(0);
    expect(cleared.videoQueue).toHaveLength(0);
    expect(cleared.promoCampaigns).toHaveLength(0);

    const migratedLegacyCleared = normalizeAdsStudioState(
      {
        version: 1,
        selectedBreakEvenSkuId: "kn-tsw-peel50",
        skus: kn.skus.map(({ skuCode: _omit, ...legacySku }) => legacySku),
        campaigns: [],
        videoQueue: [],
        sparkCodes: [],
        keywords: [],
        budget: kn.budget,
      },
      { name: "Quản Lý Quảng Cáo · TikTok Kangnam" },
    );
    expect(migratedLegacyCleared?.skus[0]?.skuCode).toBe("KN-TSW-PEEL50");
    expect(migratedLegacyCleared?.promoCampaigns).toHaveLength(0);
    expect(migratedLegacyCleared?.wallet.balanceVnd).toBeNull();

    const spCtx = detectAdsBotContext({ name: "Quản Lý Quảng Cáo · Shopee Eundan" });
    const summary = summarizeAdsPortfolio(spEd, spCtx);
    expect(summary.shopTacosPct).not.toBeNull();
    expect(summary.gmvMaxCount).toBe(1);
    expect(summary.manualCount).toBe(2);

    const doc = serializeAdsMemoryDoc("Quản Lý Quảng Cáo · Shopee Eundan", spEd);
    const parsed = parseAdsMemoryDoc(doc, { name: "Quản Lý Quảng Cáo · Shopee Eundan" });
    expect(parsed?.skus).toHaveLength(5);
    expect(parsed?.keywords).toHaveLength(3);
    expect(parsed?.promoCampaigns).toHaveLength(2);
  });
});
