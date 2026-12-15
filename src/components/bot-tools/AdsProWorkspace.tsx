import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  ClipboardCopy,
  Film,
  Gift,
  KeyRound,
  Megaphone,
  MessageSquare,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  TrendingUp,
  Truck,
  Wallet,
} from "lucide-react";
import { BotAvatar } from "@/components/Avatar";
import {
  ADS_MEMORY_PATH,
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
  evaluatePlatformPromoItem,
  formatLabel,
  isGmvMaxFormat,
  parseAdsMemoryDoc,
  readLocalAdsStudioState,
  scanAdsCreativeGuardrails,
  serializeAdsMemoryDoc,
  SHOPEE_CAMPAIGN_FORMATS,
  summarizeAdsPortfolio,
  TIKTOK_CAMPAIGN_FORMATS,
  writeLocalAdsStudioState,
  type AdsBudgetConfig,
  type AdsCampaignDecision,
  type AdsCampaignFormat,
  type AdsCampaignItem,
  type AdsCampaignStatus,
  type AdsSkuBreakEvenItem,
  type AdsSparkCodeItem,
  type AdsSparkCodeStatus,
  type AdsStudioState,
  type AdsVideoPostItem,
  type AdsVideoPostStatus,
  type AdsWalletState,
  type PlatformPromoCampaignItem,
  type PlatformPromoStatus,
  type PlatformPromoVerdict,
  type ShopeeDiscoveryPlacement,
  type ShopeeKeywordItem,
  type ShopeeKeywordMatchType,
  type ShopeeKeywordTier,
  type ShopeeListingReadiness,
  type SkuBreakEvenResult,
} from "@/lib/ads-engine";
import { cn } from "@/lib/cn";
import { api, useStore, type Bot } from "@/state/store";

type AdsTab = "audit" | "channel" | "creative" | "promos";
type CampaignFilter =
  | "all"
  | "gmv_max"
  | "manual"
  | "kill"
  | "scale"
  | "learning"
  | "warning";

const fieldCls =
  "h-9 w-full rounded-lg border border-hairline/60 bg-inset px-2.5 text-[13px] text-ink outline-none transition-colors focus:border-accent";

const CAMPAIGN_STATUS_OPTIONS: Array<{ id: AdsCampaignStatus; label: string }> = [
  { id: "active", label: "🟢 Đang bật" },
  { id: "paused", label: "⏸️ Tạm dừng" },
  { id: "depleted", label: "🔴 Hết ngân sách" },
];

const VIDEO_STATUS_OPTIONS: Array<{ id: AdsVideoPostStatus; label: string }> = [
  { id: "pending_review", label: "Chờ quét & gắn giỏ" },
  { id: "studio_draft", label: "Đã lưu Bản nháp TikTok Studio" },
  { id: "scheduled", label: "Đã hẹn lịch đăng" },
  { id: "published", label: "Đã đăng công khai" },
  { id: "boosting_ads", label: "Đang bơm VSA / GMV Max" },
];

const SPARK_STATUS_OPTIONS: Array<{ id: AdsSparkCodeStatus; label: string }> = [
  { id: "ready", label: "Sẵn sàng nạp Ads" },
  { id: "running_ads", label: "Đang chạy Spark Ads" },
  { id: "expiring_soon", label: "Sắp hết hạn ủy quyền" },
  { id: "expired", label: "Hết hạn · Cần gia hạn" },
];

const PROMO_STATUS_OPTIONS: Array<{ id: PlatformPromoStatus; label: string }> = [
  { id: "open_invite", label: "Đang mở mời ĐK" },
  { id: "draft_saved", label: "Đã lưu Bản nháp" },
  { id: "registered", label: "Đã đăng ký" },
  { id: "skipped", label: "Bỏ qua đợt này" },
];

const DECISION_BADGE: Record<AdsCampaignDecision, string> = {
  kill: "border-danger/60 bg-danger/15 text-danger font-semibold",
  scale: "border-success/50 bg-success/15 text-success font-semibold",
  learning: "border-accent-border/50 bg-accent/15 text-accent-text font-semibold",
  stock_locked: "border-warning/60 bg-warning/15 text-warning font-semibold",
  hold_optimize: "border-hairline/70 bg-raised text-ink-secondary font-medium",
};

const KEYWORD_BADGE: Record<ShopeeKeywordTier, string> = {
  brand_shield: "border-accent-border/50 bg-accent/15 text-accent-text font-semibold",
  golden_winner: "border-success/50 bg-success/15 text-success font-semibold",
  money_burner: "border-danger/60 bg-danger/15 text-danger font-semibold",
  learning: "border-hairline/70 bg-raised text-ink-secondary font-medium",
  watch: "border-warning/50 bg-warning/15 text-warning font-medium",
};

const PROMO_VERDICT_BADGE: Record<PlatformPromoVerdict, string> = {
  eligible: "border-success/50 bg-success/15 text-success font-semibold",
  blocked_loss: "border-danger/60 bg-danger/15 text-danger font-semibold",
  blocked_stock: "border-warning/60 bg-warning/15 text-warning font-semibold",
  missing_cogs: "border-warning/50 bg-warning/15 text-warning font-medium",
};

function parseNum(raw: string, fallback = 0): number {
  const cleaned = raw.replace(/[^\d.-]/g, "");
  if (!cleaned) return fallback;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? Math.max(0, parsed) : fallback;
}

function parseOptionalRoi(raw: string): number | null {
  const cleaned = raw.replace(",", ".").replace(/[^\d.]/g, "");
  if (!cleaned) return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) && parsed > 0 ? Number(parsed.toFixed(2)) : null;
}

function fmtVnd(value: number): string {
  return `${Math.round(value).toLocaleString("vi-VN")} ₫`;
}

function displaySkuCode(sku: AdsSkuBreakEvenItem): string {
  return sku.skuCode?.trim() || sku.id.toUpperCase();
}

function nowHmText(): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  return `${hh}:${mm} hôm nay`;
}

function KpiCard({
  label,
  value,
  hint,
  tone = "ink",
}: {
  label: string;
  value: string;
  hint: string;
  tone?: "ink" | "success" | "warning" | "danger";
}) {
  return (
    <div className="rounded-xl border border-hairline/50 bg-card px-3.5 py-3">
      <div className="text-[11px] font-medium tracking-wide text-ink-secondary uppercase">{label}</div>
      <div
        className={cn(
          "mt-1 font-mono text-[18px] font-bold tabular-nums",
          tone === "success" && "text-success",
          tone === "warning" && "text-warning",
          tone === "danger" && "text-danger",
          tone === "ink" && "text-ink",
        )}
      >
        {value}
      </div>
      <div className="mt-0.5 truncate text-[11.5px] text-ink-tertiary">{hint}</div>
    </div>
  );
}

export function AdsProWorkspace({
  bot,
  onSwitchToChat,
  onSendToChat,
}: {
  bot: Bot;
  onSwitchToChat: () => void;
  onSendToChat: (prompt: string) => void;
}) {
  const { dispatch } = useStore();
  const botMeta = useMemo(
    () => ({ name: bot.name, title: bot.title, soul: bot.soul }),
    [bot.name, bot.soul, bot.title],
  );
  const ctx = useMemo(() => detectAdsBotContext(botMeta), [botMeta]);
  const formatOptions = ctx.platform === "shopee" ? SHOPEE_CAMPAIGN_FORMATS : TIKTOK_CAMPAIGN_FORMATS;

  const [view, setView] = useState<AdsTab>("audit");
  const [studio, setStudio] = useState<AdsStudioState>(() =>
    readLocalAdsStudioState(bot.id, botMeta),
  );
  const [campaignFilter, setCampaignFilter] = useState<CampaignFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [creativeDraft, setCreativeDraft] = useState("");
  const [editingWallet, setEditingWallet] = useState(false);
  const [expandedSkuPickerCampId, setExpandedSkuPickerCampId] = useState<string | null>(null);

  const [addingCampaign, setAddingCampaign] = useState(false);
  const [addingVideo, setAddingVideo] = useState(false);
  const [addingSpark, setAddingSpark] = useState(false);
  const [addingKeyword, setAddingKeyword] = useState(false);
  const [addingPromo, setAddingPromo] = useState(false);

  const [newCampaign, setNewCampaign] = useState({
    name: "",
    format: (ctx.platform === "shopee" ? "gmv_max_shopee" : "gmv_max") as AdsCampaignFormat,
    skuIds: [] as string[],
    dailyBudget: "500000",
    targetRoi: "4.2",
    spendToday: "0",
    adsGmvToday: "0",
    ordersToday: "0",
    hookRate3sPct: ctx.platform === "tiktok" ? "30" : "0",
    ctrPct: "1.8",
    crPct: "2.2",
    note: "",
  });

  const [newVideo, setNewVideo] = useState({
    title: "",
    videoSourcePath: "",
    sourceBot: "@Sản Xuất Video AI",
    skuId: "",
    caption: "",
    hashtags: "",
    scheduledAt: "20:00 hôm nay",
  });

  const [newSpark, setNewSpark] = useState({
    kocHandle: "",
    sparkAuthCode: "",
    skuId: "",
    expiresAt: "30 ngày",
    hookRate3sPct: "32",
    roas: "4.5",
  });

  const [newKeyword, setNewKeyword] = useState({
    keyword: "",
    matchType: "broad" as ShopeeKeywordMatchType,
    isBrandKeyword: false,
    clicks: "0",
    spend: "0",
    orders: "0",
    gmv: "0",
  });

  const [newPromo, setNewPromo] = useState({
    programName: "",
    campaignType: "Flash Sale / Mega Sale",
    scheduleWindow: "00:00 – 23:59",
    registrationDeadline: "Trước 18:00 Thứ 6",
    skuId: "",
    proposedPromoPrice: "",
    stackedShopVoucherPct: "5",
    lockedStockQty: "20",
    note: "",
  });

  const [toast, setToast] = useState("");
  const saveTimerRef = useRef<number | null>(null);
  const pendingSaveRef = useRef<{
    botId: string;
    botName: string;
    botMeta: { name?: string; title?: string; soul?: string };
    state: AdsStudioState;
  } | null>(null);

  const flashToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => setToast((cur) => (cur === message ? "" : cur)), 3400);
  }, []);

  const putServerMemory = useCallback(
    (
      targetBotId: string,
      targetBotName: string,
      targetMeta: { name?: string; title?: string; soul?: string },
      stateToSave: AdsStudioState,
    ) =>
      api(`/api/bots/${encodeURIComponent(targetBotId)}/memory/file`, {
        method: "PUT",
        body: JSON.stringify({
          path: ADS_MEMORY_PATH,
          text: serializeAdsMemoryDoc(targetBotName, stateToSave, targetMeta),
        }),
        background: true,
      }).catch(() => {}),
    [],
  );

  const flushPendingSave = useCallback(() => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const pending = pendingSaveRef.current;
    if (!pending) return Promise.resolve();
    pendingSaveRef.current = null;
    return putServerMemory(pending.botId, pending.botName, pending.botMeta, pending.state);
  }, [putServerMemory]);

  const syncToServerMemory = useCallback(
    (nextState: AdsStudioState, immediate = false) => {
      writeLocalAdsStudioState(bot.id, nextState);
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      if (immediate) {
        pendingSaveRef.current = null;
        return putServerMemory(bot.id, bot.name, botMeta, nextState);
      }
      pendingSaveRef.current = {
        botId: bot.id,
        botName: bot.name,
        botMeta,
        state: nextState,
      };
      saveTimerRef.current = window.setTimeout(() => {
        saveTimerRef.current = null;
        pendingSaveRef.current = null;
        void putServerMemory(bot.id, bot.name, botMeta, nextState);
      }, 400);
      return Promise.resolve();
    },
    [bot.id, bot.name, botMeta, putServerMemory],
  );

  const dispatchPromptWithFlush = useCallback(
    (prompt: string, nextStateOverride?: AdsStudioState) => {
      if (nextStateOverride) {
        setStudio(nextStateOverride);
        void syncToServerMemory(nextStateOverride, true);
      } else {
        void flushPendingSave();
      }
      onSendToChat(prompt);
    },
    [flushPendingSave, onSendToChat, syncToServerMemory],
  );

  const handleSwitchToChatSafe = useCallback(() => {
    void flushPendingSave();
    onSwitchToChat();
  }, [flushPendingSave, onSwitchToChat]);

  const fetchFromServerMemory = useCallback(
    async (notify = false) => {
      try {
        const doc = await api<{ text?: string }>(
          `/api/bots/${encodeURIComponent(bot.id)}/memory/file?path=${encodeURIComponent(ADS_MEMORY_PATH)}`,
          { background: true },
        );
        if (doc?.text) {
          const parsed = parseAdsMemoryDoc(doc.text, botMeta);
          if (parsed) {
            setStudio(parsed);
            writeLocalAdsStudioState(bot.id, parsed);
            if (notify) flashToast("Đã đồng bộ dữ liệu quảng cáo & khuyến mãi sàn mới nhất từ bộ nhớ Bot.");
            return;
          }
        }
        const initial = readLocalAdsStudioState(bot.id, botMeta);
        setStudio(initial);
        void syncToServerMemory(initial, true);
        if (notify) flashToast("Đã khởi tạo sổ quảng cáo từ danh mục SKU thật của gian hàng.");
      } catch {
        if (notify) flashToast("Đang dùng dữ liệu lưu cục bộ trên trình duyệt.");
      }
    },
    [bot.id, botMeta, flashToast, syncToServerMemory],
  );

  useEffect(() => {
    setStudio(readLocalAdsStudioState(bot.id, botMeta));
    void fetchFromServerMemory(false);
    return () => {
      void flushPendingSave();
    };
  }, [bot.id, botMeta, fetchFromServerMemory, flushPendingSave]);

  const updateStudio = useCallback(
    (updater: (prev: AdsStudioState) => AdsStudioState) => {
      setStudio((prev) => {
        const next = updater(prev);
        void syncToServerMemory(next, false);
        return next;
      });
    },
    [syncToServerMemory],
  );

  const selectedSku = useMemo(
    () =>
      studio.skus.find((s) => s.id === studio.selectedBreakEvenSkuId) ??
      studio.skus[0] ?? {
        id: "default-sku",
        skuCode: "SKU-MAIN",
        name: "Sản phẩm chủ lực",
        listPrice: 450_000,
        shopDiscountPct: 5,
        estimatedCogs: 165_000,
        platformAndAffiliateFeePct: 22,
        targetProfitMarginPct: 12,
        currentStock: 50,
        registrationCode: "",
      },
    [studio.selectedBreakEvenSkuId, studio.skus],
  );

  const selectedSkuMath = useMemo(
    () => computeSkuBreakEven(selectedSku, ctx.lowStockLockThreshold),
    [ctx.lowStockLockThreshold, selectedSku],
  );

  const skuMathById = useMemo(
    () =>
      new Map(
        studio.skus.map((sku) => [
          sku.id,
          { sku, math: computeSkuBreakEven(sku, ctx.lowStockLockThreshold) },
        ]),
      ),
    [ctx.lowStockLockThreshold, studio.skus],
  );

  const portfolio = useMemo(() => summarizeAdsPortfolio(studio, ctx), [ctx, studio]);
  const liveCreativeScan = useMemo(
    () => scanAdsCreativeGuardrails(creativeDraft, ctx),
    [creativeDraft, ctx],
  );

  const hasDemoItems = useMemo(
    () =>
      studio.campaigns.some((c) => c.demo) ||
      studio.videoQueue.some((v) => v.demo) ||
      studio.sparkCodes.some((s) => s.demo) ||
      studio.keywords.some((k) => k.demo) ||
      studio.promoCampaigns.some((p) => p.demo),
    [studio.campaigns, studio.keywords, studio.promoCampaigns, studio.sparkCodes, studio.videoQueue],
  );

  const evaluatedCampaigns = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return studio.campaigns
      .map((campaign) => {
        const ids = campaignSkuIds(campaign);
        const attachedEntries = ids
          .map((id) => skuMathById.get(id))
          .filter((entry): entry is { sku: AdsSkuBreakEvenItem; math: SkuBreakEvenResult } =>
            Boolean(entry),
          );
        const attachedSkus =
          attachedEntries.length > 0 ? attachedEntries.map((e) => e.sku) : [selectedSku];
        const combinedMath =
          combineMultiSkuMath(attachedEntries.map((e) => e.math)) ?? selectedSkuMath;
        const primarySku = attachedSkus[0] ?? selectedSku;
        const ev = evaluateAdsCampaign(campaign, combinedMath, ctx);
        return { campaign, primarySku, attachedSkus, math: combinedMath, ev };
      })
      .filter(({ campaign, attachedSkus, ev }) => {
        if (campaignFilter === "gmv_max" && ev.group !== "gmv_max") return false;
        if (campaignFilter === "manual" && ev.group !== "manual") return false;
        if (campaignFilter === "kill" && ev.decision !== "kill") return false;
        if (campaignFilter === "scale" && ev.decision !== "scale") return false;
        if (campaignFilter === "learning" && ev.decision !== "learning") return false;
        if (
          campaignFilter === "warning" &&
          ev.decision !== "stock_locked" &&
          ev.funnelSymptom === "healthy" &&
          ev.targetRoiWarning === null
        ) {
          return false;
        }
        if (!q) return true;
        const skuMatch = attachedSkus.some(
          (s) =>
            s.name.toLowerCase().includes(q) ||
            displaySkuCode(s).toLowerCase().includes(q),
        );
        return (
          campaign.name.toLowerCase().includes(q) ||
          skuMatch ||
          campaign.note.toLowerCase().includes(q)
        );
      });
  }, [campaignFilter, ctx, searchQuery, selectedSku, selectedSkuMath, skuMathById, studio.campaigns]);

  const handlePatchWallet = (patch: Partial<AdsWalletState>) => {
    updateStudio((prev) => ({
      ...prev,
      wallet: {
        ...prev.wallet,
        ...patch,
        updatedAt: patch.updatedAt ?? nowHmText(),
      },
    }));
  };

  const handlePatchSelectedSku = (patch: Partial<AdsSkuBreakEvenItem>) => {
    updateStudio((prev) => ({
      ...prev,
      skus: prev.skus.map((s) => (s.id === selectedSku.id ? { ...s, ...patch } : s)),
    }));
  };

  const handleToggleNewCampaignSku = (skuId: string) => {
    setNewCampaign((prev) => {
      const base = prev.skuIds.length > 0 ? prev.skuIds : [selectedSku.id];
      const exists = base.includes(skuId);
      const next = exists ? base.filter((id) => id !== skuId) : [...base, skuId];
      return { ...prev, skuIds: next.length > 0 ? next : [skuId] };
    });
  };

  const handleToggleCampaignSku = (camp: AdsCampaignItem, skuId: string) => {
    const currentIds = campaignSkuIds(camp);
    const exists = currentIds.includes(skuId);
    if (exists && currentIds.length <= 1) {
      flashToast("Mỗi chiến dịch cần gắn tối thiểu 1 sản phẩm / SKU.");
      return;
    }
    const nextIds = exists ? currentIds.filter((id) => id !== skuId) : [...currentIds, skuId];
    handlePatchCampaign(camp.id, {
      skuId: nextIds[0]!,
      skuIds: nextIds,
    });
  };

  const handleAddCampaign = () => {
    const name = newCampaign.name.trim();
    if (!name) {
      flashToast("Vui lòng nhập tên chiến dịch quảng cáo.");
      return;
    }
    const chosenSkuIds =
      newCampaign.skuIds.length > 0 ? newCampaign.skuIds : [selectedSku.id];
    const primarySkuId = chosenSkuIds[0]!;
    const created: AdsCampaignItem = {
      id: `camp-${Date.now().toString(36)}`,
      name,
      format: newCampaign.format,
      status: "active",
      skuId: primarySkuId,
      skuIds: chosenSkuIds,
      dailyBudget: parseNum(newCampaign.dailyBudget, 500_000),
      targetRoi: parseOptionalRoi(newCampaign.targetRoi),
      spendToday: parseNum(newCampaign.spendToday, 0),
      adsGmvToday: parseNum(newCampaign.adsGmvToday, 0),
      ordersToday: Math.round(parseNum(newCampaign.ordersToday, 0)),
      hookRate3sPct: parseNum(newCampaign.hookRate3sPct, 0),
      ctrPct: parseNum(newCampaign.ctrPct, 0),
      crPct: parseNum(newCampaign.crPct, 0),
      note: newCampaign.note.trim(),
    };
    updateStudio((prev) => ({ ...prev, campaigns: [created, ...prev.campaigns] }));
    setAddingCampaign(false);
    setNewCampaign({
      name: "",
      format: ctx.platform === "shopee" ? "gmv_max_shopee" : "gmv_max",
      skuIds: [primarySkuId],
      dailyBudget: "500000",
      targetRoi: "4.2",
      spendToday: "0",
      adsGmvToday: "0",
      ordersToday: "0",
      hookRate3sPct: ctx.platform === "tiktok" ? "30" : "0",
      ctrPct: "1.8",
      crPct: "2.2",
      note: "",
    });
    flashToast("Đã thêm chiến dịch vào bảng kiểm toán.");
  };

  const handlePatchCampaign = (id: string, patch: Partial<AdsCampaignItem>) => {
    updateStudio((prev) => ({
      ...prev,
      campaigns: prev.campaigns.map((c) =>
        c.id === id ? { ...c, ...patch, demo: undefined } : c,
      ),
    }));
  };

  const handleStepCampaignBudget = (camp: AdsCampaignItem, factor: number) => {
    const base = camp.dailyBudget > 0 ? camp.dailyBudget : 100_000;
    const stepped = Math.max(50_000, Math.round((base * factor) / 10_000) * 10_000);
    handlePatchCampaign(camp.id, { dailyBudget: stepped });
  };

  const handleRemoveCampaign = (id: string) => {
    updateStudio((prev) => ({
      ...prev,
      campaigns: prev.campaigns.filter((c) => c.id !== id),
    }));
  };

  const handleAddPromo = () => {
    const programName = newPromo.programName.trim();
    if (!programName) {
      flashToast("Vui lòng nhập tên Chiến dịch Khuyến mãi của sàn.");
      return;
    }
    const targetSku =
      studio.skus.find((s) => s.id === newPromo.skuId) ?? selectedSku;
    const defaultPromoPrice = Math.round(targetSku.listPrice * 0.9);
    const created: PlatformPromoCampaignItem = {
      id: `prm-${Date.now().toString(36)}`,
      programName,
      campaignType: newPromo.campaignType.trim() || "Campaign Sàn",
      scheduleWindow: newPromo.scheduleWindow.trim() || "Cả ngày",
      registrationDeadline: newPromo.registrationDeadline.trim() || "Sắp hết hạn",
      skuId: targetSku.id,
      proposedPromoPrice: parseNum(newPromo.proposedPromoPrice, defaultPromoPrice),
      stackedShopVoucherPct: parseNum(newPromo.stackedShopVoucherPct, targetSku.shopDiscountPct),
      lockedStockQty: Math.max(1, Math.round(parseNum(newPromo.lockedStockQty, 20))),
      status: "open_invite",
      note: newPromo.note.trim(),
    };
    updateStudio((prev) => ({
      ...prev,
      promoCampaigns: [created, ...prev.promoCampaigns],
    }));
    setAddingPromo(false);
    setNewPromo({
      programName: "",
      campaignType: "Flash Sale / Mega Sale",
      scheduleWindow: "00:00 – 23:59",
      registrationDeadline: "Trước 18:00 Thứ 6",
      skuId: targetSku.id,
      proposedPromoPrice: "",
      stackedShopVoucherPct: "5",
      lockedStockQty: "20",
      note: "",
    });
    flashToast("Đã thêm chương trình Khuyến mãi sàn vào cổng thẩm định chống lỗ.");
  };

  const handlePatchPromo = (id: string, patch: Partial<PlatformPromoCampaignItem>) => {
    updateStudio((prev) => ({
      ...prev,
      promoCampaigns: prev.promoCampaigns.map((p) =>
        p.id === id ? { ...p, ...patch, demo: undefined } : p,
      ),
    }));
  };

  const handleRemovePromo = (id: string) => {
    updateStudio((prev) => ({
      ...prev,
      promoCampaigns: prev.promoCampaigns.filter((p) => p.id !== id),
    }));
  };

  const handleAddVideo = () => {
    const title = newVideo.title.trim();
    if (!title) {
      flashToast("Vui lòng nhập tiêu đề hoặc tên clip chờ đăng.");
      return;
    }
    const targetSkuId = newVideo.skuId || selectedSku.id;
    const rawCaption =
      ctx.industry === "tpbvsk" && newVideo.caption.trim()
        ? appendAdsTpbvskDisclaimer(newVideo.caption)
        : newVideo.caption.trim();
    const scan = scanAdsCreativeGuardrails(rawCaption, ctx);
    if (!scan.canPublishSafely) {
      flashToast("Caption đang dính từ cấm quảng cáo / VÙNG B — vui lòng sửa sạch trước khi đưa vào hàng đợi.");
      setCreativeDraft(rawCaption);
      setView("creative");
      return;
    }
    const created: AdsVideoPostItem = {
      id: `vid-${Date.now().toString(36)}`,
      title,
      videoSourcePath: newVideo.videoSourcePath.trim() || "videos/clip-9x16-clean.mp4",
      sourceBot: newVideo.sourceBot,
      skuId: targetSkuId,
      caption: rawCaption,
      hashtags: newVideo.hashtags.trim(),
      scheduledAt: newVideo.scheduledAt.trim() || "20:00 hôm nay",
      safeZoneChecked: true,
      musicCopyrightChecked: true,
      status: "pending_review",
    };
    updateStudio((prev) => ({ ...prev, videoQueue: [created, ...prev.videoQueue] }));
    setAddingVideo(false);
    setNewVideo({
      title: "",
      videoSourcePath: "",
      sourceBot: "@Sản Xuất Video AI",
      skuId: targetSkuId,
      caption: "",
      hashtags: "",
      scheduledAt: "20:00 hôm nay",
    });
    flashToast("Đã thêm video sạch luật vào hàng đợi TikTok Studio.");
  };

  const handlePatchVideo = (id: string, patch: Partial<AdsVideoPostItem>) => {
    updateStudio((prev) => ({
      ...prev,
      videoQueue: prev.videoQueue.map((v) =>
        v.id === id ? { ...v, ...patch, demo: undefined } : v,
      ),
    }));
  };

  const handleRemoveVideo = (id: string) => {
    updateStudio((prev) => ({
      ...prev,
      videoQueue: prev.videoQueue.filter((v) => v.id !== id),
    }));
  };

  const handleAddSpark = () => {
    const code = newSpark.sparkAuthCode.trim();
    if (!code) {
      flashToast("Vui lòng nhập mã ủy quyền Spark Ads từ KOC.");
      return;
    }
    const targetSkuId = newSpark.skuId || selectedSku.id;
    const created: AdsSparkCodeItem = {
      id: `spk-${Date.now().toString(36)}`,
      kocHandle: newSpark.kocHandle.trim() || "@koc.partner",
      sparkAuthCode: code,
      skuId: targetSkuId,
      expiresAt: newSpark.expiresAt.trim() || "30 ngày",
      hookRate3sPct: parseNum(newSpark.hookRate3sPct, 30),
      roas: parseNum(newSpark.roas, 0),
      status: "ready",
    };
    updateStudio((prev) => ({ ...prev, sparkCodes: [created, ...prev.sparkCodes] }));
    setAddingSpark(false);
    setNewSpark({
      kocHandle: "",
      sparkAuthCode: "",
      skuId: targetSkuId,
      expiresAt: "30 ngày",
      hookRate3sPct: "32",
      roas: "4.5",
    });
    flashToast("Đã lưu mã Spark Ads vào kho ủy quyền.");
  };

  const handlePatchSpark = (id: string, patch: Partial<AdsSparkCodeItem>) => {
    updateStudio((prev) => ({
      ...prev,
      sparkCodes: prev.sparkCodes.map((s) =>
        s.id === id ? { ...s, ...patch, demo: undefined } : s,
      ),
    }));
  };

  const handleRemoveSpark = (id: string) => {
    updateStudio((prev) => ({
      ...prev,
      sparkCodes: prev.sparkCodes.filter((s) => s.id !== id),
    }));
  };

  const handleAddKeyword = () => {
    const kw = newKeyword.keyword.trim();
    if (!kw) {
      flashToast("Vui lòng nhập từ khóa tìm kiếm Shopee.");
      return;
    }
    const created: ShopeeKeywordItem = {
      id: `kw-${Date.now().toString(36)}`,
      keyword: kw,
      matchType: newKeyword.matchType,
      isBrandKeyword: newKeyword.isBrandKeyword,
      clicks: Math.round(parseNum(newKeyword.clicks, 0)),
      spend: parseNum(newKeyword.spend, 0),
      orders: Math.round(parseNum(newKeyword.orders, 0)),
      gmv: parseNum(newKeyword.gmv, 0),
    };
    updateStudio((prev) => ({ ...prev, keywords: [created, ...prev.keywords] }));
    setAddingKeyword(false);
    setNewKeyword({
      keyword: "",
      matchType: "broad",
      isBrandKeyword: false,
      clicks: "0",
      spend: "0",
      orders: "0",
      gmv: "0",
    });
    flashToast("Đã thêm từ khóa vào bảng lọc Shopee Ads.");
  };

  const handlePatchKeyword = (id: string, patch: Partial<ShopeeKeywordItem>) => {
    updateStudio((prev) => ({
      ...prev,
      keywords: prev.keywords.map((k) =>
        k.id === id ? { ...k, ...patch, demo: undefined } : k,
      ),
    }));
  };

  const handleRemoveKeyword = (id: string) => {
    updateStudio((prev) => ({
      ...prev,
      keywords: prev.keywords.filter((k) => k.id !== id),
    }));
  };

  const handlePatchPlacement = (
    id: ShopeeDiscoveryPlacement["id"],
    patch: Partial<ShopeeDiscoveryPlacement>,
  ) => {
    updateStudio((prev) => ({
      ...prev,
      discoveryPlacements: prev.discoveryPlacements.map((p) =>
        p.id === id ? { ...p, ...patch } : p,
      ),
    }));
  };

  const handlePatchReadiness = (patch: Partial<ShopeeListingReadiness>) => {
    updateStudio((prev) => ({
      ...prev,
      listingReadiness: { ...prev.listingReadiness, ...patch },
    }));
  };

  const handlePatchBudget = (patch: Partial<AdsBudgetConfig>) => {
    updateStudio((prev) => ({
      ...prev,
      budget: { ...prev.budget, ...patch },
    }));
  };

  const handleClearDemo = () => {
    const cleaned = clearDemoAdsItems(studio);
    setStudio(cleaned);
    void syncToServerMemory(cleaned, true);
    flashToast("Đã xóa dữ liệu minh họa (giữ nguyên toàn bộ 18 SKU/Mã SKU & giá thật).");
  };

  const handleResetSample = () => {
    const fresh = createDefaultAdsStudioState(botMeta);
    setStudio(fresh);
    void syncToServerMemory(fresh, true);
    flashToast("Đã khôi phục cấu hình khởi tạo của gian hàng.");
  };

  const handleScanWalletOnly = () => {
    const portal =
      ctx.platform === "shopee"
        ? "Kênh Người Bán Shopee → Quảng Cáo Shopee (Số dư Tài khoản Quảng cáo)"
        : "TikTok Ads Manager / TikTok Shop Seller Center → Quảng cáo (Số dư Ví Ads)";
    dispatchPromptWithFlush(
      `[CHẾ ĐỘ ĐỌC SỐ DƯ VÍ — KHÔNG TỰ NẠP TIỀN]\nHãy mở trình duyệt ${portal} đang đăng nhập của gian hàng ${ctx.brandLabel}, đọc chính xác **Số dư Ví Quảng cáo hiện tại (VNĐ)** và cập nhật ngay lên giao diện bằng lệnh:\nnode .agents/skills/ads-studio-sync/scripts/ads-studio.mjs set-wallet --balance <so_du_vnd>\nSau đó báo cáo số dư hiện tại, tốc độ chi tiêu trung bình/ngày và ước tính còn đủ chạy bao nhiêu ngày để không bị đứt nhịp máy học GMV Max.`,
    );
  };

  const handleRunFullAdsAudit = () => {
    const portal =
      ctx.platform === "shopee"
        ? "Kênh Người Bán Shopee → Quảng Cáo Shopee (GMV Max Shopee, Tìm kiếm Sản phẩm & Khám phá)"
        : "TikTok Ads Manager / TikTok Shop Seller Center → Quảng cáo (GMV Max & các Camp Thủ công VSA, Spark Ads, PSA, LSA)";
    dispatchPromptWithFlush(
      `[CHẾ ĐỘ DRAFT-FIRST — KHÔNG TỰ BẤM XUẤT BẢN / TĂNG NGÂN SÁCH VƯỢT TRẦN]\nHãy chạy node .agents/skills/ads-studio-sync/scripts/ads-studio.mjs summary để đọc trần ngân sách (${fmtVnd(studio.budget.dailyBudgetCapVnd)}/ngày, mục tiêu ${ctx.efficiencyMetricLabel} <= ${studio.budget.targetCirOrTacosPct}%) và điểm hòa vốn theo Mã SKU từ ${ADS_MEMORY_PATH}. Sau đó mở trình duyệt ${portal} của gian hàng ${ctx.brandLabel}:\n1) Đọc **Số dư Ví Quảng cáo (VNĐ)** cập nhật qua ads-studio.mjs set-wallet --balance <so_du_vnd>.\n2) Quét đầy đủ cả **2 nhóm chiến dịch: ⚡ GMV Max và 🎛️ Camp Thủ Công** đang có trên tài khoản: lấy chính xác Tên camp, Trạng thái (active/paused/depleted), Ngân sách ngày, Mục tiêu ROI (Target ROI/ROAS), Mã SKU & danh sách tất cả Sản phẩm gắn trong từng camp, cùng số liệu Chi tiêu, GMV Ads, Số đơn, ${ctx.platform === "tiktok" ? "Hook 3s%, CTR%, CR%" : "CTR%, CR%"}.\n3) Đẩy toàn bộ danh sách chiến dịch lên giao diện qua node .agents/skills/ads-studio-sync/scripts/ads-studio.mjs upsert-campaign (truyền đủ --format, --status, --budget, --target-roi, --sku-ids).\n4) Lập bảng kiểm toán theo kỷ luật 3× CPA mục tiêu: chỉ rõ camp nào cần Cắt lỗ, camp nào đủ chuẩn Scale +20% (đối chiếu tồn kho với ${ctx.warehouseBotMention}) và camp nào đang học cấm tắt non.`,
    );
  };

  const handleApplyCampaignBudgetAndRoi = (
    camp: AdsCampaignItem,
    attachedSkus: AdsSkuBreakEvenItem[],
    decisionLabel: string,
  ) => {
    const skuListText = attachedSkus
      .map((s) => `${displaySkuCode(s)} (${s.name} · Tồn ${s.currentStock})`)
      .join(", ");
    const roiText =
      camp.targetRoi !== null && camp.targetRoi !== undefined
        ? `${camp.targetRoi}x`
        : "Tự động tối đa hóa phân phối";
    const groupText = isGmvMaxFormat(camp.format) ? "GMV Max" : `Camp Thủ công (${formatLabel(camp.format)})`;

    dispatchPromptWithFlush(
      `[CHẾ ĐỘ DRAFT-FIRST — CẬP NHẬT NGÂN SÁCH & MỤC TIÊU ROI TRÊN TRÌNH QUẢN LÝ ADS]\nMình vừa chốt thông số điều chỉnh trên Bảng Quản Lý Quảng Cáo cho chiến dịch:\n- Tên chiến dịch: "${camp.name}" [${groupText}]\n- Trạng thái mong muốn: ${camp.status === "paused" ? "Tạm dừng" : "Đang bật"}\n- Sản phẩm / Mã SKU trong camp: ${skuListText}\n- **Ngân sách ngày mới:** ${fmtVnd(camp.dailyBudget)}\n- **Mục tiêu ROI (Target ROAS) mới:** ${roiText}\n- Phán quyết kiểm toán hiện tại: ${decisionLabel}\n\nHãy mở trình quản lý quảng cáo của gian hàng ${ctx.brandLabel}, tìm đúng chiến dịch "${camp.name}", kiểm tra và điền mức Ngân sách ngày ${fmtVnd(camp.dailyBudget)} cùng Mục tiêu ROI ${roiText} ở chế độ chuẩn bị/chụp màn hình xác nhận trước khi bấm lưu cuối để mình kiểm tra.`,
    );
  };

  const handleScanPlatformPromos = () => {
    const promoPortal =
      ctx.platform === "shopee"
        ? "Kênh Người Bán Shopee → Kênh Marketing → Chương trình của Shopee (Product Campaigns / Flash Sale Sàn / Voucher Xtra)"
        : "TikTok Shop Seller Center → Khuyến mãi → Chiến dịch (Campaigns / Flash Sale / Ngày Đôi / Lương Về)";
    dispatchPromptWithFlush(
      `[CHẾ ĐỘ QUÉT CHIẾN DỊCH KHUYẾN MÃI CỦA SÀN — CẤM TỰ BẤM GỬI XÁC NHẬN ĐĂNG KÝ]\nHãy mở trình duyệt ${promoPortal} của gian hàng ${ctx.brandLabel}:\n1) Quét danh sách các **Chiến dịch Khuyến mãi của Sàn** đang mở cổng mời gian hàng đăng ký: lấy Tên chiến dịch, Loại hình (Mega Campaign / Flash Sale / Voucher), Khung thời gian diễn ra, Hạn chót đăng ký, Điều kiện mức giá giảm sàn yêu cầu và các Mã SKU đủ điều kiện.\n2) Ghi từng chương trình lên Tab 4 (Khuyến Mãi Sàn) qua lệnh:\nnode .agents/skills/ads-studio-sync/scripts/ads-studio.mjs upsert-promo --program "<ten_ct>" --type "<loai>" --window "<khung_gio>" --deadline "<han_dk>" --sku "<sku_id>" --promo-price <gia_de_xuat> --voucher-pct <voucher_shop_trung_gio> --lock-qty <sl_khoa_kho>\n3) Kiểm tra Cổng Chống Lỗ Cộng Dồn Voucher (Anti-Loss Gate) và báo cáo rõ chương trình nào ✅ Đủ biên lãi nên đăng ký, chương trình nào ❌ Thủng giá sàn hoặc ⚠️ Thiếu tồn kho cần chặn.`,
    );
  };

  const handleCrossCheckWithPromoBot = () => {
    const promoBrief =
      studio.promoCampaigns.length > 0
        ? studio.promoCampaigns
            .map((p) => {
              const sku = skuMathById.get(p.skuId)?.sku ?? selectedSku;
              const ev = evaluatePlatformPromoItem(p, sku, ctx);
              return `- ${p.programName} (${p.scheduleWindow}) · SKU ${displaySkuCode(sku)}: Giá niêm yết ${fmtVnd(sku.listPrice)} -> Giá ĐK ${fmtVnd(p.proposedPromoPrice)} (Voucher chồng ${p.stackedShopVoucherPct}%, Khóa kho ${p.lockedStockQty}) => Lãi ròng ${fmtVnd(ev.netProfitPerOrder)}/đơn [${ev.verdictLabel}]`;
            })
            .join("\n")
        : "- Hiện chưa có chương trình nào trong danh sách, đề nghị rà soát khung giá sàn chống lỗ trước kỳ Campaign tới.";
    dispatchPromptWithFlush(
      `Hãy dùng coordinate_bots (consult: true) phối hợp ngay với chuyên gia ${ctx.promoBotMention} để thẩm định chéo bảng Chiến dịch Khuyến mãi của sàn cho gian hàng ${ctx.brandLabel} theo đúng quy chuẩn 8 cột Anti-Loss Gate:\n${promoBrief}\n\nYêu cầu ${ctx.promoBotMention} kiểm tra kỹ bẫy cộng dồn Voucher Shop + Phí sàn + Affiliate + Tồn kho đệm và phản hồi kết luận duyệt/chặn cho từng SKU.`,
    );
  };

  const handleAiDraftPromoRegistration = (
    promo: PlatformPromoCampaignItem,
    sku: AdsSkuBreakEvenItem,
  ) => {
    const ev = evaluatePlatformPromoItem(promo, sku, ctx);
    if (ev.verdict === "blocked_loss" || ev.verdict === "blocked_stock") {
      flashToast("Chương trình này đang bị Cổng Anti-Loss chặn đỏ/vàng — hãy chỉnh lại giá ĐK, tắt Voucher chồng hoặc giảm SL khóa kho trước!");
      return;
    }
    dispatchPromptWithFlush(
      `[CHẾ ĐỘ DRAFT-FIRST — CHỈ LƯU BẢN NHÁP ĐĂNG KÝ CAMPAIGN SÀN, CẤM TỰ BẤM GỬI XÁC NHẬN]\nHãy mở mục Chiến dịch / Khuyến mãi trên Seller Center của gian hàng ${ctx.brandLabel}, tìm chương trình "${promo.programName}" (${promo.scheduleWindow} · Hạn ĐK: ${promo.registrationDeadline}):\n- Chọn Mã SKU: ${displaySkuCode(sku)} — "${sku.name}"\n- Điền Giá đề xuất đăng ký Campaign: ${fmtVnd(promo.proposedPromoPrice)} (Thực thu sau Voucher chồng ${promo.stackedShopVoucherPct}%: ${fmtVnd(ev.effectiveBuyerPrice)} · Lãi ròng dự kiến +${fmtVnd(ev.netProfitPerOrder)}/đơn)\n- Số lượng khóa kho Campaign: ${promo.lockedStockQty} (Còn dư ${ev.remainingStockAfterLock} đơn vị tồn an toàn)\nLưu ở trạng thái **Bản nháp**, cập nhật ads-studio.mjs upsert-promo --id "${promo.id}" --status draft_saved và gửi ảnh chụp màn hình để mình duyệt bấm Gửi cuối cùng.`,
    );
  };

  const handleAskWarehouseBeforeScale = (camp: AdsCampaignItem, sku: AdsSkuBreakEvenItem) => {
    dispatchPromptWithFlush(
      `Hãy dùng coordinate_bots (consult: true) hỏi ngay đồng đội ${ctx.warehouseBotMention} cùng phòng để kiểm tra an toàn tồn kho trước khi Scale quảng cáo cho Mã SKU ${displaySkuCode(sku)} — "${sku.name}" (Chiến dịch: "${camp.name}"):\n- Tồn ghi nhận trên bảng hiện tại: ${sku.currentStock} đơn vị.\n- Cần ${ctx.warehouseBotMention} xác nhận: Tồn thực tế khả dụng trên sàn, số ngày đủ bán (DOI có đạt >= 7 ngày không) và lịch lô hàng mới về để quyết định giữ nguyên thầu hay mở ngân sách +20%.`,
    );
  };

  const handleOrderHookRemix = (camp: AdsCampaignItem, sku: AdsSkuBreakEvenItem) => {
    dispatchPromptWithFlush(
      `Chiến dịch "${camp.name}" (Mã SKU: ${displaySkuCode(sku)} — "${sku.name}") đang có dấu hiệu yếu/mỏi mở đầu (Hook 3s: ${camp.hookRate3sPct}%, CTR: ${camp.ctrPct}%). Hãy dùng coordinate_bots đặt hàng ngay cho ${ctx.remixVideoBotMention} (hoặc ${ctx.videoAiBotMention}):\n- Làm 3 biến thể đổi 3 giây Hook mở đầu cận cảnh trực diện vào nỗi đau/kết cấu thật của "${sku.name}" (khung dọc 9:16 sạch watermark, chừa chuẩn Safe Zone 250px đỉnh / 420px đáy giỏ vàng / 180px phải).\n- Tuyệt đối tuân thủ rào chắn pháp lý: ${ctx.lockedAdsFirewallSummary}`,
    );
  };

  const handleUploadVideoDraftTikTokStudio = (video: AdsVideoPostItem) => {
    const sku = skuMathById.get(video.skuId)?.sku ?? selectedSku;
    const scan = scanAdsCreativeGuardrails(`${video.title}\n${video.caption}\n${video.hashtags}`, ctx);
    if (!scan.canPublishSafely) {
      flashToast("Caption video đang dính lỗi rào chắn pháp lý / VÙNG B — hãy sửa sạch ở Tab 3 trước!");
      setCreativeDraft(`${video.caption}\n${video.hashtags}`.trim());
      setView("creative");
      return;
    }
    if (sku.currentStock <= 0) {
      flashToast("SKU này đang hết tồn kho (= 0) — không thể gắn giỏ vàng lúc này!");
      return;
    }
    dispatchPromptWithFlush(
      `[CHẾ ĐỘ DRAFT-FIRST TRÊN TIKTOK STUDIO — CHỈ LƯU BẢN NHÁP, KHÔNG TỰ BẤM ĐĂNG NGAY]\nHãy mở trình duyệt TikTok Studio của gian hàng ${ctx.brandLabel} và thực hiện quy trình 7 bước chuẩn bị đăng video gắn giỏ vàng:\n- Tiêu đề / Kịch bản: "${video.title}"\n- Tệp nguồn 9:16 sạch watermark: ${video.videoSourcePath} (từ ${video.sourceBot})\n- SKU gắn thẻ Giỏ vàng duy nhất: [${displaySkuCode(sku)}] "${sku.name}" (Giá: ${fmtVnd(sku.listPrice)} · Tồn: ${sku.currentStock})\n- Caption & Hashtag sạch luật:\n"${video.caption}\n${video.hashtags}"\n- Bật Kiểm tra bản quyền âm thanh (Music Copyright Check), kiểm tra Safe Zone không đè giỏ vàng, lưu vào **Bản nháp (Draft)** trên TikTok Studio (khung giờ dự kiến: ${video.scheduledAt}), sau đó cập nhật trạng thái lên Bảng Quảng Cáo bằng ads-studio.mjs upsert-video --status studio_draft và báo cáo ảnh chụp màn hình để mình bấm duyệt xuất bản.`,
    );
  };

  const handleRequestNewVideoFromStudio = (targetBot: string) => {
    dispatchPromptWithFlush(
      `Hãy dùng coordinate_bots gửi Brief đặt video gắn giỏ mới sang ${targetBot} cho SKU chủ lực [${displaySkuCode(selectedSku)}] "${selectedSku.name}" (Giá ${fmtVnd(selectedSku.listPrice)}, Tồn ${selectedSku.currentStock}, Công bố ${selectedSku.registrationCode || "chính hãng"}):\n1) Xuất file .mp4 dọc 9:16 (>= 1080×1920) sạch 100% logo/watermark, chừa vùng Safe Zone (250px đỉnh, 420px đáy tránh giỏ vàng, 180px phải).\n2) Kèm 3 biến thể Hook 3 giây đầu và caption sạch tuyệt đối các từ cấm (${ctx.lockedAdsFirewallSummary}).\n3) Bàn giao đường dẫn file về lại cho tôi để lưu vào hàng đợi TikTok Studio qua ads-studio.mjs upsert-video.`,
    );
  };

  const handleRequestSparkCodesFromKoc = () => {
    dispatchPromptWithFlush(
      `Hãy dùng coordinate_bots nhắn cho đồng đội ${ctx.kocBotMention} cùng phòng:\n- Đề nghị rà soát các clip KOC đã lên sóng có tín hiệu giữ chân & ra đơn tự nhiên tốt cho [${displaySkuCode(selectedSku)}] "${selectedSku.name}" và các SKU tồn khỏe của gian hàng.\n- Thu mã ủy quyền **Spark Ads** (tối thiểu 30–60 ngày) gửi sang cho bộ phận Quảng Cáo để nạp vào Kho Spark Ads qua ads-studio.mjs upsert-spark.`,
    );
  };

  const handleHarvestShopeeKeywords = () => {
    dispatchPromptWithFlush(
      `[CHẾ ĐỘ DRAFT-FIRST — SHOPEE RETAIL MEDIA]\nHãy mở trình duyệt Kênh Người Bán Shopee → Quảng Cáo Shopee của gian hàng ${ctx.brandLabel}:\n1) Đọc báo cáo hiệu quả Từ khóa Tìm kiếm và 3 vị trí Quảng cáo Khám phá 7 ngày gần nhất.\n2) Phân loại từ khóa vào Bảng Quảng Cáo qua node .agents/skills/ads-studio-sync/scripts/ads-studio.mjs upsert-keyword theo 4 nhóm: 🛡️ Từ khóa Thương hiệu Korea Eundan (bảo vệ Top 1 đón sóng TikTok), 🟢 Từ khóa Vàng (>= 2 đơn, CIR tốt -> đề xuất tách Khớp Chính Xác +10..20%), 🔴 Từ khóa Đốt tiền (>= 25 click hoặc > 1.5× CPA mà 0 đơn -> đề xuất hạ thầu/tạm dừng), 🔵 Đang học (< 20 click).\n3) Trình bảng đề xuất chỉnh thầu nháp để mình duyệt, giữ chặt TACOS toàn shop <= ${studio.budget.targetCirOrTacosPct}%.`,
    );
  };

  const handleSendSummaryToReportBot = () => {
    const walletNote =
      studio.wallet.balanceVnd !== null
        ? fmtVnd(studio.wallet.balanceVnd)
        : "Chưa quét";
    dispatchPromptWithFlush(
      `Hãy chạy node .agents/skills/ads-studio-sync/scripts/ads-studio.mjs summary rồi dùng coordinate_bots gửi bản chốt số liệu Quảng Cáo hôm nay sang đồng đội ${ctx.reportBotMention} cùng phòng:\n- Số dư Ví Quảng cáo: ${walletNote} (${portfolio.walletEval.label})\n- Chi tiêu Ads hôm nay: ${fmtVnd(portfolio.totalSpendToday)} / Trần ${fmtVnd(studio.budget.dailyBudgetCapVnd)}\n- GMV từ Ads: ${fmtVnd(portfolio.totalAdsGmvToday)} · ROAS thực: ${portfolio.portfolioRoas !== null ? `${portfolio.portfolioRoas}x` : "Chưa phát sinh"}\n- ${ctx.efficiencyMetricLabel}: ${ctx.platform === "shopee" ? (portfolio.shopTacosPct !== null ? `${portfolio.shopTacosPct}%` : "Chưa có") : (portfolio.portfolioCirPct !== null ? `${portfolio.portfolioCirPct}%` : "Chưa có")} (Mục tiêu <= ${studio.budget.targetCirOrTacosPct}%)\n- Chiến dịch: ${portfolio.gmvMaxCount} GMV Max · ${portfolio.manualCount} Camp Thủ công (Cắt lỗ ${portfolio.killCount} · Scale ${portfolio.scaleCount} · Đang học ${portfolio.learningCount})\n- Khuyến mãi sàn: ${portfolio.promoEligibleCount} đủ chuẩn ĐK · ${portfolio.promoBlockedCount} chặn chống lỗ/tồn.`,
    );
  };

  const handleCopyCleanCreative = async () => {
    const trimmed = creativeDraft.trim();
    if (!trimmed) {
      flashToast("Khung kiểm duyệt đang trống.");
      return;
    }
    if (!liveCreativeScan.canPublishSafely) {
      flashToast("Nội dung vẫn còn mục vi phạm — hãy xử lý hết cảnh báo trước khi sao chép!");
      return;
    }
    try {
      await navigator.clipboard.writeText(trimmed);
      flashToast("Đã sao chép Caption / Hook sạch luật vào clipboard (0 tốn token).");
    } catch {
      flashToast("Trình duyệt không cho phép truy cập clipboard.");
    }
  };

  const handleAiRewriteCreative = () => {
    const raw = creativeDraft.trim();
    if (!raw) {
      flashToast("Vui lòng dán kịch bản Hook 3s hoặc Caption cần viết lại.");
      return;
    }
    const issues = liveCreativeScan.violations
      .map((v) => `- ${v.reason} (Dính cụm: "${v.matchedText}")`)
      .join("\n");
    dispatchPromptWithFlush(
      `Hãy viết lại 3 phương án Hook 3 giây đầu + Caption đăng kênh gắn giỏ cho gian hàng ${ctx.brandLabel} (SKU: [${displaySkuCode(selectedSku)}] "${selectedSku.name}") vừa cuốn hút chuyển đổi cao vừa SẠCH 100% các lỗi chính sách quảng cáo & VÙNG B sau:\n${issues || "- Đảm bảo ngôn từ tự nhiên, đúng công bố Bộ Y tế và thúc đẩy bấm Giỏ hàng trên sàn."}\n\nNội dung gốc cần viết lại:\n"${raw}"`,
    );
  };

  const allListingReady =
    studio.listingReadiness.ratingAbove47 &&
    studio.listingReadiness.coverAndFrameReady &&
    studio.listingReadiness.voucherAndBundleActive &&
    studio.listingReadiness.sharedPosBufferChecked;

  const allocCoreVnd = Math.round((studio.budget.dailyBudgetCapVnd * studio.budget.core70Pct) / 100);
  const allocScaleVnd = Math.round((studio.budget.dailyBudgetCapVnd * studio.budget.scale20Pct) / 100);
  const allocTestVnd = Math.round((studio.budget.dailyBudgetCapVnd * studio.budget.test10Pct) / 100);

  const activeNewCampSkuIds =
    newCampaign.skuIds.length > 0 ? newCampaign.skuIds : [selectedSku.id];

  return (
    <main
      data-bot-tool="ads-management"
      aria-label={ctx.headerTitle}
      className="flex min-h-0 flex-1 flex-col overflow-hidden bg-app text-ink"
    >
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-hairline/50 bg-panel/80 px-4 py-3 backdrop-blur-md">
        <div className="flex min-w-0 items-center gap-3 pl-9 md:pl-0">
          <BotAvatar bot={bot} size={34} animated={false} label={bot.name} />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-[15px] font-semibold text-ink">{ctx.headerTitle}</h1>
              <span className="rounded-full bg-success/15 px-2.5 py-0.5 text-[11px] font-semibold text-success">
                {ctx.brandLabel}
              </span>
            </div>
            <p className="truncate text-[12px] text-ink-secondary">{ctx.headerSubtitle}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label="Chế độ Bảng Quản Lý Quảng Cáo"
            className="flex flex-wrap items-center gap-1 rounded-full border border-hairline/50 bg-inset p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={view === "audit"}
              onClick={() => setView("audit")}
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium transition-colors",
                view === "audit"
                  ? "bg-success text-success-ink font-semibold"
                  : "text-ink-secondary hover:text-ink",
              )}
            >
              <TrendingUp size={13} />
              Kiểm toán Ads ({studio.campaigns.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={view === "channel"}
              onClick={() => setView("channel")}
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium transition-colors",
                view === "channel"
                  ? "bg-success text-success-ink font-semibold"
                  : "text-ink-secondary hover:text-ink",
              )}
            >
              {ctx.supportsTikTokStudio ? <Film size={13} /> : <KeyRound size={13} />}
              {ctx.supportsTikTokStudio
                ? `Đăng Video & Spark (${studio.videoQueue.length + studio.sparkCodes.length})`
                : `Từ Khóa & Khám Phá (${studio.keywords.length})`}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={view === "creative"}
              onClick={() => setView("creative")}
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium transition-colors",
                view === "creative"
                  ? "bg-success text-success-ink font-semibold"
                  : "text-ink-secondary hover:text-ink",
              )}
            >
              <ShieldCheck size={13} />
              Quét Luật & Ngân Sách
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={view === "promos"}
              onClick={() => setView("promos")}
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium transition-colors",
                view === "promos"
                  ? "bg-success text-success-ink font-semibold"
                  : "text-ink-secondary hover:text-ink",
              )}
            >
              <Gift size={13} />
              Khuyến Mãi Sàn ({studio.promoCampaigns.length})
            </button>
          </div>

          <button
            type="button"
            data-bot-tool-switch="chat"
            onClick={handleSwitchToChatSafe}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-hairline/60 bg-card px-3 text-[12px] font-medium text-ink hover:bg-raised"
          >
            <MessageSquare size={13} />
            Chế độ Chat AI
          </button>
          <button
            type="button"
            aria-label="Cài đặt Bot"
            onClick={() => dispatch({ type: "toggleSettings", open: true })}
            className="inline-flex size-8 items-center justify-center rounded-full border border-hairline/60 bg-card text-ink-secondary hover:bg-raised hover:text-ink"
          >
            <Settings size={14} />
          </button>
        </div>
      </header>

      {toast && (
        <div
          role="status"
          className="flex shrink-0 items-center justify-between border-b border-success/30 bg-success/10 px-4 py-2 text-[12.5px] font-medium text-success"
        >
          <span>{toast}</span>
          <button
            type="button"
            onClick={() => setToast("")}
            className="text-[11px] underline hover:opacity-80"
          >
            Đóng
          </button>
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 md:px-6">
        <div className="mx-auto flex max-w-7xl flex-col gap-4">
          {view === "audit" && (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <div
                  className={cn(
                    "rounded-xl border bg-card px-3.5 py-3",
                    portfolio.walletEval.level === "critical"
                      ? "border-danger/60"
                      : portfolio.walletEval.level === "low"
                        ? "border-warning/60"
                        : "border-hairline/50",
                  )}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium tracking-wide text-ink-secondary uppercase">
                      <Wallet size={12} className="text-success" />
                      Số Dư Ví Quảng Cáo
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setEditingWallet((v) => !v)}
                        className="rounded border border-hairline/60 bg-inset px-1.5 py-0.5 text-[10px] font-medium text-ink-secondary hover:text-ink"
                      >
                        {editingWallet ? "Xong" : "Sửa"}
                      </button>
                      <button
                        type="button"
                        onClick={handleScanWalletOnly}
                        className="rounded bg-accent/15 px-1.5 py-0.5 text-[10px] font-semibold text-accent-text hover:opacity-90"
                      >
                        Quét ví
                      </button>
                    </div>
                  </div>
                  {editingWallet ? (
                    <div className="mt-1.5 flex items-center gap-1.5">
                      <input
                        type="text"
                        inputMode="numeric"
                        aria-label="Nhập số dư ví quảng cáo VNĐ"
                        placeholder="Nhập số dư ví (₫)..."
                        value={
                          studio.wallet.balanceVnd !== null
                            ? studio.wallet.balanceVnd.toLocaleString("vi-VN")
                            : ""
                        }
                        onChange={(e) => {
                          const raw = e.target.value.trim();
                          handlePatchWallet({
                            balanceVnd: raw === "" ? null : parseNum(raw, 0),
                          });
                        }}
                        className={cn(fieldCls, "h-7 font-mono text-[12.5px]")}
                      />
                    </div>
                  ) : (
                    <div
                      className={cn(
                        "mt-1 font-mono text-[18px] font-bold tabular-nums",
                        portfolio.walletEval.level === "critical"
                          ? "text-danger"
                          : portfolio.walletEval.level === "low"
                            ? "text-warning"
                            : portfolio.walletEval.level === "healthy"
                              ? "text-success"
                              : "text-ink-secondary",
                      )}
                    >
                      {studio.wallet.balanceVnd !== null
                        ? fmtVnd(studio.wallet.balanceVnd)
                        : "Chưa quét"}
                    </div>
                  )}
                  <div className="mt-0.5 truncate text-[11.5px] text-ink-tertiary">
                    {portfolio.walletEval.label}
                    {portfolio.walletEval.estimatedDaysLeft !== null
                      ? ` (~${portfolio.walletEval.estimatedDaysLeft} ngày)`
                      : ""}
                    {studio.wallet.updatedAt ? ` · ${studio.wallet.updatedAt}` : ""}
                  </div>
                </div>

                <KpiCard
                  label="Chi Tiêu Hôm Nay / Trần"
                  value={`${fmtVnd(portfolio.totalSpendToday)}`}
                  hint={`Trần: ${fmtVnd(studio.budget.dailyBudgetCapVnd)} (${portfolio.budgetUsedPct ?? 0}%)`}
                  tone={
                    (portfolio.budgetUsedPct ?? 0) > 100
                      ? "danger"
                      : (portfolio.budgetUsedPct ?? 0) > 85
                        ? "warning"
                        : "ink"
                  }
                />
                <KpiCard
                  label={`ROAS Thực & ${ctx.efficiencyMetricLabel}`}
                  value={
                    portfolio.portfolioRoas !== null
                      ? `${portfolio.portfolioRoas}x · ${
                          ctx.platform === "shopee"
                            ? `${portfolio.shopTacosPct ?? 0}%`
                            : `${portfolio.portfolioCirPct ?? 0}%`
                        }`
                      : "Chưa phát sinh"
                  }
                  hint={`GMV Ads: ${fmtVnd(portfolio.totalAdsGmvToday)} · Mục tiêu <= ${studio.budget.targetCirOrTacosPct}%`}
                  tone={
                    ctx.platform === "shopee"
                      ? (portfolio.shopTacosPct ?? 0) > studio.budget.targetCirOrTacosPct
                        ? "danger"
                        : "success"
                      : (portfolio.portfolioCirPct ?? 0) > studio.budget.targetCirOrTacosPct
                        ? "warning"
                        : "success"
                  }
                />
                <KpiCard
                  label="GMV Max vs Camp Thủ Công"
                  value={`${portfolio.gmvMaxCount} GMV · ${portfolio.manualCount} Thủ công`}
                  hint={`Cắt lỗ ${portfolio.killCount} · Scale ${portfolio.scaleCount} · Đang học ${portfolio.learningCount}`}
                  tone={
                    portfolio.killCount > 0
                      ? "danger"
                      : portfolio.scaleCount > 0
                        ? "success"
                        : "ink"
                  }
                />
                <KpiCard
                  label="Khóa Tồn, ROI & Phễu"
                  value={`${portfolio.stockOrFatigueCount} cảnh báo`}
                  hint={
                    ctx.platform === "shopee"
                      ? `Tồn <= ${ctx.lowStockLockThreshold}, ROI < Hòa vốn hoặc Từ khóa đốt tiền`
                      : `Tồn <= ${ctx.lowStockLockThreshold}, ROI < Hòa vốn hoặc Hook 3s < 25%`
                  }
                  tone={portfolio.stockOrFatigueCount > 0 ? "warning" : "success"}
                />
              </div>

              <section className="rounded-2xl border border-hairline/50 bg-card p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Calculator size={16} className="text-success" />
                    <h2 className="text-[14px] font-semibold text-ink">
                      Toán Học Điểm Hòa Vốn Theo Mã SKU Thật ({studio.skus.length} SKU Gian Hàng · 0 Token)
                    </h2>
                  </div>
                  <span className="text-[11.5px] text-ink-secondary">
                    Mã SKU: <strong className="font-mono text-accent-text">{displaySkuCode(selectedSku)}</strong>
                    {" · "}Công bố: <strong className="font-mono text-ink">{selectedSku.registrationCode || "Chính hãng"}</strong>
                    {" · "}Tồn KN-04:{" "}
                    <strong
                      className={cn(
                        "font-mono",
                        selectedSkuMath.stockLockedForScale ? "text-warning" : "text-success",
                      )}
                    >
                      {selectedSku.currentStock}
                    </strong>
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-6">
                  <div className="md:col-span-2">
                    <label className="mb-1 block text-[11px] font-medium text-ink-secondary">
                      Chọn Mã SKU thẩm định hòa vốn
                    </label>
                    <select
                      aria-label="Chọn SKU thẩm định hòa vốn"
                      value={selectedSku.id}
                      onChange={(e) =>
                        updateStudio((prev) => ({
                          ...prev,
                          selectedBreakEvenSkuId: e.target.value,
                        }))
                      }
                      className={fieldCls}
                    >
                      {studio.skus.map((sku) => (
                        <option key={sku.id} value={sku.id}>
                          [{displaySkuCode(sku)}] {sku.name} ({fmtVnd(sku.listPrice)} · Tồn {sku.currentStock})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-ink-secondary">
                      Giá niêm yết (₫)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={selectedSku.listPrice.toLocaleString("vi-VN")}
                      onChange={(e) =>
                        handlePatchSelectedSku({ listPrice: parseNum(e.target.value, 0) })
                      }
                      className={cn(fieldCls, "font-mono")}
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-ink-secondary">
                      Voucher shop (%) · Phí sàn+HH (%)
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <input
                        type="number"
                        min={0}
                        max={80}
                        aria-label="Voucher giảm giá shop %"
                        value={selectedSku.shopDiscountPct}
                        onChange={(e) =>
                          handlePatchSelectedSku({ shopDiscountPct: parseNum(e.target.value, 0) })
                        }
                        className={cn(fieldCls, "font-mono")}
                      />
                      <input
                        type="number"
                        min={0}
                        max={80}
                        aria-label="Tổng phí sàn và hoa hồng %"
                        value={selectedSku.platformAndAffiliateFeePct}
                        onChange={(e) =>
                          handlePatchSelectedSku({
                            platformAndAffiliateFeePct: parseNum(e.target.value, 0),
                          })
                        }
                        className={cn(fieldCls, "font-mono")}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-ink-secondary">
                      Giá vốn + gói ước tính (₫)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={selectedSku.estimatedCogs.toLocaleString("vi-VN")}
                      onChange={(e) =>
                        handlePatchSelectedSku({ estimatedCogs: parseNum(e.target.value, 0) })
                      }
                      className={cn(fieldCls, "font-mono")}
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-ink-secondary">
                      Lãi ròng mục tiêu (%) · Tồn
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <input
                        type="number"
                        min={0}
                        max={60}
                        aria-label="Biên lãi mục tiêu sau Ads %"
                        value={selectedSku.targetProfitMarginPct}
                        onChange={(e) =>
                          handlePatchSelectedSku({
                            targetProfitMarginPct: parseNum(e.target.value, 0),
                          })
                        }
                        className={cn(fieldCls, "font-mono")}
                      />
                      <input
                        type="number"
                        min={0}
                        aria-label="Tồn kho hiện tại của SKU"
                        value={selectedSku.currentStock}
                        onChange={(e) =>
                          handlePatchSelectedSku({
                            currentStock: Math.round(parseNum(e.target.value, 0)),
                          })
                        }
                        className={cn(fieldCls, "font-mono")}
                      />
                    </div>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                  <div className="rounded-xl border border-hairline/50 bg-inset px-3 py-2">
                    <div className="text-[11px] text-ink-secondary">Lãi gộp trước Ads</div>
                    <div
                      className={cn(
                        "mt-0.5 font-mono text-[15px] font-bold",
                        selectedSkuMath.grossProfitBeforeAds > 0 ? "text-ink" : "text-danger",
                      )}
                    >
                      {fmtVnd(selectedSkuMath.grossProfitBeforeAds)} ({selectedSkuMath.grossMarginBeforeAdsPct}%)
                    </div>
                  </div>
                  <div className="rounded-xl border border-hairline/50 bg-inset px-3 py-2">
                    <div className="text-[11px] text-ink-secondary">ROAS Hòa vốn / Trần CIR</div>
                    <div className="mt-0.5 font-mono text-[15px] font-bold text-warning">
                      {selectedSkuMath.breakEvenRoas !== null
                        ? `${selectedSkuMath.breakEvenRoas}x`
                        : "Lỗ gộp"}{" "}
                      · {selectedSkuMath.maxBreakEvenCirPct}%
                    </div>
                  </div>
                  <div className="rounded-xl border border-hairline/50 bg-inset px-3 py-2">
                    <div className="text-[11px] text-ink-secondary">ROAS Đủ Chuẩn Scale</div>
                    <div className="mt-0.5 font-mono text-[15px] font-bold text-success">
                      {selectedSkuMath.targetScaleRoas !== null
                        ? `>= ${selectedSkuMath.targetScaleRoas}x`
                        : "Cần giảm vốn/phí"}
                    </div>
                  </div>
                  <div className="rounded-xl border border-hairline/50 bg-inset px-3 py-2">
                    <div className="text-[11px] text-ink-secondary">CPA Mục tiêu / Hòa vốn</div>
                    <div className="mt-0.5 font-mono text-[15px] font-bold text-ink">
                      {fmtVnd(selectedSkuMath.targetCpa)}
                    </div>
                  </div>
                  <div className="rounded-xl border border-hairline/50 bg-inset px-3 py-2">
                    <div className="text-[11px] text-ink-secondary">Ngưỡng Học 3× CPA</div>
                    <div className="mt-0.5 font-mono text-[15px] font-bold text-accent-text">
                      {fmtVnd(selectedSkuMath.minLearningSpend3xCpa)}
                    </div>
                  </div>
                </div>

                {selectedSkuMath.stockLockedForScale && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warning/40 bg-warning/10 px-3 py-2 text-[12px] text-warning">
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <AlertTriangle size={14} />
                      Khóa an toàn tồn kho: Mã {displaySkuCode(selectedSku)} chỉ còn {selectedSku.currentStock} đơn vị (&lt;= {ctx.lowStockLockThreshold}) — CẤM tự tăng ngân sách Ads khi chưa xác nhận DOI &gt;= 7 ngày với {ctx.warehouseBotMention}.
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        handleAskWarehouseBeforeScale(
                          {
                            id: "sku-check",
                            name: `Kiểm tra tồn trước Scale · ${selectedSku.name}`,
                            format: formatOptions[0]!.id,
                            skuId: selectedSku.id,
                            dailyBudget: 0,
                            spendToday: 0,
                            adsGmvToday: 0,
                            ordersToday: 0,
                            hookRate3sPct: 0,
                            ctrPct: 0,
                            crPct: 0,
                            note: "",
                          },
                          selectedSku,
                        )
                      }
                      className="inline-flex h-7 items-center gap-1 rounded-lg border border-warning/50 bg-card px-2.5 text-[11.5px] font-semibold text-ink hover:bg-raised"
                    >
                      <Truck size={12} />
                      Hỏi {ctx.warehouseBotMention}
                    </button>
                  </div>
                )}
              </section>

              <section className="rounded-2xl border border-hairline/50 bg-card p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { id: "all", label: `Tất cả (${studio.campaigns.length})` },
                        { id: "gmv_max", label: `⚡ GMV Max (${portfolio.gmvMaxCount})` },
                        { id: "manual", label: `🎛️ Camp Thủ Công (${portfolio.manualCount})` },
                        { id: "kill", label: `🔴 Cần cắt lỗ (${portfolio.killCount})` },
                        { id: "scale", label: `🟢 Đủ chuẩn Scale (${portfolio.scaleCount})` },
                        { id: "learning", label: `🔵 Đang học (${portfolio.learningCount})` },
                        { id: "warning", label: `🟠 Tồn / ROI / Phễu (${portfolio.stockOrFatigueCount})` },
                      ] as const
                    ).map((pill) => (
                      <button
                        key={pill.id}
                        type="button"
                        onClick={() => setCampaignFilter(pill.id)}
                        className={cn(
                          "h-7 rounded-full border px-2.5 text-[11.5px] font-medium transition-colors",
                          campaignFilter === pill.id
                            ? "border-accent bg-accent/15 text-accent-text font-semibold"
                            : "border-hairline/50 bg-inset text-ink-secondary hover:text-ink",
                        )}
                      >
                        {pill.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search
                        size={13}
                        className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-ink-tertiary"
                      />
                      <input
                        type="search"
                        placeholder="Tìm tên camp / Mã SKU..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="h-8 w-44 rounded-lg border border-hairline/60 bg-inset pr-2.5 pl-7 text-[12px] text-ink outline-none focus:border-accent"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => void fetchFromServerMemory(true)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-hairline/60 bg-inset px-2.5 text-[12px] font-medium text-ink hover:bg-raised"
                    >
                      <RefreshCw size={13} />
                      Đồng bộ
                    </button>

                    <button
                      type="button"
                      onClick={handleRunFullAdsAudit}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-success px-3 text-[12px] font-semibold text-success-ink hover:opacity-90"
                    >
                      <Sparkles size={13} />
                      Kiểm tra các Camp Quảng Cáo & Số dư Ví
                    </button>

                    <button
                      type="button"
                      onClick={() => setAddingCampaign((v) => !v)}
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-hairline/60 bg-card px-2.5 text-[12px] font-medium text-ink hover:bg-raised"
                    >
                      <Plus size={13} />
                      Thêm camp
                    </button>

                    {hasDemoItems && (
                      <button
                        type="button"
                        onClick={handleClearDemo}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-hairline/60 bg-inset px-2.5 text-[12px] text-ink-secondary hover:text-danger"
                      >
                        <Trash2 size={13} />
                        Xóa mẫu
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleResetSample}
                      title="Khôi phục cấu hình mẫu"
                      className="inline-flex size-8 items-center justify-center rounded-lg border border-hairline/60 bg-inset text-ink-secondary hover:text-ink"
                    >
                      <RotateCcw size={13} />
                    </button>
                  </div>
                </div>

                {addingCampaign && (
                  <div className="mt-3 rounded-xl border border-accent-border/40 bg-inset p-3">
                    <div className="grid grid-cols-1 gap-2.5 md:grid-cols-6">
                      <div className="md:col-span-2">
                        <label className="mb-1 block text-[11px] text-ink-secondary">
                          Tên chiến dịch (GMV Max hoặc Thủ công)
                        </label>
                        <input
                          type="text"
                          placeholder="VD: GMV Max · Tosowoong Peel Gel & Arbutin"
                          value={newCampaign.name}
                          onChange={(e) =>
                            setNewCampaign((p) => ({ ...p, name: e.target.value }))
                          }
                          className={fieldCls}
                        />
                      </div>
                      <div className="md:col-span-2">
                        <label className="mb-1 block text-[11px] text-ink-secondary">
                          Loại chiến dịch
                        </label>
                        <select
                          value={newCampaign.format}
                          onChange={(e) =>
                            setNewCampaign((p) => ({
                              ...p,
                              format: e.target.value as AdsCampaignFormat,
                            }))
                          }
                          className={fieldCls}
                        >
                          {formatOptions.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              {campaignGroupOfFormat(opt.id) === "gmv_max" ? "⚡ " : "🎛️ "}
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] text-ink-secondary">
                          Ngân sách ngày (₫)
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={newCampaign.dailyBudget}
                          onChange={(e) =>
                            setNewCampaign((p) => ({ ...p, dailyBudget: e.target.value }))
                          }
                          className={cn(fieldCls, "font-mono")}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] text-ink-secondary">
                          Mục tiêu ROI (x)
                        </label>
                        <input
                          type="text"
                          inputMode="decimal"
                          placeholder="VD: 4.5"
                          value={newCampaign.targetRoi}
                          onChange={(e) =>
                            setNewCampaign((p) => ({ ...p, targetRoi: e.target.value }))
                          }
                          className={cn(fieldCls, "font-mono")}
                        />
                      </div>
                    </div>

                    <div className="mt-2.5">
                      <div className="mb-1.5 text-[11px] font-medium text-ink-secondary">
                        Chọn 1 hoặc nhiều Sản phẩm / Mã SKU nằm trong chiến dịch ({activeNewCampSkuIds.length} SP đã chọn):
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {studio.skus.map((s) => {
                          const checked = activeNewCampSkuIds.includes(s.id);
                          return (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => handleToggleNewCampaignSku(s.id)}
                              className={cn(
                                "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11.5px] transition-colors",
                                checked
                                  ? "border-accent bg-accent/15 text-ink font-semibold"
                                  : "border-hairline/60 bg-card text-ink-secondary hover:text-ink",
                              )}
                            >
                              <code className="font-mono text-[11px] text-accent-text">
                                {displaySkuCode(s)}
                              </code>
                              <span className="max-w-52 truncate">{s.name}</span>
                              <span className="font-mono text-[10.5px] text-ink-tertiary">
                                (Tồn {s.currentStock})
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="mt-2.5 flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setAddingCampaign(false)}
                        className="h-8 rounded-lg border border-hairline/60 px-3 text-[12px] text-ink-secondary hover:text-ink"
                      >
                        Hủy
                      </button>
                      <button
                        type="button"
                        onClick={handleAddCampaign}
                        className="h-8 rounded-lg bg-accent px-3.5 text-[12px] font-semibold text-accent-ink hover:opacity-90"
                      >
                        Lưu chiến dịch
                      </button>
                    </div>
                  </div>
                )}

                <div className="mt-3 flex flex-col gap-3">
                  {evaluatedCampaigns.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-hairline/60 bg-inset px-4 py-8 text-center text-[13px] text-ink-secondary">
                      Chưa có chiến dịch nào trong bộ lọc này. Bấm <strong>Kiểm tra các Camp Quảng Cáo & Số dư Ví</strong> để Bot mở trình quản lý Ads quét toàn bộ camp <strong>GMV Max</strong> & <strong>Camp Thủ Công</strong>, hoặc bấm <strong>+ Thêm camp</strong>.
                    </div>
                  ) : (
                    evaluatedCampaigns.map(({ campaign, primarySku, attachedSkus, math, ev }) => {
                      const isPickerOpen = expandedSkuPickerCampId === campaign.id;
                      return (
                        <div
                          key={campaign.id}
                          className="rounded-xl border border-hairline/60 bg-inset p-3.5"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={cn(
                                    "rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                                    ev.group === "gmv_max"
                                      ? "border-success/50 bg-success/15 text-success"
                                      : "border-hairline/70 bg-card text-ink",
                                  )}
                                >
                                  {ev.group === "gmv_max"
                                    ? `⚡ GMV Max`
                                    : `🎛️ Camp Thủ Công · ${formatLabel(campaign.format)}`}
                                </span>

                                <select
                                  aria-label="Trạng thái chiến dịch"
                                  value={ev.status}
                                  onChange={(e) =>
                                    handlePatchCampaign(campaign.id, {
                                      status: e.target.value as AdsCampaignStatus,
                                    })
                                  }
                                  className="h-6 rounded-full border border-hairline/60 bg-card px-2 text-[11px] font-medium text-ink"
                                >
                                  {CAMPAIGN_STATUS_OPTIONS.map((st) => (
                                    <option key={st.id} value={st.id}>
                                      {st.label}
                                    </option>
                                  ))}
                                </select>

                                <span
                                  className={cn(
                                    "rounded-full border px-2.5 py-0.5 text-[11px]",
                                    DECISION_BADGE[ev.decision],
                                  )}
                                >
                                  {ev.decisionLabel}
                                </span>

                                {campaign.demo && (
                                  <span className="rounded bg-warning/15 px-1.5 py-0.5 text-[10.5px] font-semibold text-warning">
                                    Mẫu minh họa
                                  </span>
                                )}
                              </div>

                              <input
                                type="text"
                                aria-label="Tên chiến dịch"
                                value={campaign.name}
                                onChange={(e) =>
                                  handlePatchCampaign(campaign.id, { name: e.target.value })
                                }
                                className="mt-1.5 w-full bg-transparent text-[14px] font-semibold text-ink outline-none focus:underline"
                              />

                              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                {attachedSkus.map((s) => {
                                  const sMath = skuMathById.get(s.id)?.math ?? math;
                                  return (
                                    <span
                                      key={s.id}
                                      className="inline-flex items-center gap-1.5 rounded-lg border border-hairline/60 bg-card px-2 py-0.5 text-[11.5px]"
                                    >
                                      <code className="font-mono text-[11px] font-semibold text-accent-text">
                                        {displaySkuCode(s)}
                                      </code>
                                      <span className="max-w-56 truncate text-ink">{s.name}</span>
                                      <span
                                        className={cn(
                                          "font-mono text-[11px] font-semibold",
                                          sMath.stockLockedForScale ? "text-warning" : "text-success",
                                        )}
                                      >
                                        Tồn {s.currentStock}
                                      </span>
                                    </span>
                                  );
                                })}
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedSkuPickerCampId((cur) =>
                                      cur === campaign.id ? null : campaign.id,
                                    )
                                  }
                                  className="inline-flex h-6 items-center gap-1 rounded-lg border border-hairline/60 bg-card px-2 text-[11px] font-medium text-ink-secondary hover:text-ink"
                                >
                                  <SlidersHorizontal size={11} />
                                  {isPickerOpen
                                    ? "Đóng chọn SP"
                                    : `Chọn SP (${attachedSkus.length})`}
                                </button>
                                <span className="text-[11px] text-ink-tertiary">
                                  Hòa vốn nhóm SP:{" "}
                                  <strong className="font-mono text-ink">
                                    {math.breakEvenRoas ?? "—"}x
                                  </strong>
                                </span>
                              </div>

                              {isPickerOpen && (
                                <div className="mt-2 flex flex-wrap gap-1.5 rounded-xl border border-hairline/60 bg-card p-2.5">
                                  {studio.skus.map((s) => {
                                    const active = campaignSkuIds(campaign).includes(s.id);
                                    return (
                                      <button
                                        key={s.id}
                                        type="button"
                                        onClick={() => handleToggleCampaignSku(campaign, s.id)}
                                        className={cn(
                                          "inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] transition-colors",
                                          active
                                            ? "border-accent bg-accent/15 text-ink font-semibold"
                                            : "border-hairline/50 bg-inset text-ink-secondary hover:text-ink",
                                        )}
                                      >
                                        <code className="font-mono text-accent-text">
                                          {displaySkuCode(s)}
                                        </code>
                                        <span className="max-w-44 truncate">{s.name}</span>
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              {ev.decision === "stock_locked" && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleAskWarehouseBeforeScale(campaign, primarySku)
                                  }
                                  className="inline-flex h-7 items-center gap-1 rounded-lg border border-warning/50 bg-warning/15 px-2.5 text-[11.5px] font-semibold text-warning hover:opacity-90"
                                >
                                  <Truck size={12} />
                                  Hỏi {ctx.warehouseBotMention}
                                </button>
                              )}
                              {ctx.platform === "tiktok" &&
                                (ev.funnelSymptom === "weak_hook" ||
                                  ev.funnelSymptom === "creative_fatigue") && (
                                  <button
                                    type="button"
                                    onClick={() => handleOrderHookRemix(campaign, primarySku)}
                                    className="inline-flex h-7 items-center gap-1 rounded-lg border border-hairline/60 bg-card px-2.5 text-[11.5px] font-medium text-ink hover:bg-raised"
                                  >
                                    <Film size={12} />
                                    Đặt {ctx.remixVideoBotMention} đổi Hook
                                  </button>
                                )}
                              <button
                                type="button"
                                onClick={() =>
                                  handleApplyCampaignBudgetAndRoi(
                                    campaign,
                                    attachedSkus,
                                    ev.decisionLabel,
                                  )
                                }
                                className="inline-flex h-7 items-center gap-1 rounded-lg bg-accent px-2.5 text-[11.5px] font-semibold text-accent-ink hover:opacity-90"
                              >
                                <Send size={11} />
                                Giao AI cập nhật Ngân sách & ROI
                              </button>
                              <button
                                type="button"
                                aria-label="Xóa chiến dịch"
                                onClick={() => handleRemoveCampaign(campaign.id)}
                                className="inline-flex size-7 items-center justify-center rounded-lg border border-hairline/60 bg-card text-ink-tertiary hover:text-danger"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </div>

                          <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-9">
                            <div className="sm:col-span-2 lg:col-span-2">
                              <div className="flex items-center justify-between">
                                <label className="block text-[10.5px] text-ink-tertiary">
                                  Ngân sách ngày (₫)
                                </label>
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleStepCampaignBudget(campaign, 0.8)}
                                    className="rounded border border-hairline/60 bg-card px-1.5 text-[10px] font-mono font-semibold text-ink-secondary hover:text-ink"
                                  >
                                    -20%
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleStepCampaignBudget(campaign, 1.2)}
                                    className="rounded border border-hairline/60 bg-card px-1.5 text-[10px] font-mono font-semibold text-success hover:opacity-90"
                                  >
                                    +20%
                                  </button>
                                </div>
                              </div>
                              <input
                                type="text"
                                inputMode="numeric"
                                aria-label="Ngân sách ngày"
                                value={campaign.dailyBudget.toLocaleString("vi-VN")}
                                onChange={(e) =>
                                  handlePatchCampaign(campaign.id, {
                                    dailyBudget: parseNum(e.target.value, 0),
                                  })
                                }
                                className={cn(fieldCls, "mt-0.5 h-8 font-mono text-[12px]")}
                              />
                            </div>

                            <div>
                              <label className="block text-[10.5px] text-ink-tertiary">
                                Mục tiêu ROI (x)
                              </label>
                              <input
                                type="number"
                                step="0.1"
                                min={0}
                                aria-label="Mục tiêu ROI"
                                placeholder="Tự động"
                                value={campaign.targetRoi ?? ""}
                                onChange={(e) =>
                                  handlePatchCampaign(campaign.id, {
                                    targetRoi: parseOptionalRoi(e.target.value),
                                  })
                                }
                                className={cn(
                                  fieldCls,
                                  "mt-0.5 h-8 font-mono text-[12px]",
                                  ev.targetRoiWarning === "below_break_even" &&
                                    "border-danger text-danger",
                                  ev.targetRoiWarning === "too_aggressive" &&
                                    "border-warning text-warning",
                                )}
                              />
                            </div>

                            <div>
                              <label className="block text-[10.5px] text-ink-tertiary">
                                Chi hôm nay (₫)
                              </label>
                              <input
                                type="text"
                                inputMode="numeric"
                                value={campaign.spendToday.toLocaleString("vi-VN")}
                                onChange={(e) =>
                                  handlePatchCampaign(campaign.id, {
                                    spendToday: parseNum(e.target.value, 0),
                                  })
                                }
                                className={cn(fieldCls, "mt-0.5 h-8 font-mono text-[12px]")}
                              />
                            </div>
                            <div>
                              <label className="block text-[10.5px] text-ink-tertiary">
                                GMV Ads (₫)
                              </label>
                              <input
                                type="text"
                                inputMode="numeric"
                                value={campaign.adsGmvToday.toLocaleString("vi-VN")}
                                onChange={(e) =>
                                  handlePatchCampaign(campaign.id, {
                                    adsGmvToday: parseNum(e.target.value, 0),
                                  })
                                }
                                className={cn(fieldCls, "mt-0.5 h-8 font-mono text-[12px]")}
                              />
                            </div>
                            <div>
                              <label className="block text-[10.5px] text-ink-tertiary">
                                Đơn Ads · CPA
                              </label>
                              <div className="mt-0.5 flex h-8 items-center gap-1.5">
                                <input
                                  type="number"
                                  min={0}
                                  value={campaign.ordersToday}
                                  onChange={(e) =>
                                    handlePatchCampaign(campaign.id, {
                                      ordersToday: Math.round(parseNum(e.target.value, 0)),
                                    })
                                  }
                                  className={cn(fieldCls, "h-8 w-14 font-mono text-[12px]")}
                                />
                                <span className="truncate font-mono text-[10.5px] text-ink-secondary">
                                  {ev.actualCpa !== null ? fmtVnd(ev.actualCpa) : "0 đơn"}
                                </span>
                              </div>
                            </div>

                            {ctx.platform === "tiktok" && (
                              <div>
                                <label className="block text-[10.5px] text-ink-tertiary">
                                  Hook 3s (%)
                                </label>
                                <input
                                  type="number"
                                  step="0.1"
                                  min={0}
                                  value={campaign.hookRate3sPct}
                                  onChange={(e) =>
                                    handlePatchCampaign(campaign.id, {
                                      hookRate3sPct: parseNum(e.target.value, 0),
                                    })
                                  }
                                  className={cn(
                                    fieldCls,
                                    "mt-0.5 h-8 font-mono text-[12px]",
                                    campaign.hookRate3sPct > 0 &&
                                      campaign.hookRate3sPct < 25 &&
                                      "border-warning text-warning",
                                  )}
                                />
                              </div>
                            )}

                            <div>
                              <label className="block text-[10.5px] text-ink-tertiary">
                                CTR% · CR%
                              </label>
                              <div className="mt-0.5 grid grid-cols-2 gap-1">
                                <input
                                  type="number"
                                  step="0.1"
                                  min={0}
                                  aria-label="CTR %"
                                  value={campaign.ctrPct}
                                  onChange={(e) =>
                                    handlePatchCampaign(campaign.id, {
                                      ctrPct: parseNum(e.target.value, 0),
                                    })
                                  }
                                  className={cn(fieldCls, "h-8 px-1.5 font-mono text-[11.5px]")}
                                />
                                <input
                                  type="number"
                                  step="0.1"
                                  min={0}
                                  aria-label="CR %"
                                  value={campaign.crPct}
                                  onChange={(e) =>
                                    handlePatchCampaign(campaign.id, {
                                      crPct: parseNum(e.target.value, 0),
                                    })
                                  }
                                  className={cn(fieldCls, "h-8 px-1.5 font-mono text-[11.5px]")}
                                />
                              </div>
                            </div>

                            <div className="flex flex-col justify-center rounded-lg border border-hairline/50 bg-card px-2.5 py-1">
                              <div className="text-[10.5px] text-ink-tertiary">ROAS thực · CIR</div>
                              <div
                                className={cn(
                                  "font-mono text-[12.5px] font-bold",
                                  math.breakEvenRoas !== null && ev.actualRoas < math.breakEvenRoas
                                    ? "text-danger"
                                    : "text-success",
                                )}
                              >
                                {ev.actualRoas}x · {ev.actualCirPct}%
                              </div>
                            </div>
                          </div>

                          {ev.targetRoiHint && (
                            <div
                              className={cn(
                                "mt-2 rounded-lg border px-2.5 py-1.5 text-[11.5px] font-medium",
                                ev.targetRoiWarning === "below_break_even"
                                  ? "border-danger/50 bg-danger/10 text-danger"
                                  : "border-warning/50 bg-warning/10 text-warning",
                              )}
                            >
                              {ev.targetRoiHint}
                            </div>
                          )}

                          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
                            <span
                              className={cn(
                                "font-medium",
                                ev.funnelSymptom === "healthy" ? "text-ink-secondary" : "text-warning",
                              )}
                            >
                              Chẩn đoán phễu: {ev.funnelDiagnosis} (Ngưỡng 3× CPA:{" "}
                              {fmtVnd(ev.learningThresholdVnd)})
                            </span>
                            {ctx.platform === "tiktok" && (
                              <label className="inline-flex cursor-pointer items-center gap-1.5 text-ink-secondary">
                                <input
                                  type="checkbox"
                                  checked={Boolean(campaign.creativeFatigued)}
                                  onChange={(e) =>
                                    handlePatchCampaign(campaign.id, {
                                      creativeFatigued: e.target.checked,
                                    })
                                  }
                                />
                                Đánh dấu Mỏi video (cần Xào clip)
                              </label>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </section>
            </>
          )}

          {view === "channel" && ctx.supportsTikTokStudio && (
            <>
              <section className="rounded-2xl border border-hairline/50 bg-card p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-[14px] font-semibold text-ink">
                      Checklist 7 Điểm An Toàn Đăng Video Gắn Giỏ Vàng TikTok Studio (Draft-First)
                    </h2>
                    <p className="text-[12px] text-ink-secondary">
                      Bot chỉ tải file .mp4 9:16 sạch watermark, gắn 1 SKU chủ lực & lưu Bản nháp trên TikTok Studio chờ chủ shop duyệt.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleRequestNewVideoFromStudio(ctx.videoAiBotMention)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-hairline/60 bg-inset px-3 text-[12px] font-medium text-ink hover:bg-raised"
                    >
                      <Film size={13} />
                      Đặt {ctx.videoAiBotMention} làm clip mới
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRequestNewVideoFromStudio(ctx.remixVideoBotMention)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-hairline/60 bg-inset px-3 text-[12px] font-medium text-ink hover:bg-raised"
                    >
                      <Sparkles size={13} />
                      Đặt {ctx.remixVideoBotMention} xào 3 Hook
                    </button>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-2">
                  {ctx.tiktokStudioSafeZoneChecklist.map((item) => (
                    <div
                      key={item}
                      className="flex items-start gap-2 rounded-xl border border-hairline/50 bg-inset px-3 py-2 text-[12px] text-ink-secondary"
                    >
                      <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-success" />
                      <span>{item}</span>
                    </div>
                  ))}
                </div>
              </section>

              <section className="rounded-2xl border border-hairline/50 bg-card p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-[14px] font-semibold text-ink">
                    Hàng Đợi Video Chờ Đăng & Gắn Giỏ TikTok Studio ({studio.videoQueue.length})
                  </h2>
                  <button
                    type="button"
                    onClick={() => setAddingVideo((v) => !v)}
                    className="inline-flex h-8 items-center gap-1 rounded-lg bg-accent px-3 text-[12px] font-semibold text-accent-ink hover:opacity-90"
                  >
                    <Plus size={13} />
                    Thêm video vào hàng đợi
                  </button>
                </div>

                {addingVideo && (
                  <div className="mt-3 rounded-xl border border-accent-border/40 bg-inset p-3">
                    <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-[11px] text-ink-secondary">
                          Tiêu đề / Ý tưởng Hook 3s
                        </label>
                        <input
                          type="text"
                          placeholder="VD: Cận cảnh test kết cấu thấm mịn..."
                          value={newVideo.title}
                          onChange={(e) => setNewVideo((p) => ({ ...p, title: e.target.value }))}
                          className={fieldCls}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] text-ink-secondary">
                          Đường dẫn file .mp4 9:16
                        </label>
                        <input
                          type="text"
                          placeholder="videos/clip-9x16.mp4"
                          value={newVideo.videoSourcePath}
                          onChange={(e) =>
                            setNewVideo((p) => ({ ...p, videoSourcePath: e.target.value }))
                          }
                          className={cn(fieldCls, "font-mono")}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] text-ink-secondary">
                          Mã SKU gắn thẻ Giỏ vàng
                        </label>
                        <select
                          value={newVideo.skuId || selectedSku.id}
                          onChange={(e) => setNewVideo((p) => ({ ...p, skuId: e.target.value }))}
                          className={fieldCls}
                        >
                          {studio.skus.map((s) => (
                            <option key={s.id} value={s.id}>
                              [{displaySkuCode(s)}] {s.name} (Tồn {s.currentStock})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="md:col-span-2">
                        <label className="mb-1 block text-[11px] text-ink-secondary">
                          Caption đăng kênh (Tự động quét từ cấm & VÙNG B)
                        </label>
                        <textarea
                          rows={2}
                          value={newVideo.caption}
                          onChange={(e) => setNewVideo((p) => ({ ...p, caption: e.target.value }))}
                          className="w-full rounded-lg border border-hairline/60 bg-card p-2 text-[12.5px] text-ink outline-none focus:border-accent"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] text-ink-secondary">
                          Hashtag & Khung giờ dự kiến
                        </label>
                        <input
                          type="text"
                          placeholder="#Skincare..."
                          value={newVideo.hashtags}
                          onChange={(e) => setNewVideo((p) => ({ ...p, hashtags: e.target.value }))}
                          className={fieldCls}
                        />
                        <input
                          type="text"
                          placeholder="20:00 hôm nay"
                          value={newVideo.scheduledAt}
                          onChange={(e) =>
                            setNewVideo((p) => ({ ...p, scheduledAt: e.target.value }))
                          }
                          className={cn(fieldCls, "mt-1.5")}
                        />
                      </div>
                    </div>
                    <div className="mt-2.5 flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setAddingVideo(false)}
                        className="h-8 rounded-lg border border-hairline/60 px-3 text-[12px] text-ink-secondary"
                      >
                        Hủy
                      </button>
                      <button
                        type="button"
                        onClick={handleAddVideo}
                        className="h-8 rounded-lg bg-accent px-3.5 text-[12px] font-semibold text-accent-ink"
                      >
                        Lưu vào hàng đợi
                      </button>
                    </div>
                  </div>
                )}

                <div className="mt-3 flex flex-col gap-3">
                  {studio.videoQueue.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-hairline/60 bg-inset px-4 py-6 text-center text-[13px] text-ink-secondary">
                      Hàng đợi video đang trống. Hãy đặt {ctx.videoAiBotMention} / {ctx.remixVideoBotMention} gửi clip 9:16 hoặc bấm <strong>+ Thêm video vào hàng đợi</strong>.
                    </div>
                  ) : (
                    studio.videoQueue.map((vid) => {
                      const sku = skuMathById.get(vid.skuId)?.sku ?? selectedSku;
                      const scan = scanAdsCreativeGuardrails(
                        `${vid.title}\n${vid.caption}\n${vid.hashtags}`,
                        ctx,
                      );
                      return (
                        <div
                          key={vid.id}
                          className="rounded-xl border border-hairline/60 bg-inset p-3.5"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <select
                                  aria-label="Trạng thái đăng TikTok Studio"
                                  value={vid.status}
                                  onChange={(e) =>
                                    handlePatchVideo(vid.id, {
                                      status: e.target.value as AdsVideoPostStatus,
                                    })
                                  }
                                  className="h-7 rounded-full border border-hairline/60 bg-card px-2.5 text-[11.5px] font-semibold text-ink"
                                >
                                  {VIDEO_STATUS_OPTIONS.map((opt) => (
                                    <option key={opt.id} value={opt.id}>
                                      {opt.label}
                                    </option>
                                  ))}
                                </select>
                                <span
                                  className={cn(
                                    "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                                    scan.canPublishSafely
                                      ? "bg-success/15 text-success"
                                      : "bg-danger/15 text-danger",
                                  )}
                                >
                                  {scan.canPublishSafely ? (
                                    <>
                                      <ShieldCheck size={12} /> Sạch luật 100%
                                    </>
                                  ) : (
                                    <>
                                      <ShieldAlert size={12} /> Dính {scan.violations.length} lỗi chính sách
                                    </>
                                  )}
                                </span>
                                <span className="font-mono text-[11.5px] text-ink-secondary">
                                  {vid.videoSourcePath} ({vid.sourceBot})
                                </span>
                                {vid.demo && (
                                  <span className="rounded bg-warning/15 px-1.5 py-0.5 text-[10.5px] font-semibold text-warning">
                                    Mẫu
                                  </span>
                                )}
                              </div>
                              <div className="mt-1.5 text-[13.5px] font-semibold text-ink">
                                {vid.title}
                              </div>
                              <div className="mt-0.5 text-[12px] text-ink-secondary">
                                Giỏ vàng: <code className="font-mono text-accent-text">{displaySkuCode(sku)}</code>{" "}
                                <strong className="text-ink">{sku.name}</strong> ({fmtVnd(sku.listPrice)} · Tồn{" "}
                                <strong className="font-mono text-ink">{sku.currentStock}</strong>) · Lịch:{" "}
                                <strong>{vid.scheduledAt}</strong>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              {ctx.industry === "tpbvsk" && scan.missingTpbvskDisclaimer && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handlePatchVideo(vid.id, {
                                      caption: appendAdsTpbvskDisclaimer(vid.caption),
                                    })
                                  }
                                  className="h-7 rounded-lg border border-warning/50 bg-warning/15 px-2.5 text-[11.5px] font-semibold text-warning"
                                >
                                  + Chèn khuyến cáo TPBVSK
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleUploadVideoDraftTikTokStudio(vid)}
                                className="inline-flex h-7 items-center gap-1 rounded-lg bg-success px-2.5 text-[11.5px] font-semibold text-success-ink hover:opacity-90"
                              >
                                <Send size={11} />
                                Giao AI lưu Bản nháp TikTok Studio
                              </button>
                              <button
                                type="button"
                                aria-label="Xóa video khỏi hàng đợi"
                                onClick={() => handleRemoveVideo(vid.id)}
                                className="inline-flex size-7 items-center justify-center rounded-lg border border-hairline/60 bg-card text-ink-tertiary hover:text-danger"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </div>

                          <textarea
                            rows={2}
                            aria-label="Caption video TikTok Studio"
                            value={vid.caption}
                            onChange={(e) =>
                              handlePatchVideo(vid.id, { caption: e.target.value })
                            }
                            className="mt-2 w-full rounded-lg border border-hairline/50 bg-card p-2 text-[12px] text-ink outline-none focus:border-accent"
                          />
                        </div>
                      );
                    })
                  )}
                </div>
              </section>

              <section className="rounded-2xl border border-hairline/50 bg-card p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-[14px] font-semibold text-ink">
                      Kho Mã Ủy Quyền Spark Ads Nhận Từ {ctx.kocBotMention} ({studio.sparkCodes.length})
                    </h2>
                    <p className="text-[12px] text-ink-secondary">
                      Lưu trữ mã ủy quyền video KOC đang giữ chân 3s tốt để nạp vào trình quản lý Spark Ads.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleRequestSparkCodesFromKoc}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-hairline/60 bg-inset px-3 text-[12px] font-medium text-ink hover:bg-raised"
                    >
                      <Megaphone size={13} />
                      Xin thêm mã Spark Ads từ {ctx.kocBotMention}
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddingSpark((v) => !v)}
                      className="inline-flex h-8 items-center gap-1 rounded-lg bg-accent px-3 text-[12px] font-semibold text-accent-ink"
                    >
                      <Plus size={13} />
                      Nhập mã Spark Ads
                    </button>
                  </div>
                </div>

                {addingSpark && (
                  <div className="mt-3 grid grid-cols-1 gap-2.5 rounded-xl border border-accent-border/40 bg-inset p-3 md:grid-cols-5">
                    <input
                      type="text"
                      placeholder="@kenh_koc"
                      value={newSpark.kocHandle}
                      onChange={(e) => setNewSpark((p) => ({ ...p, kocHandle: e.target.value }))}
                      className={fieldCls}
                    />
                    <input
                      type="text"
                      placeholder="Mã ủy quyền #SPARK..."
                      value={newSpark.sparkAuthCode}
                      onChange={(e) =>
                        setNewSpark((p) => ({ ...p, sparkAuthCode: e.target.value }))
                      }
                      className={cn(fieldCls, "font-mono")}
                    />
                    <select
                      value={newSpark.skuId || selectedSku.id}
                      onChange={(e) => setNewSpark((p) => ({ ...p, skuId: e.target.value }))}
                      className={fieldCls}
                    >
                      {studio.skus.map((s) => (
                        <option key={s.id} value={s.id}>
                          [{displaySkuCode(s)}] {s.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      placeholder="Hạn (VD: 30 ngày)"
                      value={newSpark.expiresAt}
                      onChange={(e) => setNewSpark((p) => ({ ...p, expiresAt: e.target.value }))}
                      className={fieldCls}
                    />
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={handleAddSpark}
                        className="h-9 flex-1 rounded-lg bg-accent px-3 text-[12px] font-semibold text-accent-ink"
                      >
                        Lưu mã
                      </button>
                      <button
                        type="button"
                        onClick={() => setAddingSpark(false)}
                        className="h-9 rounded-lg border border-hairline/60 px-2.5 text-[12px] text-ink-secondary"
                      >
                        Đóng
                      </button>
                    </div>
                  </div>
                )}

                <div className="mt-3 grid grid-cols-1 gap-2.5 md:grid-cols-2">
                  {studio.sparkCodes.map((sp) => {
                    const sku = skuMathById.get(sp.skuId)?.sku ?? selectedSku;
                    return (
                      <div
                        key={sp.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-hairline/60 bg-inset px-3.5 py-2.5"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-ink">{sp.kocHandle}</span>
                            <code className="rounded bg-card px-2 py-0.5 font-mono text-[11.5px] text-accent-text">
                              {sp.sparkAuthCode}
                            </code>
                            {sp.demo && (
                              <span className="rounded bg-warning/15 px-1.5 py-0.5 text-[10px] font-semibold text-warning">
                                Mẫu
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 text-[11.5px] text-ink-secondary">
                            [{displaySkuCode(sku)}] {sku.name} · Hạn {sp.expiresAt} · Hook 3s{" "}
                            <strong className="font-mono text-ink">{sp.hookRate3sPct}%</strong> · ROAS{" "}
                            <strong className="font-mono text-success">{sp.roas}x</strong>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <select
                            aria-label="Trạng thái mã Spark Ads"
                            value={sp.status}
                            onChange={(e) =>
                              handlePatchSpark(sp.id, {
                                status: e.target.value as AdsSparkCodeStatus,
                              })
                            }
                            className="h-7 rounded-lg border border-hairline/60 bg-card px-2 text-[11.5px] text-ink"
                          >
                            {SPARK_STATUS_OPTIONS.map((opt) => (
                              <option key={opt.id} value={opt.id}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            aria-label="Xóa mã Spark Ads"
                            onClick={() => handleRemoveSpark(sp.id)}
                            className="inline-flex size-7 items-center justify-center rounded-lg border border-hairline/60 bg-card text-ink-tertiary hover:text-danger"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </>
          )}

          {view === "channel" && !ctx.supportsTikTokStudio && (
            <>
              <section className="rounded-2xl border border-hairline/50 bg-card p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-[14px] font-semibold text-ink">
                      Đào & Cắt Từ Khóa Tìm Kiếm Shopee ({studio.keywords.length} từ khóa)
                    </h2>
                    <p className="text-[12px] text-ink-secondary">
                      Bảo vệ Top 1 thương hiệu Korea Eundan đón khách từ TikTok, tách Khớp Chính Xác từ khóa Vàng và cắt sớm từ khóa đốt tiền 0 đơn.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleHarvestShopeeKeywords}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-success px-3 text-[12px] font-semibold text-success-ink hover:opacity-90"
                    >
                      <Sparkles size={13} />
                      Giao AI lọc báo cáo Từ khóa Shopee (Bản nháp)
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddingKeyword((v) => !v)}
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-hairline/60 bg-inset px-2.5 text-[12px] font-medium text-ink hover:bg-raised"
                    >
                      <Plus size={13} />
                      Thêm từ khóa
                    </button>
                  </div>
                </div>

                {addingKeyword && (
                  <div className="mt-3 grid grid-cols-1 gap-2.5 rounded-xl border border-accent-border/40 bg-inset p-3 md:grid-cols-6">
                    <div className="md:col-span-2">
                      <input
                        type="text"
                        placeholder="Từ khóa tìm kiếm Shopee..."
                        value={newKeyword.keyword}
                        onChange={(e) =>
                          setNewKeyword((p) => ({ ...p, keyword: e.target.value }))
                        }
                        className={fieldCls}
                      />
                    </div>
                    <select
                      value={newKeyword.matchType}
                      onChange={(e) =>
                        setNewKeyword((p) => ({
                          ...p,
                          matchType: e.target.value as ShopeeKeywordMatchType,
                        }))
                      }
                      className={fieldCls}
                    >
                      <option value="broad">Khớp Mở rộng</option>
                      <option value="exact">Khớp Chính xác</option>
                    </select>
                    <input
                      type="number"
                      placeholder="Số click"
                      value={newKeyword.clicks}
                      onChange={(e) => setNewKeyword((p) => ({ ...p, clicks: e.target.value }))}
                      className={cn(fieldCls, "font-mono")}
                    />
                    <input
                      type="text"
                      placeholder="Chi phí (₫)"
                      value={newKeyword.spend}
                      onChange={(e) => setNewKeyword((p) => ({ ...p, spend: e.target.value }))}
                      className={cn(fieldCls, "font-mono")}
                    />
                    <div className="flex items-center gap-2">
                      <label className="inline-flex items-center gap-1 text-[11.5px] text-ink-secondary">
                        <input
                          type="checkbox"
                          checked={newKeyword.isBrandKeyword}
                          onChange={(e) =>
                            setNewKeyword((p) => ({ ...p, isBrandKeyword: e.target.checked }))
                          }
                        />
                        Tên hãng
                      </label>
                      <button
                        type="button"
                        onClick={handleAddKeyword}
                        className="h-9 flex-1 rounded-lg bg-accent px-2.5 text-[12px] font-semibold text-accent-ink"
                      >
                        Lưu
                      </button>
                    </div>
                  </div>
                )}

                <div className="mt-3 flex flex-col gap-2.5">
                  {studio.keywords.map((kw) => {
                    const ev = classifyShopeeKeyword(kw, selectedSkuMath.targetCpa);
                    return (
                      <div
                        key={kw.id}
                        className="rounded-xl border border-hairline/60 bg-inset p-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={cn(
                                "rounded-full border px-2.5 py-0.5 text-[11px]",
                                KEYWORD_BADGE[ev.tier],
                              )}
                            >
                              {ev.tierLabel}
                            </span>
                            <strong className="text-[13.5px] text-ink">{kw.keyword}</strong>
                            <select
                              aria-label="Loại khớp từ khóa"
                              value={kw.matchType}
                              onChange={(e) =>
                                handlePatchKeyword(kw.id, {
                                  matchType: e.target.value as ShopeeKeywordMatchType,
                                })
                              }
                              className="h-6 rounded border border-hairline/60 bg-card px-1.5 text-[11px] text-ink"
                            >
                              <option value="broad">Khớp Mở rộng</option>
                              <option value="exact">Khớp Chính xác</option>
                            </select>
                            <label className="inline-flex items-center gap-1 text-[11.5px] text-ink-secondary">
                              <input
                                type="checkbox"
                                checked={kw.isBrandKeyword}
                                onChange={(e) =>
                                  handlePatchKeyword(kw.id, {
                                    isBrandKeyword: e.target.checked,
                                  })
                                }
                              />
                              Từ khóa thương hiệu
                            </label>
                            {kw.demo && (
                              <span className="rounded bg-warning/15 px-1.5 py-0.5 text-[10px] font-semibold text-warning">
                                Mẫu
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            aria-label="Xóa từ khóa"
                            onClick={() => handleRemoveKeyword(kw.id)}
                            className="inline-flex size-7 items-center justify-center rounded-lg border border-hairline/60 bg-card text-ink-tertiary hover:text-danger"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>

                        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-5">
                          <div>
                            <label className="block text-[10.5px] text-ink-tertiary">Lượt click</label>
                            <input
                              type="number"
                              min={0}
                              value={kw.clicks}
                              onChange={(e) =>
                                handlePatchKeyword(kw.id, {
                                  clicks: Math.round(parseNum(e.target.value, 0)),
                                })
                              }
                              className={cn(fieldCls, "mt-0.5 h-8 font-mono text-[12px]")}
                            />
                          </div>
                          <div>
                            <label className="block text-[10.5px] text-ink-tertiary">Chi phí (₫)</label>
                            <input
                              type="text"
                              inputMode="numeric"
                              value={kw.spend.toLocaleString("vi-VN")}
                              onChange={(e) =>
                                handlePatchKeyword(kw.id, {
                                  spend: parseNum(e.target.value, 0),
                                })
                              }
                              className={cn(fieldCls, "mt-0.5 h-8 font-mono text-[12px]")}
                            />
                          </div>
                          <div>
                            <label className="block text-[10.5px] text-ink-tertiary">Số đơn</label>
                            <input
                              type="number"
                              min={0}
                              value={kw.orders}
                              onChange={(e) =>
                                handlePatchKeyword(kw.id, {
                                  orders: Math.round(parseNum(e.target.value, 0)),
                                })
                              }
                              className={cn(fieldCls, "mt-0.5 h-8 font-mono text-[12px]")}
                            />
                          </div>
                          <div>
                            <label className="block text-[10.5px] text-ink-tertiary">GMV (₫)</label>
                            <input
                              type="text"
                              inputMode="numeric"
                              value={kw.gmv.toLocaleString("vi-VN")}
                              onChange={(e) =>
                                handlePatchKeyword(kw.id, {
                                  gmv: parseNum(e.target.value, 0),
                                })
                              }
                              className={cn(fieldCls, "mt-0.5 h-8 font-mono text-[12px]")}
                            />
                          </div>
                          <div className="flex flex-col justify-center rounded-lg border border-hairline/50 bg-card px-2.5 py-1">
                            <div className="text-[10.5px] text-ink-tertiary">CPC · ACOS</div>
                            <div className="font-mono text-[12.5px] font-bold text-ink">
                              {fmtVnd(ev.cpc)} · {ev.cirPct}%
                            </div>
                          </div>
                        </div>

                        <div className="mt-1.5 text-[11.5px] text-ink-secondary">
                          Hành động gợi ý: <strong className="text-ink">{ev.actionHint}</strong>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <div className="rounded-2xl border border-hairline/50 bg-card p-4">
                  <h2 className="text-[14px] font-semibold text-ink">
                    Cổng Kiểm Tra Listing Readiness Trước Khi Đẩy Thầu Shopee
                  </h2>
                  <p className="mt-0.5 text-[12px] text-ink-secondary">
                    Chỉ bơm ngân sách Tìm kiếm / Khám phá khi trang sản phẩm đạt đủ 4 chốt chặn chuyển đổi.
                  </p>
                  <div className="mt-3 flex flex-col gap-2">
                    {(
                      [
                        {
                          key: "ratingAbove47",
                          label: "Điểm đánh giá SKU >= 4.7⭐ & trang đầu bình luận có review kèm ảnh thật",
                        },
                        {
                          key: "coverAndFrameReady",
                          label: "Ảnh bìa chuẩn nhận diện chính hãng Korea Eundan & khung ưu đãi rõ ràng",
                        },
                        {
                          key: "voucherAndBundleActive",
                          label: "Đã bật Voucher Shop + Combo Mua Kèm Deal Sốc kích AOV >= 500k",
                        },
                        {
                          key: "sharedPosBufferChecked",
                          label: "Đã đối chiếu tồn kho đệm POS chung 2 sàn với @Kho Vận · Shopee Eundan",
                        },
                      ] as const
                    ).map((gate) => (
                      <label
                        key={gate.key}
                        className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-hairline/50 bg-inset px-3 py-2.5 text-[12.5px] text-ink"
                      >
                        <input
                          type="checkbox"
                          checked={studio.listingReadiness[gate.key]}
                          onChange={(e) =>
                            handlePatchReadiness({ [gate.key]: e.target.checked })
                          }
                        />
                        <span>{gate.label}</span>
                      </label>
                    ))}
                  </div>
                  {!allListingReady && (
                    <div className="mt-3 rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-[12px] font-medium text-danger">
                      Cảnh báo chống đốt tiền: SKU chưa đạt đủ 4 điều kiện Listing Readiness — chưa nên tăng giá thầu rộng!
                    </div>
                  )}
                </div>

                <div className="rounded-2xl border border-hairline/50 bg-card p-4">
                  <h2 className="text-[14px] font-semibold text-ink">
                    Quảng Cáo Khám Phá 3 Vị Trí Shopee (Discovery Ads)
                  </h2>
                  <p className="mt-0.5 text-[12px] text-ink-secondary">
                    Tách hệ số giá thầu riêng cho từng vị trí hiển thị dựa trên ROAS thực tế.
                  </p>
                  <div className="mt-3 flex flex-col gap-2.5">
                    {studio.discoveryPlacements.map((pl) => {
                      const roas = pl.spend > 0 ? Number((pl.gmv / pl.spend).toFixed(2)) : 0;
                      const acos = pl.gmv > 0 ? Number(((pl.spend / pl.gmv) * 100).toFixed(1)) : 0;
                      return (
                        <div
                          key={pl.id}
                          className="rounded-xl border border-hairline/60 bg-inset p-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <label className="inline-flex items-center gap-2 text-[13px] font-semibold text-ink">
                              <input
                                type="checkbox"
                                checked={pl.enabled}
                                onChange={(e) =>
                                  handlePatchPlacement(pl.id, { enabled: e.target.checked })
                                }
                              />
                              {pl.label}
                            </label>
                            <span className="font-mono text-[12px] font-bold text-success">
                              ROAS {roas}x · ACOS {acos}%
                            </span>
                          </div>
                          <div className="mt-2 grid grid-cols-3 gap-2">
                            <div>
                              <label className="block text-[10.5px] text-ink-tertiary">
                                Điều chỉnh thầu (+%)
                              </label>
                              <input
                                type="number"
                                min={0}
                                max={300}
                                value={pl.bidAdjustPct}
                                onChange={(e) =>
                                  handlePatchPlacement(pl.id, {
                                    bidAdjustPct: Math.round(parseNum(e.target.value, 0)),
                                  })
                                }
                                className={cn(fieldCls, "mt-0.5 h-8 font-mono text-[12px]")}
                              />
                            </div>
                            <div>
                              <label className="block text-[10.5px] text-ink-tertiary">
                                Chi phí (₫)
                              </label>
                              <input
                                type="text"
                                inputMode="numeric"
                                value={pl.spend.toLocaleString("vi-VN")}
                                onChange={(e) =>
                                  handlePatchPlacement(pl.id, {
                                    spend: parseNum(e.target.value, 0),
                                  })
                                }
                                className={cn(fieldCls, "mt-0.5 h-8 font-mono text-[12px]")}
                              />
                            </div>
                            <div>
                              <label className="block text-[10.5px] text-ink-tertiary">
                                GMV (₫)
                              </label>
                              <input
                                type="text"
                                inputMode="numeric"
                                value={pl.gmv.toLocaleString("vi-VN")}
                                onChange={(e) =>
                                  handlePatchPlacement(pl.id, {
                                    gmv: parseNum(e.target.value, 0),
                                  })
                                }
                                className={cn(fieldCls, "mt-0.5 h-8 font-mono text-[12px]")}
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </section>
            </>
          )}

          {view === "creative" && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <section className="rounded-2xl border border-hairline/50 bg-card p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-[14px] font-semibold text-ink">
                      Máy Quét Kịch Bản Hook 3s, Text Overlay & Caption Ads (0 Token)
                    </h2>
                    <p className="text-[12px] text-ink-secondary">
                      Kiểm tra tức thì 2 tầng: Tường lửa VÙNG B / Sàn đối thủ & Chính sách quảng cáo {ctx.industry === "tpbvsk" ? "TPBVSK 27/2025/ĐKSP" : "Mỹ phẩm"}.
                    </p>
                  </div>
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-semibold",
                      liveCreativeScan.canPublishSafely
                        ? "bg-success/15 text-success"
                        : "bg-danger/15 text-danger",
                    )}
                  >
                    {liveCreativeScan.canPublishSafely ? (
                      <>
                        <ShieldCheck size={13} /> Sạch luật · Sẵn sàng đăng/chạy Ads
                      </>
                    ) : (
                      <>
                        <ShieldAlert size={13} /> Phát hiện {liveCreativeScan.violations.length} lỗi cần sửa
                      </>
                    )}
                  </span>
                </div>

                <textarea
                  rows={6}
                  placeholder="Dán chữ trên video (Text Overlay), lời thoại Hook 3 giây đầu hoặc Caption đăng kênh vào đây để kiểm tra trước khi đăng / nạp Ads..."
                  value={creativeDraft}
                  onChange={(e) => setCreativeDraft(e.target.value)}
                  className="mt-3 w-full rounded-xl border border-hairline/60 bg-inset p-3 text-[13px] text-ink outline-none focus:border-accent"
                />

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {ctx.mandatoryTpbvskDisclaimer && (
                    <button
                      type="button"
                      onClick={() =>
                        setCreativeDraft((cur) => appendAdsTpbvskDisclaimer(cur))
                      }
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-warning/50 bg-warning/15 px-3 text-[12px] font-semibold text-warning hover:opacity-90"
                    >
                      + Chèn khuyến cáo TPBVSK 1 chạm
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleCopyCleanCreative()}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-hairline/60 bg-inset px-3 text-[12px] font-medium text-ink hover:bg-raised"
                  >
                    <ClipboardCopy size={13} />
                    Sao chép nội dung sạch
                  </button>
                  <button
                    type="button"
                    onClick={handleAiRewriteCreative}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-accent px-3 text-[12px] font-semibold text-accent-ink hover:opacity-90"
                  >
                    <Sparkles size={13} />
                    Nhờ AI viết lại 3 Hook & Caption sạch luật
                  </button>
                </div>

                {liveCreativeScan.violations.length > 0 && (
                  <div className="mt-3 flex flex-col gap-2">
                    {liveCreativeScan.violations.map((v) => (
                      <div
                        key={`${v.id}-${v.matchedText}`}
                        className={cn(
                          "rounded-xl border p-3 text-[12px]",
                          v.severity === "block"
                            ? "border-danger/50 bg-danger/10 text-ink"
                            : "border-warning/50 bg-warning/10 text-ink",
                        )}
                      >
                        <div className="font-semibold text-danger">
                          [{v.layer === "zone_b" ? "VÙNG B / SÀN" : "LUẬT QUẢNG CÁO"}] Phát hiện: &ldquo;{v.matchedText}&rdquo;
                        </div>
                        <div className="mt-0.5 text-ink-secondary">{v.reason}</div>
                        <div className="mt-1 font-medium text-success">
                          Cách sửa an toàn: {v.safeSuggestion}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="rounded-2xl border border-hairline/50 bg-card p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-[14px] font-semibold text-ink">
                      Cấu Hình Ngân Sách 70 / 20 / 10 & Trần Kỷ Luật
                    </h2>
                    <p className="text-[12px] text-ink-secondary">
                      Đồng bộ trực tiếp vào {ADS_MEMORY_PATH} cho lịch kiểm toán 15:15–15:30 và báo cáo tối.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleSendSummaryToReportBot}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-success px-3 text-[12px] font-semibold text-success-ink hover:opacity-90"
                  >
                    <Send size={12} />
                    Chốt số Ads sang {ctx.reportBotMention}
                  </button>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-ink-secondary">
                      Ngân sách Ads tối đa / ngày (₫)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={studio.budget.dailyBudgetCapVnd.toLocaleString("vi-VN")}
                      onChange={(e) =>
                        handlePatchBudget({
                          dailyBudgetCapVnd: parseNum(e.target.value, 0),
                        })
                      }
                      className={cn(fieldCls, "font-mono")}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-ink-secondary">
                      Doanh thu thuần toàn shop / ngày (₫ · tính TACOS)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={studio.budget.totalShopNetGmvVnd.toLocaleString("vi-VN")}
                      onChange={(e) =>
                        handlePatchBudget({
                          totalShopNetGmvVnd: parseNum(e.target.value, 0),
                        })
                      }
                      className={cn(fieldCls, "font-mono")}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-ink-secondary">
                      Ngưỡng báo động Số dư Ví thấp (₫)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={studio.wallet.lowBalanceAlertVnd.toLocaleString("vi-VN")}
                      onChange={(e) =>
                        handlePatchWallet({
                          lowBalanceAlertVnd: Math.max(50_000, parseNum(e.target.value, 500_000)),
                        })
                      }
                      className={cn(fieldCls, "font-mono")}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-ink-secondary">
                      Trần {ctx.efficiencyMetricLabel} mục tiêu
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={60}
                      value={studio.budget.targetCirOrTacosPct}
                      onChange={(e) =>
                        handlePatchBudget({
                          targetCirOrTacosPct: Math.max(1, parseNum(e.target.value, 15)),
                        })
                      }
                      className={cn(fieldCls, "font-mono")}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="flex h-9 w-full cursor-pointer items-center gap-2 rounded-lg border border-hairline/60 bg-inset px-3 text-[12px] font-medium text-ink">
                      <input
                        type="checkbox"
                        checked={studio.budget.doubleDayBoostMode}
                        onChange={(e) =>
                          handlePatchBudget({ doubleDayBoostMode: e.target.checked })
                        }
                      />
                      Chế độ Sale Đôi (0h–2h, 11h–13h, 20h–23h)
                    </label>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-3 gap-2">
                  <div className="rounded-xl border border-hairline/50 bg-inset p-2.5">
                    <div className="text-[11px] text-ink-secondary">
                      {studio.budget.core70Pct}% Chủ lực (Hero SKU)
                    </div>
                    <div className="mt-0.5 font-mono text-[13.5px] font-bold text-success">
                      {fmtVnd(allocCoreVnd)}
                    </div>
                  </div>
                  <div className="rounded-xl border border-hairline/50 bg-inset p-2.5">
                    <div className="text-[11px] text-ink-secondary">
                      {studio.budget.scale20Pct}% Mở rộng (Scale)
                    </div>
                    <div className="mt-0.5 font-mono text-[13.5px] font-bold text-accent-text">
                      {fmtVnd(allocScaleVnd)}
                    </div>
                  </div>
                  <div className="rounded-xl border border-hairline/50 bg-inset p-2.5">
                    <div className="text-[11px] text-ink-secondary">
                      {studio.budget.test10Pct}% Test clip / Từ khóa mới
                    </div>
                    <div className="mt-0.5 font-mono text-[13.5px] font-bold text-warning">
                      {fmtVnd(allocTestVnd)}
                    </div>
                  </div>
                </div>

                <div className="mt-3">
                  <label className="mb-1 block text-[11px] font-medium text-ink-secondary">
                    Chỉ đạo chiến dịch riêng của chủ shop cho AI
                  </label>
                  <textarea
                    rows={2}
                    value={studio.budget.customCampaignNote}
                    onChange={(e) =>
                      handlePatchBudget({ customCampaignNote: e.target.value })
                    }
                    className="w-full rounded-xl border border-hairline/60 bg-inset p-2.5 text-[12.5px] text-ink outline-none focus:border-accent"
                  />
                </div>

                <div className="mt-3 rounded-xl border border-warning/40 bg-warning/10 p-3 text-[11.5px] leading-relaxed text-ink">
                  <div className="font-semibold text-warning">
                    Rào Chắn Pháp Lý & Kỷ Luật Vận Hành (Khóa Cứng Bảo Vệ Tài Khoản Ads)
                  </div>
                  <p className="mt-1 text-ink-secondary">{ctx.lockedAdsFirewallSummary}</p>
                </div>
              </section>
            </div>
          )}

          {view === "promos" && (
            <section className="rounded-2xl border border-hairline/50 bg-card p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-[14px] font-semibold text-ink">
                    Kiểm Tra Chiến Dịch Khuyến Mãi Của Sàn & Cổng Chống Lỗ Chồng Voucher (Anti-Loss Gate · 0 Token)
                  </h2>
                  <p className="text-[12px] text-ink-secondary">
                    Quét chương trình Campaign / Flash Sale / Ngày Đôi sàn đang mở mời đăng ký, tự động trừ chồng Voucher Shop + Phí sàn + COGS để chặn thủng giá sàn.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleScanPlatformPromos}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-success px-3 text-[12px] font-semibold text-success-ink hover:opacity-90"
                  >
                    <Sparkles size={13} />
                    Kiểm tra Chiến dịch Khuyến mãi của Sàn
                  </button>

                  <button
                    type="button"
                    onClick={handleCrossCheckWithPromoBot}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-hairline/60 bg-inset px-3 text-[12px] font-medium text-ink hover:bg-raised"
                  >
                    <ShieldCheck size={13} />
                    Nhờ {ctx.promoBotMention} thẩm định chéo
                  </button>

                  <button
                    type="button"
                    onClick={() => setAddingPromo((v) => !v)}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-hairline/60 bg-card px-2.5 text-[12px] font-medium text-ink hover:bg-raised"
                  >
                    <Plus size={13} />
                    Thêm CT khuyến mãi sàn
                  </button>
                </div>
              </div>

              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <KpiCard
                  label="Chương Trình Sàn Đang Theo Dõi"
                  value={`${studio.promoCampaigns.length} chiến dịch`}
                  hint="Quét trực tiếp từ Seller Center của gian hàng"
                />
                <KpiCard
                  label="Đủ Biên Lãi · Cho Phép Lập Nháp"
                  value={`${portfolio.promoEligibleCount} đạt chuẩn`}
                  hint="Đã trừ đủ Voucher chồng + Phí sàn + Giá vốn"
                  tone={portfolio.promoEligibleCount > 0 ? "success" : "ink"}
                />
                <KpiCard
                  label="Cổng Anti-Loss Chặn Lỗ / Chặn Tồn"
                  value={`${portfolio.promoBlockedCount} bị chặn`}
                  hint={
                    ctx.brandKey === "eundan"
                      ? "Chặn thủng giá sàn hoặc vi phạm 3 hộp tồn đệm chung 2 sàn"
                      : "Chặn thủng giá sàn hoặc vượt tồn khả dụng an toàn"
                  }
                  tone={portfolio.promoBlockedCount > 0 ? "danger" : "success"}
                />
              </div>

              {addingPromo && (
                <div className="mt-3 rounded-xl border border-accent-border/40 bg-inset p-3">
                  <div className="grid grid-cols-1 gap-2.5 md:grid-cols-6">
                    <div className="md:col-span-2">
                      <label className="mb-1 block text-[11px] text-ink-secondary">
                        Tên Chiến dịch Khuyến mãi của sàn
                      </label>
                      <input
                        type="text"
                        placeholder="VD: Flash Sale Khung 12h / Mega Sale Ngày Đôi"
                        value={newPromo.programName}
                        onChange={(e) =>
                          setNewPromo((p) => ({ ...p, programName: e.target.value }))
                        }
                        className={fieldCls}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-ink-secondary">
                        Khung giờ & Hạn ĐK
                      </label>
                      <input
                        type="text"
                        placeholder="12:00 – 14:00"
                        value={newPromo.scheduleWindow}
                        onChange={(e) =>
                          setNewPromo((p) => ({ ...p, scheduleWindow: e.target.value }))
                        }
                        className={fieldCls}
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="mb-1 block text-[11px] text-ink-secondary">
                        Mã SKU đề xuất tham gia
                      </label>
                      <select
                        value={newPromo.skuId || selectedSku.id}
                        onChange={(e) => setNewPromo((p) => ({ ...p, skuId: e.target.value }))}
                        className={fieldCls}
                      >
                        {studio.skus.map((s) => (
                          <option key={s.id} value={s.id}>
                            [{displaySkuCode(s)}] {s.name} (Niêm yết {fmtVnd(s.listPrice)} · Tồn {s.currentStock})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-ink-secondary">
                        Giá đề xuất ĐK (₫)
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        placeholder={String(Math.round(selectedSku.listPrice * 0.9))}
                        value={newPromo.proposedPromoPrice}
                        onChange={(e) =>
                          setNewPromo((p) => ({ ...p, proposedPromoPrice: e.target.value }))
                        }
                        className={cn(fieldCls, "font-mono")}
                      />
                    </div>
                  </div>
                  <div className="mt-2.5 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setAddingPromo(false)}
                      className="h-8 rounded-lg border border-hairline/60 px-3 text-[12px] text-ink-secondary hover:text-ink"
                    >
                      Hủy
                    </button>
                    <button
                      type="button"
                      onClick={handleAddPromo}
                      className="h-8 rounded-lg bg-accent px-3.5 text-[12px] font-semibold text-accent-ink hover:opacity-90"
                    >
                      Đưa vào bảng thẩm định
                    </button>
                  </div>
                </div>
              )}

              <div className="mt-3 flex flex-col gap-3">
                {studio.promoCampaigns.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-hairline/60 bg-inset px-4 py-8 text-center text-[13px] text-ink-secondary">
                    Chưa có chương trình Khuyến mãi sàn nào trên bảng. Bấm <strong>Kiểm tra Chiến dịch Khuyến mãi của Sàn</strong> để Bot mở Seller Center quét các chương trình đang mở đăng ký, hoặc bấm <strong>+ Thêm CT khuyến mãi sàn</strong> để tính nhanh chống lỗ.
                  </div>
                ) : (
                  studio.promoCampaigns.map((promo) => {
                    const sku = skuMathById.get(promo.skuId)?.sku ?? selectedSku;
                    const ev = evaluatePlatformPromoItem(promo, sku, ctx);
                    return (
                      <div
                        key={promo.id}
                        className="rounded-xl border border-hairline/60 bg-inset p-3.5"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={cn(
                                  "rounded-full border px-2.5 py-0.5 text-[11px]",
                                  PROMO_VERDICT_BADGE[ev.verdict],
                                )}
                              >
                                {ev.verdictLabel}
                              </span>
                              <span className="rounded-md border border-hairline/60 bg-card px-2 py-0.5 text-[11px] font-medium text-ink-secondary">
                                {promo.campaignType}
                              </span>
                              <select
                                aria-label="Trạng thái đăng ký khuyến mãi sàn"
                                value={promo.status}
                                onChange={(e) =>
                                  handlePatchPromo(promo.id, {
                                    status: e.target.value as PlatformPromoStatus,
                                  })
                                }
                                className="h-6 rounded-full border border-hairline/60 bg-card px-2 text-[11px] font-medium text-ink"
                              >
                                {PROMO_STATUS_OPTIONS.map((st) => (
                                  <option key={st.id} value={st.id}>
                                    {st.label}
                                  </option>
                                ))}
                              </select>
                              {promo.demo && (
                                <span className="rounded bg-warning/15 px-1.5 py-0.5 text-[10.5px] font-semibold text-warning">
                                  Mẫu minh họa
                                </span>
                              )}
                            </div>

                            <div className="mt-1.5 text-[14px] font-semibold text-ink">
                              {promo.programName}
                            </div>

                            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11.5px] text-ink-secondary">
                              <span>
                                Mã SKU:{" "}
                                <code className="font-mono font-semibold text-accent-text">
                                  {displaySkuCode(sku)}
                                </code>{" "}
                                — <strong className="text-ink">{sku.name}</strong>
                              </span>
                              <span>· Niêm yết: <strong className="font-mono text-ink">{fmtVnd(sku.listPrice)}</strong></span>
                              <span>· Giá sàn hòa vốn: <strong className="font-mono text-warning">{fmtVnd(ev.floorPriceVnd)}</strong></span>
                              <span>· Khung giờ: <strong>{promo.scheduleWindow || "Theo sàn"}</strong></span>
                              {promo.registrationDeadline && (
                                <span>· Hạn ĐK: <strong className="text-ink">{promo.registrationDeadline}</strong></span>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleAiDraftPromoRegistration(promo, sku)}
                              className={cn(
                                "inline-flex h-7 items-center gap-1 rounded-lg px-2.5 text-[11.5px] font-semibold",
                                ev.verdict === "eligible"
                                  ? "bg-success text-success-ink hover:opacity-90"
                                  : "border border-hairline/60 bg-card text-ink-tertiary",
                              )}
                            >
                              <Send size={11} />
                              Giao AI điền Bản nháp ĐK (Không Gửi)
                            </button>
                            <button
                              type="button"
                              aria-label="Xóa chương trình khuyến mãi"
                              onClick={() => handleRemovePromo(promo.id)}
                              className="inline-flex size-7 items-center justify-center rounded-lg border border-hairline/60 bg-card text-ink-tertiary hover:text-danger"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </div>

                        <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-5">
                          <div>
                            <label className="block text-[10.5px] text-ink-tertiary">
                              Giá đề xuất Campaign (₫)
                            </label>
                            <input
                              type="text"
                              inputMode="numeric"
                              value={promo.proposedPromoPrice.toLocaleString("vi-VN")}
                              onChange={(e) =>
                                handlePatchPromo(promo.id, {
                                  proposedPromoPrice: parseNum(e.target.value, 0),
                                })
                              }
                              className={cn(fieldCls, "mt-0.5 h-8 font-mono text-[12px]")}
                            />
                          </div>

                          <div>
                            <label className="block text-[10.5px] text-ink-tertiary">
                              Voucher Shop chồng (%)
                            </label>
                            <input
                              type="number"
                              min={0}
                              max={80}
                              value={promo.stackedShopVoucherPct}
                              onChange={(e) =>
                                handlePatchPromo(promo.id, {
                                  stackedShopVoucherPct: parseNum(e.target.value, 0),
                                })
                              }
                              className={cn(fieldCls, "mt-0.5 h-8 font-mono text-[12px]")}
                            />
                          </div>

                          <div>
                            <label className="block text-[10.5px] text-ink-tertiary">
                              SL khóa kho (Tồn {sku.currentStock})
                            </label>
                            <input
                              type="number"
                              min={0}
                              value={promo.lockedStockQty}
                              onChange={(e) =>
                                handlePatchPromo(promo.id, {
                                  lockedStockQty: Math.round(parseNum(e.target.value, 0)),
                                })
                              }
                              className={cn(fieldCls, "mt-0.5 h-8 font-mono text-[12px]")}
                            />
                          </div>

                          <div className="flex flex-col justify-center rounded-lg border border-hairline/50 bg-card px-2.5 py-1">
                            <div className="text-[10.5px] text-ink-tertiary">
                              Thực thu sau Voucher
                            </div>
                            <div className="font-mono text-[12.5px] font-bold text-ink">
                              {fmtVnd(ev.effectiveBuyerPrice)}
                            </div>
                          </div>

                          <div className="flex flex-col justify-center rounded-lg border border-hairline/50 bg-card px-2.5 py-1">
                            <div className="text-[10.5px] text-ink-tertiary">
                              Lãi ròng dự kiến / đơn
                            </div>
                            <div
                              className={cn(
                                "font-mono text-[12.5px] font-bold",
                                ev.netProfitPerOrder <= 0 ? "text-danger" : "text-success",
                              )}
                            >
                              {ev.netProfitPerOrder > 0 ? "+" : ""}
                              {fmtVnd(ev.netProfitPerOrder)} ({ev.netMarginPct}%)
                            </div>
                          </div>
                        </div>

                        <div
                          className={cn(
                            "mt-2 text-[11.5px] font-medium",
                            ev.verdict === "eligible"
                              ? "text-ink-secondary"
                              : ev.verdict === "blocked_loss"
                                ? "text-danger"
                                : "text-warning",
                          )}
                        >
                          Kết luận cổng Anti-Loss: {ev.verdictDetail}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          )}
        </div>
      </div>
    </main>
  );
}
