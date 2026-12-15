import { formatVnd } from "./pricing-engine";

export type ReportPlatform = "tiktok" | "shopee";
export type ReportOverallTone = "good" | "watch" | "alert" | "no_data";
export type ReportTargetDept = "ads" | "koc" | "warehouse" | "cskh";

export interface ReportFinancialMetrics {
  demo?: boolean;
  reportDate: string;
  grossGmv: number | null;
  cancelReturnGmv: number | null;
  avg7dNetGmv: number | null;
  ordersCount: number | null;
  conversionRatePct: number | null;
  avg7dCrPct: number | null;
  adsSpend: number | null;
  cogsPct: number;
  platformAndAffiliateFeePct: number;
  cirCeilingPct: number;
}

export interface ReportSourceShare {
  id: string;
  label: string;
  pct: number;
}

export interface ReportRoomSyncNotes {
  kocSummary: string;
  warehouseSummary: string;
  cskhSummary: string;
}

export interface ReportAccountHealth {
  shopRating: number | null;
  penaltyPoints: number;
  lateDispatchPct: number;
  cancelOrNfrPct: number;
  negativeReviewOrReturnPct: number;
  chatResponsePct: number;
  newBadReviewsToday: number;
}

export interface ReportSkuMover {
  id: string;
  demo?: boolean;
  skuName: string;
  ordersToday: number;
  ordersAvg7d: number;
  doiDays: number | null;
  note: string;
}

export interface ReportActionItem {
  id: string;
  demo?: boolean;
  priority: "P0" | "P1" | "P2";
  targetDept: ReportTargetDept;
  task: string;
  dispatched?: boolean;
}

export interface ReportHistorySnapshot {
  date: string;
  tone: ReportOverallTone;
  netGmv: number | null;
  ordersCount: number | null;
  adsSpend: number | null;
  cirOrTacosPct: number | null;
  estimatedNetProfit: number | null;
  headline: string;
}

export interface ReportStudioState {
  version: 1;
  metrics: ReportFinancialMetrics;
  sources: ReportSourceShare[];
  roomNotes: ReportRoomSyncNotes;
  health: ReportAccountHealth;
  skuMovers: ReportSkuMover[];
  actions: ReportActionItem[];
  history: ReportHistorySnapshot[];
}

export interface ReportBotContext {
  platform: ReportPlatform;
  brandKey: "kangnam" | "ronas" | "eundan" | "generic";
  brandLabel: string;
  headerTitle: string;
  headerSubtitle: string;
  adsEfficiencyLabel: string;
  penaltyLabel: string;
  lateRateLabel: string;
  cancelRateLabel: string;
  returnOrNrrLabel: string;
  chatTargetPct: number;
  cancelCeilingPct: number;
  adsBotMention: string;
  kocBotMention: string;
  warehouseBotMention: string;
  cskhBotMention: string;
  zaloBotMention: string;
}

const STORAGE_PREFIX = "bigman_report_studio_v1:";
export const REPORT_MEMORY_PATH = "memory/report-studio.md";

export function detectReportBotContext(botMeta: {
  name?: string;
  title?: string;
  soul?: string;
}): ReportBotContext {
  const nameAndTitle = `${botMeta.name ?? ""} ${botMeta.title ?? ""}`.toLowerCase();
  const fullText = `${nameAndTitle} ${botMeta.soul ?? ""}`.toLowerCase();
  const platform: ReportPlatform = nameAndTitle.includes("shopee") ? "shopee" : "tiktok";

  let brandKey: ReportBotContext["brandKey"] = "generic";
  let brandLabel = platform === "shopee" ? "Shopee" : "TikTok Shop";
  let adsBotMention = platform === "shopee" ? "Bộ phận Quảng Cáo Shopee" : "Bộ phận Quảng Cáo TikTok";
  let kocBotMention = platform === "shopee" ? "Bộ phận Book KOC Shopee" : "Bộ phận Book KOC TikTok";
  let warehouseBotMention = platform === "shopee" ? "Bộ phận Kho Vận Shopee" : "Bộ phận Kho Vận TikTok";
  let cskhBotMention = platform === "shopee" ? "Bộ phận CSKH Shopee" : "Bộ phận CSKH TikTok";

  if (fullText.includes("kangnam")) {
    brandKey = "kangnam";
    brandLabel = `${platform === "shopee" ? "Shopee" : "TikTok Shop"} · Mỹ phẩm Kangnam`;
    adsBotMention =
      platform === "shopee"
        ? "@Quản Lý Quảng Cáo · Shopee Kangnam"
        : "@Quản Lý Quảng Cáo · TikTok Kangnam";
    kocBotMention =
      platform === "shopee" ? "@Book KOC · Shopee Kangnam" : "@Book KOC · TikTok Kangnam";
    warehouseBotMention =
      platform === "shopee" ? "@Kho Vận · Shopee Kangnam" : "@Kho Vận · TikTok Kangnam";
    cskhBotMention =
      platform === "shopee" ? "@CSKH · Shopee Kangnam" : "@CSKH · TikTok Kangnam";
  } else if (fullText.includes("ronas")) {
    brandKey = "ronas";
    brandLabel = `${platform === "shopee" ? "Shopee" : "TikTok Shop"} · Mỹ phẩm Ronas`;
    adsBotMention =
      platform === "shopee"
        ? "@Quản Lý Quảng Cáo · Shopee Ronas"
        : "@Quản Lý Quảng Cáo · TikTok Ronas";
    kocBotMention =
      platform === "shopee" ? "@Book KOC · Shopee Ronas" : "@Book KOC · TikTok Ronas";
    warehouseBotMention =
      platform === "shopee" ? "@Kho Vận · Shopee Ronas" : "@Kho Vận · TikTok Ronas";
    cskhBotMention =
      platform === "shopee" ? "@CSKH · Shopee Ronas" : "@CSKH · TikTok Ronas";
  } else if (fullText.includes("eundan")) {
    brandKey = "eundan";
    brandLabel = `${platform === "shopee" ? "Shopee" : "TikTok Shop"} · Eundan (TPBVSK)`;
    adsBotMention =
      platform === "shopee"
        ? "@Quản Lý Quảng Cáo · Shopee Eundan"
        : "@Quản Lý Quảng Cáo · TikTok Eundan";
    kocBotMention =
      platform === "shopee" ? "@Book KOC · Shopee Eundan" : "@Book KOC · TikTok Eundan";
    warehouseBotMention =
      platform === "shopee" ? "@Kho Vận · Shopee Eundan" : "@Kho Vận · TikTok Eundan";
    cskhBotMention =
      platform === "shopee" ? "@CSKH · Shopee Eundan" : "@CSKH · TikTok Eundan";
  }

  if (platform === "shopee") {
    return {
      platform: "shopee",
      brandKey,
      brandLabel,
      headerTitle: "Bảng Báo Cáo Điều Hành 60 Giây · Shopee",
      headerSubtitle:
        "Hạch toán Net GMV, TACOS/CIR, Lãi ròng sau phí sàn Shopee, theo dõi Sao Quả Tạ (LSR/NFR) và giao việc 4 bộ phận.",
      adsEfficiencyLabel: "Chi Shopee Ads · TACOS",
      penaltyLabel: "Điểm Sao Quả Tạ",
      lateRateLabel: "Giao trễ LSR (%)",
      cancelRateLabel: "Đơn lỗi NFR (%)",
      returnOrNrrLabel: "Hoàn tổng (%)",
      chatTargetPct: 90,
      cancelCeilingPct: 2,
      adsBotMention,
      kocBotMention,
      warehouseBotMention,
      cskhBotMention,
      zaloBotMention: "@Trợ Lý Báo Cáo & Cảnh Báo Zalo",
    };
  }

  return {
    platform: "tiktok",
    brandKey,
    brandLabel,
    headerTitle: "Bảng Báo Cáo Điều Hành 60 Giây · TikTok Shop",
    headerSubtitle:
      "Hạch toán Net GMV, MER/CIR, Lãi ròng ước tính ngày, cơ cấu nguồn đơn, sức khỏe Account Health và giao việc 4 bộ phận.",
    adsEfficiencyLabel: "Chi Ads · CIR & MER",
    penaltyLabel: "Điểm vi phạm sàn",
    lateRateLabel: "Giao trễ LDR (%)",
    cancelRateLabel: "Hủy lỗi shop (%)",
    returnOrNrrLabel: "Đánh giá xấu NRR (%)",
    chatTargetPct: 95,
    cancelCeilingPct: 1,
    adsBotMention,
    kocBotMention,
    warehouseBotMention,
    cskhBotMention,
    zaloBotMention: "@Trợ Lý Báo Cáo & Cảnh Báo Zalo",
  };
}

export function mentionForDept(ctx: ReportBotContext, dept: ReportTargetDept): string {
  switch (dept) {
    case "ads":
      return ctx.adsBotMention;
    case "koc":
      return ctx.kocBotMention;
    case "warehouse":
      return ctx.warehouseBotMention;
    case "cskh":
      return ctx.cskhBotMention;
  }
}

export interface ComputedFinancialSummary {
  hasFinancialData: boolean;
  netGmv: number | null;
  vs7dPct: number | null;
  aov: number | null;
  cancelReturnRatePct: number | null;
  cirPct: number | null;
  tacosPct: number | null;
  mer: number | null;
  estimatedNetProfit: number | null;
  netMarginPct: number | null;
}

export function computeReportFinancialSummary(
  m: ReportFinancialMetrics,
): ComputedFinancialSummary {
  const hasFinancialData = m.grossGmv !== null || m.ordersCount !== null || m.adsSpend !== null;
  const netGmv =
    m.grossGmv !== null ? Math.max(0, m.grossGmv - Math.max(0, m.cancelReturnGmv ?? 0)) : null;
  const vs7dPct =
    netGmv !== null && m.avg7dNetGmv !== null && m.avg7dNetGmv > 0
      ? Math.round(((netGmv - m.avg7dNetGmv) / m.avg7dNetGmv) * 1000) / 10
      : null;
  const aov =
    netGmv !== null && m.ordersCount !== null && m.ordersCount > 0
      ? Math.round(netGmv / m.ordersCount)
      : null;
  const cancelReturnRatePct =
    m.grossGmv !== null && m.grossGmv > 0 && m.cancelReturnGmv !== null
      ? Math.round((Math.max(0, m.cancelReturnGmv) / m.grossGmv) * 1000) / 10
      : null;
  const cirPct =
    netGmv !== null && netGmv > 0 && m.adsSpend !== null
      ? Math.round((m.adsSpend / netGmv) * 1000) / 10
      : null;
  const tacosPct =
    m.grossGmv !== null && m.grossGmv > 0 && m.adsSpend !== null
      ? Math.round((m.adsSpend / m.grossGmv) * 1000) / 10
      : null;
  const mer =
    netGmv !== null && m.adsSpend !== null && m.adsSpend > 0
      ? Math.round((netGmv / m.adsSpend) * 100) / 100
      : null;
  const costRatio = Math.min(100, Math.max(0, m.cogsPct + m.platformAndAffiliateFeePct)) / 100;
  const estimatedNetProfit =
    netGmv !== null ? Math.round(netGmv * (1 - costRatio) - Math.max(0, m.adsSpend ?? 0)) : null;
  const netMarginPct =
    netGmv !== null && netGmv > 0 && estimatedNetProfit !== null
      ? Math.round((estimatedNetProfit / netGmv) * 1000) / 10
      : null;

  return {
    hasFinancialData,
    netGmv,
    vs7dPct,
    aov,
    cancelReturnRatePct,
    cirPct,
    tacosPct,
    mer,
    estimatedNetProfit,
    netMarginPct,
  };
}

export interface ReportAnomalyFlag {
  level: "red" | "yellow";
  dept: ReportTargetDept;
  message: string;
}

export interface ReportAnomalyEvaluation {
  overallTone: ReportOverallTone;
  overallLabel: string;
  topBottleneck: string;
  flags: ReportAnomalyFlag[];
}

export function evaluateReportAnomalies(
  state: Pick<ReportStudioState, "metrics" | "health" | "skuMovers">,
  ctx: Pick<
    ReportBotContext,
    "platform" | "penaltyLabel" | "lateRateLabel" | "cancelCeilingPct" | "chatTargetPct"
  >,
): ReportAnomalyEvaluation {
  const fin = computeReportFinancialSummary(state.metrics);
  if (!fin.hasFinancialData) {
    return {
      overallTone: "no_data",
      overallLabel: "CHƯA NẠP SỐ LIỆU THẬT",
      topBottleneck:
        "Chưa có dữ liệu doanh thu ngày — hãy bấm Giao AI tổng hợp số liệu từ Gian hàng hoặc tải file CSV lên Chat.",
      flags: [],
    };
  }

  const flags: ReportAnomalyFlag[] = [];

  if (fin.estimatedNetProfit !== null && fin.estimatedNetProfit < 0) {
    flags.push({
      level: "red",
      dept: "ads",
      message: `Lãi ròng ngày đang ÂM (${formatVnd(fin.estimatedNetProfit)}) — cần kiểm toán ngay chi phí Ads & Voucher.`,
    });
  }

  if (fin.vs7dPct !== null && fin.vs7dPct <= -20) {
    flags.push({
      level: "red",
      dept: "koc",
      message: `Net GMV sụt giảm ${fin.vs7dPct}% so với trung bình 7 ngày (vượt ngưỡng cảnh báo -20%).`,
    });
  } else if (fin.vs7dPct !== null && fin.vs7dPct <= -10) {
    flags.push({
      level: "yellow",
      dept: "koc",
      message: `Net GMV giảm nhẹ ${fin.vs7dPct}% so với trung bình 7 ngày.`,
    });
  }

  const crNow = state.metrics.conversionRatePct;
  const cr7d = state.metrics.avg7dCrPct;
  if (crNow !== null && cr7d !== null && cr7d > 0) {
    const crDropPct = Math.round(((crNow - cr7d) / cr7d) * 1000) / 10;
    if (crDropPct <= -20) {
      flags.push({
        level: "yellow",
        dept: "cskh",
        message: `Tỷ lệ chuyển đổi CR (${crNow}%) giảm ${crDropPct}% so với TB 7 ngày (${cr7d}%).`,
      });
    }
  }

  const effectiveAdsPct = ctx.platform === "shopee" ? fin.tacosPct : fin.cirPct;
  if (effectiveAdsPct !== null && effectiveAdsPct > state.metrics.cirCeilingPct) {
    flags.push({
      level: effectiveAdsPct > state.metrics.cirCeilingPct + 3 ? "red" : "yellow",
      dept: "ads",
      message: `Tỷ lệ ${ctx.platform === "shopee" ? "TACOS" : "CIR"} (${effectiveAdsPct}%) vượt trần an toàn (${state.metrics.cirCeilingPct}%).`,
    });
  }

  if (fin.cancelReturnRatePct !== null && fin.cancelReturnRatePct > 8) {
    flags.push({
      level: "red",
      dept: "warehouse",
      message: `Tỷ lệ đơn hoàn/hủy cao bất thường (${fin.cancelReturnRatePct}% > 8%).`,
    });
  }

  if (state.health.penaltyPoints > 0) {
    flags.push({
      level: "red",
      dept: "warehouse",
      message: `Phát sinh ${state.health.penaltyPoints} ${ctx.penaltyLabel} (mục tiêu bắt buộc = 0).`,
    });
  }

  if (state.health.lateDispatchPct >= 2) {
    flags.push({
      level: state.health.lateDispatchPct >= 3 ? "red" : "yellow",
      dept: "warehouse",
      message: `${ctx.lateRateLabel} đang ở mức ${state.health.lateDispatchPct}% (vượt ngưỡng chuẩn < 2%).`,
    });
  }

  if (state.health.cancelOrNfrPct >= ctx.cancelCeilingPct) {
    flags.push({
      level: state.health.cancelOrNfrPct >= ctx.cancelCeilingPct + 1 ? "red" : "yellow",
      dept: "warehouse",
      message: `Tỷ lệ hủy/đơn không thành công (${state.health.cancelOrNfrPct}%) chạm/vượt trần < ${ctx.cancelCeilingPct}%.`,
    });
  }

  if (state.health.newBadReviewsToday >= 2) {
    flags.push({
      level: "red",
      dept: "cskh",
      message: `Phát sinh ${state.health.newBadReviewsToday} đánh giá 1–2 sao mới trong ngày — cần CSKH xử lý gấp.`,
    });
  }

  if (state.health.chatResponsePct > 0 && state.health.chatResponsePct < ctx.chatTargetPct) {
    flags.push({
      level: "yellow",
      dept: "cskh",
      message: `Tỷ lệ phản hồi Chat (${state.health.chatResponsePct}%) tụt dưới chuẩn >= ${ctx.chatTargetPct}%.`,
    });
  }

  for (const sku of state.skuMovers) {
    if (sku.doiDays !== null && sku.doiDays < 7) {
      flags.push({
        level: sku.doiDays <= 3 ? "red" : "yellow",
        dept: "warehouse",
        message: `SKU "${sku.skuName}" chỉ còn đủ bán ${sku.doiDays} ngày (DOI < 7 ngày) — nguy cơ đứt tồn.`,
      });
    } else if (sku.ordersAvg7d > 0) {
      const deltaPct = Math.round(((sku.ordersToday - sku.ordersAvg7d) / sku.ordersAvg7d) * 100);
      if (deltaPct <= -25) {
        flags.push({
          level: "yellow",
          dept: "ads",
          message: `SKU "${sku.skuName}" tụt đơn ${deltaPct}% so với TB 7 ngày (${sku.ordersToday} vs ${sku.ordersAvg7d} đơn).`,
        });
      }
    }
  }

  const hasRed = flags.some((f) => f.level === "red");
  const hasYellow = flags.some((f) => f.level === "yellow");
  const overallTone: ReportOverallTone = hasRed ? "alert" : hasYellow ? "watch" : "good";
  const overallLabel =
    overallTone === "alert"
      ? "BÁO ĐỘNG ĐỎ · CẦN XỬ LÝ NGAY"
      : overallTone === "watch"
        ? "CẦN CHÚ Ý · THEO DÕI SÁT"
        : "VẬN HÀNH TỐT · ĐẠT CHUẨN";
  const topBottleneck =
    flags[0]?.message ??
    "Mọi chỉ số doanh thu, biên lợi nhuận, CIR/TACOS và SLA kho/CSKH đều nằm trong vùng an toàn.";

  return { overallTone, overallLabel, topBottleneck, flags };
}

export function formatZalo60sReport(
  state: ReportStudioState,
  ctx: ReportBotContext,
): string {
  const fin = computeReportFinancialSummary(state.metrics);
  const anom = evaluateReportAnomalies(state, ctx);
  const toneEmoji =
    anom.overallTone === "alert"
      ? "🔴"
      : anom.overallTone === "watch"
        ? "🟡"
        : anom.overallTone === "good"
          ? "🟢"
          : "⚪";
  const gmvStr = fin.netGmv !== null ? formatVnd(fin.netGmv) : "CHƯA CÓ DỮ LIỆU";
  const vs7dStr =
    fin.vs7dPct !== null ? ` (${fin.vs7dPct >= 0 ? "+" : ""}${fin.vs7dPct}% vs TB 7 ngày)` : "";
  const ordStr =
    state.metrics.ordersCount !== null ? `${state.metrics.ordersCount} đơn` : "CHƯA CÓ DỮ LIỆU";
  const adsStr =
    state.metrics.adsSpend !== null ? formatVnd(state.metrics.adsSpend) : "CHƯA CÓ DỮ LIỆU";
  const effStr =
    ctx.platform === "shopee"
      ? `TACOS: ${fin.tacosPct !== null ? `${fin.tacosPct}%` : "—"}`
      : `CIR: ${fin.cirPct !== null ? `${fin.cirPct}%` : "—"} | MER: ${fin.mer !== null ? `${fin.mer}x` : "—"}`;
  const profitStr =
    fin.estimatedNetProfit !== null
      ? `${formatVnd(fin.estimatedNetProfit)} (${fin.netMarginPct ?? 0}%)`
      : "CHƯA CÓ DỮ LIỆU";

  const topActions = state.actions
    .slice(0, 3)
    .map((a, i) => `${i + 1}. [${a.priority}] ${mentionForDept(ctx, a.targetDept)}: ${a.task}`);

  return [
    `📊 BẢN TIN 60 GIÂY — ${ctx.brandLabel} (${state.metrics.reportDate})${state.metrics.demo ? " [DỮ LIỆU MẪU]" : ""}`,
    `${toneEmoji} Trạng thái: ${anom.overallLabel}`,
    `• Net GMV: ${gmvStr}${vs7dStr} | ${ordStr}`,
    `• Chi Ads: ${adsStr} | ${effStr}`,
    `• Lãi ròng ước tính: ${profitStr}`,
    `• KOC: ${state.roomNotes.kocSummary}`,
    `• Kho/CSKH: ${state.roomNotes.warehouseSummary} | ${state.roomNotes.cskhSummary}`,
    `🎯 Điểm nghẽn số 1: ${anom.topBottleneck}`,
    ...(topActions.length > 0 ? ["👉 Ưu tiên xử lý ngay:", ...topActions] : []),
  ].join("\n");
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function createEmptyNoDataReportState(botMeta: {
  name?: string;
  title?: string;
  soul?: string;
}): ReportStudioState {
  const ctx = detectReportBotContext(botMeta);
  const sources: ReportSourceShare[] =
    ctx.platform === "shopee"
      ? [
          { id: "seo", label: "Tìm kiếm SEO tự nhiên", pct: 0 },
          { id: "ads", label: "Shopee Ads", pct: 0 },
          { id: "video_live", label: "Shopee Video & Live", pct: 0 },
          { id: "ams", label: "Affiliate AMS", pct: 0 },
          { id: "external", label: "Ngoại sàn (TikTok/FB)", pct: 0 },
        ]
      : [
          { id: "self_video", label: "Video tự làm của kênh", pct: 0 },
          { id: "koc", label: "KOC Affiliate gắn giỏ", pct: 0 },
          { id: "live", label: "Livestream", pct: 0 },
          { id: "search_card", label: "Thẻ SP & Tìm kiếm", pct: 0 },
          { id: "paid_ads", label: "Ads trả phí (GMV Max/Spark)", pct: 0 },
        ];

  return {
    version: 1,
    metrics: {
      reportDate: todayIso(),
      grossGmv: null,
      cancelReturnGmv: null,
      avg7dNetGmv: null,
      ordersCount: null,
      conversionRatePct: null,
      avg7dCrPct: null,
      adsSpend: null,
      cogsPct: 35,
      platformAndAffiliateFeePct: ctx.platform === "shopee" ? 22 : 24,
      cirCeilingPct: ctx.platform === "shopee" ? 12 : 15,
    },
    sources,
    roomNotes: {
      kocSummary: "CHƯA CÓ DỮ LIỆU (bấm Tổng hợp để hỏi @Book KOC)",
      warehouseSummary: "CHƯA CÓ DỮ LIỆU (bấm Tổng hợp để hỏi @Kho Vận)",
      cskhSummary: "CHƯA CÓ DỮ LIỆU",
    },
    health: {
      shopRating: null,
      penaltyPoints: 0,
      lateDispatchPct: 0,
      cancelOrNfrPct: 0,
      negativeReviewOrReturnPct: 0,
      chatResponsePct: 0,
      newBadReviewsToday: 0,
    },
    skuMovers: [],
    actions: [],
    history: [],
  };
}

export function createDefaultReportStudioState(botMeta: {
  name?: string;
  title?: string;
  soul?: string;
}): ReportStudioState {
  const ctx = detectReportBotContext(botMeta);
  const date = todayIso();

  if (ctx.platform === "shopee") {
    return {
      version: 1,
      metrics: {
        demo: true,
        reportDate: date,
        grossGmv: 8_600_000,
        cancelReturnGmv: 600_000,
        avg7dNetGmv: 7_500_000,
        ordersCount: 25,
        conversionRatePct: 3.4,
        avg7dCrPct: 3.2,
        adsSpend: 800_000,
        cogsPct: 38,
        platformAndAffiliateFeePct: 21,
        cirCeilingPct: 12,
      },
      sources: [
        { id: "seo", label: "Tìm kiếm SEO tự nhiên", pct: 34 },
        { id: "ads", label: "Shopee Ads", pct: 26 },
        { id: "video_live", label: "Shopee Video & Live", pct: 18 },
        { id: "ams", label: "Affiliate AMS", pct: 14 },
        { id: "external", label: "Ngoại sàn (TikTok/FB)", pct: 8 },
      ],
      roomNotes: {
        kocSummary: "Dữ liệu mẫu · 8 KOC AMS đang chạy Hoa hồng Xtra",
        warehouseSummary: "Dữ liệu mẫu · Combo 2 Hộp tồn POS 12 (< 15, giữ đệm 3 hộp/sàn)",
        cskhSummary: "Dữ liệu mẫu · Phản hồi Chat 96%, 0 ca P0",
      },
      health: {
        shopRating: 4.9,
        penaltyPoints: 0,
        lateDispatchPct: 0.8,
        cancelOrNfrPct: 1.1,
        negativeReviewOrReturnPct: 2.4,
        chatResponsePct: 96,
        newBadReviewsToday: 0,
      },
      skuMovers: [
        {
          id: "sku-sp-1",
          demo: true,
          skuName: "Hộp Vitamin C Eundan 1000mg (120 Viên)",
          ordersToday: 16,
          ordersAvg7d: 13,
          doiDays: 10,
          note: "Giữ Top 1 từ khóa thương hiệu Eundan",
        },
        {
          id: "sku-sp-2",
          demo: true,
          skuName: "Combo 2 Hộp Vitamin C Eundan 1000mg",
          ordersToday: 9,
          ordersAvg7d: 7,
          doiDays: 5,
          note: "Cảnh báo DOI < 7 ngày · Cần nhập thêm lô mới",
        },
      ],
      actions: [
        {
          id: "act-sp-1",
          demo: true,
          priority: "P1",
          targetDept: "warehouse",
          task: "Cân đối tồn đệm Combo 2 Hộp Eundan với TikTok Eundan (DOI còn 5 ngày) để tránh âm kho NFR.",
        },
        {
          id: "act-sp-2",
          demo: true,
          priority: "P2",
          targetDept: "ads",
          task: "Bảo vệ thầu Top 1 từ khóa 'vitamin c eundan chính hãng' đón traffic ngoại sàn đổ về.",
        },
        {
          id: "act-sp-3",
          demo: true,
          priority: "P2",
          targetDept: "koc",
          task: "Mời thêm 5 kênh Shopee Video mảng sống khỏe chạy Hoa hồng Xtra 10%.",
        },
      ],
      history: [],
    };
  }

  if (ctx.brandKey === "eundan") {
    return {
      version: 1,
      metrics: {
        demo: true,
        reportDate: date,
        grossGmv: 10_800_000,
        cancelReturnGmv: 800_000,
        avg7dNetGmv: 9_400_000,
        ordersCount: 35,
        conversionRatePct: 3.6,
        avg7dCrPct: 3.5,
        adsSpend: 1_000_000,
        cogsPct: 38,
        platformAndAffiliateFeePct: 23,
        cirCeilingPct: 14,
      },
      sources: [
        { id: "self_video", label: "Video tự làm của kênh", pct: 22 },
        { id: "koc", label: "KOC Affiliate gắn giỏ", pct: 35 },
        { id: "live", label: "Livestream", pct: 12 },
        { id: "search_card", label: "Thẻ SP & Tìm kiếm", pct: 11 },
        { id: "paid_ads", label: "Ads trả phí (GMV Max/Spark)", pct: 20 },
      ],
      roomNotes: {
        kocSummary: "Dữ liệu mẫu · Đã mời 15 KOC sức khỏe, 2 clip mới lên giỏ",
        warehouseSummary: "Dữ liệu mẫu · 4 đơn chờ bàn giao J&T trước 17:00",
        cskhSummary: "Dữ liệu mẫu · Phản hồi 98%, sạch luật TPBVSK",
      },
      health: {
        shopRating: 4.9,
        penaltyPoints: 0,
        lateDispatchPct: 0.6,
        cancelOrNfrPct: 0.4,
        negativeReviewOrReturnPct: 1.1,
        chatResponsePct: 98,
        newBadReviewsToday: 0,
      },
      skuMovers: [
        {
          id: "sku-tted-1",
          demo: true,
          skuName: "Vitamin C Eundan Hàn Quốc 1000mg (Hộp 120v)",
          ordersToday: 26,
          ordersAvg7d: 22,
          doiDays: 9,
          note: "Clip KOC review bữa sáng văn phòng kéo đơn tốt",
        },
        {
          id: "sku-tted-2",
          demo: true,
          skuName: "Combo 2 Hộp Vitamin C Eundan 1000mg",
          ordersToday: 9,
          ordersAvg7d: 8,
          doiDays: 4,
          note: "DOI còn 4 ngày · Báo Kho Vận giữ đệm 3 hộp/sàn",
        },
      ],
      actions: [
        {
          id: "act-tted-1",
          demo: true,
          priority: "P1",
          targetDept: "warehouse",
          task: "Bàn giao 4 đơn chờ J&T trước 17:00 và giữ tồn đệm Combo 2 Hộp cùng Shopee Eundan.",
        },
        {
          id: "act-tted-2",
          demo: true,
          priority: "P2",
          targetDept: "koc",
          task: "Xin mã Spark Ads 30 ngày của 2 clip KOC Vitamin C đang ra đơn tự nhiên tốt.",
        },
      ],
      history: [],
    };
  }

  if (ctx.brandKey === "ronas") {
    return {
      version: 1,
      metrics: {
        demo: true,
        reportDate: date,
        grossGmv: 12_900_000,
        cancelReturnGmv: 900_000,
        avg7dNetGmv: 11_500_000,
        ordersCount: 40,
        conversionRatePct: 3.1,
        avg7dCrPct: 3.3,
        adsSpend: 1_800_000,
        cogsPct: 34,
        platformAndAffiliateFeePct: 24,
        cirCeilingPct: 15,
      },
      sources: [
        { id: "self_video", label: "Video tự làm của kênh", pct: 24 },
        { id: "koc", label: "KOC Affiliate gắn giỏ", pct: 32 },
        { id: "live", label: "Livestream", pct: 14 },
        { id: "search_card", label: "Thẻ SP & Tìm kiếm", pct: 8 },
        { id: "paid_ads", label: "Ads trả phí (GMV Max/Spark)", pct: 22 },
      ],
      roomNotes: {
        kocSummary: "Dữ liệu mẫu · Đã mời 20 KOC skincare Spa, 1 KOC quá hạn trả clip",
        warehouseSummary: "Dữ liệu mẫu · Mặt nạ Ronas cận date 4 tháng (tồn POS 11)",
        cskhSummary: "Dữ liệu mẫu · 3 câu hỏi cách dùng serum chờ CSKH trả lời",
      },
      health: {
        shopRating: 4.8,
        penaltyPoints: 0,
        lateDispatchPct: 0.9,
        cancelOrNfrPct: 0.5,
        negativeReviewOrReturnPct: 1.3,
        chatResponsePct: 96,
        newBadReviewsToday: 0,
      },
      skuMovers: [
        {
          id: "sku-rn-1",
          demo: true,
          skuName: "Tế Bào Gốc Thực Vật Phục Hồi Da Ronas (10 ống)",
          ordersToday: 28,
          ordersAvg7d: 25,
          doiDays: 11,
          note: "Chủ lực kéo GMV toàn shop",
        },
        {
          id: "sku-rn-2",
          demo: true,
          skuName: "Mặt Nạ Cấp Ẩm Phục Hồi Ronas Stem Cell",
          ordersToday: 12,
          ordersAvg7d: 14,
          doiDays: 5,
          note: "Lô cận date 4 tháng & DOI 5 ngày",
        },
      ],
      actions: [
        {
          id: "act-rn-1",
          demo: true,
          priority: "P1",
          targetDept: "cskh",
          task: "Trả lời dứt điểm 3 khách hỏi quy trình dùng ống tinh chất Ronas để giữ tỷ lệ Chat >= 95%.",
        },
        {
          id: "act-rn-2",
          demo: true,
          priority: "P2",
          targetDept: "ads",
          task: "Rà soát chiến dịch Ads đang chạm CIR 15% để tối ưu biên lãi ròng.",
        },
      ],
      history: [],
    };
  }

  return {
    version: 1,
    metrics: {
      demo: true,
      reportDate: date,
      grossGmv: 19_200_000,
      cancelReturnGmv: 1_200_000,
      avg7dNetGmv: 16_800_000,
      ordersCount: 60,
      conversionRatePct: 3.8,
      avg7dCrPct: 3.6,
      adsSpend: 2_400_000,
      cogsPct: 35,
      platformAndAffiliateFeePct: 24,
      cirCeilingPct: 15,
    },
    sources: [
      { id: "self_video", label: "Video tự làm của kênh", pct: 25 },
      { id: "koc", label: "KOC Affiliate gắn giỏ", pct: 34 },
      { id: "live", label: "Livestream", pct: 15 },
      { id: "search_card", label: "Thẻ SP & Tìm kiếm", pct: 8 },
      { id: "paid_ads", label: "Ads trả phí (GMV Max/Spark)", pct: 18 },
    ],
    roomNotes: {
      kocSummary: "Dữ liệu mẫu · Đã mời 25 KOC làm đẹp, 1 KOC quá hạn clip",
      warehouseSummary: "Dữ liệu mẫu · 5 đơn chờ bàn giao J&T trước 17:00",
      cskhSummary: "Dữ liệu mẫu · Phản hồi Chat 97%, 0 ca kích ứng P0",
    },
    health: {
      shopRating: 4.9,
      penaltyPoints: 0,
      lateDispatchPct: 0.7,
      cancelOrNfrPct: 0.4,
      negativeReviewOrReturnPct: 1.0,
      chatResponsePct: 97,
      newBadReviewsToday: 0,
    },
    skuMovers: [
      {
        id: "sku-kn-1",
        demo: true,
        skuName: "Kem Chống Nắng Phổ Rộng Kangnam 50ml",
        ordersToday: 38,
        ordersAvg7d: 31,
        doiDays: 12,
        note: "Tăng +23% nhờ clip test kiềm dầu dưới nắng",
      },
      {
        id: "sku-kn-2",
        demo: true,
        skuName: "Tinh Chất Dưỡng Sáng Cấp Ẩm Kangnam 30ml",
        ordersToday: 15,
        ordersAvg7d: 16,
        doiDays: 5,
        note: "DOI còn 5 ngày · Cần nhập bổ sung lô mới",
      },
    ],
    actions: [
      {
        id: "act-kn-1",
        demo: true,
        priority: "P1",
        targetDept: "warehouse",
        task: "Đóng gói & bàn giao 5 đơn J&T trước 17:00 và lên kế hoạch nhập bổ sung Tinh Chất 30ml (DOI 5 ngày).",
      },
      {
        id: "act-kn-2",
        demo: true,
        priority: "P2",
        targetDept: "koc",
        task: "Nhắc 1 KOC quá hạn trả clip Kem Chống Nắng và thu mã Spark Ads clip đang tăng đơn.",
      },
      {
        id: "act-kn-3",
        demo: true,
        priority: "P2",
        targetDept: "ads",
        task: "Duy trì CIR ~13.3% (dưới trần 15%) và chuẩn bị nháp Spark Ads cho SKU Kem Chống Nắng.",
      },
    ],
    history: [],
  };
}

function normalizeReportState(
  parsed: Partial<ReportStudioState> | null | undefined,
  fallback: ReportStudioState,
): ReportStudioState | null {
  if (
    !parsed ||
    parsed.version !== 1 ||
    !parsed.metrics ||
    !Array.isArray(parsed.sources) ||
    !Array.isArray(parsed.skuMovers) ||
    !Array.isArray(parsed.actions)
  ) {
    return null;
  }
  return {
    version: 1,
    metrics: { ...fallback.metrics, ...parsed.metrics },
    sources: parsed.sources.length > 0 ? parsed.sources : fallback.sources,
    roomNotes: { ...fallback.roomNotes, ...parsed.roomNotes },
    health: { ...fallback.health, ...parsed.health },
    skuMovers: parsed.skuMovers,
    actions: parsed.actions,
    history: Array.isArray(parsed.history) ? parsed.history : [],
  };
}

export function readLocalReportStudioState(
  botId: string,
  botMeta: { name?: string; title?: string; soul?: string },
): ReportStudioState {
  const fallback = createDefaultReportStudioState(botMeta);
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${botId}`);
    if (!raw) return fallback;
    return normalizeReportState(JSON.parse(raw) as Partial<ReportStudioState>, fallback) ?? fallback;
  } catch {
    return fallback;
  }
}

export function writeLocalReportStudioState(
  botId: string,
  state: ReportStudioState,
): void {
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${botId}`, JSON.stringify(state));
  } catch {}
}

export function serializeReportMemoryDoc(
  botName: string,
  state: ReportStudioState,
  botMeta: { name?: string; title?: string; soul?: string } = { name: botName },
): string {
  const ctx = detectReportBotContext(botMeta);
  const fin = computeReportFinancialSummary(state.metrics);
  const anom = evaluateReportAnomalies(state, ctx);
  const netStr = fin.netGmv !== null ? formatVnd(fin.netGmv) : "CHƯA CÓ DỮ LIỆU";
  const ordStr = state.metrics.ordersCount !== null ? `${state.metrics.ordersCount} đơn` : "CHƯA CÓ DỮ LIỆU";
  const adsStr = state.metrics.adsSpend !== null ? formatVnd(state.metrics.adsSpend) : "CHƯA CÓ DỮ LIỆU";
  const profitStr =
    fin.estimatedNetProfit !== null ? formatVnd(fin.estimatedNetProfit) : "CHƯA CÓ DỮ LIỆU";

  return [
    "---",
    `title: Dữ liệu Bảng Báo Cáo Điều Hành 60s — ${botName}`,
    "aliases: [báo cáo ngày, bản tin 60 giây, net gmv, cir, tacos, mer, lãi ròng, sao quả tạ, account health]",
    "---",
    "",
    `- Ngày báo cáo: ${state.metrics.reportDate}${state.metrics.demo ? " [DỮ LIỆU MẪU]" : ""} · Trạng thái: ${anom.overallLabel}`,
    `- Tài chính ngày: Net GMV ${netStr} · ${ordStr} · Chi Ads ${adsStr} · Lãi ròng ước tính ${profitStr}`,
    `- Phối hợp phòng: KOC (${state.roomNotes.kocSummary}) · Kho (${state.roomNotes.warehouseSummary}) · CSKH (${state.roomNotes.cskhSummary})`,
    `- Điểm nghẽn ưu tiên: ${anom.topBottleneck}`,
    "",
    "```json",
    JSON.stringify({ ...state, version: 1 }, null, 2),
    "```",
    "",
  ].join("\n");
}

export function parseReportMemoryDoc(
  markdown: string,
  botMeta: { name?: string; title?: string; soul?: string },
): ReportStudioState | null {
  const match = /```json\s*([\s\S]*?)```/.exec(markdown);
  if (!match?.[1]) return null;
  try {
    const fallback = createDefaultReportStudioState(botMeta);
    return normalizeReportState(
      JSON.parse(match[1]) as Partial<ReportStudioState>,
      fallback,
    );
  } catch {
    return null;
  }
}
