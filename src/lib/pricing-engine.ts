import shopeePacked from "../../skills/ecommerce-pricing/data/shopee-fees.json";
import tiktokPacked from "../../skills/ecommerce-pricing/data/tiktok-fees.json";

export type Platform = "shopee" | "tiktok" | "external";
export type ExternalSalesChannel = "facebook" | "website" | "youtube" | "other";
export type ShopType = "marketplace" | "mall";
export type CostMode = "percent" | "fixed";
export type TaxMode = "household_exempt" | "household_revenue" | "profit_based" | "manual";

export interface OfficialFeeCategory {
  id: string;
  platform: Platform;
  industry: string;
  level1: string;
  level2: string;
  level3: string;
  marketplaceRate: number | null;
  mallRate: number | null;
}

export interface FeeProgram {
  id: string;
  name: string;
  rate: number;
  cap: number | null;
  shopTypes: ShopType[];
  effectiveFrom: string;
  note: string;
}

export interface PlatformFeeProfile {
  platform: Platform;
  shopType: ShopType;
  categoryId: string;
  commissionRate: number;
  transactionRate: number;
  orderProcessingFee: number;
  effectiveFrom: string;
  verifiedAt: string;
  sourceName: string;
  specificity: "representative" | "exact";
  note: string;
}

export interface PricingInput {
  platform: Platform;
  externalChannel: ExternalSalesChannel;
  shopType: ShopType;
  categoryId: string;
  quantity: number;
  costPerUnit: number;
  packagingCost: number;
  handlingCost: number;
  overheadCost: number;
  sellerShippingCost: number;
  buyerShippingFee: number;
  platformDiscount: number;
  sellerDiscountRate: number;
  affiliateRate: number;
  marketingMode: CostMode;
  marketingValue: number;
  commissionOverride: number | null;
  transactionOverride: number | null;
  fixedFeeOverride: number | null;
  enabledProgramIds: string[];
  taxMode: TaxMode;
  taxableRevenueShare: number;
  manualRevenueTaxRate: number;
  profitTaxRate: number;
  cancellationRate: number;
  cancellationCost: number;
  deliveryFailureRate: number;
  returnRate: number;
  returnShippingCost: number;
  nonRefundableReturnFee: number;
  returnedInventoryRecoveryRate: number;
  damageRate: number;
}

export interface PricingTarget {
  mode: "margin" | "fixed";
  value: number;
  roundingStep: number;
}

export interface AppliedFee {
  id: string;
  name: string;
  base: number;
  rate: number | null;
  amount: number;
  note?: string;
}

export interface ScenarioWeights {
  success: number;
  cancelled: number;
  deliveryFailed: number;
  returned: number;
}

export interface PriceEvaluation {
  listPrice: number;
  productRevenue: number;
  customerProductPayment: number;
  customerPayment: number;
  payout: number;
  fees: AppliedFee[];
  platformFees: number;
  affiliateCost: number;
  marketingCost: number;
  revenueTax: number;
  profitTax: number;
  tax: number;
  cogs: number;
  operatingCosts: number;
  profitOnSuccess: number;
  returnLoss: number;
  deliveryFailureLoss: number;
  cancellationLoss: number;
  expectedProfitPerOrder: number;
  expectedRevenuePerOrder: number;
  expectedMargin: number;
  roiOnCogs: number;
  breakEvenRoas: number | null;
  maximumMarketingCost: number;
  weights: ScenarioWeights;
  warnings: string[];
}

export interface PricingResult {
  evaluation: PriceEvaluation;
  breakEvenPrice: number | null;
  targetPrice: number | null;
  feasible: boolean;
  error?: string;
}

export interface PricingHistoryItem {
  id: string;
  savedAt: string;
  productName: string;
  mode: "target" | "audit";
  auditPrice: number;
  target: PricingTarget;
  input: PricingInput;
  result: PricingResult;
}

export interface PlatformComparisonRow {
  label: string;
  platform: Platform;
  shopType: ShopType;
  categoryId: string;
  profile: PlatformFeeProfile;
  result: PricingResult;
}

interface PackedPlatformData {
  version: string;
  platform: "shopee" | "tiktok";
  industries: string[];
  l1: string[];
  l2: string[];
  groups: [number, number, number, [string, string, number | null, number | null][]][];
}

export const FEE_DATA_VERSION = "2026-09-15";

export const PROGRAMS: Record<Platform, FeeProgram[]> = {
  shopee: [
    {
      id: "shopee_freeship",
      name: "Ưu đãi phí vận chuyển (Freeship Mall)",
      rate: 6,
      cap: 50_000,
      shopTypes: ["mall"],
      effectiveFrom: FEE_DATA_VERSION,
      note: "Chỉ dành cho Shopee Mall đủ điều kiện và đã tham gia; 6% trần 50.000đ/sản phẩm.",
    },
  ],
  tiktok: [
    {
      id: "tiktok_vxp",
      name: "Voucher Extra cơ bản",
      rate: 5,
      cap: 50_000,
      shopTypes: ["marketplace", "mall"],
      effectiveFrom: "2026-08-21",
      note: "Áp dụng khi shop tham gia Voucher Extra (5%, trần 50.000đ/sản phẩm).",
    },
  ],
  external: [],
};

function unpack(packed: PackedPlatformData): OfficialFeeCategory[] {
  const out: OfficialFeeCategory[] = [];
  for (const [indIdx, l1Idx, l2Idx, rows] of packed.groups) {
    const industry = packed.industries[indIdx] ?? "";
    const level1 = packed.l1[l1Idx] ?? "";
    const level2 = packed.l2[l2Idx] ?? "";
    for (const [suffix, level3, marketplaceRate, mallRate] of rows) {
      out.push({
        id: `${packed.platform}-${suffix}`,
        platform: packed.platform,
        industry,
        level1,
        level2,
        level3,
        marketplaceRate,
        mallRate,
      });
    }
  }
  return out;
}

let cachedCategories: OfficialFeeCategory[] | null = null;
let cachedById: Map<string, OfficialFeeCategory> | null = null;

export function loadCategories(): OfficialFeeCategory[] {
  if (!cachedCategories) {
    cachedCategories = [
      ...unpack(shopeePacked as PackedPlatformData),
      ...unpack(tiktokPacked as PackedPlatformData),
    ];
    cachedById = new Map(cachedCategories.map((item) => [item.id, item]));
  }
  return cachedCategories;
}

const rateFor = (category: OfficialFeeCategory, shopType: ShopType) =>
  shopType === "mall" ? category.mallRate : category.marketplaceRate;

export function getAvailableCategories(platform: Platform, shopType: ShopType): OfficialFeeCategory[] {
  if (platform === "external") {
    return [{
      id: "external-direct",
      platform: "external",
      industry: "Bán hàng trực tiếp",
      level1: "Đơn ngoài",
      level2: "Facebook, Website, YouTube",
      level3: "Bán trực tiếp",
      marketplaceRate: 0,
      mallRate: 0,
    }];
  }
  return loadCategories().filter((category) => category.platform === platform && rateFor(category, shopType) !== null);
}

export function getDefaultCategoryId(platform: Platform, shopType: ShopType): string {
  const categories = getAvailableCategories(platform, shopType);
  const preferred = platform === "shopee"
    ? categories.find((category) => category.level3.toLocaleLowerCase("vi").includes("áo polo"))
    : categories.find((category) => category.level3.toLowerCase().includes("polo shirt"));
  return (preferred ?? categories[0]!).id;
}

export function getOfficialCategory(categoryId: string): OfficialFeeCategory | undefined {
  loadCategories();
  return cachedById?.get(categoryId);
}

export function getCategoryLabel(category: OfficialFeeCategory): string {
  return [category.level1, category.level2, category.level3]
    .filter((value, index, values) => value && values.indexOf(value) === index)
    .join(" → ");
}

function searchable(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase();
}

export function detectCategoryMatch(productName: string, platform: Platform, shopType: ShopType) {
  if (platform === "external") return null;
  const query = searchable(productName.trim());
  if (query.length < 3) return null;
  const words = query.split(/\s+/).filter((word) => word.length > 1);
  let best: { category: OfficialFeeCategory; score: number } | null = null;
  for (const category of getAvailableCategories(platform, shopType)) {
    const level3 = searchable(category.level3);
    const fullPath = searchable(getCategoryLabel(category));
    let score = 0;
    const exactIndex = query.indexOf(level3);
    if (exactIndex >= 0 || level3.includes(query)) {
      score += 30 + Math.min(level3.length, query.length) + Math.max(0, 100 - Math.max(0, exactIndex) * 5);
    } else {
      for (let index = 0; index < words.length - 1; index += 1) {
        const phrase = `${words[index]} ${words[index + 1]}`;
        if (level3.includes(phrase)) score += Math.max(0, 100 - query.indexOf(phrase) * 5);
      }
    }
    score += words.filter((word) => fullPath.includes(word)).length * 30;
    if (score > (best?.score ?? 0)) best = { category, score };
  }
  if (!best || best.score < 60) return null;
  return { category: best.category, score: best.score, confidence: best.score >= 130 ? "high" as const : "medium" as const };
}

export function searchCategories(query: string, platform: Platform, shopType: ShopType, limit = 12): OfficialFeeCategory[] {
  const normalized = searchable(query.trim());
  if (!normalized || platform === "external") return [];
  const words = normalized.split(/\s+/).filter((word) => word.length > 1);
  const scored: { category: OfficialFeeCategory; score: number }[] = [];
  for (const category of getAvailableCategories(platform, shopType)) {
    const level3 = searchable(category.level3);
    const fullPath = searchable(getCategoryLabel(category));
    let score = 0;
    const exactIndex = normalized.indexOf(level3);
    if (exactIndex >= 0 || level3.includes(normalized)) {
      score += 30 + Math.min(level3.length, normalized.length) + Math.max(0, 100 - Math.max(0, exactIndex) * 5);
    } else {
      for (let index = 0; index < words.length - 1; index += 1) {
        const phrase = `${words[index]} ${words[index + 1]}`;
        if (level3.includes(phrase)) score += Math.max(0, 100 - normalized.indexOf(phrase) * 5);
      }
    }
    score += words.filter((word) => fullPath.includes(word)).length * 30;
    if (score > 0) scored.push({ category, score });
  }
  return scored
    .sort((a, b) => b.score - a.score || a.category.id.localeCompare(b.category.id))
    .slice(0, limit)
    .map((item) => item.category);
}

export function getAvailablePrograms(platform: Platform, shopType: ShopType): FeeProgram[] {
  return PROGRAMS[platform].filter((program) => program.shopTypes.includes(shopType));
}

export function getFeeProfile(platform: Platform, shopType: ShopType, categoryId: string): PlatformFeeProfile {
  if (platform === "external") {
    return {
      platform,
      shopType,
      categoryId: "external-direct",
      commissionRate: 0,
      transactionRate: 0,
      orderProcessingFee: 0,
      effectiveFrom: FEE_DATA_VERSION,
      verifiedAt: FEE_DATA_VERSION,
      sourceName: "Chi phí do người bán cấu hình",
      specificity: "exact",
      note: "Đơn tự chốt không áp dụng phí sàn; chỉ tính các khoản người bán tự nhập.",
    };
  }
  const selected = getOfficialCategory(categoryId);
  const category = selected?.platform === platform && rateFor(selected, shopType) !== null
    ? selected
    : getOfficialCategory(getDefaultCategoryId(platform, shopType))!;
  const commissionRate = rateFor(category, shopType)!;
  const isShopeeMall = platform === "shopee" && shopType === "mall";
  return {
    platform,
    shopType,
    categoryId: category.id,
    commissionRate,
    transactionRate: 6,
    orderProcessingFee: platform === "tiktok" ? 3_000 : 0,
    effectiveFrom: platform === "shopee"
      ? (isShopeeMall ? "2026-05-29" : "2026-05-23")
      : (shopType === "mall" ? "2026-08-03" : "2026-07-03"),
    verifiedAt: FEE_DATA_VERSION,
    sourceName: platform === "shopee"
      ? `Shopee ${isShopeeMall ? "Mall" : "shop thường"} — biểu phí ngành cấp 3`
      : "TikTok Shop — biểu phí ngành cấp 3 Marketplace/Mall",
    specificity: "exact",
    note: platform === "shopee"
      ? `Ngành cấp 3 chính thức: ${getCategoryLabel(category)}.`
      : `Ngành cấp 3 chính thức: ${getCategoryLabel(category)}. Phí xử lý 3.000đ/đơn giao thành công.`,
  };
}

export function createDefaultPricingInput(platform: Platform = "shopee", shopType: ShopType = "marketplace"): PricingInput {
  return {
    platform,
    externalChannel: "facebook",
    shopType,
    categoryId: getDefaultCategoryId(platform, shopType),
    quantity: 1,
    costPerUnit: 100_000,
    packagingCost: 5_000,
    handlingCost: 0,
    overheadCost: 0,
    sellerShippingCost: 0,
    buyerShippingFee: 0,
    platformDiscount: 0,
    sellerDiscountRate: 0,
    affiliateRate: 0,
    marketingMode: "percent",
    marketingValue: 10,
    commissionOverride: null,
    transactionOverride: null,
    fixedFeeOverride: null,
    enabledProgramIds: [],
    taxMode: "household_revenue",
    taxableRevenueShare: 100,
    manualRevenueTaxRate: 1.5,
    profitTaxRate: 15,
    cancellationRate: 0,
    cancellationCost: 0,
    deliveryFailureRate: 0,
    returnRate: 0,
    returnShippingCost: 0,
    nonRefundableReturnFee: 0,
    returnedInventoryRecoveryRate: 85,
    damageRate: 0,
  };
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, Number.isFinite(value) ? value : 0));
const money = (value: number) => Math.round(value);
const percentOf = (base: number, rate: number) => (base * rate) / 100;
const feeAmount = (base: number, rate: number, cap: number | null) =>
  cap === null ? percentOf(base, rate) : Math.min(percentOf(base, rate), cap);

function scenarioWeights(input: PricingInput): ScenarioWeights {
  const cancelled = clamp(input.cancellationRate / 100, 0, 1);
  const afterCancellation = 1 - cancelled;
  const deliveryFailed = afterCancellation * clamp(input.deliveryFailureRate / 100, 0, 1);
  const delivered = afterCancellation - deliveryFailed;
  const returned = delivered * clamp(input.returnRate / 100, 0, 1);
  return { cancelled, deliveryFailed, returned, success: Math.max(0, delivered - returned) };
}

export function validatePricingInput(input: PricingInput): string | null {
  if (!["shopee", "tiktok", "external"].includes(input.platform) || !["marketplace", "mall"].includes(input.shopType)) {
    return "Sàn hoặc loại shop không hợp lệ.";
  }
  if (!getAvailableCategories(input.platform, input.shopType).some((item) => item.id === input.categoryId)) {
    return "Ngành hàng không hợp lệ với sàn và loại shop.";
  }
  const rates = [
    input.sellerDiscountRate, input.affiliateRate, input.taxableRevenueShare,
    input.manualRevenueTaxRate, input.profitTaxRate,
    input.cancellationRate, input.deliveryFailureRate, input.returnRate,
    input.returnedInventoryRecoveryRate, input.damageRate,
  ];
  if (rates.some((rate) => !Number.isFinite(rate) || rate < 0 || rate > 100)) {
    return "Các tỷ lệ phải nằm trong khoảng 0–100%.";
  }
  if (input.quantity < 1 || !Number.isInteger(input.quantity)) {
    return "Số lượng sản phẩm trong đơn phải là số nguyên từ 1 trở lên.";
  }
  const costs = [
    input.costPerUnit, input.packagingCost, input.handlingCost, input.overheadCost,
    input.sellerShippingCost, input.buyerShippingFee, input.platformDiscount, input.marketingValue,
    input.cancellationCost, input.returnShippingCost, input.nonRefundableReturnFee,
  ];
  if (costs.some((value) => !Number.isFinite(value) || value < 0)) {
    return "Chi phí, giảm giá và vận chuyển không được âm.";
  }
  if (input.marketingMode === "percent" && input.marketingValue > 100) {
    return "Chi phí marketing theo phần trăm không được vượt 100%.";
  }
  const allowedPrograms = new Set(getAvailablePrograms(input.platform, input.shopType).map((item) => item.id));
  if (
    new Set(input.enabledProgramIds).size !== input.enabledProgramIds.length ||
    input.enabledProgramIds.some((id) => !allowedPrograms.has(id))
  ) {
    return "Chương trình phí không hợp lệ hoặc bị trùng.";
  }
  return null;
}

export function evaluatePrice(input: PricingInput, listPrice: number): PriceEvaluation {
  const profile = getFeeProfile(input.platform, input.shopType, input.categoryId);
  const commissionRate = input.commissionOverride ?? profile.commissionRate;
  const transactionRate = input.transactionOverride ?? profile.transactionRate;
  const fixedFee = input.fixedFeeOverride ?? profile.orderProcessingFee;
  const grossProductPrice = Math.max(0, listPrice);
  const sellerDiscount = percentOf(grossProductPrice, clamp(input.sellerDiscountRate, 0, 100));
  const productRevenue = Math.max(0, grossProductPrice - sellerDiscount);
  const platformDiscount = Math.max(0, input.platformDiscount);
  const customerProductPayment = Math.max(0, productRevenue - platformDiscount);
  const customerPayment = customerProductPayment + Math.max(0, input.buyerShippingFee);
  const commissionBase = productRevenue;
  const transactionBase = input.platform === "tiktok"
    ? customerPayment + platformDiscount
    : productRevenue + Math.max(0, input.buyerShippingFee);

  const fees: AppliedFee[] = [
    {
      id: "commission",
      name: input.platform === "external" ? "Phí thanh toán/cổng bán" : "Phí hoa hồng nền tảng",
      base: commissionBase,
      rate: commissionRate,
      amount: feeAmount(commissionBase, commissionRate, null),
      note: profile.note,
    },
    {
      id: "transaction",
      name: input.platform === "external" ? "Phí COD/đối tác" : "Phí xử lý giao dịch",
      base: transactionBase,
      rate: transactionRate,
      amount: feeAmount(transactionBase, transactionRate, null),
    },
    {
      id: "order",
      name: input.platform === "external" ? "Phí xử lý đơn" : "Phí xử lý/hạ tầng theo đơn",
      base: 1,
      rate: null,
      amount: Math.max(0, fixedFee),
    },
  ];
  for (const program of getAvailablePrograms(input.platform, input.shopType).filter((item) => input.enabledProgramIds.includes(item.id))) {
    fees.push({
      id: program.id,
      name: program.name,
      base: productRevenue,
      rate: program.rate,
      amount: feeAmount(productRevenue, program.rate, program.cap),
      note: program.note,
    });
  }

  const platformFees = fees.reduce((sum, fee) => sum + fee.amount, 0);
  // TikTok Shop computes creator affiliate commission on customerProductPayment (after vouchers, excluding buyer shipping).
  const affiliateBase = input.platform === "tiktok" ? customerProductPayment : productRevenue;
  const affiliateCost = percentOf(affiliateBase, clamp(input.affiliateRate, 0, 100));
  const marketingCost = input.marketingMode === "fixed"
    ? Math.max(0, input.marketingValue)
    : percentOf(productRevenue, Math.max(0, input.marketingValue));
  const cogs = Math.max(0, input.costPerUnit) * Math.max(1, Math.floor(input.quantity));
  const operatingCosts = Math.max(0, input.packagingCost) + Math.max(0, input.handlingCost) +
    Math.max(0, input.overheadCost) + Math.max(0, input.sellerShippingCost);

  let revenueTax = 0;
  if (input.taxMode === "household_revenue") {
    const taxableShare = clamp(input.taxableRevenueShare, 0, 100) / 100;
    revenueTax = productRevenue * 0.01 + productRevenue * taxableShare * 0.005;
  } else if (input.taxMode === "manual") {
    revenueTax = percentOf(productRevenue, Math.max(0, input.manualRevenueTaxRate));
  }

  const payout = productRevenue - platformFees;
  const preProfitTaxProfit = payout - cogs - operatingCosts - affiliateCost - marketingCost - revenueTax;
  const profitTax = input.taxMode === "profit_based"
    ? percentOf(Math.max(0, preProfitTaxProfit), Math.max(0, input.profitTaxRate))
    : 0;
  const tax = revenueTax + profitTax;
  const profitOnSuccess = preProfitTaxProfit - profitTax;

  const recoveredInventory = (cogs * clamp(input.returnedInventoryRecoveryRate, 0, 100)) / 100;
  const damageReserve = (cogs * clamp(input.damageRate, 0, 100)) / 100;
  const returnLoss = Math.max(0, input.packagingCost) + Math.max(0, input.handlingCost) +
    Math.max(0, input.sellerShippingCost) + Math.max(0, input.returnShippingCost) +
    Math.max(0, input.nonRefundableReturnFee) + Math.max(0, cogs - recoveredInventory) +
    damageReserve + marketingCost;
  const deliveryFailureLoss = Math.max(0, input.packagingCost) + Math.max(0, input.handlingCost) +
    Math.max(0, input.sellerShippingCost) + Math.max(0, input.returnShippingCost) +
    damageReserve + marketingCost;
  const cancellationLoss = Math.max(0, input.cancellationCost);
  const weights = scenarioWeights(input);
  const expectedProfitPerOrder = weights.success * profitOnSuccess - weights.returned * returnLoss -
    weights.deliveryFailed * deliveryFailureLoss - weights.cancelled * cancellationLoss;
  const expectedRevenuePerOrder = weights.success * productRevenue;
  const expectedMargin = expectedRevenuePerOrder > 0 ? (expectedProfitPerOrder / expectedRevenuePerOrder) * 100 : 0;
  const roiOnCogs = cogs > 0 ? (expectedProfitPerOrder / cogs) * 100 : 0;
  const marketingExposure = weights.success + weights.returned + weights.deliveryFailed;
  const nonMarketingProfit = expectedProfitPerOrder + marketingExposure * marketingCost;
  const maximumMarketingCost = marketingExposure > 0 ? Math.max(0, nonMarketingProfit / marketingExposure) : 0;
  const breakEvenRoas = maximumMarketingCost > 0 && productRevenue > 0 ? productRevenue / maximumMarketingCost : null;

  const warnings: string[] = [];
  if (input.platform === "tiktok" && transactionRate === 5) {
    warnings.push("Mức giao dịch 5% chỉ đúng khi shop đủ điều kiện ưu đãi GMV Max; hãy kiểm tra trạng thái trong Seller Center.");
  }
  if (input.taxMode === "household_revenue" && input.taxableRevenueShare < 100) {
    warnings.push("Phần doanh thu chịu TNCN là ước tính phân bổ ngưỡng năm; kết quả sẽ thay đổi theo doanh thu thực tế cả năm.");
  }
  if (input.returnRate > 0 && input.returnShippingCost === 0) {
    warnings.push("Bạn có tỷ lệ trả hàng nhưng chưa nhập phí vận chuyển hoàn về.");
  }

  return {
    listPrice: money(grossProductPrice),
    productRevenue: money(productRevenue),
    customerProductPayment: money(customerProductPayment),
    customerPayment: money(customerPayment),
    payout: money(payout),
    fees: fees.map((fee) => ({ ...fee, base: money(fee.base), amount: money(fee.amount) })),
    platformFees: money(platformFees),
    affiliateCost: money(affiliateCost),
    marketingCost: money(marketingCost),
    revenueTax: money(revenueTax),
    profitTax: money(profitTax),
    tax: money(tax),
    cogs: money(cogs),
    operatingCosts: money(operatingCosts),
    profitOnSuccess: money(profitOnSuccess),
    returnLoss: money(returnLoss),
    deliveryFailureLoss: money(deliveryFailureLoss),
    cancellationLoss: money(cancellationLoss),
    expectedProfitPerOrder: money(expectedProfitPerOrder),
    expectedRevenuePerOrder: money(expectedRevenuePerOrder),
    expectedMargin,
    roiOnCogs,
    breakEvenRoas,
    maximumMarketingCost: money(maximumMarketingCost),
    weights,
    warnings,
  };
}

function targetReached(evaluation: PriceEvaluation, target: PricingTarget): boolean {
  return target.mode === "fixed"
    ? evaluation.expectedProfitPerOrder >= target.value
    : evaluation.expectedMargin >= target.value;
}

const roundedUp = (value: number, step: number) =>
  Math.ceil(value / Math.max(1, Math.round(step))) * Math.max(1, Math.round(step));

export function solvePrice(input: PricingInput, target: PricingTarget): number | null {
  if (validatePricingInput(input)) return null;
  let low = 0;
  let high = Math.max(100_000, input.costPerUnit * input.quantity * 2);
  while (high < 1_000_000_000 && !targetReached(evaluatePrice(input, high), target)) high *= 2;
  if (!targetReached(evaluatePrice(input, high), target)) return null;
  for (let index = 0; index < 64; index += 1) {
    const middle = (low + high) / 2;
    if (targetReached(evaluatePrice(input, middle), target)) high = middle;
    else low = middle;
  }
  let candidate = roundedUp(high, target.roundingStep);
  while (candidate <= 1_000_000_000 && !targetReached(evaluatePrice(input, candidate), target)) {
    candidate += Math.max(1, target.roundingStep);
  }
  return candidate <= 1_000_000_000 ? candidate : null;
}

export function calculatePricing(
  input: PricingInput,
  mode: "target" | "audit",
  auditPrice: number,
  target: PricingTarget,
): PricingResult {
  const targetError = !Number.isFinite(target.value) || target.value < 0 || (target.mode === "margin" && target.value >= 100)
    ? "Mục tiêu phải hợp lệ; biên lợi nhuận phải từ 0% đến dưới 100%."
    : !Number.isFinite(target.roundingStep) || target.roundingStep < 1
      ? "Bước làm tròn phải là số từ 1 trở lên."
      : mode === "audit" && (!Number.isFinite(auditPrice) || auditPrice < 0)
        ? "Giá kiểm tra phải là số không âm."
        : null;
  const error = validatePricingInput(input) ?? targetError ?? undefined;
  const breakEvenPrice = error ? null : solvePrice(input, { mode: "fixed", value: 0, roundingStep: target.roundingStep });
  const targetPrice = error || mode === "audit" ? null : solvePrice(input, target);
  const evaluatedPrice = mode === "audit" ? Math.max(0, auditPrice) : (targetPrice ?? 0);
  const evaluation = evaluatePrice(input, evaluatedPrice);
  const feasible = !error && (mode === "audit" || targetPrice !== null);
  return {
    evaluation,
    breakEvenPrice,
    targetPrice,
    feasible,
    error: error ?? (!feasible ? "Không tìm được giá khả thi dưới 1 tỷ đồng. Hãy giảm tỷ lệ chi phí hoặc mục tiêu lợi nhuận." : undefined),
  };
}

export function compareAcrossPlatforms(
  baseInput: PricingInput,
  productName: string,
  mode: "target" | "audit",
  auditPrice: number,
  target: PricingTarget,
): PlatformComparisonRow[] {
  const channels: Array<{ label: string; platform: Platform; shopType: ShopType }> = [
    { label: "Shopee thường", platform: "shopee", shopType: "marketplace" },
    { label: "Shopee Mall", platform: "shopee", shopType: "mall" },
    { label: "TikTok thường", platform: "tiktok", shopType: "marketplace" },
    { label: "TikTok Mall", platform: "tiktok", shopType: "mall" },
    { label: "Đơn tự chốt", platform: "external", shopType: "marketplace" },
  ];
  return channels.map((channel) => {
    const allowed = new Set(getAvailablePrograms(channel.platform, channel.shopType).map((p) => p.id));
    const categoryId = channel.platform === "external"
      ? "external-direct"
      : channel.platform === baseInput.platform && getOfficialCategory(baseInput.categoryId) && rateFor(getOfficialCategory(baseInput.categoryId)!, channel.shopType) !== null
        ? baseInput.categoryId
        : detectCategoryMatch(productName, channel.platform, channel.shopType)?.category.id ??
          getDefaultCategoryId(channel.platform, channel.shopType);
    const scoped: PricingInput = {
      ...baseInput,
      platform: channel.platform,
      shopType: channel.shopType,
      categoryId,
      enabledProgramIds: baseInput.enabledProgramIds.filter((id) => allowed.has(id)),
      commissionOverride: channel.platform === baseInput.platform ? baseInput.commissionOverride : null,
      transactionOverride: channel.platform === baseInput.platform ? baseInput.transactionOverride : null,
      fixedFeeOverride: channel.platform === baseInput.platform ? baseInput.fixedFeeOverride : null,
    };
    const profile = getFeeProfile(scoped.platform, scoped.shopType, scoped.categoryId);
    const result = calculatePricing(scoped, mode, auditPrice, target);
    return { ...channel, categoryId, profile, result };
  });
}

export function formatVnd(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return `${Math.round(value).toLocaleString("vi-VN")} đ`;
}

export function formatPlatformLabel(platform: Platform, shopType: ShopType): string {
  if (platform === "shopee") return shopType === "mall" ? "Shopee Mall" : "Shopee thường";
  if (platform === "tiktok") return shopType === "mall" ? "TikTok Mall" : "TikTok thường";
  return "Đơn tự chốt";
}

export function formatPricingReportText(
  productName: string,
  input: PricingInput,
  mode: "target" | "audit",
  result: PricingResult,
): string {
  const ev = result.evaluation;
  const profile = getFeeProfile(input.platform, input.shopType, input.categoryId);
  const label = formatPlatformLabel(input.platform, input.shopType);
  const priceTitle = mode === "target" ? "Giá niêm yết đề xuất" : "Giá niêm yết đang thẩm định";
  const roas = ev.breakEvenRoas === null ? "Không khả thi" : `${ev.breakEvenRoas.toFixed(2)}x`;
  return [
    `BÁO CÁO ĐỊNH GIÁ — ${productName || "Sản phẩm"} (${label})`,
    `Ngành hàng: ${profile.note}`,
    `${priceTitle}: ${formatVnd(ev.listPrice)} (Doanh thu SP: ${formatVnd(ev.productRevenue)})`,
    `Giá hòa vốn: ${formatVnd(result.breakEvenPrice)}`,
    `Sàn giải ngân về ví: ${formatVnd(ev.payout)} (Tổng phí sàn: ${formatVnd(ev.platformFees)})`,
    `Giá vốn (COGS): ${formatVnd(ev.cogs)} | Vận hành: ${formatVnd(ev.operatingCosts)} | Ads: ${formatVnd(ev.marketingCost)} | Affiliate: ${formatVnd(ev.affiliateCost)} | Thuế: ${formatVnd(ev.tax)}`,
    `Lãi đơn thành công: ${formatVnd(ev.profitOnSuccess)} | Lãi kỳ vọng/đơn: ${formatVnd(ev.expectedProfitPerOrder)} | Biên ròng: ${ev.expectedMargin.toFixed(1)}%`,
    `ROI trên vốn: ${ev.roiOnCogs.toFixed(1)}% | Ads tối đa/đơn: ${formatVnd(ev.maximumMarketingCost)} | ROAS hòa vốn: ${roas}`,
  ].join("\n");
}

export function formatPricingAiPrompt(
  productName: string,
  input: PricingInput,
  mode: "target" | "audit",
  result: PricingResult,
): string {
  const report = formatPricingReportText(productName, input, mode, result);
  return `${report}\n\nHãy lưu thông số SKU này vào memory/pricing-profile.md, đánh giá nhanh biên lợi nhuận và gợi ý chiến lược Flash Sale / Voucher / ngân sách Ads an toàn không bị lỗ.`;
}

const HISTORY_KEY_PREFIX = "bigman_pricing_history_v1:";

export function readPricingHistory(botId: string): PricingHistoryItem[] {
  try {
    const raw = localStorage.getItem(`${HISTORY_KEY_PREFIX}${botId}`);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PricingHistoryItem[]) : [];
  } catch {
    return [];
  }
}

export function writePricingHistory(botId: string, items: PricingHistoryItem[]): void {
  try {
    localStorage.setItem(`${HISTORY_KEY_PREFIX}${botId}`, JSON.stringify(items.slice(0, 100)));
  } catch {
  }
}

function escapeCsvCell(value: string | number): string {
  const raw = String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function pricingHistoryToCsv(items: readonly PricingHistoryItem[]): string {
  const header = [
    "Thời gian", "Sản phẩm", "Kênh bán", "Mã ngành", "Giá vốn", "Giá niêm yết",
    "Giá hòa vốn", "Tổng phí sàn", "Sàn giải ngân", "Lãi kỳ vọng/đơn", "Biên ròng (%)", "ROAS hòa vốn",
  ];
  const rows = items.map((item) => {
    const ev = item.result.evaluation;
    return [
      item.savedAt,
      item.productName || "Sản phẩm",
      formatPlatformLabel(item.input.platform, item.input.shopType),
      item.input.categoryId,
      ev.cogs,
      ev.listPrice,
      item.result.breakEvenPrice ?? "",
      ev.platformFees,
      ev.payout,
      ev.expectedProfitPerOrder,
      ev.expectedMargin.toFixed(2),
      ev.breakEvenRoas === null ? "" : ev.breakEvenRoas.toFixed(2),
    ].map(escapeCsvCell).join(",");
  });
  return [header.map(escapeCsvCell).join(","), ...rows].join("\n");
}
