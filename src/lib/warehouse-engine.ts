export type WarehousePlatform = "tiktok" | "shopee";
export type WarehouseIndustry = "general" | "cosmetics" | "tpbvsk";
export type FefoTier = "green" | "yellow" | "orange" | "red";

export type WarehouseOrderStage =
  | "waiting_pack"
  | "packed_video"
  | "handed_over"
  | "sla_risk";

export type WarehouseReturnReason =
  | "bom_nguyen_seal"
  | "damaged_leak"
  | "broken_seal"
  | "wrong_or_swap"
  | "allergy_p0";

export type WarehouseReturnDecision =
  | "restock_pending_qc"
  | "quarantine_locked"
  | "claim_submitted";

export interface WarehouseLot {
  id: string;
  demo?: boolean;
  skuCode: string;
  skuName: string;
  spec: string;
  batchNo: string;
  expiryDate: string;
  posStock: number;
  channelStock: number;
  reservedOrders: number;
  dailySalesAvg: number;
  leadTimeDays: number;
  note: string;
}

export interface WarehouseSlaOrder {
  id: string;
  demo?: boolean;
  orderCode: string;
  skuSummary: string;
  suggestedBatch: string;
  cutoffSla: string;
  carrier: string;
  stage: WarehouseOrderStage;
  packVideoRef: string;
}

export interface WarehouseReturnCase {
  id: string;
  demo?: boolean;
  orderCode: string;
  returnTracking: string;
  skuAndBatch: string;
  reason: WarehouseReturnReason;
  sealIntact: boolean;
  decision: WarehouseReturnDecision;
  unboxVideoRef: string;
  claimDeadlineNote: string;
}

export interface WarehouseRulesConfig {
  lowStockThreshold: number;
  crossChannelBufferPerSite: number;
  cutoffTimeNote: string;
  saleMultiplier: number;
  packingSopLocked: string;
  customWarehouseNote?: string;
}

export interface WarehouseStudioState {
  version: 1;
  lots: WarehouseLot[];
  orders: WarehouseSlaOrder[];
  returns: WarehouseReturnCase[];
  rules: WarehouseRulesConfig;
}

export interface WarehouseBotContext {
  platform: WarehousePlatform;
  industry: WarehouseIndustry;
  brandKey: "generic";
  brandLabel: string;
  headerTitle: string;
  headerSubtitle: string;
  redStopMonths: number;
  orangeWarnMonths: number;
  yellowWatchMonths: number;
  slaBadgeLabel: string;
  claimWindowLabel: string;
  lockedPackingFirewall: string;
  cskhBotMention: string;
  zaloAlertBotMention: string;
  peerWarehouseBotMention: string | null;
}

const STORAGE_PREFIX = "bigman_warehouse_studio_v2:";
export const WAREHOUSE_MEMORY_PATH = "memory/warehouse-studio.md";

const GENERAL_PACKING_SOP =
  "QUY CHUẨN ĐÓNG GÓI ĐA NGÀNH 4 BƯỚC & TƯỜNG LỬA VÙNG B: (1) Đối chiếu đúng Mã SKU, phân loại (màu/size/quy cách) & số lượng -> (2) Bọc lót sạch sẽ, niêm phong kiện hàng chắc chắn -> (3) Thiệp cảm ơn/đổi trả sạch luật (CẤM chèn SĐT/Zalo/QR kéo giao dịch ngoài sàn) -> (4) Quay video đóng gói & mở hộp hàng hoàn rõ sản phẩm + mã vận đơn, lưu trữ >= 30 ngày để đối soát khiếu nại.";

const COSMETICS_PACKING_SOP =
  "QUY CHUẨN ĐÓNG GÓI CHAI LỌ MỸ PHẨM 5 BƯỚC & TƯỜNG LỬA VÙNG B (KHÓA CỨNG): (1) Soi đúng SKU, dung tích, nguyên seal & lô FEFO còn hạn >= 3 tháng -> (2) Dán cố định vòi pump/nắp vặn & bọc túi zip chống rò rỉ -> (3) Quấn xốp chống sốc 2-3 lớp (tách riêng lọ thủy tinh/ống tinh chất) -> (4) Thiệp HDSD sạch luật (CẤM chèn SĐT/Zalo/QR mua ngoài sàn) -> (5) Quay video đóng gói liền mạch rõ sản phẩm + mã vận đơn, lưu trữ >= 30 ngày. CẤM 100% nhập lại kho bán hàng rách seal, biến chất hoặc hoàn do kích ứng da (P0).";

const TPBVSK_PACKING_SOP =
  "QUY CHUẨN ĐÓNG GÓI & BẢO QUẢN TPBVSK 5 BƯỚC & VÙNG B (KHÓA CỨNG): Lưu kho khô mát, tránh nắng/ẩm. (1) Soi đúng SKU, quy cách (hộp/vỉ/viên), tem phụ Tiếng Việt, nguyên seal & lô FEFO còn hạn >= 4 tháng -> (2) Bọc túi chống ẩm/túi zip bảo vệ vỏ hộp -> (3) Quấn xốp hơi 2-3 lớp chống móp hộp/vỡ lọ -> (4) Thiệp sạch luật (CẤM QR/SĐT kéo giao dịch ngoài sàn) -> (5) Quay video đóng gói & khui hoàn 6 mặt rõ seal + mã vận đơn, lưu >= 30 ngày. CẤM 100% nhập lại kho bán hộp/vỉ rách seal, thủng vỉ, ẩm mốc hoặc hoàn do phản ứng bất lợi (P0).";

export function buildEffectivePackingRules(
  ctx: Pick<WarehouseBotContext, "lockedPackingFirewall">,
  customWarehouseNote?: string,
): string {
  const extra = customWarehouseNote?.trim();
  return extra
    ? `${ctx.lockedPackingFirewall} Ghi chú riêng của kho: ${extra}`
    : ctx.lockedPackingFirewall;
}

export function detectWarehouseBotContext(botMeta: {
  name?: string;
  title?: string;
  soul?: string;
}): WarehouseBotContext {
  const nameAndTitle = `${botMeta.name ?? ""} ${botMeta.title ?? ""}`.toLowerCase();
  const fullText = `${nameAndTitle} ${botMeta.soul ?? ""}`.toLowerCase();
  const platform: WarehousePlatform = nameAndTitle.includes("shopee") ? "shopee" : "tiktok";
  const isTpbvsk =
    fullText.includes("tpbvsk") ||
    fullText.includes("thực phẩm bảo vệ sức khỏe") ||
    fullText.includes("thực phẩm chức năng") ||
    fullText.includes("vitamin");
  const isCosmetics =
    !isTpbvsk &&
    (fullText.includes("mỹ phẩm") ||
      fullText.includes("cosmetics") ||
      fullText.includes("skincare") ||
      fullText.includes("dưỡng da"));
  const industry: WarehouseIndustry = isTpbvsk
    ? "tpbvsk"
    : isCosmetics
      ? "cosmetics"
      : "general";

  const brandLabel = platform === "shopee" ? "Shopee Kho Vận" : "TikTok Shop Kho Vận";
  const cskhBotMention = platform === "shopee" ? "Bộ phận CSKH Shopee" : "Bộ phận CSKH TikTok";
  const hasDualChannelMention =
    fullText.includes("đa sàn") || fullText.includes("2 sàn") || fullText.includes("pos chung");
  const peerWarehouseBotMention = hasDualChannelMention
    ? platform === "shopee"
      ? "Bộ phận Kho Vận TikTok"
      : "Bộ phận Kho Vận Shopee"
    : null;

  const headerTitle =
    industry === "general"
      ? platform === "shopee"
        ? "Quản Trị Kho Vận, Tồn Kho Đa Sàn & Chống Sao Quả Tạ Shopee"
        : "Quản Trị Kho Vận, Tồn Kho Đa Sàn & SLA Giao Hàng TikTok Shop"
      : platform === "shopee"
        ? "Quản Trị Kho Vận, Lô FEFO & Chống Sao Quả Tạ Shopee"
        : "Quản Trị Kho Vận, Lô FEFO & SLA Giao Hàng TikTok Shop";

  const headerSubtitle =
    industry === "tpbvsk"
      ? "Kiểm soát lô & HSD TPBVSK (ngưng xuất < 4 tháng), cân đối tồn đệm POS đa sàn, giữ SLA & cách ly hàng hoàn rách seal."
      : industry === "cosmetics"
        ? "Kiểm soát số lô & HSD theo FEFO (ngưng xuất < 3 tháng), bám hạn bàn giao SLA, đóng gói chống vỡ & cách ly hàng hoàn mở seal."
        : "Đồng bộ tồn kho SKU/phân loại, dự báo đứt hàng (DOI/ROP), bám hạn bàn giao SLA & kiểm tra QC hàng hoàn nhập kho.";

  const lockedPackingFirewall =
    industry === "tpbvsk"
      ? TPBVSK_PACKING_SOP
      : industry === "cosmetics"
        ? COSMETICS_PACKING_SOP
        : GENERAL_PACKING_SOP;

  return {
    platform,
    industry,
    brandKey: "generic",
    brandLabel,
    headerTitle,
    headerSubtitle,
    redStopMonths: industry === "tpbvsk" ? 4 : 3,
    orangeWarnMonths: 6,
    yellowWatchMonths: 12,
    slaBadgeLabel:
      platform === "shopee"
        ? "Chuẩn Shopee: LSR < 2% · NFR < 2% (Tránh Sao Quả Tạ)"
        : "Chuẩn TikTok Shop: LDR < 2% · Hủy lỗi shop < 1%",
    claimWindowLabel: platform === "shopee" ? "24–48 giờ" : "24 giờ",
    lockedPackingFirewall,
    cskhBotMention,
    zaloAlertBotMention: "@Trợ Lý Báo Cáo & Cảnh Báo Zalo",
    peerWarehouseBotMention,
  };
}

export interface FefoEvaluation {
  tier: FefoTier;
  monthsLeft: number | null;
  label: string;
  canSell: boolean;
}

export function evaluateFefoLot(
  expiryDate: string,
  ctx: Pick<WarehouseBotContext, "redStopMonths" | "orangeWarnMonths" | "yellowWatchMonths"> & {
    industry?: WarehouseIndustry;
  },
  nowMs = Date.now(),
): FefoEvaluation {
  const trimmed = expiryDate.trim();
  const parsedMs = /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
    ? Date.parse(`${trimmed}T00:00:00Z`)
    : Number.NaN;
  if (!Number.isFinite(parsedMs)) {
    const requiresExpiry = ctx.industry === "cosmetics" || ctx.industry === "tpbvsk";
    if (!requiresExpiry) {
      return {
        tier: "green",
        monthsLeft: null,
        label: "Không áp dụng HSD · Mở bán",
        canSell: true,
      };
    }
    return {
      tier: "red",
      monthsLeft: null,
      label: "Chưa rõ HSD · Tạm khóa",
      canSell: false,
    };
  }
  const monthsLeft = Math.round(((parsedMs - nowMs) / (30.4375 * 86_400_000)) * 10) / 10;
  if (monthsLeft < ctx.redStopMonths) {
    return {
      tier: "red",
      monthsLeft,
      label: `ĐỎ · Ngưng xuất (${monthsLeft} tháng)`,
      canSell: false,
    };
  }
  if (monthsLeft < ctx.orangeWarnMonths) {
    return {
      tier: "orange",
      monthsLeft,
      label: `CAM · Cận date (${monthsLeft} tháng)`,
      canSell: true,
    };
  }
  if (monthsLeft <= ctx.yellowWatchMonths) {
    return {
      tier: "yellow",
      monthsLeft,
      label: `VÀNG · Ưu tiên đẩy (${monthsLeft} tháng)`,
      canSell: true,
    };
  }
  return {
    tier: "green",
    monthsLeft,
    label: `XANH · Chuẩn FEFO (${monthsLeft} tháng)`,
    canSell: true,
  };
}

export interface LotInventoryMetrics {
  sellableStock: number;
  doiDays: number | null;
  safetyStock: number;
  rop: number;
}

export function lotEffectiveStock(lot: Pick<WarehouseLot, "posStock" | "channelStock">): number {
  return lot.posStock > 0 ? lot.posStock : lot.channelStock;
}

export function computeLotInventoryMetrics(
  lot: Pick<WarehouseLot, "channelStock" | "reservedOrders" | "dailySalesAvg" | "leadTimeDays">,
  fefo: Pick<FefoEvaluation, "canSell">,
  saleMultiplier = 1,
): LotInventoryMetrics {
  const sellableStock = fefo.canSell ? Math.max(0, lot.channelStock - lot.reservedOrders) : 0;
  const effectiveDaily = Math.max(0, lot.dailySalesAvg * Math.max(1, saleMultiplier));
  const doiDays = effectiveDaily > 0 ? Math.floor(sellableStock / effectiveDaily) : null;
  const leadDays = Math.max(1, lot.leadTimeDays);
  const safetyStock = Math.ceil(effectiveDaily * Math.max(1, Math.round(leadDays * 0.5)));
  const rop = Math.ceil(effectiveDaily * leadDays + safetyStock);
  return { sellableStock, doiDays, safetyStock, rop };
}

export function isUnsafeReturnForRestock(
  reason: WarehouseReturnReason,
  sealIntact: boolean,
  industry: WarehouseIndustry = "general",
): boolean {
  if (reason === "allergy_p0" || reason === "damaged_leak" || reason === "wrong_or_swap") {
    return true;
  }
  if (industry === "general") {
    return false;
  }
  return !sealIntact || reason !== "bom_nguyen_seal";
}

export function enforceReturnQuarantine(
  item: WarehouseReturnCase,
  industry: WarehouseIndustry = "general",
): WarehouseReturnCase {
  if (
    isUnsafeReturnForRestock(item.reason, item.sealIntact, industry) &&
    item.decision === "restock_pending_qc"
  ) {
    return { ...item, decision: "quarantine_locked" };
  }
  return item;
}

export function suggestFefoBatchForLots(
  lots: readonly WarehouseLot[],
  ctx: Pick<WarehouseBotContext, "redStopMonths" | "orangeWarnMonths" | "yellowWatchMonths"> & {
    industry?: WarehouseIndustry;
  },
  skuQuery?: string,
  nowMs = Date.now(),
): string {
  const q = (skuQuery ?? "").trim().toLowerCase();
  const candidates = lots
    .filter((lot) => {
      if (
        q &&
        !lot.skuName.toLowerCase().includes(q) &&
        !lot.skuCode.toLowerCase().includes(q)
      ) {
        return false;
      }
      const fefo = evaluateFefoLot(lot.expiryDate, ctx, nowMs);
      const { sellableStock } = computeLotInventoryMetrics(lot, fefo);
      return fefo.canSell && sellableStock > 0;
    })
    .sort((a, b) => {
      if (!a.expiryDate && !b.expiryDate) return 0;
      if (!a.expiryDate) return 1;
      if (!b.expiryDate) return -1;
      return a.expiryDate.localeCompare(b.expiryDate);
    });
  return candidates[0]?.batchNo || candidates[0]?.skuCode || "Kiểm tra tồn kho";
}

export function createDefaultWarehouseStudioState(
  botMeta: { name?: string; title?: string; soul?: string },
): WarehouseStudioState {
  const ctx = detectWarehouseBotContext(botMeta);
  const cutoffTimeNote =
    ctx.platform === "shopee"
      ? "Ca sáng trước 11:30 · Ca chiều trước 16:30 (Giữ LSR < 2%, NFR < 2%)"
      : "Bàn giao ĐVVC trước 17:00 hàng ngày (Giữ LDR < 2%, Hủy < 1%)";

  return {
    version: 1,
    lots: [],
    orders: [],
    returns: [],
    rules: {
      lowStockThreshold: 15,
      crossChannelBufferPerSite: 2,
      cutoffTimeNote,
      saleMultiplier: 1,
      packingSopLocked: ctx.lockedPackingFirewall,
      customWarehouseNote: "",
    },
  };
}

function normalizeWarehouseState(
  parsed: Partial<WarehouseStudioState> | null | undefined,
  fallback: WarehouseStudioState,
  ctx: Pick<WarehouseBotContext, "lockedPackingFirewall" | "industry">,
): WarehouseStudioState | null {
  if (
    !parsed ||
    parsed.version !== 1 ||
    !Array.isArray(parsed.lots) ||
    !Array.isArray(parsed.orders) ||
    !Array.isArray(parsed.returns)
  ) {
    return null;
  }
  const customWarehouseNote = parsed.rules?.customWarehouseNote ?? "";
  return {
    version: 1,
    lots: parsed.lots,
    orders: parsed.orders,
    returns: parsed.returns.map((item) => enforceReturnQuarantine(item, ctx.industry)),
    rules: {
      ...fallback.rules,
      ...parsed.rules,
      customWarehouseNote,
      packingSopLocked: buildEffectivePackingRules(ctx, customWarehouseNote),
    },
  };
}

export function readLocalWarehouseStudioState(
  botId: string,
  botMeta: { name?: string; title?: string; soul?: string },
): WarehouseStudioState {
  const ctx = detectWarehouseBotContext(botMeta);
  const fallback = createDefaultWarehouseStudioState(botMeta);
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${botId}`);
    if (!raw) return fallback;
    return normalizeWarehouseState(JSON.parse(raw) as Partial<WarehouseStudioState>, fallback, ctx) ?? fallback;
  } catch {
    return fallback;
  }
}

export function writeLocalWarehouseStudioState(
  botId: string,
  state: WarehouseStudioState,
): void {
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${botId}`, JSON.stringify(state));
  } catch {}
}

export function serializeWarehouseMemoryDoc(
  botName: string,
  state: WarehouseStudioState,
  botMeta: { name?: string; title?: string; soul?: string } = { name: botName },
  nowMs = Date.now(),
): string {
  const ctx = detectWarehouseBotContext(botMeta);
  const normalizedReturns = state.returns.map((item) => enforceReturnQuarantine(item, ctx.industry));
  const effectiveRules: WarehouseRulesConfig = {
    ...state.rules,
    packingSopLocked: buildEffectivePackingRules(ctx, state.rules.customWarehouseNote),
  };
  const cleanState: WarehouseStudioState = {
    ...state,
    version: 1,
    returns: normalizedReturns,
    rules: effectiveRules,
  };

  let redCount = 0;
  let orangeCount = 0;
  let lowStockCount = 0;
  let totalSellable = 0;
  for (const lot of cleanState.lots) {
    const fefo = evaluateFefoLot(lot.expiryDate, ctx, nowMs);
    const metrics = computeLotInventoryMetrics(lot, fefo, cleanState.rules.saleMultiplier);
    totalSellable += metrics.sellableStock;
    if (fefo.tier === "red") redCount += 1;
    if (fefo.tier === "orange") orangeCount += 1;
    if (lotEffectiveStock(lot) < cleanState.rules.lowStockThreshold) lowStockCount += 1;
  }
  const waitingOrders = cleanState.orders.filter(
    (o) => o.stage === "waiting_pack" || o.stage === "sla_risk",
  ).length;
  const slaRiskOrders = cleanState.orders.filter((o) => o.stage === "sla_risk").length;
  const quarantinedReturns = cleanState.returns.filter(
    (r) => r.decision === "quarantine_locked",
  ).length;

  return [
    "---",
    `title: Dữ liệu Bảng Kho Vận — ${botName}`,
    "aliases: [kho vận, tồn kho pos, tồn kho đa sàn, đơn trễ sla, hàng hoàn, sao quả tạ]",
    "---",
    "",
    `- Tồn kho (${cleanState.lots.length} mã/lô · Tổng khả dụng ${totalSellable}): Ngưng xuất ${redCount} · Cận date ${orangeCount} · Tồn thấp (< ${cleanState.rules.lowStockThreshold}) ${lowStockCount}`,
    `- Đơn hàng & SLA (${cleanState.orders.length} đơn theo dõi): Chờ đóng/bàn giao ${waitingOrders} đơn · Nguy cơ trễ SLA ${slaRiskOrders} đơn`,
    `- Hàng hoàn & Cách ly (${cleanState.returns.length} kiện): Đang khóa cách ly ${quarantinedReturns} kiện`,
    `- Quy chuẩn đóng gói & an toàn: ${effectiveRules.packingSopLocked}`,
    "",
    "```json",
    JSON.stringify(cleanState, null, 2),
    "```",
    "",
  ].join("\n");
}

export function parseWarehouseMemoryDoc(
  markdown: string,
  botMeta: { name?: string; title?: string; soul?: string },
): WarehouseStudioState | null {
  const match = /```json\s*([\s\S]*?)```/.exec(markdown);
  if (!match?.[1]) return null;
  try {
    const ctx = detectWarehouseBotContext(botMeta);
    const fallback = createDefaultWarehouseStudioState(botMeta);
    return normalizeWarehouseState(
      JSON.parse(match[1]) as Partial<WarehouseStudioState>,
      fallback,
      ctx,
    );
  } catch {
    return null;
  }
}
