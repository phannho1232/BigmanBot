export type WarehousePlatform = "tiktok" | "shopee";
export type WarehouseIndustry = "cosmetics" | "tpbvsk";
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
  brandKey: "kangnam" | "ronas" | "eundan" | "generic";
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

const STORAGE_PREFIX = "bigman_warehouse_studio_v1:";
export const WAREHOUSE_MEMORY_PATH = "memory/warehouse-studio.md";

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
  const isEundan = fullText.includes("eundan");
  const isTpbvsk = isEundan || fullText.includes("tpbvsk") || fullText.includes("vitamin");
  const industry: WarehouseIndustry = isTpbvsk ? "tpbvsk" : "cosmetics";

  let brandKey: WarehouseBotContext["brandKey"] = "generic";
  let brandLabel = platform === "shopee" ? "Shopee Kho Vận" : "TikTok Shop Kho Vận";
  let cskhBotMention = platform === "shopee" ? "Bộ phận CSKH Shopee" : "Bộ phận CSKH TikTok";
  let peerWarehouseBotMention: string | null = null;

  if (fullText.includes("kangnam")) {
    brandKey = "kangnam";
    brandLabel = `${platform === "shopee" ? "Shopee" : "TikTok Shop"} · Mỹ phẩm Kangnam`;
    cskhBotMention =
      platform === "shopee" ? "@CSKH · Shopee Kangnam" : "@CSKH · TikTok Kangnam";
  } else if (fullText.includes("ronas")) {
    brandKey = "ronas";
    brandLabel = `${platform === "shopee" ? "Shopee" : "TikTok Shop"} · Mỹ phẩm Ronas`;
    cskhBotMention =
      platform === "shopee" ? "@CSKH · Shopee Ronas" : "@CSKH · TikTok Ronas";
  } else if (isEundan) {
    brandKey = "eundan";
    brandLabel = `${platform === "shopee" ? "Shopee" : "TikTok Shop"} · Eundan (TPBVSK)`;
    cskhBotMention =
      platform === "shopee" ? "@CSKH · Shopee Eundan" : "@CSKH · TikTok Eundan";
    peerWarehouseBotMention =
      platform === "shopee"
        ? "@Kho Vận · TikTok Eundan"
        : "@Kho Vận · Shopee Eundan";
  }

  return {
    platform,
    industry,
    brandKey,
    brandLabel,
    headerTitle:
      platform === "shopee"
        ? "Quản Trị Kho Vận, Lô FEFO & Chống Sao Quả Tạ Shopee"
        : "Quản Trị Kho Vận, Lô FEFO & SLA Giao Hàng TikTok Shop",
    headerSubtitle:
      isEundan
        ? "Kiểm soát lô & HSD Vitamin (ngưng xuất < 4 tháng), cân đối tồn đệm POS 2 sàn TikTok ↔ Shopee, giữ SLA & cách ly hàng hoàn rách seal."
        : "Kiểm soát số lô & HSD Mỹ phẩm theo FEFO (ngưng xuất < 3 tháng), bám hạn bàn giao SLA, đóng gói 5 bước & cách ly hàng hoàn mở seal.",
    redStopMonths: industry === "tpbvsk" ? 4 : 3,
    orangeWarnMonths: 6,
    yellowWatchMonths: 12,
    slaBadgeLabel:
      platform === "shopee"
        ? "Chuẩn Shopee: LSR < 2% · NFR < 2% (Tránh Sao Quả Tạ)"
        : "Chuẩn TikTok Shop: LDR < 2% · Hủy lỗi shop < 1%",
    claimWindowLabel: platform === "shopee" ? "24–48 giờ" : "24 giờ",
    lockedPackingFirewall:
      industry === "tpbvsk" ? TPBVSK_PACKING_SOP : COSMETICS_PACKING_SOP,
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
  ctx: Pick<WarehouseBotContext, "redStopMonths" | "orangeWarnMonths" | "yellowWatchMonths">,
  nowMs = Date.now(),
): FefoEvaluation {
  const trimmed = expiryDate.trim();
  const parsedMs = /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
    ? Date.parse(`${trimmed}T00:00:00Z`)
    : Number.NaN;
  if (!Number.isFinite(parsedMs)) {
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
): boolean {
  return !sealIntact || reason !== "bom_nguyen_seal";
}

export function enforceReturnQuarantine(item: WarehouseReturnCase): WarehouseReturnCase {
  if (isUnsafeReturnForRestock(item.reason, item.sealIntact) && item.decision === "restock_pending_qc") {
    return { ...item, decision: "quarantine_locked" };
  }
  return item;
}

export function suggestFefoBatchForLots(
  lots: readonly WarehouseLot[],
  ctx: Pick<WarehouseBotContext, "redStopMonths" | "orangeWarnMonths" | "yellowWatchMonths">,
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
    .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
  return candidates[0]?.batchNo ?? "Kiểm tra lô tồn";
}

function addMonthsIso(baseMs: number, months: number): string {
  const d = new Date(baseMs);
  d.setUTCMonth(d.getUTCMonth() + months);
  return d.toISOString().slice(0, 10);
}

export function createDefaultWarehouseStudioState(
  botMeta: { name?: string; title?: string; soul?: string },
  nowMs = Date.now(),
): WarehouseStudioState {
  const ctx = detectWarehouseBotContext(botMeta);

  if (ctx.brandKey === "eundan" && ctx.platform === "shopee") {
    return {
      version: 1,
      lots: [
        {
          id: "lot-sped-1",
          demo: true,
          skuCode: "ED-C1000-120",
          skuName: "Hộp Vitamin C Eundan 1000mg Hàn Quốc",
          spec: "Hộp 120 viên (12 vỉ nhôm)",
          batchNo: "LOT-ED2604A",
          expiryDate: addMonthsIso(nowMs, 16),
          posStock: 42,
          channelStock: 20,
          reservedOrders: 3,
          dailySalesAvg: 4,
          leadTimeDays: 5,
          note: "Dữ liệu mẫu · Kho POS chung 2 sàn với TikTok Eundan",
        },
        {
          id: "lot-sped-2",
          demo: true,
          skuCode: "ED-C1000-CB2",
          skuName: "Combo 2 Hộp Vitamin C Eundan 1000mg",
          spec: "Combo 2 Hộp × 120 viên",
          batchNo: "LOT-ED2509B",
          expiryDate: addMonthsIso(nowMs, 5),
          posStock: 12,
          channelStock: 5,
          reservedOrders: 1,
          dailySalesAvg: 2,
          leadTimeDays: 5,
          note: "Dữ liệu mẫu · Tồn POS < 15 (giữ đệm 3 hộp/sàn) & cận date 5 tháng",
        },
      ],
      orders: [
        {
          id: "ord-sped-1",
          demo: true,
          orderCode: "SP2612128841VN",
          skuSummary: "1× Hộp Vitamin C Eundan 1000mg (120v)",
          suggestedBatch: "LOT-ED2604A",
          cutoffSla: "Hôm nay · 16:00 (SPX Express)",
          carrier: "SPX Express",
          stage: "waiting_pack",
          packVideoRef: "Chờ quay 6 mặt",
        },
      ],
      returns: [
        {
          id: "ret-sped-1",
          demo: true,
          orderCode: "SP2612093310VN",
          returnTracking: "SPXVN069182731",
          skuAndBatch: "Hộp Vitamin C Eundan 120v · LOT-ED2509B",
          reason: "broken_seal",
          sealIntact: false,
          decision: "quarantine_locked",
          unboxVideoRef: "VID-UNBOX-1209A",
          claimDeadlineNote: "Còn 18h nộp khiếu nại Shopee",
        },
      ],
      rules: {
        lowStockThreshold: 15,
        crossChannelBufferPerSite: 3,
        cutoffTimeNote: "Ca sáng trước 11:30 · Ca chiều trước 16:30 (Giữ LSR < 2%, NFR < 2%)",
        saleMultiplier: 1,
        packingSopLocked: ctx.lockedPackingFirewall,
        customWarehouseNote: "",
      },
    };
  }

  if (ctx.brandKey === "eundan") {
    return {
      version: 1,
      lots: [
        {
          id: "lot-tted-1",
          demo: true,
          skuCode: "ED-C1000-120",
          skuName: "Vitamin C Eundan Hàn Quốc 1000mg (Hộp 120 Viên)",
          spec: "Hộp 120 viên (vỉ bạc)",
          batchNo: "LOT-ED2604A",
          expiryDate: addMonthsIso(nowMs, 16),
          posStock: 42,
          channelStock: 22,
          reservedOrders: 4,
          dailySalesAvg: 5,
          leadTimeDays: 5,
          note: "Dữ liệu mẫu · Kho POS chung 2 sàn với Shopee Eundan",
        },
        {
          id: "lot-tted-2",
          demo: true,
          skuCode: "ED-C1000-CB2",
          skuName: "Combo 2 Hộp Vitamin C Eundan 1000mg",
          spec: "Combo 2 Hộp × 120 viên",
          batchNo: "LOT-ED2509B",
          expiryDate: addMonthsIso(nowMs, 5),
          posStock: 12,
          channelStock: 4,
          reservedOrders: 1,
          dailySalesAvg: 2,
          leadTimeDays: 5,
          note: "Dữ liệu mẫu · Tồn POS < 15 (giữ đệm 3 hộp/sàn)",
        },
      ],
      orders: [
        {
          id: "ord-tted-1",
          demo: true,
          orderCode: "TT579920184712",
          skuSummary: "1× Vitamin C Eundan 1000mg (120v)",
          suggestedBatch: "LOT-ED2604A",
          cutoffSla: "Hôm nay · 17:00 (J&T TikTok)",
          carrier: "J&T Express",
          stage: "waiting_pack",
          packVideoRef: "Chờ đóng gói",
        },
      ],
      returns: [
        {
          id: "ret-tted-1",
          demo: true,
          orderCode: "TT579811029384",
          returnTracking: "JT8499201123",
          skuAndBatch: "Vitamin C Eundan 120v · LOT-ED2604A",
          reason: "bom_nguyen_seal",
          sealIntact: true,
          decision: "restock_pending_qc",
          unboxVideoRef: "VID-UNBOX-1210T",
          claimDeadlineNote: "Khách không nhận · Nguyên màng co",
        },
      ],
      rules: {
        lowStockThreshold: 15,
        crossChannelBufferPerSite: 3,
        cutoffTimeNote: "Bàn giao trước 17:00 hàng ngày (Giữ LDR < 2%, Hủy shop < 1%)",
        saleMultiplier: 1,
        packingSopLocked: ctx.lockedPackingFirewall,
        customWarehouseNote: "",
      },
    };
  }

  if (ctx.brandKey === "ronas") {
    return {
      version: 1,
      lots: [
        {
          id: "lot-rn-1",
          demo: true,
          skuCode: "RN-STEM-10A",
          skuName: "Tế Bào Gốc Thực Vật Phục Hồi Da Ronas",
          spec: "Hộp 10 ống × 2ml",
          batchNo: "LOT-RN2605K",
          expiryDate: addMonthsIso(nowMs, 18),
          posStock: 36,
          channelStock: 34,
          reservedOrders: 4,
          dailySalesAvg: 4,
          leadTimeDays: 4,
          note: "Dữ liệu mẫu · Ống thủy tinh cần quấn xốp 3 lớp",
        },
        {
          id: "lot-rn-2",
          demo: true,
          skuCode: "RN-MASK-5P",
          skuName: "Mặt Nạ Cấp Ẩm Phục Hồi Ronas Stem Cell",
          spec: "Hộp 5 miếng",
          batchNo: "LOT-RN2508M",
          expiryDate: addMonthsIso(nowMs, 4),
          posStock: 11,
          channelStock: 9,
          reservedOrders: 1,
          dailySalesAvg: 3,
          leadTimeDays: 4,
          note: "Dữ liệu mẫu · Cận date 4 tháng & tồn < 15",
        },
      ],
      orders: [
        {
          id: "ord-rn-1",
          demo: true,
          orderCode: "TT580192837465",
          skuSummary: "1× Tế Bào Gốc Ronas (Hộp 10 ống)",
          suggestedBatch: "LOT-RN2605K",
          cutoffSla: "Hôm nay · 17:00 (GHN TikTok)",
          carrier: "GHN",
          stage: "waiting_pack",
          packVideoRef: "Chờ đóng gói",
        },
      ],
      returns: [
        {
          id: "ret-rn-1",
          demo: true,
          orderCode: "TT579644321098",
          returnTracking: "GHN99281726",
          skuAndBatch: "Tế Bào Gốc Ronas · LOT-RN2605K",
          reason: "damaged_leak",
          sealIntact: false,
          decision: "quarantine_locked",
          unboxVideoRef: "VID-UNBOX-RN02",
          claimDeadlineNote: "Vỡ 1 ống do vận chuyển · Khiếu nại trong 24h",
        },
      ],
      rules: {
        lowStockThreshold: 15,
        crossChannelBufferPerSite: 2,
        cutoffTimeNote: "Bàn giao ĐVVC trước 17:00 hàng ngày (Giữ LDR < 2%, Hủy < 1%)",
        saleMultiplier: 1,
        packingSopLocked: ctx.lockedPackingFirewall,
        customWarehouseNote: "",
      },
    };
  }

  return {
    version: 1,
    lots: [
      {
        id: "lot-kn-1",
        demo: true,
        skuCode: "KN-SUN-50ML",
        skuName: "Kem Chống Nắng Phổ Rộng Kangnam",
        spec: "Tuýp 50ml",
        batchNo: "LOT-KN2606A",
        expiryDate: addMonthsIso(nowMs, 19),
        posStock: 54,
        channelStock: 50,
        reservedOrders: 5,
        dailySalesAvg: 6,
        leadTimeDays: 4,
        note: "Dữ liệu mẫu · Lô mới chuẩn FEFO",
      },
      {
        id: "lot-kn-2",
        demo: true,
        skuCode: "KN-SERUM-30ML",
        skuName: "Tinh Chất Dưỡng Sáng Cấp Ẩm Kangnam",
        spec: "Chai 30ml (vòi dropper)",
        batchNo: "LOT-KN2507S",
        expiryDate: addMonthsIso(nowMs, 4),
        posStock: 13,
        channelStock: 10,
        reservedOrders: 2,
        dailySalesAvg: 3,
        leadTimeDays: 4,
        note: "Dữ liệu mẫu · Cận date 4 tháng & tồn < 15",
      },
    ],
    orders: [
      {
        id: "ord-kn-1",
        demo: true,
        orderCode: "TT580011223344",
        skuSummary: "2× Kem Chống Nắng Kangnam 50ml",
        suggestedBatch: "LOT-KN2606A",
        cutoffSla: "Hôm nay · 17:00 (J&T TikTok)",
        carrier: "J&T Express",
        stage: "waiting_pack",
        packVideoRef: "Chờ đóng gói",
      },
    ],
    returns: [
      {
        id: "ret-kn-1",
        demo: true,
        orderCode: "TT579500998877",
        returnTracking: "JT8400192837",
        skuAndBatch: "Tinh Chất Dưỡng Sáng 30ml · LOT-KN2507S",
        reason: "broken_seal",
        sealIntact: false,
        decision: "quarantine_locked",
        unboxVideoRef: "VID-UNBOX-KN01",
        claimDeadlineNote: "Khách đã bóc tem · Cách ly không nhập lại kho",
      },
    ],
    rules: {
      lowStockThreshold: 15,
      crossChannelBufferPerSite: 2,
      cutoffTimeNote: "Bàn giao ĐVVC trước 17:00 hàng ngày (Giữ LDR < 2%, Hủy < 1%)",
      saleMultiplier: 1,
      packingSopLocked: ctx.lockedPackingFirewall,
      customWarehouseNote: "",
    },
  };
}

function normalizeWarehouseState(
  parsed: Partial<WarehouseStudioState> | null | undefined,
  fallback: WarehouseStudioState,
  ctx: Pick<WarehouseBotContext, "lockedPackingFirewall">,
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
    returns: parsed.returns.map(enforceReturnQuarantine),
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
  const normalizedReturns = state.returns.map(enforceReturnQuarantine);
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
    if (lot.posStock < cleanState.rules.lowStockThreshold) lowStockCount += 1;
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
    `title: Dữ liệu Bảng Kho Vận & FEFO — ${botName}`,
    "aliases: [kho vận, tồn kho pos, fefo, hạn sử dụng, đơn trễ sla, hàng hoàn, sao quả tạ]",
    "---",
    "",
    `- Tồn kho FEFO (${cleanState.lots.length} lô · Tổng khả dụng ${totalSellable}): Cảnh báo Đỏ ngưng xuất ${redCount} lô · Cam cận date ${orangeCount} lô · Tồn thấp (< ${cleanState.rules.lowStockThreshold}) ${lowStockCount} lô`,
    `- Đơn hàng & SLA (${cleanState.orders.length} đơn theo dõi): Chờ đóng/bàn giao ${waitingOrders} đơn · Nguy cơ trễ SLA ${slaRiskOrders} đơn`,
    `- Hàng hoàn & Cách ly (${cleanState.returns.length} kiện): Đang khóa cách ly cấm nhập bán ${quarantinedReturns} kiện`,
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
