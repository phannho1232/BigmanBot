export type PricePlatform = "shopee" | "tiktok" | "lazada";
export type PriceBrand = "Kangnam" | "Ronas" | "Eundan" | "Khác";
export type ViolationSeverity = "critical" | "medium" | "low";
export type ViolationStatus = "new" | "warned" | "resolved";
export type PriceComparisonRule = "listed_price" | "after_shop_voucher";
export type WhitelistRole = "official" | "dealer";

export interface PriceFloorSku {
  id: string;
  demo?: boolean;
  brand: PriceBrand;
  name: string;
  skuCode?: string;
  keywords: string;
  floorPrice: number;
  tolerancePct: number;
  active: boolean;
}

export interface PriceViolationRecord {
  id: string;
  demo?: boolean;
  detectedAt: string;
  platform: PricePlatform;
  brand: PriceBrand;
  skuId?: string;
  productName: string;
  shopName: string;
  listedPrice: number;
  floorPrice: number;
  diffAmount: number;
  diffPct: number;
  severity: ViolationSeverity;
  productUrl: string;
  evidenceImage?: string;
  note?: string;
  status: ViolationStatus;
  zaloAlerted?: boolean;
}

export interface WhitelistShopEntry {
  id: string;
  shopName: string;
  brand: PriceBrand;
  platform: PricePlatform | "all";
  role: WhitelistRole;
  note?: string;
}

export interface PriceMonitorConfig {
  platforms: Record<PricePlatform, boolean>;
  defaultTolerancePct: number;
  comparisonRule: PriceComparisonRule;
  scanScheduleNote: string;
  zaloAlertBotMention: string;
  buyerAccountNote: string;
  lastScanAt: string | null;
}

export interface PriceMonitorStudioState {
  version: 1;
  config: PriceMonitorConfig;
  skus: PriceFloorSku[];
  violations: PriceViolationRecord[];
  whitelist: WhitelistShopEntry[];
}

export interface PriceEvaluationResult {
  isViolation: boolean;
  effectiveThreshold: number;
  diffAmount: number;
  diffPct: number;
  severity: ViolationSeverity;
}

const STORAGE_PREFIX = "bigman_price_monitor_studio_v1:";
export const PRICE_MONITOR_MEMORY_PATH = "memory/price-monitor-studio.md";

export const PLATFORM_LABELS: Record<PricePlatform, string> = {
  shopee: "Shopee",
  tiktok: "TikTok Shop",
  lazada: "Lazada",
};

export function classifyViolationSeverity(diffPct: number): ViolationSeverity {
  if (diffPct >= 15) return "critical";
  if (diffPct >= 5) return "medium";
  return "low";
}

export function evaluatePriceAgainstFloor(
  listedPrice: number,
  floorPrice: number,
  tolerancePct = 0,
): PriceEvaluationResult {
  const safeFloor = Math.max(0, Number.isFinite(floorPrice) ? floorPrice : 0);
  const safeListed = Math.max(0, Number.isFinite(listedPrice) ? listedPrice : 0);
  const safeTolerance = Math.min(50, Math.max(0, Number.isFinite(tolerancePct) ? tolerancePct : 0));
  const effectiveThreshold = Math.round(safeFloor * (1 - safeTolerance / 100));

  if (safeFloor <= 0 || safeListed >= effectiveThreshold) {
    return {
      isViolation: false,
      effectiveThreshold,
      diffAmount: 0,
      diffPct: 0,
      severity: "low",
    };
  }

  const diffAmount = Math.max(0, Math.round(safeFloor - safeListed));
  const diffPct = Math.round((diffAmount / safeFloor) * 1000) / 10;
  return {
    isViolation: true,
    effectiveThreshold,
    diffAmount,
    diffPct,
    severity: classifyViolationSeverity(diffPct),
  };
}

function normalizeShopKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

export function isShopWhitelisted(
  shopName: string,
  whitelist: readonly WhitelistShopEntry[],
  platform?: PricePlatform,
): boolean {
  const needle = normalizeShopKey(shopName);
  if (!needle) return false;
  return whitelist.some((entry) => {
    if (platform && entry.platform !== "all" && entry.platform !== platform) return false;
    const target = normalizeShopKey(entry.shopName);
    return target.length > 0 && (needle === target || needle.includes(target));
  });
}

export function formatVnd(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `${safe.toLocaleString("vi-VN")}đ`;
}

export function createDefaultPriceMonitorState(): PriceMonitorStudioState {
  return {
    version: 1,
    config: {
      platforms: {
        shopee: true,
        tiktok: true,
        lazada: false,
      },
      defaultTolerancePct: 0,
      comparisonRule: "listed_price",
      scanScheduleNote: "Chạy quét theo lệnh hoặc lịch cố định 09:00 & 16:00 hàng ngày",
      zaloAlertBotMention: "@Trợ Lý Báo Cáo & Cảnh Báo Zalo",
      buyerAccountNote:
        "Chỉ đăng nhập 1 tài khoản mua hàng phụ (Shopee / TikTok Shop) trong trình duyệt của bot để tra cứu giá — tuyệt đối không đăng nhập nick quản trị gian hàng chính.",
      lastScanAt: null,
    },
    skus: [
      {
        id: "sku-demo-1",
        demo: true,
        brand: "Eundan",
        name: "Vitamin C Korea Eundan 1000mg (Hộp 60 viên)",
        skuCode: "EUNDAN-C60",
        keywords: "vitamin c eundan 1000mg 60 vien",
        floorPrice: 220000,
        tolerancePct: 0,
        active: true,
      },
      {
        id: "sku-demo-2",
        demo: true,
        brand: "Ronas",
        name: "Tế Bào Gốc Ronas Stem Cell Solution (Hộp 10 ống)",
        skuCode: "RONAS-SC10",
        keywords: "te bao goc ronas stem cell 10 ong",
        floorPrice: 450000,
        tolerancePct: 0,
        active: true,
      },
    ],
    violations: [
      {
        id: "vio-demo-1",
        demo: true,
        detectedAt: "Dữ liệu mẫu minh họa",
        platform: "shopee",
        brand: "Eundan",
        skuId: "sku-demo-1",
        productName: "Vitamin C Korea Eundan 1000mg (Hộp 60 viên)",
        shopName: "Shop Mỹ Phẩm Xách Tay Giá Sỉ (Mẫu)",
        listedPrice: 179000,
        floorPrice: 220000,
        diffAmount: 41000,
        diffPct: 18.6,
        severity: "critical",
        productUrl: "https://shopee.vn",
        evidenceImage: "",
        note: "Ca minh họa — bấm 'Xóa dữ liệu mẫu' hoặc nhập bảng giá sàn thật rồi bấm 'Quét phá giá ngay'.",
        status: "new",
        zaloAlerted: false,
      },
    ],
    whitelist: [
      {
        id: "wl-1",
        shopName: "Kangnam Store",
        brand: "Kangnam",
        platform: "all",
        role: "official",
        note: "Gian hàng chính hãng",
      },
      {
        id: "wl-2",
        shopName: "Mỹ phẩm Kangnam",
        brand: "Kangnam",
        platform: "all",
        role: "official",
        note: "Gian hàng chính hãng",
      },
      {
        id: "wl-3",
        shopName: "Ronas",
        brand: "Ronas",
        platform: "all",
        role: "official",
        note: "Gian hàng chính hãng",
      },
      {
        id: "wl-4",
        shopName: "Ronas Official",
        brand: "Ronas",
        platform: "all",
        role: "official",
        note: "Gian hàng chính hãng",
      },
      {
        id: "wl-5",
        shopName: "Eundan",
        brand: "Eundan",
        platform: "all",
        role: "official",
        note: "Gian hàng chính hãng",
      },
      {
        id: "wl-6",
        shopName: "Korea Eundan",
        brand: "Eundan",
        platform: "all",
        role: "official",
        note: "Gian hàng chính hãng",
      },
      {
        id: "wl-7",
        shopName: "Korea Eundan Official",
        brand: "Eundan",
        platform: "all",
        role: "official",
        note: "Gian hàng chính hãng",
      },
    ],
  };
}

function normalizePriceMonitorState(
  parsed: Partial<PriceMonitorStudioState> | null | undefined,
  fallback: PriceMonitorStudioState,
): PriceMonitorStudioState | null {
  if (
    !parsed ||
    parsed.version !== 1 ||
    !parsed.config ||
    !Array.isArray(parsed.skus) ||
    !Array.isArray(parsed.violations) ||
    !Array.isArray(parsed.whitelist)
  ) {
    return null;
  }

  return {
    version: 1,
    config: {
      ...fallback.config,
      ...parsed.config,
      platforms: {
        ...fallback.config.platforms,
        ...(parsed.config.platforms ?? {}),
      },
    },
    skus: parsed.skus,
    violations: parsed.violations.map((v) => {
      const evaluated = evaluatePriceAgainstFloor(v.listedPrice, v.floorPrice, 0);
      const diffAmount = Number.isFinite(v.diffAmount) ? v.diffAmount : evaluated.diffAmount;
      const diffPct = Number.isFinite(v.diffPct) ? v.diffPct : evaluated.diffPct;
      const severity = v.severity ?? classifyViolationSeverity(diffPct);
      return {
        ...v,
        diffAmount,
        diffPct,
        severity,
      };
    }),
    whitelist: parsed.whitelist,
  };
}

export function readLocalPriceMonitorState(botId: string): PriceMonitorStudioState {
  const fallback = createDefaultPriceMonitorState();
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${botId}`);
    if (!raw) return fallback;
    return (
      normalizePriceMonitorState(JSON.parse(raw) as Partial<PriceMonitorStudioState>, fallback) ??
      fallback
    );
  } catch {
    return fallback;
  }
}

export function writeLocalPriceMonitorState(botId: string, state: PriceMonitorStudioState): void {
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${botId}`, JSON.stringify(state));
  } catch {}
}

export function serializePriceMonitorMemoryDoc(
  botName: string,
  state: PriceMonitorStudioState,
): string {
  const activeSkus = state.skus.filter((s) => s.active && !s.demo);
  const realViolations = state.violations.filter((v) => !v.demo);
  const openCritical = realViolations.filter(
    (v) => v.severity === "critical" && v.status !== "resolved",
  ).length;
  const openTotal = realViolations.filter((v) => v.status !== "resolved").length;
  const activePlatforms = (Object.entries(state.config.platforms) as Array<[PricePlatform, boolean]>)
    .filter(([, enabled]) => enabled)
    .map(([key]) => PLATFORM_LABELS[key])
    .join(", ");

  return [
    "---",
    `title: Dữ liệu Trung Tâm Giám Sát Phá Giá Sàn TMĐT — ${botName}`,
    "aliases: [phá giá, giám sát giá sàn, map, whitelist shop, shopee, tiktok shop, lazada]",
    "---",
    "",
    `- Sàn đang bật giám sát: ${activePlatforms || "Chưa chọn sàn"}`,
    `- Quy tắc so sánh giá: ${
      state.config.comparisonRule === "listed_price"
        ? "Giá niêm yết của shop (chưa trừ voucher trợ giá của sàn)"
        : "Giá sau voucher riêng của shop"
    } · Ngưỡng dung sai mặc định: ${state.config.defaultTolerancePct}%`,
    `- Tổng SKU theo dõi: ${activeSkus.length} SKU thật (${state.skus.length} tổng cả mẫu) · Whitelist: ${state.whitelist.length} gian hàng`,
    `- Ca phá giá đang mở: ${openTotal} ca (trong đó ${openCritical} ca NGHIÊM TRỌNG >= 15%)`,
    `- Lần quét gần nhất: ${state.config.lastScanAt ?? "Chưa quét"}`,
    "",
    "```json",
    JSON.stringify({ ...state, version: 1 }, null, 2),
    "```",
    "",
  ].join("\n");
}

export function parsePriceMonitorMemoryDoc(markdown: string): PriceMonitorStudioState | null {
  const match = /```json\s*([\s\S]*?)```/.exec(markdown);
  if (!match?.[1]) return null;
  try {
    const fallback = createDefaultPriceMonitorState();
    return normalizePriceMonitorState(
      JSON.parse(match[1]) as Partial<PriceMonitorStudioState>,
      fallback,
    );
  } catch {
    return null;
  }
}
