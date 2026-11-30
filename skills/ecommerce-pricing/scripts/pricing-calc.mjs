import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const FEE_DATA_VERSION = "2026-09-15";

export const SOURCES = {
  shopeeMarketplace: "https://mms.file.susercontent.com/api/v4/11195002/mms/vn-11195002-bmlg8-mo82ohg4qz2aff",
  shopeeMall: "https://mms.file.susercontent.com/api/v4/11195002/mms/vn-11195002-bmlg9-mo7yb9mp42rkab",
  shopeeTerms: "https://help.shopee.vn/portal/4/article/77243",
  shopeeMallTerms: "https://help.shopee.vn/portal/4/article/77262",
  shopeeFreeship: "https://help.shopee.vn/portal/4/article/77263",
  tiktok: "https://seller-vn.tiktok.com/university/essay?knowledge_id=8858869405370113&lang=en",
  tiktokTransaction: "https://seller-vn.tiktok.com/university/essay?knowledge_id=753295858337537&lang=en",
  tiktokOrderProcessing: "https://seller-vn.tiktok.com/university/essay?knowledge_id=2968734088120080&lang=en",
  tiktokVxp: "https://seller-vn.tiktok.com/university/essay?knowledge_id=5776954021037841&lang=vi-VN",
  tax: "https://vanban.chinhphu.vn/?classid=1&docid=217111&orggroupid=2&pageid=27160",
};

export const PROGRAMS = {
  shopee: [
    {
      id: "shopee_freeship",
      name: "Ưu đãi phí vận chuyển",
      rate: 6,
      cap: 50000,
      defaultEnabled: false,
      shopTypes: ["mall"],
      effectiveFrom: FEE_DATA_VERSION,
      verifiedAt: FEE_DATA_VERSION,
      sourceUrl: SOURCES.shopeeFreeship,
      note: "Chỉ dành cho Shopee Mall đủ điều kiện và đã tham gia; phí tính trên giá bán từng sản phẩm trước ưu đãi của sàn.",
    },
  ],
  tiktok: [
    {
      id: "tiktok_vxp",
      name: "Voucher Extra cơ bản",
      rate: 5,
      cap: 50000,
      defaultEnabled: false,
      shopTypes: ["marketplace", "mall"],
      effectiveFrom: "2026-08-21",
      verifiedAt: FEE_DATA_VERSION,
      sourceUrl: SOURCES.tiktokVxp,
      note: "Chỉ bật khi shop đủ điều kiện và đã tham gia. Không áp dụng cho sữa công thức dưới 2 tuổi, vàng và sản phẩm bị quản lý khác.",
    },
  ],
  external: [],
};

export const DEFAULT_INPUT = {
  platform: "shopee",
  externalChannel: "facebook",
  shopType: "marketplace",
  categoryId: "",
  quantity: 1,
  costPerUnit: 0,
  packagingCost: 0,
  handlingCost: 0,
  overheadCost: 0,
  sellerShippingCost: 0,
  buyerShippingFee: 0,
  platformDiscount: 0,
  sellerDiscountRate: 0,
  affiliateRate: 0,
  marketingMode: "percent",
  marketingValue: 0,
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

let cachedCategories = null;

function unpackPlatformData(fileUrl) {
  const packed = JSON.parse(readFileSync(fileUrl, "utf8"));
  const out = [];
  for (const [indIdx, l1Idx, l2Idx, rows] of packed.groups) {
    const industry = packed.industries[indIdx];
    const level1 = packed.l1[l1Idx];
    const level2 = packed.l2[l2Idx];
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

export function loadCategories() {
  if (!cachedCategories) {
    cachedCategories = [
      ...unpackPlatformData(new URL("../data/shopee-fees.json", import.meta.url)),
      ...unpackPlatformData(new URL("../data/tiktok-fees.json", import.meta.url)),
    ];
  }
  return cachedCategories;
}

const rateFor = (category, shopType) => (shopType === "mall" ? category.mallRate : category.marketplaceRate);

export function getAvailableCategories(platform, shopType) {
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

export function getDefaultCategoryId(platform, shopType) {
  const categories = getAvailableCategories(platform, shopType);
  const preferred = platform === "shopee"
    ? categories.find((category) => category.level3.toLocaleLowerCase("vi").includes("áo polo"))
    : categories.find((category) => category.level3.toLowerCase().includes("polo shirt"));
  return (preferred ?? categories[0]).id;
}

export function getOfficialCategory(categoryId) {
  return loadCategories().find((category) => category.id === categoryId);
}

export function getCategoryLabel(category) {
  return [category.level1, category.level2, category.level3]
    .filter((value, index, values) => value && values.indexOf(value) === index)
    .join(" → ");
}

function searchable(value) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase();
}

export function detectCategoryMatch(productName, platform, shopType) {
  const query = searchable(String(productName ?? "").trim());
  if (query.length < 3) return null;
  const words = query.split(/\s+/).filter((word) => word.length > 1);
  let best = null;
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
  return { category: best.category, score: best.score, confidence: best.score >= 130 ? "high" : "medium" };
}

export function searchCategories(query, { platform = null, shopType = "marketplace", limit = 10 } = {}) {
  const normalized = searchable(String(query ?? "").trim());
  if (!normalized) return [];
  const words = normalized.split(/\s+/).filter((word) => word.length > 1);
  const platforms = platform ? [platform] : ["shopee", "tiktok"];
  const scored = [];
  for (const targetPlatform of platforms) {
    for (const category of getAvailableCategories(targetPlatform, shopType)) {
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
  }
  return scored
    .sort((a, b) => b.score - a.score || a.category.id.localeCompare(b.category.id))
    .slice(0, Math.max(1, Math.min(50, limit)));
}

export function getAvailablePrograms(platform, shopType) {
  return (PROGRAMS[platform] ?? []).filter((program) => program.shopTypes.includes(shopType));
}

export function getFeeProfile(platform, shopType, categoryId) {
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
      sourceUrl: "",
      specificity: "exact",
      note: "Đơn ngoài không áp dụng phí sàn; chỉ tính các khoản người bán tự nhập.",
    };
  }
  const selected = getOfficialCategory(categoryId);
  const category = selected?.platform === platform && rateFor(selected, shopType) !== null
    ? selected
    : getOfficialCategory(getDefaultCategoryId(platform, shopType));
  const commissionRate = rateFor(category, shopType);
  const isShopeeMall = platform === "shopee" && shopType === "mall";
  return {
    platform,
    shopType,
    categoryId: category.id,
    commissionRate,
    transactionRate: 6,
    orderProcessingFee: platform === "tiktok" ? 3000 : 0,
    effectiveFrom: platform === "shopee"
      ? (isShopeeMall ? "2026-05-29" : "2026-05-23")
      : (shopType === "mall" ? "2026-08-03" : "2026-07-03"),
    verifiedAt: FEE_DATA_VERSION,
    sourceName: platform === "shopee"
      ? `Shopee ${isShopeeMall ? "Mall" : "shop thường"} - biểu phí ngành cấp 3`
      : "TikTok Shop - biểu phí ngành cấp 3 Marketplace/Mall",
    sourceUrl: platform === "shopee"
      ? (isShopeeMall ? SOURCES.shopeeMall : SOURCES.shopeeMarketplace)
      : SOURCES.tiktok,
    specificity: "exact",
    note: platform === "shopee"
      ? `Ngành cấp 3 chính thức: ${getCategoryLabel(category)}. Shopee không công bố phí cố định theo đơn trong điều khoản hiện hành.`
      : `Ngành cấp 3 chính thức: ${getCategoryLabel(category)}. Phí 3.000đ áp dụng cho mỗi đơn giao thành công.`,
  };
}

const clamp = (value, min, max) => Math.min(max, Math.max(min, Number.isFinite(value) ? value : 0));
const money = (value) => Math.round(value);
const percentOf = (base, rate) => (base * rate) / 100;
const feeAmount = (base, rate, cap) => (cap === null ? percentOf(base, rate) : Math.min(percentOf(base, rate), cap));

function scenarioWeights(input) {
  const cancelled = clamp(input.cancellationRate / 100, 0, 1);
  const afterCancellation = 1 - cancelled;
  const deliveryFailed = afterCancellation * clamp(input.deliveryFailureRate / 100, 0, 1);
  const delivered = afterCancellation - deliveryFailed;
  const returned = delivered * clamp(input.returnRate / 100, 0, 1);
  return { cancelled, deliveryFailed, returned, success: Math.max(0, delivered - returned) };
}

export function validatePricingInput(input) {
  if (!["shopee", "tiktok", "external"].includes(input.platform) || !["marketplace", "mall"].includes(input.shopType)) {
    return "Sàn hoặc loại shop không hợp lệ.";
  }
  if (!getAvailableCategories(input.platform, input.shopType).some((item) => item.id === input.categoryId)) {
    return "Ngành hàng không hợp lệ với sàn và loại shop.";
  }
  const numericValues = Object.entries(input).filter(([, value]) => typeof value === "number");
  if (numericValues.some(([, value]) => !Number.isFinite(value))) return "Các giá trị số phải là số hữu hạn.";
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
  if (costs.some((value) => value < 0)) return "Chi phí, giảm giá và vận chuyển không được âm.";
  const overrideRates = [input.commissionOverride, input.transactionOverride].filter((value) => value !== null);
  if (overrideRates.some((value) => value < 0 || value > 100)) return "Phí sàn phải nằm trong khoảng 0–100%.";
  if (input.fixedFeeOverride !== null && input.fixedFeeOverride < 0) return "Phí cố định không được âm.";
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

export function evaluatePrice(input, listPrice) {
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

  const fees = [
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
  // TikTok Shop computes creator affiliate commission on customerProductPayment (after seller and platform vouchers, excluding buyer shipping).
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

  const warnings = [];
  if (profile.specificity === "representative" && input.commissionOverride === null) {
    warnings.push("Phí hoa hồng đang dùng mức đại diện của nhóm. Nhập tỷ lệ từ Seller Center để có kết quả chính xác nhất.");
  }
  if (input.platform === "tiktok" && transactionRate === 5) {
    warnings.push("Mức giao dịch 5% chỉ đúng khi shop đủ điều kiện ưu đãi GMV Max; hãy kiểm tra trạng thái mỗi ngày trong Seller Center.");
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

function targetReached(evaluation, target) {
  return target.mode === "fixed" ? evaluation.expectedProfitPerOrder >= target.value : evaluation.expectedMargin >= target.value;
}

const roundedUp = (value, step) => Math.ceil(value / Math.max(1, Math.round(step))) * Math.max(1, Math.round(step));

export function solvePrice(input, target) {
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

export function calculatePricing(input, mode, auditPrice, target) {
  const targetError = !Number.isFinite(target.value) || target.value < 0 || (target.mode === "margin" && target.value >= 100)
    ? "Mục tiêu phải hợp lệ; biên lợi nhuận phải từ 0% đến dưới 100%."
    : !Number.isFinite(target.roundingStep) || target.roundingStep < 1
      ? "Bước làm tròn phải là số từ 1 trở lên."
      : mode === "audit" && (!Number.isFinite(auditPrice) || auditPrice < 0)
        ? "Giá kiểm tra phải là số không âm."
        : null;
  const error = validatePricingInput(input) ?? targetError ?? undefined;
  const safeInput = Object.fromEntries(
    Object.entries(input).map(([key, value]) => [key, typeof value === "number" && !Number.isFinite(value) ? 0 : value]),
  );
  const breakEvenPrice = error ? null : solvePrice(input, { mode: "fixed", value: 0, roundingStep: target.roundingStep });
  const targetPrice = error || mode === "audit" ? null : solvePrice(input, target);
  const evaluatedPrice = mode === "audit" ? Math.max(0, auditPrice) : (targetPrice ?? 0);
  const evaluation = evaluatePrice(error ? safeInput : input, evaluatedPrice);
  const feasible = !error && (mode === "audit" || targetPrice !== null);
  return {
    evaluation,
    breakEvenPrice,
    targetPrice,
    feasible,
    error: error ?? (!feasible ? "Không tìm được giá khả thi dưới 1 tỷ đồng. Hãy giảm tỷ lệ chi phí hoặc mục tiêu lợi nhuận." : undefined),
  };
}

function fmtVnd(value) {
  if (value === null || value === undefined || !Number.isFinite(value)) return "N/A";
  return `${Math.round(value).toLocaleString("vi-VN")}đ`;
}

function fmtPct(value) {
  if (value === null || value === undefined || !Number.isFinite(value)) return "N/A";
  return `${value.toFixed(2)}%`;
}

function parseArgs(argv) {
  const flags = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith("--")) continue;
    const eq = token.indexOf("=");
    if (eq > 0) {
      flags[token.slice(2, eq)] = token.slice(eq + 1);
    } else {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith("--")) {
        flags[key] = next;
        i += 1;
      } else {
        flags[key] = true;
      }
    }
  }
  return flags;
}

const numFlag = (flags, key, fallback) => {
  if (flags[key] === undefined) return fallback;
  const parsed = Number(flags[key]);
  return Number.isFinite(parsed) ? parsed : fallback;
};

function resolveCategoryForInput(input, productName) {
  if (input.platform === "external") {
    return { categoryId: "external-direct", detected: null };
  }
  if (input.categoryId) {
    return { categoryId: input.categoryId, detected: null };
  }
  if (productName) {
    const matched = detectCategoryMatch(productName, input.platform, input.shopType);
    if (matched) return { categoryId: matched.category.id, detected: matched };
  }
  return { categoryId: getDefaultCategoryId(input.platform, input.shopType), detected: null };
}

function buildInputFromFlags(flags) {
  let base = { ...DEFAULT_INPUT };
  if (typeof flags["input-file"] === "string") {
    base = { ...base, ...JSON.parse(readFileSync(flags["input-file"], "utf8")) };
  }
  if (typeof flags.json === "string") {
    base = { ...base, ...JSON.parse(flags.json) };
  }
  const input = {
    ...base,
    platform: typeof flags.platform === "string" ? flags.platform : base.platform,
    externalChannel: typeof flags["external-channel"] === "string" ? flags["external-channel"] : base.externalChannel,
    shopType: typeof flags["shop-type"] === "string" ? flags["shop-type"] : base.shopType,
    categoryId: typeof flags.category === "string" ? flags.category : base.categoryId,
    quantity: numFlag(flags, "qty", base.quantity),
    costPerUnit: numFlag(flags, "cost", base.costPerUnit),
    packagingCost: numFlag(flags, "packaging", base.packagingCost),
    handlingCost: numFlag(flags, "handling", base.handlingCost),
    overheadCost: numFlag(flags, "overhead", base.overheadCost),
    sellerShippingCost: numFlag(flags, "seller-shipping", base.sellerShippingCost),
    buyerShippingFee: numFlag(flags, "buyer-shipping", base.buyerShippingFee),
    platformDiscount: numFlag(flags, "platform-discount", base.platformDiscount),
    sellerDiscountRate: numFlag(flags, "seller-discount", base.sellerDiscountRate),
    affiliateRate: numFlag(flags, "affiliate", base.affiliateRate),
    marketingMode: typeof flags["marketing-mode"] === "string"
      ? flags["marketing-mode"]
      : flags["ads-fixed"] !== undefined
        ? "fixed"
        : flags["ads-percent"] !== undefined
          ? "percent"
          : base.marketingMode,
    marketingValue: flags["ads-fixed"] !== undefined
      ? numFlag(flags, "ads-fixed", base.marketingValue)
      : flags["ads-percent"] !== undefined
        ? numFlag(flags, "ads-percent", base.marketingValue)
        : numFlag(flags, "marketing", base.marketingValue),
    commissionOverride: flags.commission !== undefined ? numFlag(flags, "commission", null) : base.commissionOverride,
    transactionOverride: flags.transaction !== undefined ? numFlag(flags, "transaction", null) : base.transactionOverride,
    fixedFeeOverride: flags["fixed-fee"] !== undefined ? numFlag(flags, "fixed-fee", null) : base.fixedFeeOverride,
    enabledProgramIds: typeof flags.programs === "string"
      ? flags.programs.split(",").map((item) => item.trim()).filter(Boolean)
      : base.enabledProgramIds,
    taxMode: typeof flags["tax-mode"] === "string" ? flags["tax-mode"] : base.taxMode,
    taxableRevenueShare: numFlag(flags, "taxable-share", base.taxableRevenueShare),
    manualRevenueTaxRate: numFlag(flags, "manual-tax", base.manualRevenueTaxRate),
    profitTaxRate: numFlag(flags, "profit-tax", base.profitTaxRate),
    cancellationRate: numFlag(flags, "cancel-rate", base.cancellationRate),
    cancellationCost: numFlag(flags, "cancel-cost", base.cancellationCost),
    deliveryFailureRate: numFlag(flags, "fail-rate", base.deliveryFailureRate),
    returnRate: numFlag(flags, "return-rate", base.returnRate),
    returnShippingCost: numFlag(flags, "return-shipping", base.returnShippingCost),
    nonRefundableReturnFee: numFlag(flags, "non-refundable-fee", base.nonRefundableReturnFee),
    returnedInventoryRecoveryRate: numFlag(flags, "recovery-rate", base.returnedInventoryRecoveryRate),
    damageRate: numFlag(flags, "damage-rate", base.damageRate),
  };
  return input;
}

function formatSingleReport({ input, profile, detected, mode, target, result }) {
  const ev = result.evaluation;
  const lines = [];
  const platformLabel = input.platform === "shopee"
    ? `Shopee (${input.shopType === "mall" ? "Mall" : "Shop thường"})`
    : input.platform === "tiktok"
      ? `TikTok Shop (${input.shopType === "mall" ? "Mall" : "Shop thường"})`
      : `Đơn ngoài (${input.externalChannel})`;
  lines.push(`## Kết quả định giá — ${platformLabel}`);
  lines.push(`- **Ngành hàng:** \`${profile.categoryId}\` — ${profile.note}`);
  if (detected) {
    lines.push(`- **Nhận diện tự động:** độ tin cậy \`${detected.confidence}\` (điểm ${detected.score}) · Dữ liệu biểu phí \`${FEE_DATA_VERSION}\``);
  } else {
    lines.push(`- **Phiên bản biểu phí:** \`${FEE_DATA_VERSION}\` (hiệu lực từ \`${profile.effectiveFrom}\`)`);
  }
  if (result.error) {
    lines.push(`\n**Lỗi:** ${result.error}`);
    return lines.join("\n");
  }
  lines.push("");
  lines.push("### 1. Giá chốt & Hòa vốn");
  if (mode === "target") {
    const goalText = target.mode === "margin" ? `Biên ròng kỳ vọng >= ${target.value}%` : `Lợi nhuận kỳ vọng >= ${fmtVnd(target.value)}/đơn`;
    lines.push(`- **Giá niêm yết đề xuất (${goalText}):** **${fmtVnd(result.targetPrice)}** (làm tròn bước ${fmtVnd(target.roundingStep)})`);
  } else {
    lines.push(`- **Giá niêm yết đang kiểm toán:** **${fmtVnd(ev.listPrice)}**`);
  }
  lines.push(`- **Giá sau giảm của shop (Product Revenue):** ${fmtVnd(ev.productRevenue)}`);
  lines.push(`- **Khách thanh toán cho SP / Tổng thanh toán:** ${fmtVnd(ev.customerProductPayment)} / ${fmtVnd(ev.customerPayment)}`);
  lines.push(`- **Giá hòa vốn (Break-Even Price):** **${fmtVnd(result.breakEvenPrice)}**`);

  lines.push("");
  lines.push("### 2. Bóc tách chi phí & lợi nhuận mỗi đơn giao thành công");
  lines.push("| Khoản mục | Cơ sở / Tỷ lệ | Số tiền |");
  lines.push("|---|---:|---:|");
  lines.push(`| Doanh thu SP sau giảm giá shop | Giảm ${fmtPct(input.sellerDiscountRate)} | ${fmtVnd(ev.productRevenue)} |`);
  for (const fee of ev.fees) {
    const basis = fee.rate === null ? "Cố định/đơn" : `${fmtPct(fee.rate)} × ${fmtVnd(fee.base)}`;
    lines.push(`| ${fee.name} | ${basis} | -${fmtVnd(fee.amount)} |`);
  }
  lines.push(`| **Tổng phí sàn (Platform Fees)** | **${ev.productRevenue > 0 ? fmtPct((ev.platformFees / ev.productRevenue) * 100) : "0.00%"}** | **-${fmtVnd(ev.platformFees)}** |`);
  lines.push(`| **Tiền sàn đối soát về ví (Payout)** | — | **${fmtVnd(ev.payout)}** |`);
  lines.push(`| Giá vốn hàng bán (COGS) | ${input.quantity} × ${fmtVnd(input.costPerUnit)} | -${fmtVnd(ev.cogs)} |`);
  lines.push(`| Chi phí vận hành (đóng gói, xử lý, cố định, ship shop) | — | -${fmtVnd(ev.operatingCosts)} |`);
  if (ev.affiliateCost > 0 || input.affiliateRate > 0) {
    lines.push(`| Hoa hồng Affiliate / KOC | ${fmtPct(input.affiliateRate)} | -${fmtVnd(ev.affiliateCost)} |`);
  }
  if (ev.marketingCost > 0 || input.marketingValue > 0) {
    const mktNote = input.marketingMode === "fixed" ? "Cố định/đơn" : fmtPct(input.marketingValue);
    lines.push(`| Chi phí Quảng cáo / Marketing | ${mktNote} | -${fmtVnd(ev.marketingCost)} |`);
  }
  lines.push(`| Thuế (${input.taxMode}) | DT: ${fmtVnd(ev.revenueTax)} · LN: ${fmtVnd(ev.profitTax)} | -${fmtVnd(ev.tax)} |`);
  lines.push(`| **Lãi ròng 1 đơn giao thành công** | — | **${fmtVnd(ev.profitOnSuccess)}** |`);

  lines.push("");
  lines.push("### 3. Hiệu quả kỳ vọng (sau hủy / giao thất bại / hoàn hàng)");
  lines.push(`- **Xác suất trạng thái đơn:** Thành công ${fmtPct(ev.weights.success * 100)} · Hoàn ${fmtPct(ev.weights.returned * 100)} · Giao thất bại ${fmtPct(ev.weights.deliveryFailed * 100)} · Hủy ${fmtPct(ev.weights.cancelled * 100)}`);
  lines.push(`- **Lỗ mỗi đơn hoàn / giao thất bại / hủy:** ${fmtVnd(ev.returnLoss)} / ${fmtVnd(ev.deliveryFailureLoss)} / ${fmtVnd(ev.cancellationLoss)}`);
  lines.push(`- **Lợi nhuận kỳ vọng / đơn:** **${fmtVnd(ev.expectedProfitPerOrder)}**`);
  lines.push(`- **Biên lợi nhuận ròng kỳ vọng:** **${fmtPct(ev.expectedMargin)}**`);
  lines.push(`- **ROI trên giá vốn (COGS):** **${fmtPct(ev.roiOnCogs)}**`);
  lines.push(`- **Ngân sách Ads tối đa hòa vốn (Max CPO):** **${fmtVnd(ev.maximumMarketingCost)}/đơn**`);
  lines.push(`- **Break-Even ROAS:** **${ev.breakEvenRoas === null ? "Không khả thi" : `${ev.breakEvenRoas.toFixed(2)}x`}**`);

  const allWarnings = [...ev.warnings];
  if (ev.expectedProfitPerOrder < 0) {
    allWarnings.unshift(`CẢNH BÁO LỖ VỐN: Lợi nhuận kỳ vọng đang âm (${fmtVnd(ev.expectedProfitPerOrder)}/đơn). Cần tăng giá bán ít nhất lên mức hòa vốn ${fmtVnd(result.breakEvenPrice)} hoặc cắt giảm chiết khấu/phí.`);
  }
  if (allWarnings.length) {
    lines.push("");
    lines.push("### 4. Cảnh báo cần kiểm tra");
    for (const warning of allWarnings) lines.push(`- ${warning}`);
  }
  return lines.join("\n");
}

function runCli() {
  const flags = parseArgs(process.argv.slice(2));
  const format = flags.format === "json" ? "json" : "text";

  if (flags.help || flags.h) {
    console.log([
      "BigmanBot E-Commerce Pricing Calculator (3,696 official Shopee & TikTok Shop categories)",
      "",
      "Usage:",
      "  Search categories:",
      "    node pricing-calc.mjs --search \"áo polo\" [--platform shopee|tiktok] [--shop-type marketplace|mall] [--limit 10]",
      "  Target pricing:",
      "    node pricing-calc.mjs --mode target --platform tiktok --product \"áo polo nam\" --cost 85000 --packaging 5000 --affiliate 10 --ads-percent 12 --return-rate 5 --return-shipping 25000 --target-mode margin --target 20",
      "  Audit existing price:",
      "    node pricing-calc.mjs --mode audit --price 199000 --platform shopee --product \"áo polo\" --cost 85000 --seller-discount 10 --affiliate 8",
      "  Compare across platforms:",
      "    node pricing-calc.mjs --compare-platforms --product \"áo polo\" --cost 85000 --target 20",
      "  Discount / Flash Sale sweep:",
      "    node pricing-calc.mjs --mode audit --price 250000 --discount-sweep 0,5,10,15,20 --platform tiktok --product \"áo polo\" --cost 85000",
    ].join("\n"));
    return;
  }

  if (typeof flags.search === "string") {
    const platform = typeof flags.platform === "string" ? flags.platform : null;
    const shopType = flags["shop-type"] === "mall" ? "mall" : "marketplace";
    const limit = numFlag(flags, "limit", 10);
    const hits = searchCategories(flags.search, { platform, shopType, limit });
    if (format === "json") {
      console.log(JSON.stringify({ version: FEE_DATA_VERSION, query: flags.search, results: hits }, null, 2));
      return;
    }
    if (!hits.length) {
      console.log(`Không tìm thấy ngành hàng khớp với "${flags.search}".`);
      return;
    }
    console.log(`## Kết quả tra cứu ngành hàng ("${flags.search}") — Dữ liệu ${FEE_DATA_VERSION}\n`);
    console.log("| ID | Sàn | Ngành cấp 1 → 2 → 3 | Shop thường | Mall |");
    console.log("|---|---|---|---:|---:|");
    for (const { category } of hits) {
      const mkt = category.marketplaceRate === null ? "—" : `${category.marketplaceRate}%`;
      const mall = category.mallRate === null ? "—" : `${category.mallRate}%`;
      console.log(`| \`${category.id}\` | ${category.platform} | ${getCategoryLabel(category)} | ${mkt} | ${mall} |`);
    }
    return;
  }

  const baseInput = buildInputFromFlags(flags);
  const productName = typeof flags.product === "string" ? flags.product : "";
  const mode = flags.mode === "audit" ? "audit" : "target";
  const auditPrice = numFlag(flags, "price", 0);
  const target = {
    mode: flags["target-mode"] === "fixed" ? "fixed" : "margin",
    value: numFlag(flags, "target", 20),
    roundingStep: numFlag(flags, "rounding", 1000),
  };

  if (flags["compare-platforms"]) {
    const channels = [
      { label: "Shopee thường", platform: "shopee", shopType: "marketplace" },
      { label: "Shopee Mall", platform: "shopee", shopType: "mall" },
      { label: "TikTok thường", platform: "tiktok", shopType: "marketplace" },
      { label: "TikTok Mall", platform: "tiktok", shopType: "mall" },
      { label: "Đơn ngoài", platform: "external", shopType: "marketplace" },
    ];
    const rows = channels.map((channel) => {
      const allowed = new Set(getAvailablePrograms(channel.platform, channel.shopType).map((p) => p.id));
      const scoped = {
        ...baseInput,
        platform: channel.platform,
        shopType: channel.shopType,
        categoryId: channel.platform === baseInput.platform ? baseInput.categoryId : "",
        enabledProgramIds: baseInput.enabledProgramIds.filter((id) => allowed.has(id)),
      };
      const { categoryId } = resolveCategoryForInput(scoped, productName);
      scoped.categoryId = categoryId;
      const profile = getFeeProfile(scoped.platform, scoped.shopType, scoped.categoryId);
      const result = calculatePricing(scoped, mode, auditPrice, target);
      return { ...channel, categoryId, profile, result };
    });
    if (format === "json") {
      console.log(JSON.stringify({ version: FEE_DATA_VERSION, mode, target, rows }, null, 2));
      return;
    }
    console.log(`## So sánh định giá đa sàn${productName ? ` — ${productName}` : ""} (Dữ liệu ${FEE_DATA_VERSION})\n`);
    console.log("| Kênh bán | Phí HH + GD + Đơn | Giá đề xuất / Kiểm toán | Giá hòa vốn | Lãi kỳ vọng/đơn | Biên ròng | Break-Even ROAS |");
    console.log("|---|---:|---:|---:|---:|---:|---:|");
    for (const row of rows) {
      const ev = row.result.evaluation;
      const feeSummary = `${row.profile.commissionRate}% + ${row.profile.transactionRate}%${row.profile.orderProcessingFee ? ` + ${fmtVnd(row.profile.orderProcessingFee)}` : ""}`;
      const priceCol = mode === "target" ? fmtVnd(row.result.targetPrice) : fmtVnd(ev.listPrice);
      const roas = ev.breakEvenRoas === null ? "N/A" : `${ev.breakEvenRoas.toFixed(2)}x`;
      console.log(`| ${row.label} | ${feeSummary} | **${priceCol}** | ${fmtVnd(row.result.breakEvenPrice)} | ${fmtVnd(ev.expectedProfitPerOrder)} | ${fmtPct(ev.expectedMargin)} | ${roas} |`);
    }
    return;
  }

  const { categoryId, detected } = resolveCategoryForInput(baseInput, productName);
  const input = { ...baseInput, categoryId };
  const profile = getFeeProfile(input.platform, input.shopType, input.categoryId);

  if (typeof flags["discount-sweep"] === "string") {
    const discounts = flags["discount-sweep"]
      .split(",")
      .map((item) => Number(item.trim()))
      .filter((value) => Number.isFinite(value) && value >= 0 && value <= 100);
    const listPrice = mode === "audit" ? auditPrice : (calculatePricing(input, "target", 0, target).targetPrice ?? 0);
    const scenarios = discounts.map((sellerDiscountRate) => {
      const varied = { ...input, sellerDiscountRate };
      const evaluation = evaluatePrice(varied, listPrice);
      return { sellerDiscountRate, evaluation };
    });
    if (format === "json") {
      console.log(JSON.stringify({ version: FEE_DATA_VERSION, profile, listPrice, scenarios }, null, 2));
      return;
    }
    console.log(`## Quét kịch bản giảm giá shop (Giá niêm yết ${fmtVnd(listPrice)} · \`${profile.categoryId}\`)\n`);
    console.log("| Giảm giá shop | Giá khách mua SP | Tổng phí sàn | Tiền về ví | Lãi kỳ vọng/đơn | Biên ròng | Trạng thái |");
    console.log("|---:|---:|---:|---:|---:|---:|---|");
    for (const { sellerDiscountRate, evaluation: ev } of scenarios) {
      const status = ev.expectedProfitPerOrder < 0 ? "LỖ" : ev.expectedMargin < 10 ? "Mỏng" : "An toàn";
      console.log(`| ${sellerDiscountRate}% | ${fmtVnd(ev.customerProductPayment)} | ${fmtVnd(ev.platformFees)} | ${fmtVnd(ev.payout)} | ${fmtVnd(ev.expectedProfitPerOrder)} | ${fmtPct(ev.expectedMargin)} | ${status} |`);
    }
    return;
  }

  const result = calculatePricing(input, mode, auditPrice, target);
  if (format === "json") {
    console.log(JSON.stringify({ version: FEE_DATA_VERSION, input, profile, detected, mode, target, result }, null, 2));
    return;
  }
  console.log(formatSingleReport({ input, profile, detected, mode, target, result }));
}

function isMainModule() {
  if (!process.argv[1]) return false;
  const self = resolve(fileURLToPath(import.meta.url));
  const invoked = resolve(process.argv[1]);
  return process.platform === "win32" ? self.toLowerCase() === invoked.toLowerCase() : self === invoked;
}

if (isMainModule()) {
  runCli();
}
