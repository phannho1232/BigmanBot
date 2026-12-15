export type AdsPlatform = "tiktok" | "shopee";
export type AdsIndustry = "cosmetics" | "tpbvsk";
export type AdsBrandKey = "kangnam" | "ronas" | "eundan" | "generic";

export type AdsCampaignFormat =
  | "gmv_max"
  | "vsa"
  | "spark_ads"
  | "psa"
  | "lsa"
  | "search_ads"
  | "discovery_ads"
  | "gmv_max_shopee"
  | "shopee_video_ads";

export type AdsCampaignGroup = "gmv_max" | "manual";
export type AdsCampaignStatus = "active" | "paused" | "depleted";

export type AdsCampaignDecision =
  | "learning"
  | "kill"
  | "scale"
  | "stock_locked"
  | "hold_optimize";

export type AdsFunnelSymptom =
  | "healthy"
  | "weak_hook"
  | "weak_cta_or_targeting"
  | "weak_pdp_or_price"
  | "creative_fatigue";

export type AdsTargetRoiWarning = "below_break_even" | "too_aggressive" | null;

export type AdsWalletAlertLevel = "unscanned" | "healthy" | "low" | "critical";

export type AdsVideoPostStatus =
  | "pending_review"
  | "studio_draft"
  | "scheduled"
  | "published"
  | "boosting_ads";

export type AdsSparkCodeStatus =
  | "ready"
  | "running_ads"
  | "expiring_soon"
  | "expired";

export type ShopeeKeywordMatchType = "broad" | "exact";
export type ShopeeKeywordTier =
  | "brand_shield"
  | "golden_winner"
  | "money_burner"
  | "learning"
  | "watch";

export type PlatformPromoStatus =
  | "open_invite"
  | "draft_saved"
  | "registered"
  | "skipped";

export type PlatformPromoVerdict =
  | "eligible"
  | "blocked_loss"
  | "blocked_stock"
  | "missing_cogs";

export interface AdsWalletState {
  balanceVnd: number | null;
  lowBalanceAlertVnd: number;
  updatedAt: string;
}

export interface EvaluatedAdsWallet {
  level: AdsWalletAlertLevel;
  label: string;
  estimatedDaysLeft: number | null;
}

export interface AdsSkuBreakEvenItem {
  id: string;
  skuCode?: string;
  demo?: boolean;
  name: string;
  listPrice: number;
  shopDiscountPct: number;
  estimatedCogs: number;
  platformAndAffiliateFeePct: number;
  targetProfitMarginPct: number;
  currentStock: number;
  registrationCode: string;
}

export interface SkuBreakEvenResult {
  netSellingPrice: number;
  platformFeeAmount: number;
  grossProfitBeforeAds: number;
  grossMarginBeforeAdsPct: number;
  maxBreakEvenCirPct: number;
  breakEvenRoas: number | null;
  targetCirPct: number;
  targetScaleRoas: number | null;
  maxBreakEvenCpa: number;
  targetCpa: number;
  minLearningSpend3xCpa: number;
  stockLockedForScale: boolean;
}

export interface AdsCampaignItem {
  id: string;
  demo?: boolean;
  name: string;
  format: AdsCampaignFormat;
  status?: AdsCampaignStatus;
  skuId: string;
  skuIds?: string[];
  dailyBudget: number;
  targetRoi?: number | null;
  spendToday: number;
  adsGmvToday: number;
  ordersToday: number;
  hookRate3sPct: number;
  ctrPct: number;
  crPct: number;
  creativeFatigued?: boolean;
  note: string;
}

export interface EvaluatedAdsCampaign {
  group: AdsCampaignGroup;
  status: AdsCampaignStatus;
  actualRoas: number;
  actualCirPct: number;
  actualCpa: number | null;
  learningThresholdVnd: number;
  decision: AdsCampaignDecision;
  decisionLabel: string;
  funnelSymptom: AdsFunnelSymptom;
  funnelDiagnosis: string;
  targetRoiWarning: AdsTargetRoiWarning;
  targetRoiHint: string | null;
}

export interface AdsVideoPostItem {
  id: string;
  demo?: boolean;
  title: string;
  videoSourcePath: string;
  sourceBot: string;
  skuId: string;
  caption: string;
  hashtags: string;
  scheduledAt: string;
  safeZoneChecked: boolean;
  musicCopyrightChecked: boolean;
  status: AdsVideoPostStatus;
}

export interface AdsSparkCodeItem {
  id: string;
  demo?: boolean;
  kocHandle: string;
  sparkAuthCode: string;
  skuId: string;
  expiresAt: string;
  hookRate3sPct: number;
  roas: number;
  status: AdsSparkCodeStatus;
}

export interface ShopeeKeywordItem {
  id: string;
  demo?: boolean;
  keyword: string;
  matchType: ShopeeKeywordMatchType;
  isBrandKeyword: boolean;
  clicks: number;
  spend: number;
  orders: number;
  gmv: number;
}

export interface EvaluatedShopeeKeyword {
  tier: ShopeeKeywordTier;
  tierLabel: string;
  actionHint: string;
  cirPct: number;
  cpc: number;
}

export interface ShopeeDiscoveryPlacement {
  id: "daily_discover" | "similar_products" | "you_may_also_like";
  label: string;
  bidAdjustPct: number;
  spend: number;
  gmv: number;
  enabled: boolean;
}

export interface ShopeeListingReadiness {
  ratingAbove47: boolean;
  coverAndFrameReady: boolean;
  voucherAndBundleActive: boolean;
  sharedPosBufferChecked: boolean;
}

export interface PlatformPromoCampaignItem {
  id: string;
  demo?: boolean;
  programName: string;
  campaignType: string;
  scheduleWindow: string;
  registrationDeadline: string;
  skuId: string;
  proposedPromoPrice: number;
  stackedShopVoucherPct: number;
  lockedStockQty: number;
  status: PlatformPromoStatus;
  note: string;
}

export interface EvaluatedPlatformPromo {
  effectiveBuyerPrice: number;
  platformFeeAmount: number;
  netProfitPerOrder: number;
  netMarginPct: number;
  floorPriceVnd: number;
  remainingStockAfterLock: number;
  requiredSharedBuffer: number;
  verdict: PlatformPromoVerdict;
  verdictLabel: string;
  verdictDetail: string;
}

export interface AdsBudgetConfig {
  dailyBudgetCapVnd: number;
  totalShopNetGmvVnd: number;
  core70Pct: number;
  scale20Pct: number;
  test10Pct: number;
  targetCirOrTacosPct: number;
  doubleDayBoostMode: boolean;
  customCampaignNote: string;
}

export interface AdsStudioState {
  version: 1;
  selectedBreakEvenSkuId: string;
  wallet: AdsWalletState;
  skus: AdsSkuBreakEvenItem[];
  campaigns: AdsCampaignItem[];
  videoQueue: AdsVideoPostItem[];
  sparkCodes: AdsSparkCodeItem[];
  keywords: ShopeeKeywordItem[];
  discoveryPlacements: ShopeeDiscoveryPlacement[];
  listingReadiness: ShopeeListingReadiness;
  promoCampaigns: PlatformPromoCampaignItem[];
  budget: AdsBudgetConfig;
}

export interface AdsBotContext {
  platform: AdsPlatform;
  industry: AdsIndustry;
  brandKey: AdsBrandKey;
  brandDisplayName: string;
  brandLabel: string;
  headerTitle: string;
  headerSubtitle: string;
  supportsTikTokStudio: boolean;
  efficiencyMetricLabel: string;
  defaultTargetCirOrTacosPct: number;
  lowStockLockThreshold: number;
  mandatoryTpbvskDisclaimer: string | null;
  lockedAdsFirewallSummary: string;
  tiktokStudioSafeZoneChecklist: string[];
  warehouseBotMention: string;
  kocBotMention: string;
  reportBotMention: string;
  cskhBotMention: string;
  promoBotMention: string;
  videoAiBotMention: string;
  remixVideoBotMention: string;
}

export interface AdsGuardrailViolation {
  id: string;
  layer: "zone_b" | "industry_law";
  severity: "block" | "warn";
  matchedText: string;
  reason: string;
  safeSuggestion: string;
}

export interface AdsGuardrailScanResult {
  clean: boolean;
  canPublishSafely: boolean;
  missingTpbvskDisclaimer: boolean;
  violations: AdsGuardrailViolation[];
}

const STORAGE_PREFIX = "bigman_ads_studio_v1:";
export const ADS_MEMORY_PATH = "memory/ads-studio.md";

export const MANDATORY_ADS_TPBVSK_DISCLAIMER =
  "Thực phẩm này không phải là thuốc và không có tác dụng thay thế thuốc chữa bệnh.";

const COSMETICS_ADS_FIREWALL =
  "KỶ LUẬT ADS & ĐĂNG KÊNH MỸ PHẨM (KHÓA CỨNG): (1) Draft-First: AI chỉ kiểm toán và lưu Bản nháp trên TikTok Ads / TikTok Studio / Khuyến mãi sàn, KHÔNG tự bấm Xuất bản, xác nhận giá Campaign hoặc tăng ngân sách vượt trần khi chưa duyệt. (2) Cấm tăng thầu SKU tồn thấp (<= 18 hoặc DOI < 7 ngày chưa xác nhận @Kho Vận). (3) Cấm tuyệt đối chữ trên video, lời thoại & caption có từ: đặc trị, chữa khỏi, kem trị nám, trị sẹo rỗ, cam kết 100%, trắng cấp tốc, ghép Before-After, cảnh lăn kim chảy máu/vết thương hở. (4) Tường lửa VÙNG B: cấm SĐT, Zalo, FB, link ngoài, QR riêng hoặc nhắc tên/logo Shopee.";

const TPBVSK_TIKTOK_ADS_FIREWALL =
  "KỶ LUẬT ADS & ĐĂNG KÊNH TPBVSK TIKTOK SHOP (KHÓA CỨNG): (1) Draft-First: AI chỉ lưu Bản nháp trên TikTok Ads / TikTok Studio / Chiến dịch sàn, chờ chủ shop duyệt trước khi đăng/tăng ngân sách. (2) Bắt buộc chèn rõ trên video & caption câu: \"Thực phẩm này không phải là thuốc và không có tác dụng thay thế thuốc chữa bệnh.\" (Số ĐKSP 27/2025/ĐKSP). (3) Cấm dùng từ thuốc chữa, đặc trị, trị cảm cúm, ngừa virus 100%, thay thuốc bác sĩ hoặc mặc áo blouse giả danh y tế. (4) Tường lửa VÙNG B: cấm SĐT, Zalo, FB, link ngoài, QR riêng hoặc video dính logo Shopee.";

const TPBVSK_SHOPEE_ADS_FIREWALL =
  "KỶ LUẬT SHOPEE ADS TPBVSK & TACOS (KHÓA CỨNG): (1) Draft-First: AI chỉ lọc báo cáo từ khóa, chiến dịch & khuyến mãi sàn ở chế độ Bản nháp, KHÔNG tự nạp ví, tự gửi giá Flash Sale hay tăng ngân sách vượt trần ngày. (2) Giữ TACOS toàn shop <= 10%–12%, luôn bảo vệ Top 1 từ khóa thương hiệu Korea Eundan để đón sóng tìm kiếm tràn từ TikTok. (3) Chỉ đẩy thầu mạnh khi SKU đạt Listing Readiness (>= 4.7 sao, đủ khung/voucher, đủ tồn đệm POS chung 2 sàn). (4) Mọi Shopee Video/caption nêu công dụng phải kèm khuyến cáo TPBVSK; cấm từ chữa bệnh, cấm SĐT/Zalo/link ngoài và cấm dính watermark TikTok.";

const TIKTOK_STUDIO_SAFE_ZONE_ITEMS = [
  "Khung dọc 9:16 (>= 1080×1920), sạch 100% logo CapCut / Shopee / kênh đối thủ",
  "Vùng an toàn chữ (Safe Zone): chừa trống 250px đỉnh, 420px đáy (tránh đè thẻ Giỏ vàng & caption), 180px lề phải",
  "3 giây đầu (Hook 3s) khớp đúng nỗi đau & SKU gắn giỏ vàng (chỉ gắn 1 SKU chủ lực / video)",
  "Đã bật Kiểm tra bản quyền âm thanh (Music Copyright Check) bằng nhạc thương mại TikTok",
  "Caption & Text trên video đã qua Máy quét sạch luật (0 từ cấm đặc trị / VÙNG B, đủ khuyến cáo nếu là TPBVSK)",
  "Đã kiểm tra tồn kho SKU > 0 (ưu tiên SKU tồn khỏe >= 20 để sẵn sàng bơm VSA / GMV Max)",
  "Chế độ Draft-First: Lưu Bản nháp / Hẹn lịch trên TikTok Studio chờ chủ shop bấm duyệt cuối",
];

export const TIKTOK_CAMPAIGN_FORMATS: ReadonlyArray<{ id: AdsCampaignFormat; label: string }> = [
  { id: "gmv_max", label: "GMV Max" },
  { id: "vsa", label: "Video Shopping Ads (VSA)" },
  { id: "spark_ads", label: "Spark Ads (KOC)" },
  { id: "psa", label: "Product Shopping Ads (PSA)" },
  { id: "lsa", label: "LIVE Shopping Ads (LSA)" },
];

export const SHOPEE_CAMPAIGN_FORMATS: ReadonlyArray<{ id: AdsCampaignFormat; label: string }> = [
  { id: "gmv_max_shopee", label: "GMV Max Shopee (Auto ROAS)" },
  { id: "search_ads", label: "Tìm kiếm Sản phẩm (Search)" },
  { id: "discovery_ads", label: "Khám phá 3 vị trí (Discovery)" },
  { id: "shopee_video_ads", label: "Shopee Video Ads" },
];

export function isGmvMaxFormat(format: AdsCampaignFormat): boolean {
  return format === "gmv_max" || format === "gmv_max_shopee";
}

export function campaignGroupOfFormat(format: AdsCampaignFormat): AdsCampaignGroup {
  return isGmvMaxFormat(format) ? "gmv_max" : "manual";
}

export function formatLabel(format: AdsCampaignFormat): string {
  const all = [...TIKTOK_CAMPAIGN_FORMATS, ...SHOPEE_CAMPAIGN_FORMATS];
  return all.find((item) => item.id === format)?.label ?? format;
}

export function campaignSkuIds(campaign: Pick<AdsCampaignItem, "skuId" | "skuIds">): string[] {
  const raw = Array.isArray(campaign.skuIds) && campaign.skuIds.length > 0
    ? [campaign.skuId, ...campaign.skuIds]
    : [campaign.skuId];
  return [...new Set(raw.filter((id): id is string => typeof id === "string" && id.trim().length > 0))];
}

export function evaluateAdsWallet(
  wallet: AdsWalletState,
  dailyBurnVnd: number,
): EvaluatedAdsWallet {
  if (wallet.balanceVnd === null || !Number.isFinite(wallet.balanceVnd)) {
    return {
      level: "unscanned",
      label: "Chưa quét số dư ví",
      estimatedDaysLeft: null,
    };
  }
  const balance = Math.max(0, wallet.balanceVnd);
  const burn = Math.max(0, dailyBurnVnd);
  const estimatedDaysLeft = burn > 0 ? Number((balance / burn).toFixed(1)) : null;

  if (balance < 100_000 || (estimatedDaysLeft !== null && estimatedDaysLeft < 0.8)) {
    return {
      level: "critical",
      label: "🔴 Cạn ví · Nguy cơ dừng camp",
      estimatedDaysLeft,
    };
  }
  if (
    balance < Math.max(100_000, wallet.lowBalanceAlertVnd) ||
    (estimatedDaysLeft !== null && estimatedDaysLeft < 2)
  ) {
    return {
      level: "low",
      label: "🟠 Sắp cạn · Cần nạp ví sớm",
      estimatedDaysLeft,
    };
  }
  return {
    level: "healthy",
    label: "🟢 Số dư an toàn",
    estimatedDaysLeft,
  };
}

export function detectAdsBotContext(botMeta: {
  name?: string;
  title?: string;
  soul?: string;
}): AdsBotContext {
  const nameAndTitle = `${botMeta.name ?? ""} ${botMeta.title ?? ""}`.toLowerCase();
  const fullText = `${nameAndTitle} ${botMeta.soul ?? ""}`.toLowerCase();
  const platform: AdsPlatform = nameAndTitle.includes("shopee") ? "shopee" : "tiktok";
  const isEundan = fullText.includes("eundan");
  const isTpbvsk = isEundan || fullText.includes("tpbvsk") || fullText.includes("vitamin");
  const industry: AdsIndustry = isTpbvsk ? "tpbvsk" : "cosmetics";

  let brandKey: AdsBrandKey = "generic";
  let brandDisplayName = industry === "tpbvsk" ? "Gian hàng TPBVSK" : "Gian hàng Mỹ phẩm";
  let brandLabel = platform === "shopee" ? "Shopee Ads" : "TikTok Shop Ads";
  let warehouseBotMention = platform === "shopee" ? "Bộ phận Kho Vận Shopee" : "Bộ phận Kho Vận TikTok";
  let kocBotMention = platform === "shopee" ? "Bộ phận Book KOC Shopee" : "Bộ phận Book KOC TikTok";
  let reportBotMention = platform === "shopee" ? "Bộ phận Báo Cáo Shopee" : "Bộ phận Báo Cáo TikTok";
  let cskhBotMention = platform === "shopee" ? "Bộ phận CSKH Shopee" : "Bộ phận CSKH TikTok";

  if (fullText.includes("kangnam")) {
    brandKey = "kangnam";
    brandDisplayName = "Mỹ phẩm Kangnam";
    brandLabel = `${platform === "shopee" ? "Shopee" : "TikTok Shop"} · Mỹ phẩm Kangnam`;
    warehouseBotMention =
      platform === "shopee" ? "@Kho Vận · Shopee Kangnam" : "@Kho Vận · TikTok Kangnam";
    kocBotMention =
      platform === "shopee" ? "@Book KOC · Shopee Kangnam" : "@Book KOC · TikTok Kangnam";
    reportBotMention =
      platform === "shopee" ? "@Báo Cáo · Shopee Kangnam" : "@Báo Cáo · TikTok Kangnam";
    cskhBotMention =
      platform === "shopee" ? "@CSKH · Shopee Kangnam" : "@CSKH · TikTok Kangnam";
  } else if (fullText.includes("ronas")) {
    brandKey = "ronas";
    brandDisplayName = "Mỹ phẩm Ronas";
    brandLabel = `${platform === "shopee" ? "Shopee" : "TikTok Shop"} · Mỹ phẩm Ronas`;
    warehouseBotMention =
      platform === "shopee" ? "@Kho Vận · Shopee Ronas" : "@Kho Vận · TikTok Ronas";
    kocBotMention =
      platform === "shopee" ? "@Book KOC · Shopee Ronas" : "@Book KOC · TikTok Ronas";
    reportBotMention =
      platform === "shopee" ? "@Báo Cáo · Shopee Ronas" : "@Báo Cáo · TikTok Ronas";
    cskhBotMention =
      platform === "shopee" ? "@CSKH · Shopee Ronas" : "@CSKH · TikTok Ronas";
  } else if (isEundan) {
    brandKey = "eundan";
    brandDisplayName = "Eundan Chính Hãng";
    brandLabel = `${platform === "shopee" ? "Shopee" : "TikTok Shop"} · Eundan (TPBVSK)`;
    warehouseBotMention =
      platform === "shopee" ? "@Kho Vận · Shopee Eundan" : "@Kho Vận · TikTok Eundan";
    kocBotMention =
      platform === "shopee" ? "@Book KOC · Shopee Eundan" : "@Book KOC · TikTok Eundan";
    reportBotMention =
      platform === "shopee" ? "@Báo Cáo · Shopee Eundan" : "@Báo Cáo · TikTok Eundan";
    cskhBotMention =
      platform === "shopee" ? "@CSKH · Shopee Eundan" : "@CSKH · TikTok Eundan";
  }

  if (platform === "shopee") {
    return {
      platform: "shopee",
      industry,
      brandKey,
      brandDisplayName,
      brandLabel,
      headerTitle: "Quản Trị Shopee Ads, Đào Từ Khóa, Khuyến Mãi Sàn & Kiểm Soát TACOS",
      headerSubtitle:
        "Kiểm tra Số dư Ví, tách GMV Max & Camp Thủ Công (Mã SKU, chỉnh Ngân sách/ROI), lọc từ khóa Vàng/Đốt tiền & kiểm toán Khuyến mãi sàn.",
      supportsTikTokStudio: false,
      efficiencyMetricLabel: "TACOS Toàn Shop (%)",
      defaultTargetCirOrTacosPct: 11,
      lowStockLockThreshold: 18,
      mandatoryTpbvskDisclaimer: industry === "tpbvsk" ? MANDATORY_ADS_TPBVSK_DISCLAIMER : null,
      lockedAdsFirewallSummary:
        industry === "tpbvsk" ? TPBVSK_SHOPEE_ADS_FIREWALL : COSMETICS_ADS_FIREWALL,
      tiktokStudioSafeZoneChecklist: TIKTOK_STUDIO_SAFE_ZONE_ITEMS,
      warehouseBotMention,
      kocBotMention,
      reportBotMention,
      cskhBotMention,
      promoBotMention: "@Khuyến Mãi & Chiến Dịch Sàn",
      videoAiBotMention: "@Sản Xuất Video AI",
      remixVideoBotMention: "@Xào Video",
    };
  }

  return {
    platform: "tiktok",
    industry,
    brandKey,
    brandDisplayName,
    brandLabel,
    headerTitle: "Quản Trị TikTok Ads, GMV Max, Đăng Kênh Gắn Giỏ & Khuyến Mãi Sàn",
    headerSubtitle:
      "Kiểm tra Số dư Ví, tách GMV Max & Camp Thủ Công (Mã SKU, chỉnh Ngân sách/ROI), bắt bệnh Hook 3s → CTR → CR, TikTok Studio & Khuyến mãi sàn.",
    supportsTikTokStudio: true,
    efficiencyMetricLabel: "CIR Ads (%)",
    defaultTargetCirOrTacosPct: industry === "tpbvsk" ? 15 : 18,
    lowStockLockThreshold: 18,
    mandatoryTpbvskDisclaimer: industry === "tpbvsk" ? MANDATORY_ADS_TPBVSK_DISCLAIMER : null,
    lockedAdsFirewallSummary:
      industry === "tpbvsk" ? TPBVSK_TIKTOK_ADS_FIREWALL : COSMETICS_ADS_FIREWALL,
    tiktokStudioSafeZoneChecklist: TIKTOK_STUDIO_SAFE_ZONE_ITEMS,
    warehouseBotMention,
    kocBotMention,
    reportBotMention,
    cskhBotMention,
    promoBotMention: "@Khuyến Mãi & Chiến Dịch Sàn",
    videoAiBotMention: "@Sản Xuất Video AI",
    remixVideoBotMention: "@Xào Video",
  };
}

export function computeSkuBreakEven(
  sku: AdsSkuBreakEvenItem,
  lowStockLockThreshold = 18,
): SkuBreakEvenResult {
  const discount = Math.min(90, Math.max(0, sku.shopDiscountPct));
  const feePct = Math.min(90, Math.max(0, sku.platformAndAffiliateFeePct));
  const targetMargin = Math.min(80, Math.max(0, sku.targetProfitMarginPct));

  const netSellingPrice = Math.max(0, Math.round(sku.listPrice * (1 - discount / 100)));
  const platformFeeAmount = Math.round(netSellingPrice * (feePct / 100));
  const grossProfitBeforeAds = netSellingPrice - Math.max(0, sku.estimatedCogs) - platformFeeAmount;
  const grossMarginBeforeAdsPct =
    netSellingPrice > 0 ? Number(((grossProfitBeforeAds / netSellingPrice) * 100).toFixed(1)) : 0;

  const maxBreakEvenCirPct = Math.max(0, grossMarginBeforeAdsPct);
  const breakEvenRoas =
    grossProfitBeforeAds > 0 && netSellingPrice > 0
      ? Number((netSellingPrice / grossProfitBeforeAds).toFixed(2))
      : null;

  const targetCirRaw = Number((grossMarginBeforeAdsPct - targetMargin).toFixed(1));
  const targetCirPct = Math.max(0, targetCirRaw);
  const targetScaleRoas =
    targetCirRaw > 0 ? Number((100 / targetCirRaw).toFixed(2)) : null;

  const maxBreakEvenCpa = Math.max(0, grossProfitBeforeAds);
  const targetProfitAmount = Math.round(netSellingPrice * (targetMargin / 100));
  const targetCpa = Math.max(0, grossProfitBeforeAds - targetProfitAmount);
  const minLearningSpend3xCpa = targetCpa > 0 ? targetCpa * 3 : maxBreakEvenCpa * 3;

  return {
    netSellingPrice,
    platformFeeAmount,
    grossProfitBeforeAds,
    grossMarginBeforeAdsPct,
    maxBreakEvenCirPct,
    breakEvenRoas,
    targetCirPct,
    targetScaleRoas,
    maxBreakEvenCpa,
    targetCpa,
    minLearningSpend3xCpa,
    stockLockedForScale: sku.currentStock <= lowStockLockThreshold,
  };
}

export function combineMultiSkuMath(maths: SkuBreakEvenResult[]): SkuBreakEvenResult | null {
  if (maths.length === 0) return null;
  if (maths.length === 1) return maths[0]!;
  const primary = maths[0]!;
  let highestBreakEvenRoas: number | null = primary.breakEvenRoas;
  let highestScaleRoas: number | null = primary.targetScaleRoas;
  let maxLearning3x = primary.minLearningSpend3xCpa;
  let anyStockLocked = primary.stockLockedForScale;

  for (const m of maths) {
    if (m.breakEvenRoas !== null) {
      highestBreakEvenRoas =
        highestBreakEvenRoas === null ? m.breakEvenRoas : Math.max(highestBreakEvenRoas, m.breakEvenRoas);
    }
    if (m.targetScaleRoas !== null) {
      highestScaleRoas =
        highestScaleRoas === null ? m.targetScaleRoas : Math.max(highestScaleRoas, m.targetScaleRoas);
    }
    maxLearning3x = Math.max(maxLearning3x, m.minLearningSpend3xCpa);
    if (m.stockLockedForScale) anyStockLocked = true;
  }

  return {
    ...primary,
    breakEvenRoas: highestBreakEvenRoas,
    targetScaleRoas: highestScaleRoas,
    minLearningSpend3xCpa: maxLearning3x,
    stockLockedForScale: anyStockLocked,
  };
}

export function evaluateAdsCampaign(
  campaign: AdsCampaignItem,
  skuMath: SkuBreakEvenResult,
  ctx: Pick<AdsBotContext, "platform" | "defaultTargetCirOrTacosPct" | "warehouseBotMention" | "remixVideoBotMention">,
): EvaluatedAdsCampaign {
  const group = campaignGroupOfFormat(campaign.format);
  const status: AdsCampaignStatus = campaign.status ?? "active";
  const spend = Math.max(0, campaign.spendToday);
  const gmv = Math.max(0, campaign.adsGmvToday);
  const orders = Math.max(0, campaign.ordersToday);

  const actualRoas = spend > 0 ? Number((gmv / spend).toFixed(2)) : 0;
  const actualCirPct =
    gmv > 0 ? Number(((spend / gmv) * 100).toFixed(1)) : spend > 0 ? 100 : 0;
  const actualCpa = orders > 0 ? Math.round(spend / orders) : null;
  const learningThresholdVnd =
    skuMath.minLearningSpend3xCpa > 0 ? skuMath.minLearningSpend3xCpa : 150_000;

  let funnelSymptom: AdsFunnelSymptom = "healthy";
  let funnelDiagnosis = "Phễu chuyển đổi khỏe · Duy trì nhịp theo dõi.";

  if (ctx.platform === "tiktok") {
    if (campaign.creativeFatigued) {
      funnelSymptom = "creative_fatigue";
      funnelDiagnosis = `Mỏi video (Creative Fatigue) · Đặt ${ctx.remixVideoBotMention} đổi 3s mở đầu.`;
    } else if (campaign.hookRate3sPct > 0 && campaign.hookRate3sPct < 25) {
      funnelSymptom = "weak_hook";
      funnelDiagnosis = "Hook 3s < 25% · 3 giây đầu chưa giữ chân, cần thay cảnh mở đầu cận cảnh.";
    } else if (campaign.ctrPct > 0 && campaign.ctrPct < 1.2) {
      funnelSymptom = "weak_cta_or_targeting";
      funnelDiagnosis = "Hook ổn nhưng CTR < 1.2% · Nỗi đau/CTA hoặc tệp phân phối chưa khớp.";
    } else if (campaign.crPct > 0 && campaign.crPct < 1.5) {
      funnelSymptom = "weak_pdp_or_price";
      funnelDiagnosis = "CTR tốt nhưng CR < 1.5% · Rớt ở trang giỏ hàng (kiểm tra voucher, freeship, review).";
    }
  } else {
    if (campaign.ctrPct > 0 && campaign.ctrPct < 1.5) {
      funnelSymptom = "weak_cta_or_targeting";
      funnelDiagnosis = "CTR tìm kiếm/khám phá < 1.5% · Kiểm tra ảnh bìa khung sale & từ khóa rộng.";
    } else if (campaign.crPct > 0 && campaign.crPct < 2.0) {
      funnelSymptom = "weak_pdp_or_price";
      funnelDiagnosis = "Click có nhưng CR < 2% · Soát lại đánh giá >= 4.7⭐, voucher & tồn phân loại.";
    } else if (actualCirPct > ctx.defaultTargetCirOrTacosPct && spend > 0) {
      funnelSymptom = "creative_fatigue";
      funnelDiagnosis = `ACOS ${actualCirPct}% vượt mục tiêu ${ctx.defaultTargetCirOrTacosPct}% · Cần lọc từ khóa đốt tiền.`;
    }
  }

  let decision: AdsCampaignDecision = "hold_optimize";
  let decisionLabel = "Giữ thầu · Tối ưu phễu";

  if (spend < learningThresholdVnd) {
    decision = "learning";
    decisionLabel = "Đang học (< 3× CPA) · Cấm tắt non";
  } else if (
    orders === 0 ||
    (skuMath.breakEvenRoas !== null && actualRoas < skuMath.breakEvenRoas)
  ) {
    decision = "kill";
    decisionLabel = "Cắt lỗ / Tạm dừng (>= 3× CPA lỗ)";
  } else {
    const scaleTarget = skuMath.targetScaleRoas ?? skuMath.breakEvenRoas ?? 2.5;
    if (actualRoas >= scaleTarget) {
      if (skuMath.stockLockedForScale) {
        decision = "stock_locked";
        decisionLabel = `Khóa Scale · Hỏi ${ctx.warehouseBotMention}`;
      } else if (
        ctx.platform === "tiktok" &&
        (funnelSymptom === "creative_fatigue" || funnelSymptom === "weak_hook")
      ) {
        decision = "hold_optimize";
        decisionLabel = "ROAS đạt nhưng Hook mỏi · Thêm clip";
      } else {
        decision = "scale";
        decisionLabel = "Đủ chuẩn Scale (+20% / 24–48h)";
      }
    }
  }

  let targetRoiWarning: AdsTargetRoiWarning = null;
  let targetRoiHint: string | null = null;
  const targetRoi = campaign.targetRoi ?? null;
  if (targetRoi !== null && Number.isFinite(targetRoi) && targetRoi > 0) {
    if (skuMath.breakEvenRoas !== null && targetRoi < skuMath.breakEvenRoas) {
      targetRoiWarning = "below_break_even";
      targetRoiHint = `ROI mục tiêu (${targetRoi}x) thấp hơn ROAS hòa vốn (${skuMath.breakEvenRoas}x) — nguy cơ lỗ!`;
    } else if (actualRoas > 0 && targetRoi > Number((actualRoas * 1.8).toFixed(2))) {
      targetRoiWarning = "too_aggressive";
      targetRoiHint = `ROI mục tiêu (${targetRoi}x) siết quá gắt (> 1.8× thực tế ${actualRoas}x) dễ làm camp nghẽn phân phối.`;
    }
  }

  return {
    group,
    status,
    actualRoas,
    actualCirPct,
    actualCpa,
    learningThresholdVnd,
    decision,
    decisionLabel,
    funnelSymptom,
    funnelDiagnosis,
    targetRoiWarning,
    targetRoiHint,
  };
}

export function evaluatePlatformPromoItem(
  promo: PlatformPromoCampaignItem,
  sku: AdsSkuBreakEvenItem,
  ctx: Pick<AdsBotContext, "brandKey" | "warehouseBotMention">,
): EvaluatedPlatformPromo {
  const feePct = Math.min(85, Math.max(0, sku.platformAndAffiliateFeePct));
  const stackedPct = Math.min(85, Math.max(0, promo.stackedShopVoucherPct));
  const effectiveBuyerPrice = Math.max(
    0,
    Math.round(Math.max(0, promo.proposedPromoPrice) * (1 - stackedPct / 100)),
  );
  const platformFeeAmount = Math.round(effectiveBuyerPrice * (feePct / 100));
  const cogs = Math.max(0, sku.estimatedCogs);
  const netProfitPerOrder = effectiveBuyerPrice - cogs - platformFeeAmount;
  const netMarginPct =
    effectiveBuyerPrice > 0
      ? Number(((netProfitPerOrder / effectiveBuyerPrice) * 100).toFixed(1))
      : -100;
  const floorPriceVnd =
    cogs > 0 ? Math.ceil(cogs / Math.max(0.05, 1 - feePct / 100)) : 0;

  const requiredSharedBuffer = ctx.brandKey === "eundan" ? 3 : 2;
  const lockedQty = Math.max(0, Math.round(promo.lockedStockQty));
  const remainingStockAfterLock = sku.currentStock - lockedQty;

  if (cogs <= 0 || sku.listPrice <= 0) {
    return {
      effectiveBuyerPrice,
      platformFeeAmount,
      netProfitPerOrder,
      netMarginPct,
      floorPriceVnd,
      remainingStockAfterLock,
      requiredSharedBuffer,
      verdict: "missing_cogs",
      verdictLabel: "⚠️ Cần bổ sung Giá vốn (COGS)",
      verdictDetail: "Chưa đủ dữ liệu giá vốn để thẩm định chống lỗ Campaign.",
    };
  }

  const minSafeMarginPct = Math.min(5, Math.max(2, sku.targetProfitMarginPct * 0.4));
  if (
    netProfitPerOrder <= 0 ||
    effectiveBuyerPrice < floorPriceVnd ||
    netMarginPct < minSafeMarginPct
  ) {
    return {
      effectiveBuyerPrice,
      platformFeeAmount,
      netProfitPerOrder,
      netMarginPct,
      floorPriceVnd,
      remainingStockAfterLock,
      requiredSharedBuffer,
      verdict: "blocked_loss",
      verdictLabel: "❌ Chặn ĐK · Thủng giá sàn / Lỗ chồng Voucher",
      verdictDetail:
        stackedPct > 0
          ? `Giá sau trừ Voucher Shop ${stackedPct}% chỉ còn ${fmtVnd(effectiveBuyerPrice)} (< giá sàn hòa vốn ${fmtVnd(floorPriceVnd)}) — cần nâng giá ĐK hoặc tắt Voucher Shop trùng khung giờ!`
          : `Giá sàn đề xuất thấp hơn ngưỡng hòa vốn (${fmtVnd(floorPriceVnd)}) sau phí sàn & giá vốn COGS.`,
    };
  }

  if (lockedQty <= 0 || remainingStockAfterLock < requiredSharedBuffer) {
    return {
      effectiveBuyerPrice,
      platformFeeAmount,
      netProfitPerOrder,
      netMarginPct,
      floorPriceVnd,
      remainingStockAfterLock,
      requiredSharedBuffer,
      verdict: "blocked_stock",
      verdictLabel: "⚠️ Chặn khóa kho · Tồn thấp",
      verdictDetail:
        ctx.brandKey === "eundan"
          ? `Khóa ${lockedQty} sẽ chỉ còn ${remainingStockAfterLock} (< ${requiredSharedBuffer} hộp tồn đệm chống bán lố chung 2 sàn TikTok & Shopee) — hỏi ${ctx.warehouseBotMention}.`
          : `Số lượng khóa kho (${lockedQty}) chạm ngưỡng cạn tồn (${sku.currentStock}) — cần xác nhận với ${ctx.warehouseBotMention}.`,
    };
  }

  return {
    effectiveBuyerPrice,
    platformFeeAmount,
    netProfitPerOrder,
    netMarginPct,
    floorPriceVnd,
    remainingStockAfterLock,
    requiredSharedBuffer,
    verdict: "eligible",
    verdictLabel: "✅ Đạt chuẩn · Cho phép lập nháp ĐK",
    verdictDetail: `Lãi ròng dự kiến +${fmtVnd(netProfitPerOrder)}/đơn (${netMarginPct}%), còn dư ${remainingStockAfterLock} tồn an toàn sau khóa kho.`,
  };
}

export function classifyShopeeKeyword(
  item: ShopeeKeywordItem,
  targetCpa = 45_000,
): EvaluatedShopeeKeyword {
  const clicks = Math.max(0, item.clicks);
  const spend = Math.max(0, item.spend);
  const orders = Math.max(0, item.orders);
  const gmv = Math.max(0, item.gmv);
  const cirPct = gmv > 0 ? Number(((spend / gmv) * 100).toFixed(1)) : spend > 0 ? 100 : 0;
  const cpc = clicks > 0 ? Math.round(spend / clicks) : 0;

  if (item.isBrandKeyword) {
    return {
      tier: "brand_shield",
      tierLabel: "🛡️ Bảo vệ Top 1 Thương hiệu",
      actionHint: "Giữ khớp Chính xác Top đầu đón khách xem TikTok sang Shopee tìm tên hãng",
      cirPct,
      cpc,
    };
  }

  if (orders >= 2 && (gmv === 0 || cirPct <= 16)) {
    return {
      tier: "golden_winner",
      tierLabel: "🟢 Từ khóa Vàng (>= 2 đơn)",
      actionHint:
        item.matchType === "broad"
          ? "Tách sang Khớp Chính Xác & tăng thầu +10%..+20% chiếm vị trí đẹp"
          : "Đang Khớp Chính Xác hiệu quả · Duy trì thầu Top hiển thị",
      cirPct,
      cpc,
    };
  }

  const cpaBurnLimit = targetCpa > 0 ? targetCpa * 1.5 : 65_000;
  if (orders === 0 && (clicks >= 25 || spend >= cpaBurnLimit)) {
    return {
      tier: "money_burner",
      tierLabel: "🔴 Từ khóa Đốt tiền (0 đơn)",
      actionHint: "Hạ giá thầu tối thiểu hoặc tạm dừng ngay để cứu TACOS toàn shop",
      cirPct,
      cpc,
    };
  }

  if (clicks < 20) {
    return {
      tier: "learning",
      tierLabel: "🔵 Đang gom mẫu (< 20 click)",
      actionHint: "Chưa đủ mẫu thống kê · Tiếp tục theo dõi tới mốc 20–25 click",
      cirPct,
      cpc,
    };
  }

  return {
    tier: "watch",
    tierLabel: "🟡 Theo dõi & Vi chỉnh thầu",
    actionHint:
      cirPct > 15
        ? "Có đơn nhưng CIR cao · Giảm nhẹ thầu -10% đưa về vùng lãi"
        : "Tối ưu nhẹ giá thầu theo khung giờ vàng 0h / 12h / 20h",
    cirPct,
    cpc,
  };
}

function vnWordsRe(pattern: string): RegExp {
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:${pattern})(?![\\p{L}\\p{N}])`, "iu");
}

interface GuardrailRule {
  id: string;
  layer: "zone_b" | "industry_law";
  severity: "block" | "warn";
  pattern: RegExp;
  reason: string;
  safeSuggestion: string;
}

const ZONE_B_RULES: ReadonlyArray<GuardrailRule> = [
  {
    id: "phone_number",
    layer: "zone_b",
    severity: "block",
    pattern: /(?:(?:\+?84|0)\s*(?:3|5|7|8|9)(?:[\s.-]*\d){8})(?!\d)/,
    reason: "Chứa số điện thoại trên video/caption (vi phạm VÙNG B điều hướng khách rời sàn, dễ khóa Ads).",
    safeSuggestion: "Xóa hoàn toàn SĐT/Hotline; hướng dẫn khách bấm Giỏ vàng hoặc Chat trực tiếp trên sàn.",
  },
  {
    id: "off_platform_contact",
    layer: "zone_b",
    severity: "block",
    pattern: vnWordsRe(
      "zalo|zl|facebook|fanpage|fb\\.com|messenger|telegram|viber|whatsapp|chuyển\\s*khoản\\s*riêng|stk\\s*cá\\s*nhân|quét\\s*qr\\s*riêng",
    ),
    reason: "Nhắc kênh liên hệ / thanh toán ngoài sàn (vi phạm chính sách VÙNG B của sàn TMĐT).",
    safeSuggestion: "Bỏ tên Zalo/Facebook/chuyển khoản riêng; chỉ dùng voucher & giỏ hàng chính thức của sàn.",
  },
  {
    id: "external_url",
    layer: "zone_b",
    severity: "block",
    pattern: /https?:\/\/(?![^\s]*(?:tiktok\.com|shopee\.vn))[^\s]+/i,
    reason: "Chứa đường link website bên ngoài sàn trong caption/nội dung quảng cáo.",
    safeSuggestion: "Xóa link ngoài; gắn trực tiếp sản phẩm vào thẻ Giỏ hàng của video.",
  },
];

const COSMETICS_ADS_RULES: ReadonlyArray<GuardrailRule> = [
  {
    id: "cosmetics_medical_claim",
    layer: "industry_law",
    severity: "block",
    pattern: vnWordsRe(
      "đặc\\s*trị|chữa\\s*khỏi|trị\\s*dứt\\s*điểm|kem\\s*trị\\s*nám|trị\\s*sẹo\\s*rỗ|thuốc\\s*trị|thay\\s*thế\\s*bác\\s*sĩ",
    ),
    reason: "Dùng từ ngữ điều trị y khoa cho Mỹ phẩm (TikTok/Shopee Ads từ chối duyệt hoặc khóa tài khoản Ads).",
    safeSuggestion: "Đổi thành: 'hỗ trợ dưỡng sáng, hỗ trợ làm mờ vùng da sạm nám / cấp ẩm làm dịu da'.",
  },
  {
    id: "cosmetics_absolute_or_bleach",
    layer: "industry_law",
    severity: "block",
    pattern:
      /(?:cam\s*kết\s*100%|hết\s*sạch\s*100%|khỏi\s*100%)|(?<![\p{L}\p{N}])(?:vĩnh\s*viễn|trắng\s*cấp\s*tốc|trắng\s*bật\s*tông\s*tức\s*thì|lột\s*tẩy)(?![\p{L}\p{N}])/iu,
    reason: "Cam kết tuyệt đối 100% hoặc hứa trắng cấp tốc (vi phạm chính sách quảng cáo mỹ phẩm).",
    safeSuggestion: "Đổi thành: 'hỗ trợ dưỡng sáng đều màu da từ từ khi dùng đều đặn kèm chống nắng'.",
  },
  {
    id: "cosmetics_before_after_blood",
    layer: "industry_law",
    severity: "block",
    pattern: vnWordsRe(
      "before\\s*[-/&]?\\s*after|trước\\s*[-/&]\\s*sau|lăn\\s*kim\\s*chảy\\s*máu|vết\\s*thương\\s*hở|chảy\\s*máu\\s*da",
    ),
    reason: "So sánh Before–After phóng đại hoặc cảnh xâm lấn lăn kim chảy máu (cấm chạy Ads làm đẹp).",
    safeSuggestion: "Quay cận cảnh kết cấu gel/serum thẩm thấu trên nền da lành sạch sẽ, chuẩn Spa tại nhà.",
  },
];

const TPBVSK_ADS_RULES: ReadonlyArray<GuardrailRule> = [
  {
    id: "tpbvsk_drug_claim",
    layer: "industry_law",
    severity: "block",
    pattern:
      /(?:ngừa\s*virus\s*100%)|(?<![\p{L}\p{N}])(?:thuốc\s*chữa|đặc\s*trị|chữa\s*khỏi|trị\s*dứt\s*điểm|trị\s*cảm\s*cúm|thay\s*thuốc\s*bác\s*sĩ|bỏ\s*thuốc\s*kê\s*đơn)(?![\p{L}\p{N}])/iu,
    reason: "Gán công dụng thuốc chữa bệnh cho TPBVSK (vi phạm nghiêm trọng Luật Quảng cáo & chính sách sàn).",
    safeSuggestion: "Chỉ nêu đúng công bố 27/2025/ĐKSP: 'Bổ sung Vitamin C, hỗ trợ chống oxy hóa'.",
  },
  {
    id: "tpbvsk_medical_impersonation",
    layer: "industry_law",
    severity: "block",
    pattern:
      /(?:cam\s*kết\s*khỏi\s*100%)|(?<![\p{L}\p{N}])(?:mặc\s*áo\s*blouse|bác\s*sĩ\s*khuyên\s*dùng|bác\s*sĩ\s*kê\s*đơn|bệnh\s*nhân\s*khỏi\s*bệnh)(?![\p{L}\p{N}])/iu,
    reason: "Sử dụng hình ảnh bác sĩ/áo blouse hoặc thư cảm ơn bệnh nhân để quảng cáo TPBVSK.",
    safeSuggestion: "Quay bối cảnh lối sống khỏe, dân văn phòng uống 1 viên cùng nhiều nước ngay sau bữa ăn sáng.",
  },
];

const BENEFIT_TRIGGER_RE = vnWordsRe(
  "vitamin\\s*c|eundan|đề\\s*kháng|oxy\\s*hóa|công\\s*dụng|bổ\\s*sung|viên\\s*uống|sức\\s*khỏe|hỗ\\s*trợ",
);

const OFFICIAL_DISCLAIMER_STRIP_RE =
  /thực\s*phẩm\s*này\s*không\s*phải\s*là\s*thuốc\s*và\s*không\s*có\s*tác\s*dụng\s*thay\s*thế\s*thuốc\s*chữa\s*bệnh\.?/giu;

export function appendAdsTpbvskDisclaimer(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return MANDATORY_ADS_TPBVSK_DISCLAIMER;
  if (trimmed.toLowerCase().includes("thực phẩm này không phải là thuốc")) {
    return trimmed;
  }
  return `${trimmed}\n${MANDATORY_ADS_TPBVSK_DISCLAIMER}`;
}

export function scanAdsCreativeGuardrails(
  rawText: string,
  ctx: Pick<AdsBotContext, "platform" | "industry">,
): AdsGuardrailScanResult {
  const text = rawText.trim();
  if (!text) {
    return {
      clean: true,
      canPublishSafely: true,
      missingTpbvskDisclaimer: false,
      violations: [],
    };
  }

  const violations: AdsGuardrailViolation[] = [];

  for (const rule of ZONE_B_RULES) {
    const m = rule.pattern.exec(text);
    if (m) {
      violations.push({
        id: rule.id,
        layer: rule.layer,
        severity: rule.severity,
        matchedText: m[0],
        reason: rule.reason,
        safeSuggestion: rule.safeSuggestion,
      });
    }
  }

  if (ctx.platform === "tiktok") {
    const rival = vnWordsRe("shopee|lazada|tiki|sendo").exec(text);
    if (rival) {
      violations.push({
        id: "rival_platform_on_tiktok",
        layer: "zone_b",
        severity: "block",
        matchedText: rival[0],
        reason: "Nhắc tên hoặc dính chữ sàn đối thủ trên video/caption TikTok Shop (bị bóp phân phối & từ chối VSA).",
        safeSuggestion: "Xóa tên sàn khác và kiểm tra video gốc không dính logo/khung cam của sàn khác.",
      });
    }
  } else {
    const rival = vnWordsRe("tiktok|tik\\s*tok|lazada|tiki|sendo").exec(text);
    if (rival) {
      violations.push({
        id: "rival_platform_on_shopee",
        layer: "zone_b",
        severity: "block",
        matchedText: rival[0],
        reason: "Nhắc tên hoặc tái sử dụng video còn watermark TikTok/sàn khác trên Shopee Video & Shopee Ads.",
        safeSuggestion: "Dùng file video gốc sạch watermark từ @Sản Xuất Video AI / @Xào Video và xóa tên sàn đối thủ.",
      });
    }
  }

  const industryScanTarget =
    ctx.industry === "tpbvsk" ? text.replace(OFFICIAL_DISCLAIMER_STRIP_RE, " ") : text;
  const industryRules = ctx.industry === "tpbvsk" ? TPBVSK_ADS_RULES : COSMETICS_ADS_RULES;
  for (const rule of industryRules) {
    const m = rule.pattern.exec(industryScanTarget);
    if (m) {
      violations.push({
        id: rule.id,
        layer: rule.layer,
        severity: rule.severity,
        matchedText: m[0],
        reason: rule.reason,
        safeSuggestion: rule.safeSuggestion,
      });
    }
  }

  const hasDisclaimer =
    /không\s*phải\s*là\s*thuốc/i.test(text) &&
    /không\s*có\s*tác\s*dụng\s*thay\s*thế\s*thuốc\s*chữa\s*bệnh/i.test(text);
  const missingTpbvskDisclaimer =
    ctx.industry === "tpbvsk" && BENEFIT_TRIGGER_RE.test(text) && !hasDisclaimer;

  if (missingTpbvskDisclaimer) {
    violations.push({
      id: "missing_tpbvsk_disclaimer",
      layer: "industry_law",
      severity: "warn",
      matchedText: "Thiếu khuyến cáo TPBVSK",
      reason: `Nội dung quảng cáo/video TPBVSK nêu công dụng bắt buộc kèm câu: "${MANDATORY_ADS_TPBVSK_DISCLAIMER}"`,
      safeSuggestion: "Bấm nút '+ Chèn khuyến cáo TPBVSK 1 chạm' để đính kèm đúng chuẩn hồ sơ 27/2025/ĐKSP.",
    });
  }

  return {
    clean: violations.length === 0,
    canPublishSafely: violations.length === 0,
    missingTpbvskDisclaimer,
    violations,
  };
}

function defaultWalletState(): AdsWalletState {
  return {
    balanceVnd: null,
    lowBalanceAlertVnd: 500_000,
    updatedAt: "",
  };
}

function defaultDiscoveryPlacements(): ShopeeDiscoveryPlacement[] {
  return [
    {
      id: "daily_discover",
      label: "Gợi ý hôm nay (Daily Discover)",
      bidAdjustPct: 20,
      spend: 185_000,
      gmv: 1_950_000,
      enabled: true,
    },
    {
      id: "similar_products",
      label: "Sản phẩm tương tự (Similar Products)",
      bidAdjustPct: 30,
      spend: 240_000,
      gmv: 2_680_000,
      enabled: true,
    },
    {
      id: "you_may_also_like",
      label: "Có thể bạn cũng thích (You May Also Like)",
      bidAdjustPct: 0,
      spend: 95_000,
      gmv: 760_000,
      enabled: true,
    },
  ];
}

export function createDefaultAdsStudioState(botMeta: {
  name?: string;
  title?: string;
  soul?: string;
}): AdsStudioState {
  const ctx = detectAdsBotContext(botMeta);

  if (ctx.brandKey === "ronas") {
    const skus: AdsSkuBreakEvenItem[] = [
      {
        id: "rn-vitacell-10x5",
        skuCode: "RN-VITACELL-10X5",
        demo: false,
        name: "Tinh Chất Dưỡng Mềm Mịn Dịu Da Ronas Vita Cell Solution (Hộp 10 ống × 5ml)",
        listPrice: 649_000,
        shopDiscountPct: 5,
        estimatedCogs: 235_000,
        platformAndAffiliateFeePct: 22,
        targetProfitMarginPct: 12,
        currentStock: 46,
        registrationCode: "276414/25/CBMP-QLD",
      },
      {
        id: "rn-stemcell-10x5",
        skuCode: "RN-STEMCELL-10X5",
        demo: false,
        name: "Tinh Chất Dưỡng Mềm Mịn Dịu Da Ronas Stem Cell Solution (Hộp 10 ống × 5ml)",
        listPrice: 549_000,
        shopDiscountPct: 5,
        estimatedCogs: 198_000,
        platformAndAffiliateFeePct: 22,
        targetProfitMarginPct: 12,
        currentStock: 16,
        registrationCode: "276415/25/CBMP-QLD",
      },
    ];
    return {
      version: 1,
      selectedBreakEvenSkuId: skus[0]!.id,
      wallet: defaultWalletState(),
      skus,
      campaigns: [
        {
          id: "camp-rn-1",
          demo: true,
          name: "GMV Max · Ronas Vita Cell 10 ống (Chủ lực dưỡng sáng tối)",
          format: "gmv_max",
          status: "active",
          skuId: "rn-vitacell-10x5",
          skuIds: ["rn-vitacell-10x5"],
          dailyBudget: 800_000,
          targetRoi: 4.2,
          spendToday: 620_000,
          adsGmvToday: 3_245_000,
          ordersToday: 5,
          hookRate3sPct: 33.4,
          ctrPct: 1.85,
          crPct: 2.4,
          note: "ROAS vượt ngưỡng mục tiêu, tồn 46 hộp đủ sâu để mở trần +20%",
        },
        {
          id: "camp-rn-2",
          demo: true,
          name: "Spark Ads KOC · Ronas Stem Cell 10 ống (Làm dịu chuẩn Spa)",
          format: "spark_ads",
          status: "active",
          skuId: "rn-stemcell-10x5",
          skuIds: ["rn-stemcell-10x5"],
          dailyBudget: 500_000,
          targetRoi: 3.8,
          spendToday: 440_000,
          adsGmvToday: 2_196_000,
          ordersToday: 4,
          hookRate3sPct: 31.2,
          ctrPct: 1.64,
          crPct: 2.1,
          note: "Tồn KN-04 chỉ còn 16 hộp sát ngưỡng 18 -> Khóa Scale chờ @Kho Vận xác nhận lô nhập",
        },
      ],
      videoQueue: [
        {
          id: "vid-rn-1",
          demo: true,
          title: "Unbox hộp 10 ống thủy tinh Ronas Vita Cell dưỡng tối chuẩn Spa Hàn",
          videoSourcePath: "videos/ronas-vitacell-spa-hook1.mp4",
          sourceBot: "@Sản Xuất Video AI",
          skuId: "rn-vitacell-10x5",
          caption:
            "Chu trình dưỡng tối căng mịn chuẩn Spa Hàn cùng hộp 10 ống tinh chất Ronas Vita Cell Solution (5 loại Ceramide + đa tầng HA). Bấm giỏ vàng nhận ưu đãi Mua 2 giảm thêm 5%!",
          hashtags: "#Ronas #RonasVitaCell #SkincareHanQuoc #CapAmLamDiu",
          scheduledAt: "20:00 hôm nay",
          safeZoneChecked: true,
          musicCopyrightChecked: true,
          status: "studio_draft",
        },
      ],
      sparkCodes: [
        {
          id: "spk-rn-1",
          demo: true,
          kocHandle: "@linhspa.skincare",
          sparkAuthCode: "#RN-SPARK-88412",
          skuId: "rn-vitacell-10x5",
          expiresAt: "30 ngày",
          hookRate3sPct: 34.8,
          roas: 5.1,
          status: "running_ads",
        },
      ],
      keywords: [],
      discoveryPlacements: defaultDiscoveryPlacements(),
      listingReadiness: {
        ratingAbove47: true,
        coverAndFrameReady: true,
        voucherAndBundleActive: true,
        sharedPosBufferChecked: true,
      },
      promoCampaigns: [
        {
          id: "prm-rn-1",
          demo: true,
          programName: "TikTok Shop · Mega Sale Làm Đẹp Chính Hãng",
          campaignType: "Product Campaign",
          scheduleWindow: "20:00 – 23:59 Cuối tuần",
          registrationDeadline: "Trước 18:00 Thứ 5",
          skuId: "rn-vitacell-10x5",
          proposedPromoPrice: 579_000,
          stackedShopVoucherPct: 5,
          lockedStockQty: 20,
          status: "open_invite",
          note: "Tồn 46 hộp đủ khóa 20 hộp, biên lãi an toàn sau trừ Voucher Mua 2 giảm 5%.",
        },
        {
          id: "prm-rn-2",
          demo: true,
          programName: "Flash Sale Khung Giờ 12h · Ronas Stem Cell",
          campaignType: "Flash Sale",
          scheduleWindow: "12:00 – 14:00",
          registrationDeadline: "Trước 23:59 Hôm nay",
          skuId: "rn-stemcell-10x5",
          proposedPromoPrice: 515_000,
          stackedShopVoucherPct: 5,
          lockedStockQty: 15,
          status: "open_invite",
          note: "Tồn chỉ còn 16 hộp, nếu khóa 15 hộp chỉ còn 1 hộp lẻ -> Cổng tồn kho tự động chặn!",
        },
      ],
      budget: {
        dailyBudgetCapVnd: 1_500_000,
        totalShopNetGmvVnd: 9_500_000,
        core70Pct: 70,
        scale20Pct: 20,
        test10Pct: 10,
        targetCirOrTacosPct: 18,
        doubleDayBoostMode: false,
        customCampaignNote: "Ưu tiên ngân sách cho Ronas Vita Cell (tồn 46); giữ nguyên thầu Ronas Stem Cell (tồn 16).",
      },
    };
  }

  if (ctx.brandKey === "eundan" && ctx.platform === "shopee") {
    const skus: AdsSkuBreakEvenItem[] = [
      {
        id: "sp-ed-c120",
        skuCode: "SP-ED-120V",
        demo: false,
        name: "(TPBVSK) Viên Uống Korea Eundan Vitamin C 1000mg (Hộp 120 viên)",
        listPrice: 500_000,
        shopDiscountPct: 4,
        estimatedCogs: 210_000,
        platformAndAffiliateFeePct: 18,
        targetProfitMarginPct: 12,
        currentStock: 650,
        registrationCode: "27/2025/ĐKSP",
      },
      {
        id: "sp-ed-c60",
        skuCode: "SP-ED-60V",
        demo: false,
        name: "(TPBVSK) Viên Uống Korea Eundan Vitamin C 1000mg (Gói 60 viên)",
        listPrice: 250_000,
        shopDiscountPct: 4,
        estimatedCogs: 105_000,
        platformAndAffiliateFeePct: 18,
        targetProfitMarginPct: 12,
        currentStock: 453,
        registrationCode: "27/2025/ĐKSP",
      },
      {
        id: "sp-ed-cb180",
        skuCode: "SP-ED-CB120+60",
        demo: false,
        name: "COMBO 120 Viên + 60 Viên Korea Eundan Vitamin C 1000mg",
        listPrice: 730_000,
        shopDiscountPct: 4,
        estimatedCogs: 315_000,
        platformAndAffiliateFeePct: 18,
        targetProfitMarginPct: 12,
        currentStock: 220,
        registrationCode: "27/2025/ĐKSP",
      },
      {
        id: "sp-ed-cb2",
        skuCode: "SP-ED-CB2X120",
        demo: false,
        name: "COMBO 2 Hộp 120 Viên Korea Eundan Vitamin C 1000mg",
        listPrice: 965_000,
        shopDiscountPct: 4,
        estimatedCogs: 420_000,
        platformAndAffiliateFeePct: 18,
        targetProfitMarginPct: 12,
        currentStock: 300,
        registrationCode: "27/2025/ĐKSP",
      },
      {
        id: "sp-ed-cb3",
        skuCode: "SP-ED-CB3X120",
        demo: false,
        name: "COMBO 3 Hộp 120 Viên Korea Eundan Vitamin C 1000mg",
        listPrice: 1_415_000,
        shopDiscountPct: 4,
        estimatedCogs: 630_000,
        platformAndAffiliateFeePct: 18,
        targetProfitMarginPct: 12,
        currentStock: 200,
        registrationCode: "27/2025/ĐKSP",
      },
    ];
    return {
      version: 1,
      selectedBreakEvenSkuId: skus[0]!.id,
      wallet: defaultWalletState(),
      skus,
      campaigns: [
        {
          id: "camp-sp-ed-gmv",
          demo: true,
          name: "GMV Max Shopee Auto ROAS · Bộ đôi Korea Eundan 120v & Combo 2 Hộp",
          format: "gmv_max_shopee",
          status: "active",
          skuId: "sp-ed-c120",
          skuIds: ["sp-ed-c120", "sp-ed-cb2"],
          dailyBudget: 650_000,
          targetRoi: 6.5,
          spendToday: 480_000,
          adsGmvToday: 4_320_000,
          ordersToday: 7,
          hookRate3sPct: 0,
          ctrPct: 2.8,
          crPct: 4.1,
          note: "GMV Max tự động phân bổ 2 SKU chủ lực đạt ROAS 9.0x",
        },
        {
          id: "camp-sp-ed-1",
          demo: true,
          name: "Tìm kiếm Thủ công Thương hiệu · Korea Eundan Hộp 120v",
          format: "search_ads",
          status: "active",
          skuId: "sp-ed-c120",
          skuIds: ["sp-ed-c120"],
          dailyBudget: 700_000,
          targetRoi: 7.5,
          spendToday: 520_000,
          adsGmvToday: 5_500_000,
          ordersToday: 11,
          hookRate3sPct: 0,
          ctrPct: 3.4,
          crPct: 4.8,
          note: "Đón sóng tìm kiếm từ TikTok sang Shopee, ACOS 9.5% rất khỏe",
        },
        {
          id: "camp-sp-ed-2",
          demo: true,
          name: "Khám phá 3 vị trí · Gói 60 viên 250k phễu đầu",
          format: "discovery_ads",
          status: "active",
          skuId: "sp-ed-c60",
          skuIds: ["sp-ed-c60"],
          dailyBudget: 450_000,
          targetRoi: 6.0,
          spendToday: 340_000,
          adsGmvToday: 2_750_000,
          ordersToday: 11,
          hookRate3sPct: 0,
          ctrPct: 2.1,
          crPct: 3.2,
          note: "Vị trí Sản phẩm tương tự ra đơn tốt nhất",
        },
      ],
      videoQueue: [],
      sparkCodes: [],
      keywords: [
        {
          id: "kw-sp-1",
          demo: true,
          keyword: "vitamin c eundan chính hãng",
          matchType: "exact",
          isBrandKeyword: true,
          clicks: 84,
          spend: 168_000,
          orders: 9,
          gmv: 4_500_000,
        },
        {
          id: "kw-sp-2",
          demo: true,
          keyword: "korea eundan vitamin c 1000mg 120 viên",
          matchType: "broad",
          isBrandKeyword: false,
          clicks: 52,
          spend: 119_000,
          orders: 4,
          gmv: 2_000_000,
        },
        {
          id: "kw-sp-3",
          demo: true,
          keyword: "viên sủi trắng da giá rẻ",
          matchType: "broad",
          isBrandKeyword: false,
          clicks: 34,
          spend: 98_000,
          orders: 0,
          gmv: 0,
        },
      ],
      discoveryPlacements: defaultDiscoveryPlacements(),
      listingReadiness: {
        ratingAbove47: true,
        coverAndFrameReady: true,
        voucherAndBundleActive: true,
        sharedPosBufferChecked: true,
      },
      promoCampaigns: [
        {
          id: "prm-sp-1",
          demo: true,
          programName: "Shopee Mall / Ngày Đôi · Flash Sale Sức Khỏe",
          campaignType: "Flash Sale Sàn",
          scheduleWindow: "00:00 – 02:00 Ngày Đôi",
          registrationDeadline: "Trước 17:00 Thứ 6",
          skuId: "sp-ed-c120",
          proposedPromoPrice: 449_000,
          stackedShopVoucherPct: 5,
          lockedStockQty: 80,
          status: "open_invite",
          note: "Đủ biên lãi ròng & chừa dư tồn đệm POS chung 2 sàn.",
        },
        {
          id: "prm-sp-2",
          demo: true,
          programName: "Deal Sốc Khung Giờ Săn Voucher Chồng 18%",
          campaignType: "Campaign Voucher Chồng",
          scheduleWindow: "12:00 – 13:00",
          registrationDeadline: "Trước 23:59 Hôm nay",
          skuId: "sp-ed-c60",
          proposedPromoPrice: 149_000,
          stackedShopVoucherPct: 18,
          lockedStockQty: 50,
          status: "open_invite",
          note: "Ví dụ bẫy cộng dồn Voucher Shop 18% làm thủng giá sàn hòa vốn -> Hệ thống chặn đỏ!",
        },
      ],
      budget: {
        dailyBudgetCapVnd: 1_800_000,
        totalShopNetGmvVnd: 14_500_000,
        core70Pct: 70,
        scale20Pct: 20,
        test10Pct: 10,
        targetCirOrTacosPct: 11,
        doubleDayBoostMode: false,
        customCampaignNote: "Giữ TACOS toàn shop <= 10%–12%; khóa Top 1 từ khóa thương hiệu Korea Eundan.",
      },
    };
  }

  if (ctx.brandKey === "eundan") {
    const skus: AdsSkuBreakEvenItem[] = [
      {
        id: "tt-ed-c120",
        skuCode: "TT-ED-120V",
        demo: false,
        name: "(TPBVSK) Viên Uống Korea Eundan Vitamin C 1000mg (Hộp 120 viên)",
        listPrice: 450_000,
        shopDiscountPct: 4,
        estimatedCogs: 210_000,
        platformAndAffiliateFeePct: 21,
        targetProfitMarginPct: 10,
        currentStock: 306,
        registrationCode: "27/2025/ĐKSP",
      },
      {
        id: "tt-ed-c60",
        skuCode: "TT-ED-60V",
        demo: false,
        name: "(TPBVSK) Viên Uống Korea Eundan Vitamin C 1000mg (Gói 60 viên)",
        listPrice: 248_000,
        shopDiscountPct: 4,
        estimatedCogs: 105_000,
        platformAndAffiliateFeePct: 21,
        targetProfitMarginPct: 10,
        currentStock: 251,
        registrationCode: "27/2025/ĐKSP",
      },
      {
        id: "tt-ed-cb2",
        skuCode: "TT-ED-CB2X120",
        demo: false,
        name: "COMBO 2 Hộp 120 Viên Korea Eundan Vitamin C 1000mg",
        listPrice: 900_000,
        shopDiscountPct: 4,
        estimatedCogs: 420_000,
        platformAndAffiliateFeePct: 21,
        targetProfitMarginPct: 10,
        currentStock: 150,
        registrationCode: "27/2025/ĐKSP",
      },
      {
        id: "tt-ed-cb3",
        skuCode: "TT-ED-CB3X120",
        demo: false,
        name: "COMBO 3 Hộp 120 Viên Korea Eundan Vitamin C 1000mg",
        listPrice: 1_261_000,
        shopDiscountPct: 4,
        estimatedCogs: 630_000,
        platformAndAffiliateFeePct: 21,
        targetProfitMarginPct: 10,
        currentStock: 100,
        registrationCode: "27/2025/ĐKSP",
      },
    ];
    return {
      version: 1,
      selectedBreakEvenSkuId: skus[0]!.id,
      wallet: defaultWalletState(),
      skus,
      campaigns: [
        {
          id: "camp-tt-ed-1",
          demo: true,
          name: "GMV Max · Korea Eundan Hộp 120v & Combo 2 Hộp (Tồn sâu)",
          format: "gmv_max",
          status: "active",
          skuId: "tt-ed-c120",
          skuIds: ["tt-ed-c120", "tt-ed-cb2"],
          dailyBudget: 900_000,
          targetRoi: 5.0,
          spendToday: 680_000,
          adsGmvToday: 4_950_000,
          ordersToday: 11,
          hookRate3sPct: 32.5,
          ctrPct: 1.92,
          crPct: 2.8,
          note: "Tồn kho dồi dào (306 hộp TikTok / 956 POS), ROAS đạt chuẩn mở trần +20%",
        },
        {
          id: "camp-tt-ed-2",
          demo: true,
          name: "VSA Thủ công Test Hook Văn Phòng · Gói 60 viên 248k",
          format: "vsa",
          status: "active",
          skuId: "tt-ed-c60",
          skuIds: ["tt-ed-c60"],
          dailyBudget: 400_000,
          targetRoi: 3.8,
          spendToday: 310_000,
          adsGmvToday: 744_000,
          ordersToday: 3,
          hookRate3sPct: 21.4,
          ctrPct: 1.1,
          crPct: 1.9,
          note: "Hook 3s < 25% và ROAS dưới hòa vốn sau mốc 3× CPA -> Tạm dừng thay 3s đầu",
        },
      ],
      videoQueue: [
        {
          id: "vid-tt-ed-1",
          demo: true,
          title: "Thói quen 1 viên Vitamin C Eundan 1000mg sau bữa sáng dân văn phòng",
          videoSourcePath: "videos/eundan-morning-routine-9x16.mp4",
          sourceBot: "@Sản Xuất Video AI",
          skuId: "tt-ed-c120",
          caption:
            "Bổ sung 1 viên Korea Eundan Vitamin C 1000mg cùng cốc đầy nước lọc ngay sau bữa sáng (nguyên liệu DSM Anh Quốc, Số ĐKSP 27/2025/ĐKSP), hỗ trợ chống oxy hóa mỗi ngày.\nThực phẩm này không phải là thuốc và không có tác dụng thay thế thuốc chữa bệnh.",
          hashtags: "#KoreaEundan #VitaminCEundan #SongKhoeVanPhong",
          scheduledAt: "11:30 hôm nay",
          safeZoneChecked: true,
          musicCopyrightChecked: true,
          status: "studio_draft",
        },
      ],
      sparkCodes: [
        {
          id: "spk-tt-ed-1",
          demo: true,
          kocHandle: "@minhhealthy.daily",
          sparkAuthCode: "#ED-SPARK-51904",
          skuId: "tt-ed-c120",
          expiresAt: "45 ngày",
          hookRate3sPct: 35.2,
          roas: 6.4,
          status: "running_ads",
        },
      ],
      keywords: [],
      discoveryPlacements: defaultDiscoveryPlacements(),
      listingReadiness: {
        ratingAbove47: true,
        coverAndFrameReady: true,
        voucherAndBundleActive: true,
        sharedPosBufferChecked: true,
      },
      promoCampaigns: [
        {
          id: "prm-tt-ed-1",
          demo: true,
          programName: "TikTok Shop · Chiến Dịch Sức Khỏe Chính Hãng",
          campaignType: "Mega Campaign",
          scheduleWindow: "Cả ngày · Cuối tuần",
          registrationDeadline: "Trước 18:00 Thứ 6",
          skuId: "tt-ed-c120",
          proposedPromoPrice: 419_000,
          stackedShopVoucherPct: 4,
          lockedStockQty: 60,
          status: "open_invite",
          note: "Biên lãi an toàn, chừa rộng rãi > 3 hộp tồn đệm chung POS với Shopee.",
        },
      ],
      budget: {
        dailyBudgetCapVnd: 1_800_000,
        totalShopNetGmvVnd: 14_000_000,
        core70Pct: 70,
        scale20Pct: 20,
        test10Pct: 10,
        targetCirOrTacosPct: 15,
        doubleDayBoostMode: false,
        customCampaignNote: "Mọi video gắn giỏ bắt buộc hiện rõ dòng khuyến cáo TPBVSK 27/2025/ĐKSP.",
      },
    };
  }

  const skus: AdsSkuBreakEvenItem[] = [
    {
      id: "kn-tsw-peel50",
      skuCode: "KN-TSW-PEEL50",
      demo: false,
      name: "Mặt Nạ Peel Gel Tosowoong Real Collagen Fit 50ml",
      listPrice: 427_000,
      shopDiscountPct: 5,
      estimatedCogs: 155_000,
      platformAndAffiliateFeePct: 22,
      targetProfitMarginPct: 12,
      currentStock: 98,
      registrationCode: "212799/23/CBMP-QLD",
    },
    {
      id: "kn-tsw-arb50",
      skuCode: "KN-TSW-ARB50",
      demo: false,
      name: "Kem Dưỡng Trắng Da Tosowoong Arbutin 5% Whitening Cream 50ml",
      listPrice: 455_000,
      shopDiscountPct: 5,
      estimatedCogs: 165_000,
      platformAndAffiliateFeePct: 22,
      targetProfitMarginPct: 12,
      currentStock: 96,
      registrationCode: "212800/23/CBMP-QLD",
    },
    {
      id: "kn-est-vitc561",
      skuCode: "KN-EST-VITC100",
      demo: false,
      name: "Tinh Chất Dưỡng Sáng Da Esthepro Vitamin C Serum 561 100ml",
      listPrice: 270_000,
      shopDiscountPct: 5,
      estimatedCogs: 98_000,
      platformAndAffiliateFeePct: 22,
      targetProfitMarginPct: 10,
      currentStock: 42,
      registrationCode: "214813/23/CBMP-QLD",
    },
    {
      id: "kn-drj-sun50",
      skuCode: "KN-DRJ-SUN50",
      demo: false,
      name: "Tinh Chất Chống Nắng Phổ Rộng Dr.Jangstem Sun Ampoule 50ml",
      listPrice: 485_000,
      shopDiscountPct: 5,
      estimatedCogs: 175_000,
      platformAndAffiliateFeePct: 22,
      targetProfitMarginPct: 12,
      currentStock: 24,
      registrationCode: "240117/24/CBMP-QLD",
    },
    {
      id: "kn-mrk-serum50",
      skuCode: "KN-MRK-VITC50",
      demo: false,
      name: "Tinh Chất Dưỡng Ẩm Trắng Da Merikit Vita C Return Serum 50ml",
      listPrice: 499_000,
      shopDiscountPct: 5,
      estimatedCogs: 182_000,
      platformAndAffiliateFeePct: 22,
      targetProfitMarginPct: 12,
      currentStock: 17,
      registrationCode: "276412/25/CBMP-QLD",
    },
    {
      id: "kn-mrk-mask300",
      skuCode: "KN-MRK-MASK300",
      demo: false,
      name: "Mặt Nạ Trắng Da Cấp Ẩm Merikit Clarity Mask 300ml",
      listPrice: 549_000,
      shopDiscountPct: 5,
      estimatedCogs: 198_000,
      platformAndAffiliateFeePct: 22,
      targetProfitMarginPct: 12,
      currentStock: 20,
      registrationCode: "276409/25/CBMP-QLD",
    },
    {
      id: "kn-mrk-cream100",
      skuCode: "KN-MRK-CREAM100",
      demo: false,
      name: "Kem Dưỡng Ẩm Chống Lão Hóa Merikit VitaC Return Cream 100ml",
      listPrice: 405_000,
      shopDiscountPct: 5,
      estimatedCogs: 148_000,
      platformAndAffiliateFeePct: 22,
      targetProfitMarginPct: 12,
      currentStock: 16,
      registrationCode: "276413/25/CBMP-QLD",
    },
  ];

  return {
    version: 1,
    selectedBreakEvenSkuId: skus[0]!.id,
    wallet: defaultWalletState(),
    skus,
    campaigns: [
      {
        id: "camp-kn-1",
        demo: true,
        name: "GMV Max · Bộ Đôi Tosowoong Peel Gel & Kem Arbutin 5% (Tồn sâu)",
        format: "gmv_max",
        status: "active",
        skuId: "kn-tsw-peel50",
        skuIds: ["kn-tsw-peel50", "kn-tsw-arb50"],
        dailyBudget: 900_000,
        targetRoi: 4.2,
        spendToday: 680_000,
        adsGmvToday: 3_843_000,
        ordersToday: 9,
        hookRate3sPct: 36.8,
        ctrPct: 2.15,
        crPct: 2.9,
        note: "Hiệu ứng lột màng collagen giữ chân 3s rất tốt, tồn 98 & 96 sẵn sàng Scale +20%",
      },
      {
        id: "camp-kn-2",
        demo: true,
        name: "Spark Ads KOC · Kem Dưỡng Tosowoong Arbutin 5% (Tồn 96)",
        format: "spark_ads",
        status: "active",
        skuId: "kn-tsw-arb50",
        skuIds: ["kn-tsw-arb50"],
        dailyBudget: 600_000,
        targetRoi: 3.8,
        spendToday: 210_000,
        adsGmvToday: 910_000,
        ordersToday: 2,
        hookRate3sPct: 30.5,
        ctrPct: 1.7,
        crPct: 2.2,
        note: "Mới chi dưới ngưỡng 3× CPA -> Giữ máy học ổn định, cấm tắt non",
      },
      {
        id: "camp-kn-3",
        demo: true,
        name: "VSA Thủ công · Merikit Vita C Return Serum 50ml (Tồn 17 sát ngưỡng)",
        format: "vsa",
        status: "active",
        skuId: "kn-mrk-serum50",
        skuIds: ["kn-mrk-serum50"],
        dailyBudget: 500_000,
        targetRoi: 4.0,
        spendToday: 430_000,
        adsGmvToday: 2_370_000,
        ordersToday: 5,
        hookRate3sPct: 31.0,
        ctrPct: 1.8,
        crPct: 2.4,
        note: "ROAS khỏe nhưng tồn KN-04 chỉ còn 17 chai -> Khóa Scale chờ @Kho Vận",
      },
    ],
    videoQueue: [
      {
        id: "vid-kn-1",
        demo: true,
        title: "Cận cảnh bóc màng Collagen trong suốt Tosowoong Real Collagen Fit 50ml",
        videoSourcePath: "videos/tosowoong-collagen-peel-hook1.mp4",
        sourceBot: "@Sản Xuất Video AI",
        skuId: "kn-tsw-peel50",
        caption:
          "Lớp gel collagen chuyển sang màng trong suốt ôm khít da, bóc nhẹ thấy nền da căng mướt mịn màng cùng Tosowoong Real Collagen Fit 50ml (Kolmar Korea). Bấm giỏ vàng nhận ưu đãi Mua 2 giảm 5%!",
        hashtags: "#KangnamCosmetics #Tosowoong #MatNaCollagen #SkincareHanQuoc",
        scheduledAt: "19:45 hôm nay",
        safeZoneChecked: true,
        musicCopyrightChecked: true,
        status: "studio_draft",
      },
    ],
    sparkCodes: [
      {
        id: "spk-kn-1",
        demo: true,
        kocHandle: "@vyreview.beauty",
        sparkAuthCode: "#KN-SPARK-77219",
        skuId: "kn-tsw-peel50",
        expiresAt: "30 ngày",
        hookRate3sPct: 37.4,
        roas: 5.6,
        status: "running_ads",
      },
    ],
    keywords: [],
    discoveryPlacements: defaultDiscoveryPlacements(),
    listingReadiness: {
      ratingAbove47: true,
      coverAndFrameReady: true,
      voucherAndBundleActive: true,
      sharedPosBufferChecked: true,
    },
    promoCampaigns: [
      {
        id: "prm-kn-1",
        demo: true,
        programName: "TikTok Shop · Chiến Dịch Lương Về Sale Lớn Làm Đẹp",
        campaignType: "Mega Campaign",
        scheduleWindow: "20:00 – 23:59 Cuối tháng",
        registrationDeadline: "Trước 18:00 Thứ 5",
        skuId: "kn-tsw-peel50",
        proposedPromoPrice: 389_000,
        stackedShopVoucherPct: 5,
        lockedStockQty: 40,
        status: "open_invite",
        note: "Tồn 98 tuýp đủ khóa 40 tuýp, biên lãi sau trừ Voucher Mua 2 giảm 5% đạt chuẩn.",
      },
    ],
    budget: {
      dailyBudgetCapVnd: 2_000_000,
      totalShopNetGmvVnd: 15_000_000,
      core70Pct: 70,
      scale20Pct: 20,
      test10Pct: 10,
      targetCirOrTacosPct: 18,
      doubleDayBoostMode: false,
      customCampaignNote: "Tập trung đẩy 2 mã tồn sâu Tosowoong Peel Gel (98) & Tosowoong Arbutin 5% (96); khóa Scale dòng Merikit tồn 16–17.",
    },
  };
}

export function clearDemoAdsItems(state: AdsStudioState): AdsStudioState {
  return {
    ...state,
    skus: state.skus.filter((s) => !s.demo),
    campaigns: state.campaigns.filter((c) => !c.demo),
    videoQueue: state.videoQueue.filter((v) => !v.demo),
    sparkCodes: state.sparkCodes.filter((s) => !s.demo),
    keywords: state.keywords.filter((k) => !k.demo),
    promoCampaigns: state.promoCampaigns.filter((p) => !p.demo),
  };
}

function fmtVnd(value: number): string {
  return `${Math.round(value).toLocaleString("vi-VN")} ₫`;
}

export function summarizeAdsPortfolio(
  state: AdsStudioState,
  ctx: AdsBotContext,
): {
  totalSpendToday: number;
  totalAdsGmvToday: number;
  totalDailyBudgetActive: number;
  portfolioRoas: number | null;
  portfolioCirPct: number | null;
  shopTacosPct: number | null;
  budgetUsedPct: number | null;
  gmvMaxCount: number;
  manualCount: number;
  killCount: number;
  scaleCount: number;
  learningCount: number;
  stockOrFatigueCount: number;
  promoEligibleCount: number;
  promoBlockedCount: number;
  walletEval: EvaluatedAdsWallet;
} {
  const skuById = new Map(state.skus.map((sku) => [sku.id, sku]));
  const skuMathMap = new Map(
    state.skus.map((sku) => [sku.id, computeSkuBreakEven(sku, ctx.lowStockLockThreshold)]),
  );
  const fallbackSku = state.skus[0];
  const fallbackMath =
    fallbackSku
      ? computeSkuBreakEven(fallbackSku, ctx.lowStockLockThreshold)
      : {
          netSellingPrice: 400_000,
          platformFeeAmount: 80_000,
          grossProfitBeforeAds: 160_000,
          grossMarginBeforeAdsPct: 40,
          maxBreakEvenCirPct: 40,
          breakEvenRoas: 2.5,
          targetCirPct: 28,
          targetScaleRoas: 3.57,
          maxBreakEvenCpa: 160_000,
          targetCpa: 112_000,
          minLearningSpend3xCpa: 336_000,
          stockLockedForScale: false,
        };

  let totalSpendToday = 0;
  let totalAdsGmvToday = 0;
  let totalDailyBudgetActive = 0;
  let gmvMaxCount = 0;
  let manualCount = 0;
  let killCount = 0;
  let scaleCount = 0;
  let learningCount = 0;
  let stockOrFatigueCount = 0;

  for (const camp of state.campaigns) {
    if (isGmvMaxFormat(camp.format)) gmvMaxCount++;
    else manualCount++;

    if ((camp.status ?? "active") === "active") {
      totalDailyBudgetActive += Math.max(0, camp.dailyBudget);
    }

    totalSpendToday += Math.max(0, camp.spendToday);
    totalAdsGmvToday += Math.max(0, camp.adsGmvToday);

    const ids = campaignSkuIds(camp);
    const maths = ids
      .map((id) => skuMathMap.get(id))
      .filter((m): m is SkuBreakEvenResult => Boolean(m));
    const skuMath = combineMultiSkuMath(maths) ?? fallbackMath;

    const ev = evaluateAdsCampaign(camp, skuMath, ctx);
    if (ev.decision === "kill") killCount++;
    else if (ev.decision === "scale") scaleCount++;
    else if (ev.decision === "learning") learningCount++;
    if (
      ev.decision === "stock_locked" ||
      ev.funnelSymptom === "creative_fatigue" ||
      ev.funnelSymptom === "weak_hook" ||
      ev.targetRoiWarning === "below_break_even"
    ) {
      stockOrFatigueCount++;
    }
  }

  if (ctx.platform === "shopee") {
    const burnerKwCount = state.keywords.filter(
      (kw) => classifyShopeeKeyword(kw, fallbackMath.targetCpa).tier === "money_burner",
    ).length;
    stockOrFatigueCount += burnerKwCount;
  }

  let promoEligibleCount = 0;
  let promoBlockedCount = 0;
  for (const promo of state.promoCampaigns) {
    const sku = skuById.get(promo.skuId) ?? fallbackSku;
    if (!sku) continue;
    const ev = evaluatePlatformPromoItem(promo, sku, ctx);
    if (ev.verdict === "eligible") promoEligibleCount++;
    else promoBlockedCount++;
  }

  const dailyBurnRef =
    totalSpendToday > 0
      ? totalSpendToday
      : totalDailyBudgetActive > 0
        ? totalDailyBudgetActive
        : state.budget.dailyBudgetCapVnd;
  const walletEval = evaluateAdsWallet(state.wallet, dailyBurnRef);

  const portfolioRoas =
    totalSpendToday > 0 ? Number((totalAdsGmvToday / totalSpendToday).toFixed(2)) : null;
  const portfolioCirPct =
    totalAdsGmvToday > 0
      ? Number(((totalSpendToday / totalAdsGmvToday) * 100).toFixed(1))
      : null;
  const shopTacosPct =
    state.budget.totalShopNetGmvVnd > 0
      ? Number(((totalSpendToday / state.budget.totalShopNetGmvVnd) * 100).toFixed(1))
      : null;
  const budgetUsedPct =
    state.budget.dailyBudgetCapVnd > 0
      ? Number(((totalSpendToday / state.budget.dailyBudgetCapVnd) * 100).toFixed(1))
      : null;

  return {
    totalSpendToday,
    totalAdsGmvToday,
    totalDailyBudgetActive,
    portfolioRoas,
    portfolioCirPct,
    shopTacosPct,
    budgetUsedPct,
    gmvMaxCount,
    manualCount,
    killCount,
    scaleCount,
    learningCount,
    stockOrFatigueCount,
    promoEligibleCount,
    promoBlockedCount,
    walletEval,
  };
}

export function normalizeAdsStudioState(
  raw: unknown,
  botMeta: { name?: string; title?: string; soul?: string },
): AdsStudioState | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Partial<AdsStudioState>;
  const fallback = createDefaultAdsStudioState(botMeta);
  const fallbackSkuById = new Map(fallback.skus.map((s) => [s.id, s]));

  const skus = Array.isArray(obj.skus) && obj.skus.length > 0
    ? obj.skus
        .filter((s): s is AdsSkuBreakEvenItem => Boolean(s && typeof s.id === "string" && typeof s.name === "string"))
        .map((s) => {
          const fbSku = fallbackSkuById.get(s.id);
          const rawCode = typeof s.skuCode === "string" ? s.skuCode.trim() : "";
          return {
            id: s.id,
            skuCode: rawCode || fbSku?.skuCode || s.id.toUpperCase(),
            demo: Boolean(s.demo),
            name: s.name,
            listPrice: Number.isFinite(Number(s.listPrice)) ? Math.max(0, Number(s.listPrice)) : 0,
            shopDiscountPct: Number.isFinite(Number(s.shopDiscountPct)) ? Math.max(0, Number(s.shopDiscountPct)) : 0,
            estimatedCogs: Number.isFinite(Number(s.estimatedCogs)) ? Math.max(0, Number(s.estimatedCogs)) : 0,
            platformAndAffiliateFeePct: Number.isFinite(Number(s.platformAndAffiliateFeePct))
              ? Math.max(0, Number(s.platformAndAffiliateFeePct))
              : 20,
            targetProfitMarginPct: Number.isFinite(Number(s.targetProfitMarginPct))
              ? Math.max(0, Number(s.targetProfitMarginPct))
              : 10,
            currentStock: Number.isFinite(Number(s.currentStock)) ? Math.max(0, Number(s.currentStock)) : 0,
            registrationCode: typeof s.registrationCode === "string" ? s.registrationCode : "",
          };
        })
    : fallback.skus;

  const finalSkus = skus.length > 0 ? skus : fallback.skus;
  const validSkuIds = new Set(finalSkus.map((s) => s.id));
  const selectedBreakEvenSkuId =
    typeof obj.selectedBreakEvenSkuId === "string" &&
    validSkuIds.has(obj.selectedBreakEvenSkuId)
      ? obj.selectedBreakEvenSkuId
      : finalSkus[0]!.id;

  const rawWallet = obj.wallet;
  const wallet: AdsWalletState =
    rawWallet && typeof rawWallet === "object"
      ? {
          balanceVnd:
            rawWallet.balanceVnd === null || rawWallet.balanceVnd === undefined
              ? null
              : Number.isFinite(Number(rawWallet.balanceVnd))
                ? Math.max(0, Number(rawWallet.balanceVnd))
                : null,
          lowBalanceAlertVnd: Number.isFinite(Number(rawWallet.lowBalanceAlertVnd))
            ? Math.max(50_000, Number(rawWallet.lowBalanceAlertVnd))
            : fallback.wallet.lowBalanceAlertVnd,
          updatedAt: typeof rawWallet.updatedAt === "string" ? rawWallet.updatedAt : "",
        }
      : fallback.wallet;

  const campaigns = Array.isArray(obj.campaigns)
    ? obj.campaigns
        .filter((c): c is AdsCampaignItem => Boolean(c && typeof c.id === "string" && typeof c.name === "string"))
        .map((c) => {
          const primarySkuId =
            typeof c.skuId === "string" && validSkuIds.has(c.skuId) ? c.skuId : finalSkus[0]!.id;
          const extraIds = Array.isArray(c.skuIds)
            ? c.skuIds.filter((id): id is string => typeof id === "string" && validSkuIds.has(id))
            : [];
          const mergedSkuIds = [...new Set([primarySkuId, ...extraIds])];
          const status: AdsCampaignStatus =
            c.status === "paused" || c.status === "depleted" ? c.status : "active";
          const parsedRoi =
            c.targetRoi === null || c.targetRoi === undefined
              ? null
              : Number(c.targetRoi);
          return {
            id: c.id,
            demo: Boolean(c.demo),
            name: c.name,
            format: c.format ?? (fallback.campaigns[0]?.format ?? "gmv_max"),
            status,
            skuId: primarySkuId,
            skuIds: mergedSkuIds,
            dailyBudget: Math.max(0, Number(c.dailyBudget) || 0),
            targetRoi: parsedRoi !== null && Number.isFinite(parsedRoi) && parsedRoi > 0 ? parsedRoi : null,
            spendToday: Math.max(0, Number(c.spendToday) || 0),
            adsGmvToday: Math.max(0, Number(c.adsGmvToday) || 0),
            ordersToday: Math.max(0, Number(c.ordersToday) || 0),
            hookRate3sPct: Math.max(0, Number(c.hookRate3sPct) || 0),
            ctrPct: Math.max(0, Number(c.ctrPct) || 0),
            crPct: Math.max(0, Number(c.crPct) || 0),
            creativeFatigued: Boolean(c.creativeFatigued),
            note: typeof c.note === "string" ? c.note : "",
          };
        })
    : fallback.campaigns;

  const videoQueue = Array.isArray(obj.videoQueue)
    ? obj.videoQueue
        .filter((v): v is AdsVideoPostItem => Boolean(v && typeof v.id === "string" && typeof v.title === "string"))
        .map((v) => ({
          id: v.id,
          demo: Boolean(v.demo),
          title: v.title,
          videoSourcePath: typeof v.videoSourcePath === "string" ? v.videoSourcePath : "",
          sourceBot: typeof v.sourceBot === "string" ? v.sourceBot : "@Sản Xuất Video AI",
          skuId: typeof v.skuId === "string" && validSkuIds.has(v.skuId) ? v.skuId : finalSkus[0]!.id,
          caption: typeof v.caption === "string" ? v.caption : "",
          hashtags: typeof v.hashtags === "string" ? v.hashtags : "",
          scheduledAt: typeof v.scheduledAt === "string" ? v.scheduledAt : "",
          safeZoneChecked: Boolean(v.safeZoneChecked),
          musicCopyrightChecked: Boolean(v.musicCopyrightChecked),
          status: v.status ?? "pending_review",
        }))
    : fallback.videoQueue;

  const sparkCodes = Array.isArray(obj.sparkCodes)
    ? obj.sparkCodes
        .filter((s): s is AdsSparkCodeItem => Boolean(s && typeof s.id === "string" && typeof s.sparkAuthCode === "string"))
        .map((s) => ({
          id: s.id,
          demo: Boolean(s.demo),
          kocHandle: typeof s.kocHandle === "string" ? s.kocHandle : "",
          sparkAuthCode: s.sparkAuthCode,
          skuId: typeof s.skuId === "string" && validSkuIds.has(s.skuId) ? s.skuId : finalSkus[0]!.id,
          expiresAt: typeof s.expiresAt === "string" ? s.expiresAt : "30 ngày",
          hookRate3sPct: Math.max(0, Number(s.hookRate3sPct) || 0),
          roas: Math.max(0, Number(s.roas) || 0),
          status: s.status ?? "ready",
        }))
    : fallback.sparkCodes;

  const keywords = Array.isArray(obj.keywords)
    ? obj.keywords
        .filter((k): k is ShopeeKeywordItem => Boolean(k && typeof k.id === "string" && typeof k.keyword === "string"))
        .map((k) => ({
          id: k.id,
          demo: Boolean(k.demo),
          keyword: k.keyword,
          matchType: k.matchType === "exact" ? ("exact" as const) : ("broad" as const),
          isBrandKeyword: Boolean(k.isBrandKeyword),
          clicks: Math.max(0, Number(k.clicks) || 0),
          spend: Math.max(0, Number(k.spend) || 0),
          orders: Math.max(0, Number(k.orders) || 0),
          gmv: Math.max(0, Number(k.gmv) || 0),
        }))
    : fallback.keywords;

  const discoveryPlacements =
    Array.isArray(obj.discoveryPlacements) && obj.discoveryPlacements.length === 3
      ? obj.discoveryPlacements.map((p, idx) => ({
          id: fallback.discoveryPlacements[idx]!.id,
          label: fallback.discoveryPlacements[idx]!.label,
          bidAdjustPct: Math.max(0, Number(p?.bidAdjustPct) || 0),
          spend: Math.max(0, Number(p?.spend) || 0),
          gmv: Math.max(0, Number(p?.gmv) || 0),
          enabled: p?.enabled !== false,
        }))
      : fallback.discoveryPlacements;

  const rawReady = obj.listingReadiness;
  const listingReadiness: ShopeeListingReadiness = rawReady && typeof rawReady === "object"
    ? {
        ratingAbove47: rawReady.ratingAbove47 !== false,
        coverAndFrameReady: rawReady.coverAndFrameReady !== false,
        voucherAndBundleActive: rawReady.voucherAndBundleActive !== false,
        sharedPosBufferChecked: rawReady.sharedPosBufferChecked !== false,
      }
    : fallback.listingReadiness;

  const promoCampaigns = Array.isArray(obj.promoCampaigns)
    ? obj.promoCampaigns
        .filter((p): p is PlatformPromoCampaignItem => Boolean(p && typeof p.id === "string" && typeof p.programName === "string"))
        .map((p) => {
          const validStatus: PlatformPromoStatus =
            p.status === "draft_saved" || p.status === "registered" || p.status === "skipped"
              ? p.status
              : "open_invite";
          return {
            id: p.id,
            demo: Boolean(p.demo),
            programName: p.programName,
            campaignType: typeof p.campaignType === "string" ? p.campaignType : "Campaign Sàn",
            scheduleWindow: typeof p.scheduleWindow === "string" ? p.scheduleWindow : "",
            registrationDeadline: typeof p.registrationDeadline === "string" ? p.registrationDeadline : "",
            skuId: typeof p.skuId === "string" && validSkuIds.has(p.skuId) ? p.skuId : finalSkus[0]!.id,
            proposedPromoPrice: Math.max(0, Number(p.proposedPromoPrice) || 0),
            stackedShopVoucherPct: Math.max(0, Number(p.stackedShopVoucherPct) || 0),
            lockedStockQty: Math.max(0, Math.round(Number(p.lockedStockQty) || 0)),
            status: validStatus,
            note: typeof p.note === "string" ? p.note : "",
          };
        })
    : Array.isArray(obj.campaigns) && obj.campaigns.length === 0
      ? []
      : fallback.promoCampaigns;

  const rawBudget = obj.budget;
  const budget: AdsBudgetConfig = rawBudget && typeof rawBudget === "object"
    ? {
        dailyBudgetCapVnd: Number.isFinite(Number(rawBudget.dailyBudgetCapVnd))
          ? Math.max(0, Number(rawBudget.dailyBudgetCapVnd))
          : fallback.budget.dailyBudgetCapVnd,
        totalShopNetGmvVnd: Number.isFinite(Number(rawBudget.totalShopNetGmvVnd))
          ? Math.max(0, Number(rawBudget.totalShopNetGmvVnd))
          : fallback.budget.totalShopNetGmvVnd,
        core70Pct: Number.isFinite(Number(rawBudget.core70Pct))
          ? Math.max(0, Number(rawBudget.core70Pct))
          : 70,
        scale20Pct: Number.isFinite(Number(rawBudget.scale20Pct))
          ? Math.max(0, Number(rawBudget.scale20Pct))
          : 20,
        test10Pct: Number.isFinite(Number(rawBudget.test10Pct))
          ? Math.max(0, Number(rawBudget.test10Pct))
          : 10,
        targetCirOrTacosPct: Number.isFinite(Number(rawBudget.targetCirOrTacosPct))
          ? Math.max(1, Number(rawBudget.targetCirOrTacosPct))
          : fallback.budget.targetCirOrTacosPct,
        doubleDayBoostMode: Boolean(rawBudget.doubleDayBoostMode),
        customCampaignNote:
          typeof rawBudget.customCampaignNote === "string"
            ? rawBudget.customCampaignNote
            : fallback.budget.customCampaignNote,
      }
    : fallback.budget;

  return {
    version: 1,
    selectedBreakEvenSkuId,
    wallet,
    skus: finalSkus,
    campaigns,
    videoQueue,
    sparkCodes,
    keywords,
    discoveryPlacements,
    listingReadiness,
    promoCampaigns,
    budget,
  };
}

export function serializeAdsMemoryDoc(
  botName: string,
  state: AdsStudioState,
  botMeta: { name?: string; title?: string; soul?: string } = { name: botName },
): string {
  const ctx = detectAdsBotContext(botMeta);
  const summary = summarizeAdsPortfolio(state, ctx);
  const roasText = summary.portfolioRoas !== null ? `${summary.portfolioRoas}x` : "Chưa chi";
  const walletText =
    state.wallet.balanceVnd !== null
      ? `${fmtVnd(state.wallet.balanceVnd)} (${summary.walletEval.label}${summary.walletEval.estimatedDaysLeft !== null ? ` · ~${summary.walletEval.estimatedDaysLeft} ngày` : ""})`
      : "Chưa quét từ sàn";
  const effText =
    ctx.platform === "shopee"
      ? `TACOS toàn shop: ${summary.shopTacosPct !== null ? `${summary.shopTacosPct}%` : "Chưa có GMV"} (Mục tiêu <= ${state.budget.targetCirOrTacosPct}%)`
      : `CIR Ads: ${summary.portfolioCirPct !== null ? `${summary.portfolioCirPct}%` : "Chưa có GMV"} (Mục tiêu <= ${state.budget.targetCirOrTacosPct}%)`;

  const tab2Summary =
    ctx.platform === "shopee"
      ? `- Từ khóa Shopee (${state.keywords.length} từ): Bảo vệ thương hiệu ${state.keywords.filter((k) => k.isBrandKeyword).length} · Khám phá 3 vị trí đang bật ${state.discoveryPlacements.filter((p) => p.enabled).length}/3`
      : `- Hàng đợi TikTok Studio (${state.videoQueue.length} video) · Kho mã Spark Ads KOC (${state.sparkCodes.length} mã)`;

  return [
    "---",
    `title: Dữ liệu Bảng Quản Lý Quảng Cáo — ${botName}`,
    "aliases: [ads studio, quản lý quảng cáo, số dư ví quảng cáo, gmv max, camp thủ công, target roi, khuyến mãi sàn, roas hòa vốn, spark ads, tiktok studio, từ khóa shopee, tacos]",
    "---",
    "",
    `- Số dư Ví Quảng cáo: ${walletText}`,
    `- Ngân sách trần ngày: ${fmtVnd(state.budget.dailyBudgetCapVnd)} (Tỷ lệ ${state.budget.core70Pct}/${state.budget.scale20Pct}/${state.budget.test10Pct}) · Chi tiêu hôm nay: ${fmtVnd(summary.totalSpendToday)} · GMV Ads: ${fmtVnd(summary.totalAdsGmvToday)} · ROAS thực: ${roasText} · ${effText}`,
    `- Kiểm toán chiến dịch (${state.campaigns.length} camp: GMV Max ${summary.gmvMaxCount} · Thủ công ${summary.manualCount}): Đề xuất Cắt lỗ ${summary.killCount} · Đủ chuẩn Scale ${summary.scaleCount} · Đang học (< 3× CPA) ${summary.learningCount} · Cảnh báo tồn/ROI/phễu ${summary.stockOrFatigueCount}`,
    tab2Summary,
    `- Chiến dịch Khuyến mãi của Sàn (${state.promoCampaigns.length} chương trình): Đủ chuẩn ĐK ${summary.promoEligibleCount} · Chặn lỗ/tồn ${summary.promoBlockedCount}`,
    `- Kỷ luật khóa cứng: ${ctx.lockedAdsFirewallSummary}`,
    "",
    "```json",
    JSON.stringify(state, null, 2),
    "```",
    "",
  ].join("\n");
}

export function parseAdsMemoryDoc(
  markdown: string,
  botMeta: { name?: string; title?: string; soul?: string },
): AdsStudioState | null {
  if (!markdown || typeof markdown !== "string") return null;
  const match = /```json\s*([\s\S]*?)```/i.exec(markdown);
  if (!match?.[1]) return null;
  try {
    const parsed: unknown = JSON.parse(match[1]);
    return normalizeAdsStudioState(parsed, botMeta);
  } catch {
    return null;
  }
}

export function readLocalAdsStudioState(
  botId: string,
  botMeta: { name?: string; title?: string; soul?: string },
): AdsStudioState {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${botId}`);
    if (raw) {
      const normalized = normalizeAdsStudioState(JSON.parse(raw), botMeta);
      if (normalized) return normalized;
    }
  } catch {
    return createDefaultAdsStudioState(botMeta);
  }
  return createDefaultAdsStudioState(botMeta);
}

export function writeLocalAdsStudioState(botId: string, state: AdsStudioState): void {
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${botId}`, JSON.stringify(state));
  } catch {
    return;
  }
}
