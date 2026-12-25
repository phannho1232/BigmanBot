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
  parseAdsMemoryDoc,
  scanAdsCreativeGuardrails,
  serializeAdsMemoryDoc,
  summarizeAdsPortfolio,
} from "./ads-engine";

describe("ads-engine", () => {
  it("defaults to general multi-industry context while supporting cosmetics and TPBVSK modes", () => {
    const generalTikTok = detectAdsBotContext({ name: "Bộ Phận Quảng Cáo TikTok" });
    expect(generalTikTok.platform).toBe("tiktok");
    expect(generalTikTok.industry).toBe("general");
    expect(generalTikTok.supportsTikTokStudio).toBe(true);
    expect(generalTikTok.warehouseBotMention).toBe("Bộ phận Kho Vận TikTok");
    expect(generalTikTok.kocBotMention).toBe("Bộ phận Book KOC TikTok");
    expect(generalTikTok.mandatoryTpbvskDisclaimer).toBeNull();

    const ttCosmetics = detectAdsBotContext({
      name: "Quản Lý Quảng Cáo · TikTok",
      soul: "Chạy Ads ngành mỹ phẩm skincare",
    });
    expect(ttCosmetics.platform).toBe("tiktok");
    expect(ttCosmetics.industry).toBe("cosmetics");
    expect(ttCosmetics.supportsTikTokStudio).toBe(true);

    const spTpbvsk = detectAdsBotContext({
      name: "Quản Lý Quảng Cáo · Shopee",
      soul: "Tối ưu Shopee Ads ngành TPBVSK",
    });
    expect(spTpbvsk.platform).toBe("shopee");
    expect(spTpbvsk.industry).toBe("tpbvsk");
    expect(spTpbvsk.supportsTikTokStudio).toBe(false);
    expect(spTpbvsk.defaultTargetCirOrTacosPct).toBe(11);
    expect(spTpbvsk.warehouseBotMention).toBe("Bộ phận Kho Vận Shopee");
    expect(spTpbvsk.mandatoryTpbvskDisclaimer).toBe(MANDATORY_ADS_TPBVSK_DISCLAIMER);
  });

  it("computes SKU break-even ROAS, target CPA, 3x CPA learning threshold, stock lock, and multi-SKU combined math", () => {
    const math = computeSkuBreakEven({
      id: "sku-1",
      skuCode: "SKU-HERO-01",
      name: "Sản phẩm Chủ lực A",
      listPrice: 400_000,
      shopDiscountPct: 0,
      estimatedCogs: 120_000,
      platformAndAffiliateFeePct: 20,
      targetProfitMarginPct: 10,
      currentStock: 98,
      registrationCode: "",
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
      skuCode: "SKU-LOW-02",
      name: "Sản phẩm Tồn Thấp B",
      listPrice: 549_000,
      shopDiscountPct: 5,
      estimatedCogs: 198_000,
      platformAndAffiliateFeePct: 22,
      targetProfitMarginPct: 12,
      currentStock: 16,
      registrationCode: "",
    });
    expect(lowStockMath.stockLockedForScale).toBe(true);

    const combined = combineMultiSkuMath([math, lowStockMath]);
    expect(combined?.stockLockedForScale).toBe(true);
    expect(combined?.breakEvenRoas).toBe(
      Math.max(math.breakEvenRoas ?? 0, lowStockMath.breakEvenRoas ?? 0),
    );
  });

  it("enforces 3x CPA learning guard, GMV Max vs Manual group, Target ROI warnings, and TikTok funnel diagnosis", () => {
    const ctx = detectAdsBotContext({ name: "Quản Lý Quảng Cáo · TikTok" });
    const healthySku = computeSkuBreakEven({
      id: "sku-1",
      skuCode: "SKU-HERO-01",
      name: "Đầm Thiết Kế Chủ Lực",
      listPrice: 400_000,
      shopDiscountPct: 0,
      estimatedCogs: 140_000,
      platformAndAffiliateFeePct: 20,
      targetProfitMarginPct: 10,
      currentStock: 98,
      registrationCode: "",
    });

    expect(campaignGroupOfFormat("gmv_max")).toBe("gmv_max");
    expect(campaignGroupOfFormat("gmv_max_shopee")).toBe("gmv_max");
    expect(campaignGroupOfFormat("vsa")).toBe("manual");
    expect(campaignGroupOfFormat("search_ads")).toBe("manual");
    expect(campaignSkuIds({ skuId: "sku-1", skuIds: ["sku-1", "sku-2", "sku-1"] })).toEqual([
      "sku-1",
      "sku-2",
    ]);

    const learning = evaluateAdsCampaign(
      {
        id: "c1",
        name: "Learning Camp",
        format: "vsa",
        skuId: "sku-1",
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
        skuId: "sku-1",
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
        skuId: "sku-1",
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
        skuId: "sku-1",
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

  it("enforces Anti-Loss Gate voucher stacking and stock buffer on platform promotions", () => {
    const spTpbvskCtx = detectAdsBotContext({
      name: "Quản Lý Quảng Cáo · Shopee",
      soul: "Ngành TPBVSK",
    });
    const vitSku = {
      id: "sku-vit-60",
      skuCode: "VIT-C-60V",
      name: "Viên uống Vitamin C 60 viên",
      listPrice: 250_000,
      shopDiscountPct: 4,
      estimatedCogs: 105_000,
      platformAndAffiliateFeePct: 18,
      targetProfitMarginPct: 12,
      currentStock: 20,
      registrationCode: "ĐKSP-01",
    };

    const lossPromo = evaluatePlatformPromoItem(
      {
        id: "p-loss",
        programName: "Flash Sale Săn Voucher",
        campaignType: "Flash Sale",
        scheduleWindow: "12:00 - 13:00",
        registrationDeadline: "Hôm nay",
        skuId: "sku-vit-60",
        proposedPromoPrice: 149_000,
        stackedShopVoucherPct: 18,
        lockedStockQty: 10,
        status: "open_invite",
        note: "",
      },
      vitSku,
      spTpbvskCtx,
    );
    expect(lossPromo.verdict).toBe("blocked_loss");

    const stockBlockedPromo = evaluatePlatformPromoItem(
      {
        id: "p-stock",
        programName: "Mega Sale Cuối Tháng",
        campaignType: "Mega Campaign",
        scheduleWindow: "Cả ngày",
        registrationDeadline: "Thứ 6",
        skuId: "sku-vit-60",
        proposedPromoPrice: 229_000,
        stackedShopVoucherPct: 4,
        lockedStockQty: 18,
        status: "open_invite",
        note: "",
      },
      vitSku,
      spTpbvskCtx,
    );
    expect(stockBlockedPromo.verdict).toBe("blocked_stock");
    expect(stockBlockedPromo.remainingStockAfterLock).toBe(2);

    const eligiblePromo = evaluatePlatformPromoItem(
      {
        id: "p-ok",
        programName: "Mega Sale Cuối Tháng",
        campaignType: "Mega Campaign",
        scheduleWindow: "Cả ngày",
        registrationDeadline: "Thứ 6",
        skuId: "sku-vit-60",
        proposedPromoPrice: 229_000,
        stackedShopVoucherPct: 4,
        lockedStockQty: 12,
        status: "open_invite",
        note: "",
      },
      vitSku,
      spTpbvskCtx,
    );
    expect(eligiblePromo.verdict).toBe("eligible");
    expect(eligiblePromo.netProfitPerOrder).toBeGreaterThan(20_000);
  });

  it("classifies Shopee Search keywords into Brand Shield, Golden Winner, Money Burner, and Learning", () => {
    expect(
      classifyShopeeKeyword({
        id: "k1",
        keyword: "đầm thiết kế chính hãng",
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
        keyword: "váy dự tiệc sang trọng",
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
          keyword: "áo khoác giá rẻ",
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
        keyword: "chân váy chữ a",
        matchType: "broad",
        isBrandKeyword: false,
        clicks: 8,
        spend: 16_000,
        orders: 0,
        gmv: 0,
      }).tier,
    ).toBe("learning");
  });

  it("scans general, cosmetics & TPBVSK creative copy for Zone B, rival platforms, medical claims, and mandatory disclaimer", () => {
    const generalTikTok = detectAdsBotContext({ name: "Quản Lý Quảng Cáo · TikTok" });
    expect(
      scanAdsCreativeGuardrails(
        "Đầm thiết kế chất liệu lụa mềm mát, bấm ngay giỏ vàng nhận ưu đãi!",
        generalTikTok,
      ).clean,
    ).toBe(true);

    const ttCosmetics = detectAdsBotContext({
      name: "Quản Lý Quảng Cáo · TikTok",
      soul: "Ngành mỹ phẩm",
    });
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

    const spTpbvsk = detectAdsBotContext({
      name: "Quản Lý Quảng Cáo · Shopee",
      soul: "Ngành TPBVSK",
    });
    const missingDisc = scanAdsCreativeGuardrails(
      "Viên uống Vitamin C 1000mg bổ sung Vitamin C, hỗ trợ chống oxy hóa mỗi sáng.",
      spTpbvsk,
    );
    expect(missingDisc.missingTpbvskDisclaimer).toBe(true);
    expect(missingDisc.clean).toBe(false);

    const fixedCopy = appendAdsTpbvskDisclaimer(
      "Viên uống Vitamin C 1000mg bổ sung Vitamin C, hỗ trợ chống oxy hóa mỗi sáng.",
    );
    const cleanRes = scanAdsCreativeGuardrails(fixedCopy, spTpbvsk);
    expect(cleanRes.clean).toBe(true);
  });

  it("starts with empty brand-free default state and round-trips real customer campaigns through markdown", () => {
    const spMeta = { name: "Bộ Phận Quảng Cáo Shopee" };
    const state = createDefaultAdsStudioState(spMeta);
    expect(state.skus).toEqual([]);
    expect(state.campaigns).toEqual([]);
    expect(state.keywords).toEqual([]);
    expect(state.promoCampaigns).toEqual([]);
    expect(state.wallet.balanceVnd).toBeNull();

    state.skus.push({
      id: "sku-dress-1",
      skuCode: "VAY-A35",
      name: "Đầm hai dây phối ren",
      listPrice: 380_000,
      shopDiscountPct: 5,
      estimatedCogs: 140_000,
      platformAndAffiliateFeePct: 16,
      targetProfitMarginPct: 15,
      currentStock: 60,
      registrationCode: "",
    });
    state.selectedBreakEvenSkuId = "sku-dress-1";
    state.campaigns.push(
      {
        id: "camp-1",
        name: "GMV Max · Đầm A35",
        format: "gmv_max_shopee",
        skuId: "sku-dress-1",
        dailyBudget: 500_000,
        spendToday: 300_000,
        adsGmvToday: 2_400_000,
        ordersToday: 7,
        hookRate3sPct: 0,
        ctrPct: 2.1,
        crPct: 3.2,
        note: "",
      },
      {
        id: "camp-demo",
        demo: true,
        name: "Demo Camp",
        format: "search_ads",
        skuId: "sku-dress-1",
        dailyBudget: 200_000,
        spendToday: 50_000,
        adsGmvToday: 0,
        ordersToday: 0,
        hookRate3sPct: 0,
        ctrPct: 1,
        crPct: 0,
        note: "",
      },
    );

    const cleared = clearDemoAdsItems(state);
    expect(cleared.skus).toHaveLength(1);
    expect(cleared.campaigns).toHaveLength(1);

    const spCtx = detectAdsBotContext(spMeta);
    const summary = summarizeAdsPortfolio(cleared, spCtx);
    expect(summary.gmvMaxCount).toBe(1);
    expect(summary.manualCount).toBe(0);

    const doc = serializeAdsMemoryDoc(spMeta.name, cleared);
    const parsed = parseAdsMemoryDoc(doc, spMeta);
    expect(parsed?.skus).toHaveLength(1);
    expect(parsed?.campaigns).toHaveLength(1);
  });
});
