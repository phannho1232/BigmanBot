import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Bell,
  Clock,
  ExternalLink,
  FileText,
  Gift,
  Info,
  Lock,
  MessageSquare,
  Package,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Users,
} from "lucide-react";
import { BotAvatar } from "@/components/Avatar";
import { cn } from "@/lib/cn";
import {
  KOC_MEMORY_PATH,
  buildEffectiveLegalGuardrail,
  createDefaultKocStudioState,
  detectKocBotContext,
  parseKocMemoryDoc,
  readLocalKocStudioState,
  serializeKocMemoryDoc,
  writeLocalKocStudioState,
  type KocCampaignSku,
  type KocCandidate,
  type KocHuntCriteria,
  type KocOutreachTemplates,
  type KocStage,
  type KocStudioState,
} from "@/lib/koc-engine";
import { formatVnd } from "@/lib/pricing-engine";
import { api, useStore, type Bot } from "@/state/store";

type KocWorkspaceTab = "pipeline" | "products" | "brief";

const numFmt = new Intl.NumberFormat("vi-VN");
const parseMoney = (raw: string) => Number(raw.replace(/[^0-9]/g, "")) || 0;
const parseNum = (raw: string) => {
  const value = Number(raw);
  return Number.isFinite(value) ? Math.max(0, value) : 0;
};

const fieldCls =
  "h-9 w-full min-w-0 rounded-lg border border-hairline/50 bg-inset px-3 text-[13px] text-ink outline-none transition-colors focus:border-accent";

const STAGES: ReadonlyArray<{ id: "all" | KocStage; label: string }> = [
  { id: "all", label: "Tất cả" },
  { id: "pending", label: "1. Chờ duyệt" },
  { id: "approved", label: "2. Đã duyệt" },
  { id: "invited", label: "3. Đã mời" },
  { id: "sample_sent", label: "4. Giữ mẫu Free" },
  { id: "overdue", label: "5. Quá hạn clip" },
  { id: "live", label: "6. Đã lên clip" },
];

const STAGE_OPTIONS: ReadonlyArray<{ id: KocStage; label: string }> = [
  { id: "pending", label: "Chờ chủ shop duyệt" },
  { id: "approved", label: "Đã duyệt · Chờ mời" },
  { id: "invited", label: "Đã gửi lời mời" },
  { id: "sample_sent", label: "Đang giữ mẫu Free" },
  { id: "overdue", label: "Quá hạn trả clip" },
  { id: "live", label: "Đã lên video" },
];

const STAGE_BADGE: Record<KocStage, string> = {
  pending: "border-hairline/60 bg-raised text-ink",
  approved: "border-success/40 bg-success/15 text-success font-semibold",
  invited: "border-hairline/60 bg-raised text-ink-secondary",
  sample_sent: "border-accent/40 bg-accent/15 text-accent-text font-semibold",
  overdue: "border-warning/50 bg-warning/15 text-warning font-semibold",
  live: "border-success/40 bg-success/15 text-success font-semibold",
};

function MoneyField({
  label,
  value,
  onChange,
  suffix = "đ",
}: {
  label: string;
  value: number;
  onChange: (next: number) => void;
  suffix?: string;
}) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block truncate text-[12px] text-ink-secondary">{label}</span>
      <div className="relative flex items-center">
        <input
          type="text"
          inputMode="numeric"
          dir="auto"
          value={value ? numFmt.format(value) : ""}
          placeholder="0"
          onChange={(event) => onChange(parseMoney(event.target.value))}
          className={cn(fieldCls, "pr-11 text-right font-mono font-medium tabular-nums")}
        />
        <span className="pointer-events-none absolute right-2.5 text-[11.5px] text-ink-tertiary">{suffix}</span>
      </div>
    </label>
  );
}

function PercentField({
  label,
  value,
  onChange,
  max = 100,
  step = 1,
  suffix = "%",
}: {
  label: string;
  value: number;
  onChange: (next: number) => void;
  max?: number;
  step?: number;
  suffix?: string;
}) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block truncate text-[12px] text-ink-secondary">{label}</span>
      <div className="relative flex items-center">
        <input
          type="number"
          min={0}
          max={max}
          step={step}
          value={value}
          onChange={(event) => onChange(Math.min(max, parseNum(event.target.value)))}
          className={cn(fieldCls, "pr-11 text-right font-mono font-medium tabular-nums")}
        />
        <span className="pointer-events-none absolute right-2.5 text-[11.5px] text-ink-tertiary">{suffix}</span>
      </div>
    </label>
  );
}

function KpiCard({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: string;
  hint: string;
  tone: "ink" | "success" | "warning" | "danger";
}) {
  return (
    <div className="rounded-2xl border border-hairline/50 bg-card p-4">
      <div className="truncate text-[11px] font-semibold uppercase tracking-wider text-ink-secondary">
        {label}
      </div>
      <div
        className={cn(
          "mt-1.5 truncate font-mono text-[21px] font-bold tabular-nums",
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

export function KocProWorkspace({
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
  const ctx = useMemo(() => detectKocBotContext(botMeta), [botMeta]);

  const [view, setView] = useState<KocWorkspaceTab>("pipeline");
  const [studio, setStudio] = useState<KocStudioState>(() => readLocalKocStudioState(bot.id, botMeta));
  const [stageFilter, setStageFilter] = useState<"all" | KocStage>("all");
  const [targetHuntSku, setTargetHuntSku] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [addingKoc, setAddingKoc] = useState(false);
  const [addingSku, setAddingSku] = useState(false);
  const [newKoc, setNewKoc] = useState({
    name: "",
    handle: "",
    followers: 30_000,
    gmv30d: 60_000_000,
    clipReturnRatePct: 85,
    niche: "",
    skuName: "",
    commissionPct: 12,
    askSample: true,
  });
  const [newSku, setNewSku] = useState({
    name: "",
    listPrice: 350_000,
    openCommissionPct: ctx.platform === "shopee" ? 4 : 10,
    targetCommissionPct: ctx.platform === "shopee" ? 10 : 12,
    maxSafeCommissionPct: 18,
    freeSampleEnabled: true,
    usp: "",
  });
  const [toast, setToast] = useState("");
  const saveTimerRef = useRef<number | null>(null);
  const pendingSaveRef = useRef<{
    botId: string;
    botName: string;
    state: KocStudioState;
  } | null>(null);

  const flashToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => setToast((cur) => (cur === message ? "" : cur)), 3400);
  }, []);

  const putServerMemory = useCallback(
    (targetBotId: string, targetBotName: string, stateToSave: KocStudioState) =>
      api(`/api/bots/${encodeURIComponent(targetBotId)}/memory/file`, {
        method: "PUT",
        body: JSON.stringify({
          path: KOC_MEMORY_PATH,
          text: serializeKocMemoryDoc(targetBotName, stateToSave),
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
    return putServerMemory(pending.botId, pending.botName, pending.state);
  }, [putServerMemory]);

  const syncToServerMemory = useCallback(
    (nextState: KocStudioState, immediate = false) => {
      writeLocalKocStudioState(bot.id, nextState);
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      if (immediate) {
        pendingSaveRef.current = null;
        return putServerMemory(bot.id, bot.name, nextState);
      }
      pendingSaveRef.current = { botId: bot.id, botName: bot.name, state: nextState };
      saveTimerRef.current = window.setTimeout(() => {
        saveTimerRef.current = null;
        pendingSaveRef.current = null;
        void putServerMemory(bot.id, bot.name, nextState);
      }, 400);
      return Promise.resolve();
    },
    [bot.id, bot.name, putServerMemory],
  );

  const dispatchPromptWithFlush = useCallback(
    (prompt: string, nextStateOverride?: KocStudioState) => {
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
          `/api/bots/${encodeURIComponent(bot.id)}/memory/file?path=${encodeURIComponent(KOC_MEMORY_PATH)}`,
          { background: true },
        );
        if (doc?.text) {
          const parsed = parseKocMemoryDoc(doc.text, botMeta);
          if (parsed) {
            setStudio(parsed);
            writeLocalKocStudioState(bot.id, parsed);
            if (notify) flashToast("Đã đồng bộ dữ liệu KOC & sản phẩm mới nhất từ máy chủ.");
            return;
          }
        }
      } catch {
        if (notify) flashToast("Đang dùng dữ liệu lưu cục bộ trên trình duyệt.");
      }
    },
    [bot.id, botMeta, flashToast],
  );

  useEffect(() => {
    setStudio(readLocalKocStudioState(bot.id, botMeta));
    setSelectedIds(new Set());
    setTargetHuntSku("all");
    void fetchFromServerMemory(false);
    return () => {
      void flushPendingSave();
    };
  }, [bot.id, botMeta, fetchFromServerMemory, flushPendingSave]);

  const skuByName = useMemo(
    () => new Map(studio.skus.map((s) => [s.name.toLowerCase(), s])),
    [studio.skus],
  );

  const effectiveTargetSku = useMemo(() => {
    if (targetHuntSku === "all") return "all";
    return studio.skus.some((s) => s.name === targetHuntSku) ? targetHuntSku : "all";
  }, [studio.skus, targetHuntSku]);

  const effectiveLegalGuardrail = useMemo(
    () => buildEffectiveLegalGuardrail(ctx, studio.templates.customLegalNote),
    [ctx, studio.templates.customLegalNote],
  );

  const updateStudio = (updater: (prev: KocStudioState) => KocStudioState) => {
    setStudio((prev) => {
      const next = updater(prev);
      void syncToServerMemory(next, false);
      return next;
    });
  };

  const patchCriteria = (patch: Partial<KocHuntCriteria>) => {
    updateStudio((prev) => ({ ...prev, criteria: { ...prev.criteria, ...patch } }));
  };

  const patchTemplates = (patch: Partial<KocOutreachTemplates>) => {
    updateStudio((prev) => {
      const merged: KocOutreachTemplates = { ...prev.templates, ...patch };
      merged.legalGuardrail = buildEffectiveLegalGuardrail(ctx, merged.customLegalNote);
      return { ...prev, templates: merged };
    });
  };

  const handleHandoffToAds = (koc: KocCandidate) => {
    const code = koc.sparkOrSubId.trim();
    if (!ctx.adsBotMention || !code || code === "—" || code.startsWith("Chờ")) return;
    const prompt =
      ctx.platform === "shopee"
        ? `Hãy dùng coordinate_bots bàn giao ngay mã theo dõi / link Shopee Video "${code}" của kênh ${koc.name} (${koc.handle}) cho sản phẩm "${koc.skuName}" sang đồng đội ${ctx.adsBotMention} để phối hợp tối ưu Shopee Ads và theo dõi chuyển đổi (--draft).`
        : `Hãy dùng coordinate_bots bàn giao ngay mã Spark Ads "${code}" của kênh ${koc.name} (${koc.handle}) cho sản phẩm "${koc.skuName}" sang đồng đội ${ctx.adsBotMention} để kiểm tra clip và lập bản nháp chiến dịch Spark Ads (--draft).`;
    dispatchPromptWithFlush(prompt);
  };

  const filteredKocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return studio.kocs.filter((item) => {
      if (stageFilter !== "all" && item.stage !== stageFilter) return false;
      if (
        q &&
        !item.name.toLowerCase().includes(q) &&
        !item.handle.toLowerCase().includes(q) &&
        !item.skuName.toLowerCase().includes(q) &&
        !item.niche.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [searchQuery, stageFilter, studio.kocs]);

  const pendingCount = useMemo(() => studio.kocs.filter((k) => k.stage === "pending").length, [studio.kocs]);
  const invitedWaitingCount = useMemo(() => studio.kocs.filter((k) => k.stage === "invited").length, [studio.kocs]);
  const invitedTotalCount = useMemo(
    () => studio.kocs.filter((k) => k.stage !== "pending" && k.stage !== "approved").length,
    [studio.kocs],
  );
  const overdueCount = useMemo(() => studio.kocs.filter((k) => k.stage === "overdue").length, [studio.kocs]);
  const sampleActiveCount = useMemo(
    () => studio.kocs.filter((k) => k.stage === "sample_sent" || k.stage === "overdue").length,
    [studio.kocs],
  );
  const liveCount = useMemo(() => studio.kocs.filter((k) => k.stage === "live").length, [studio.kocs]);
  const sparkReadyCount = useMemo(
    () =>
      studio.kocs.filter(
        (k) => k.sparkOrSubId.trim() !== "" && k.sparkOrSubId.trim() !== "—" && !k.sparkOrSubId.includes("Chờ"),
      ).length,
    [studio.kocs],
  );
  const overCommissionKocs = useMemo(
    () =>
      studio.kocs.filter((k) => {
        const s = skuByName.get(k.skuName.toLowerCase());
        return s !== undefined && k.commissionPct > s.maxSafeCommissionPct;
      }),
    [skuByName, studio.kocs],
  );
  const isOverSampleCap = sampleActiveCount > studio.criteria.weeklySampleCap;
  const isAtSampleCap =
    studio.criteria.weeklySampleCap > 0 && sampleActiveCount === studio.criteria.weeklySampleCap;

  const hasDemoKocs = useMemo(() => studio.kocs.some((k) => k.demo), [studio.kocs]);
  const hasDemoSkus = useMemo(() => studio.skus.some((s) => s.demo), [studio.skus]);

  const toggleSelectRow = (id: string, checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const toggleSelectAll = (checked: boolean) => {
    if (!checked) {
      setSelectedIds(new Set());
      return;
    }
    setSelectedIds(new Set(filteredKocs.map((k) => k.id)));
  };

  const handleAddManualKoc = () => {
    const rawHandle = newKoc.handle.trim();
    const rawName = newKoc.name.trim();
    if (!rawHandle && !rawName) {
      flashToast("Vui lòng nhập tên kênh hoặc @handle của KOC.");
      return;
    }
    const cleanHandle = rawHandle
      ? rawHandle.startsWith("@")
        ? rawHandle
        : `@${rawHandle}`
      : `@${rawName.toLowerCase().replace(/\s+/g, ".")}`;
    const chosenSku = newKoc.skuName.trim() || studio.skus[0]?.name || "Sản phẩm chủ lực";
    const item: KocCandidate = {
      id: `koc-${Date.now().toString(36)}`,
      name: rawName || cleanHandle.replace(/^@/, ""),
      handle: cleanHandle,
      followers: newKoc.followers,
      gmv30d: newKoc.gmv30d,
      clipReturnRatePct: newKoc.clipReturnRatePct,
      niche: newKoc.niche.trim() || studio.criteria.targetNiche,
      skuName: chosenSku,
      commissionPct: newKoc.commissionPct,
      askSample: newKoc.askSample,
      stage: "pending",
      statusNote: "Thêm thủ công vào phễu",
      sparkOrSubId: "—",
    };
    updateStudio((prev) => ({ ...prev, kocs: [item, ...prev.kocs] }));
    setAddingKoc(false);
    setNewKoc({
      name: "",
      handle: "",
      followers: 30_000,
      gmv30d: 60_000_000,
      clipReturnRatePct: 85,
      niche: "",
      skuName: "",
      commissionPct: studio.skus[0]?.targetCommissionPct ?? 12,
      askSample: true,
    });
    flashToast(`Đã thêm ${item.name} vào danh sách chờ duyệt.`);
  };

  const handlePatchKoc = (id: string, patch: Partial<KocCandidate>) => {
    updateStudio((prev) => ({
      ...prev,
      kocs: prev.kocs.map((k) => (k.id === id ? { ...k, ...patch, demo: undefined } : k)),
    }));
  };

  const handleChangeKocSku = (koc: KocCandidate, nextSkuName: string) => {
    const matched = skuByName.get(nextSkuName.toLowerCase());
    if (matched && (koc.stage === "pending" || koc.stage === "approved")) {
      handlePatchKoc(koc.id, {
        skuName: nextSkuName,
        commissionPct: matched.targetCommissionPct,
        askSample: matched.freeSampleEnabled,
      });
      return;
    }
    handlePatchKoc(koc.id, { skuName: nextSkuName });
  };

  const handleBulkAssignTargetSku = () => {
    if (effectiveTargetSku === "all") return;
    if (selectedIds.size === 0) {
      flashToast("Hãy tích chọn ít nhất 1 KOC trong bảng để gán nhanh sản phẩm chiến dịch này.");
      return;
    }
    const matched = skuByName.get(effectiveTargetSku.toLowerCase());
    if (!matched) return;
    updateStudio((prev) => ({
      ...prev,
      kocs: prev.kocs.map((k) =>
        selectedIds.has(k.id)
          ? {
              ...k,
              skuName: matched.name,
              commissionPct: matched.targetCommissionPct,
              askSample: matched.freeSampleEnabled,
              demo: undefined,
            }
          : k,
      ),
    }));
    flashToast(`Đã gán "${matched.name}" (HH ${matched.targetCommissionPct}%) cho ${selectedIds.size} KOC đã chọn.`);
  };

  const handleRemoveKoc = (id: string) => {
    updateStudio((prev) => ({ ...prev, kocs: prev.kocs.filter((k) => k.id !== id) }));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  };

  const handleClearDemoKocs = () => {
    updateStudio((prev) => ({ ...prev, kocs: prev.kocs.filter((k) => !k.demo) }));
    setSelectedIds(new Set());
    flashToast("Đã xóa toàn bộ dòng KOC minh họa.");
  };

  const handleAddSku = () => {
    const cleanName = newSku.name.trim();
    if (!cleanName) {
      flashToast("Vui lòng nhập tên sản phẩm chiến dịch.");
      return;
    }
    const created: KocCampaignSku = {
      id: `sku-${Date.now().toString(36)}`,
      name: cleanName,
      listPrice: newSku.listPrice,
      openCommissionPct: newSku.openCommissionPct,
      targetCommissionPct: newSku.targetCommissionPct,
      maxSafeCommissionPct: newSku.maxSafeCommissionPct,
      freeSampleEnabled: newSku.freeSampleEnabled,
      usp: newSku.usp.trim() || "Sản phẩm chính hãng gian hàng, dễ chốt đơn",
    };
    updateStudio((prev) => ({ ...prev, skus: [created, ...prev.skus] }));
    setAddingSku(false);
    setNewSku({
      name: "",
      listPrice: 350_000,
      openCommissionPct: ctx.platform === "shopee" ? 4 : 10,
      targetCommissionPct: ctx.platform === "shopee" ? 10 : 12,
      maxSafeCommissionPct: 18,
      freeSampleEnabled: true,
      usp: "",
    });
    flashToast(`Đã lưu sản phẩm "${created.name}" vào chiến dịch KOC.`);
  };

  const handlePatchSku = (id: string, patch: Partial<KocCampaignSku>) => {
    updateStudio((prev) => ({
      ...prev,
      skus: prev.skus.map((s) => (s.id === id ? { ...s, ...patch, demo: undefined } : s)),
    }));
  };

  const handleRemoveSku = (id: string) => {
    updateStudio((prev) => ({ ...prev, skus: prev.skus.filter((s) => s.id !== id) }));
  };

  const handleClearDemoSkus = () => {
    updateStudio((prev) => ({ ...prev, skus: prev.skus.filter((s) => !s.demo) }));
    flashToast("Đã xóa các sản phẩm minh họa. Hãy bấm Đồng bộ từ Gian hàng hoặc thêm SKU thật.");
  };

  const handleResetDefaults = () => {
    const fresh = createDefaultKocStudioState(botMeta);
    updateStudio(() => fresh);
    setSelectedIds(new Set());
    flashToast("Đã khôi phục bộ mẫu cấu hình mặc định.");
  };

  const handleHuntNewKocs = () => {
    const platformName = ctx.platform === "shopee" ? "Shopee AMS / Shopee Video" : "TikTok Shop Affiliate Center";
    const targetSkus =
      effectiveTargetSku !== "all"
        ? studio.skus.filter((s) => s.name === effectiveTargetSku)
        : studio.skus;
    const skuList =
      targetSkus.length > 0
        ? targetSkus
            .map((s) => `"${s.name}" (HH đề xuất ${s.targetCommissionPct}%, trần an toàn ${s.maxSafeCommissionPct}%)`)
            .join(", ")
        : "các sản phẩm chủ lực đang bán trên shop";
    dispatchPromptWithFlush(
      `[QUY CHẾ ĐỌC JSON SIÊU TIẾT KIỆM TOKEN — CẤM LẬT TRANG CHỤP SNAPSHOT]\nHãy chạy script kỹ năng koc-studio-sync (node .agents/skills/koc-studio-sync/scripts/koc-studio.mjs criteria) để đọc tiêu chí săn KOC mới nhất từ ${KOC_MEMORY_PATH} (Follow >= ${numFmt.format(studio.criteria.minFollowers)}, GMV 30 ngày >= ${formatVnd(studio.criteria.minGmv30d)}, tỷ lệ trả clip >= ${studio.criteria.minClipReturnRatePct}%, tệp "${studio.criteria.targetNiche}") tập trung cho sản phẩm: ${skuList}. Mở trình duyệt ${platformName} của gian hàng, gắn mã JS từ koc-studio.mjs browser-hook qua agent_browser_eval ({ world: "page" }) và dùng window.__BMB_DRAIN__("") / window.__BMB_DOM_JSON__(120) để trích xuất JSON danh sách KOC tiềm năng đạt chuẩn, rồi ghi hàng loạt 1 lần vào ${KOC_MEMORY_PATH} bằng lệnh node .agents/skills/koc-studio-sync/scripts/koc-studio.mjs batch-json (hoặc koc-studio.mjs upsert --stage pending).`,
    );
  };

  const handleSyncProductsFromShop = () => {
    const sellerPortal =
      ctx.platform === "shopee"
        ? "Shopee Seller Center / Tiếp thị liên kết (Shopee AMS)"
        : "TikTok Shop Seller Center / TikTok Affiliate Center";
    dispatchPromptWithFlush(
      `[QUY CHẾ ĐỌC JSON SIÊU TIẾT KIỆM TOKEN — CẤM LẬT TRANG CHỤP SNAPSHOT]\nHãy mở trình duyệt ${sellerPortal} đang đăng nhập của gian hàng, gắn mã JS từ koc-studio.mjs browser-hook qua agent_browser_eval ({ world: "page" }) và dùng window.__BMB_DRAIN__("") / window.__BMB_DOM_JSON__(150) để đọc JSON danh sách các sản phẩm đang mở bán / mở chiến dịch Affiliate (tên sản phẩm, giá bán niêm yết, % hoa hồng Mở / Target hiện tại; nếu danh sách lớn có thể xuất CSV rồi chạy koc-studio.mjs import-csv), sau đó ghi hàng loạt 1 lần vào ${KOC_MEMORY_PATH} qua node .agents/skills/koc-studio-sync/scripts/koc-studio.mjs batch-json (hoặc koc-studio.mjs upsert-sku).`,
    );
  };

  const handleBulkApproveAndInvite = () => {
    const chosen = studio.kocs.filter((k) => selectedIds.has(k.id));
    if (chosen.length === 0) {
      flashToast("Hãy tích chọn ít nhất 1 KOC trong bảng để duyệt và giao AI đi mời (Mẫu 2A).");
      return;
    }
    const overCapChosen = chosen.filter((k) => {
      const s = skuByName.get(k.skuName.toLowerCase());
      return s !== undefined && k.commissionPct > s.maxSafeCommissionPct;
    });
    const nextState: KocStudioState = {
      ...studio,
      kocs: studio.kocs.map((k) =>
        selectedIds.has(k.id)
          ? { ...k, stage: "approved", statusNote: "Chủ shop đã duyệt · Chờ Bot gửi lời mời", demo: undefined }
          : k,
      ),
    };
    const lines = chosen
      .map((k) => {
        const s = skuByName.get(k.skuName.toLowerCase());
        const capWarn =
          s && k.commissionPct > s.maxSafeCommissionPct
            ? ` [LƯU Ý: Vượt trần an toàn ${s.maxSafeCommissionPct}% — chỉ lập bản nháp --draft chờ xác nhận lại]`
            : "";
        return `- ${k.name} (${k.handle}) · SP: "${k.skuName}" · HH đề xuất ${k.commissionPct}%${capWarn} · ${k.askSample ? "Có hỗ trợ Mẫu Free" : "Không gửi mẫu"}`;
      })
      .join("\n");
    const modeLabel = ctx.platform === "shopee" ? "Shopee AMS / Hoa hồng Xtra" : "Target Collaboration TikTok Shop";
    const capSentence =
      overCapChosen.length > 0
        ? `\nCẢNH BÁO BIÊN LỢI NHUẬN: Có ${overCapChosen.length} KOC đang đặt % HH vượt Trần HH an toàn của SKU, bắt buộc giữ ở chế độ Bản nháp (--draft) và báo lại chủ shop kiểm tra.`
        : "";
    dispatchPromptWithFlush(
      `Chủ shop vừa tích duyệt ${chosen.length} KOC trên Bảng Book KOC:\n${lines}${capSentence}\n\nHãy mở trình duyệt gian hàng tạo thư mời ${modeLabel} ở chế độ an toàn theo Mẫu lời mời lần đầu (2A): "${studio.templates.firstInvite}" (tuân thủ nghiêm ngặt: ${effectiveLegalGuardrail}), rồi chạy node .agents/skills/koc-studio-sync/scripts/koc-studio.mjs set-stage --stage invited để cập nhật trạng thái từng KOC vào ${KOC_MEMORY_PATH}.`,
      nextState,
    );
  };

  const handleFollowup48h = () => {
    const chosen = studio.kocs.filter((k) => selectedIds.has(k.id));
    const targets = chosen.length > 0 ? chosen : studio.kocs.filter((k) => k.stage === "invited");
    if (targets.length === 0) {
      flashToast("Chưa có KOC nào ở trạng thái '3. Đã mời'. Bạn cũng có thể tích chọn KOC bất kỳ để gửi tin Follow-up 48h (Mẫu 2B).");
      return;
    }
    const lines = targets
      .map((k) => {
        const s = skuByName.get(k.skuName.toLowerCase());
        return `- ${k.name} (${k.handle}) · SP: "${k.skuName}" (HH ${k.commissionPct}%${s ? ` · USP: ${s.usp}` : ""})`;
      })
      .join("\n");
    dispatchPromptWithFlush(
      `Hãy kiểm tra phản hồi trên trình duyệt gian hàng và gửi tin nhắn nhắc nhẹ sau 48h theo Mẫu Follow-up (2B): "${studio.templates.followup48h}" cho ${targets.length} KOC chưa xác nhận lời mời:\n${lines}\n\nTuân thủ rào chắn pháp lý: ${effectiveLegalGuardrail}. Nếu KOC nào đã đồng ý nhận mẫu hoặc lên clip, hãy cập nhật trạng thái qua node .agents/skills/koc-studio-sync/scripts/koc-studio.mjs set-stage.`,
    );
  };

  const handleApproveFreeSample = () => {
    const chosen = studio.kocs.filter((k) => selectedIds.has(k.id));
    const targets =
      chosen.length > 0
        ? chosen
        : studio.kocs.filter((k) => (k.stage === "invited" || k.stage === "approved") && k.askSample);
    if (targets.length === 0) {
      flashToast("Hãy tích chọn KOC cần duyệt gửi mẫu thử Free (Mẫu 2C) trên bảng.");
      return;
    }
    const newlyCounting = targets.filter((k) => k.stage !== "sample_sent" && k.stage !== "overdue").length;
    const projectedSamples = sampleActiveCount + newlyCounting;
    const exceedsWeeklyCap =
      studio.criteria.weeklySampleCap > 0 && projectedSamples > studio.criteria.weeklySampleCap;

    const targetIdSet = new Set(targets.map((k) => k.id));
    const nextState: KocStudioState = {
      ...studio,
      kocs: studio.kocs.map((k) =>
        targetIdSet.has(k.id)
          ? {
              ...k,
              askSample: true,
              stage: "sample_sent",
              statusNote: "Đã duyệt mẫu Free · Hẹn ngày trả clip",
              demo: undefined,
            }
          : k,
      ),
    };
    const lines = targets.map((k) => `- ${k.name} (${k.handle}) · Mẫu SP: "${k.skuName}"`).join("\n");
    const capWarningLine = exceedsWeeklyCap
      ? `\nCẢNH BÁO NGÂN SÁCH MẪU TUẦN: Tổng mẫu đang cấp sẽ là ${projectedSamples}/${studio.criteria.weeklySampleCap} mẫu/tuần (vượt trần đã cài). Hãy dừng ở bước chuẩn bị Bản nháp (--draft) và báo chủ shop xác nhận trước khi bấm duyệt đơn mẫu trên sàn!`
      : "";
    dispatchPromptWithFlush(
      `Hãy kiểm tra yêu cầu mẫu thử trên trình duyệt gian hàng cho ${targets.length} KOC sau:\n${lines}${capWarningLine}\n\nGửi tin xác nhận gửi mẫu & hẹn lịch trả clip theo Mẫu chốt gửi mẫu (2C): "${studio.templates.sampleConfirm}" (tuân thủ: ${effectiveLegalGuardrail}), và đồng bộ trạng thái "sample_sent" qua node .agents/skills/koc-studio-sync/scripts/koc-studio.mjs set-stage.`,
      nextState,
    );
  };

  const handleSendBriefToSelected = () => {
    const chosen = studio.kocs.filter((k) => selectedIds.has(k.id));
    const targets = chosen.length > 0 ? chosen : studio.kocs.filter((k) => k.stage === "sample_sent");
    if (targets.length === 0) {
      flashToast("Hãy tích chọn KOC (hoặc chuyển KOC sang trạng thái Giữ mẫu Free) để giao AI gửi Brief 1 trang.");
      return;
    }
    const briefTargetsWithUsp = targets
      .map((k) => {
        const s = skuByName.get(k.skuName.toLowerCase());
        const uspText = s?.usp ? `3 Điểm mạnh USP bắt buộc nêu: ${s.usp}` : "Nêu đúng công dụng thật trên bao bì chính hãng";
        return `- ${k.name} (${k.handle}) · SP: "${k.skuName}" · ${uspText}`;
      })
      .join("\n");
    dispatchPromptWithFlush(
      `Hãy soạn và chuẩn bị gửi Brief quay 1 trang cá nhân hóa theo từng sản phẩm cho ${targets.length} KOC:\n${briefTargetsWithUsp}\n\n- Gợi ý 3 Hook mở đầu & thỏa thuận bản quyền Ads:\n${studio.templates.briefHooks}\n- Rào chắn pháp lý bắt buộc (Khóa cứng + Lưu ý shop):\n${effectiveLegalGuardrail}`,
    );
  };

  const handleRemindOverdueAndSpark = () => {
    const overdueList = studio.kocs.filter((k) => k.stage === "overdue");
    const chosen = studio.kocs.filter((k) => selectedIds.has(k.id));
    const targets = overdueList.length > 0 ? overdueList : chosen;
    if (targets.length === 0) {
      flashToast("Hiện không có KOC nào quá hạn trả clip. Bạn có thể tích chọn KOC bất kỳ để nhắc lịch hoặc xin mã Spark Ads.");
      return;
    }
    const listText = targets.map((k) => `${k.name} (${k.handle} — ${k.skuName})`).join(", ");
    const extraGoal =
      ctx.platform === "tiktok"
        ? "đồng thời kiểm tra các KOC đã lên video để xin mã Spark Ads 30–60 ngày bàn giao cho bộ phận Quảng Cáo"
        : "đồng thời kiểm tra link Shopee Video / Sub_ID của các KOC đã lên bài bàn giao cho bộ phận Quảng Cáo Shopee";
    dispatchPromptWithFlush(
      `Hãy kiểm tra và gửi tin nhắn nhắc lịch trả clip lịch sự cho KOC đang giữ mẫu: ${listText}; ${extraGoal}, rồi chạy node .agents/skills/koc-studio-sync/scripts/koc-studio.mjs set-stage để cập nhật lại kết quả vào ${KOC_MEMORY_PATH}.`,
    );
  };

  const openExternalProfile = (handle: string) => {
    const clean = handle.replace(/^@/, "").trim();
    if (!clean) return;
    const url =
      ctx.platform === "shopee"
        ? `https://shopee.vn/search?keyword=${encodeURIComponent(clean)}`
        : `https://www.tiktok.com/@${encodeURIComponent(clean)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  return (
    <main
      data-bot-tool="koc-booking"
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
            className="flex items-center gap-1 overflow-x-auto rounded-full border border-hairline/40 bg-inset p-0.5"
            role="tablist"
            aria-label="Phân hệ Book KOC"
          >
            <button
              type="button"
              role="tab"
              aria-selected={view === "pipeline"}
              onClick={() => setView("pipeline")}
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium whitespace-nowrap transition-colors",
                view === "pipeline" ? "bg-success text-success-ink font-semibold" : "text-ink-secondary hover:text-ink",
              )}
            >
              <Users size={13} />
              Phễu KOC & Mẫu thử ({studio.kocs.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={view === "products"}
              onClick={() => setView("products")}
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium whitespace-nowrap transition-colors",
                view === "products" ? "bg-success text-success-ink font-semibold" : "text-ink-secondary hover:text-ink",
              )}
            >
              <Package size={13} />
              Sản phẩm Chiến dịch ({studio.skus.length} SKU)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={view === "brief"}
              onClick={() => setView("brief")}
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium whitespace-nowrap transition-colors",
                view === "brief" ? "bg-success text-success-ink font-semibold" : "text-ink-secondary hover:text-ink",
              )}
            >
              <SlidersHorizontal size={13} />
              Tiêu chí, Tin mời & Brief
            </button>
          </div>

          <button
            type="button"
            data-bot-tool-switch="chat"
            onClick={handleSwitchToChatSafe}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-hairline/50 bg-raised px-3 text-[12px] font-medium text-ink hover:bg-raised-hover"
          >
            <MessageSquare size={14} />
            Chế độ Chat AI
          </button>

          <button
            type="button"
            onClick={() => dispatch({ type: "toggleSettings", open: true })}
            title="Cài đặt bot"
            aria-label="Cài đặt bot"
            className="inline-flex size-8 items-center justify-center rounded-full border border-hairline/40 bg-raised text-ink-secondary hover:bg-raised-hover hover:text-ink"
          >
            <Settings size={14} />
          </button>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        <div className="mx-auto flex w-full max-w-[1380px] flex-col gap-4">
          {toast && (
            <div role="status" className="rounded-xl border border-success/30 bg-success/10 px-3.5 py-2 text-[12px] text-success">
              {toast}
            </div>
          )}

          {view === "pipeline" && (
            <div className="flex flex-col gap-3.5">
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <KpiCard
                  label="KOC chờ chủ shop duyệt"
                  value={`${pendingCount} kênh`}
                  hint={`Chuẩn ≥ ${numFmt.format(studio.criteria.minFollowers)} flw · trả clip ≥ ${studio.criteria.minClipReturnRatePct}%`}
                  tone="success"
                />
                <KpiCard
                  label="Đã gửi lời mời hợp tác"
                  value={`${invitedTotalCount} KOC`}
                  hint={
                    invitedWaitingCount > 0
                      ? `${invitedWaitingCount} kênh chờ phản hồi (nhắc Mẫu 2B)`
                      : `Đang mở ${studio.skus.length} SKU chiến dịch`
                  }
                  tone="ink"
                />
                <KpiCard
                  label="Mẫu Free đang cấp / tuần"
                  value={`${sampleActiveCount} / ${studio.criteria.weeklySampleCap} mẫu`}
                  hint={
                    isOverSampleCap
                      ? "Vượt trần mẫu Free tuần! Cần kiểm soát cấp mẫu"
                      : overdueCount > 0
                        ? `Cảnh báo: ${overdueCount} KOC quá hạn trả clip`
                        : isAtSampleCap
                          ? "Đã chạm trần mẫu Free tối đa trong tuần"
                          : "Đúng tiến độ trả clip mẫu thử"
                  }
                  tone={isOverSampleCap ? "danger" : overdueCount > 0 || isAtSampleCap ? "warning" : "ink"}
                />
                <KpiCard
                  label={ctx.platform === "shopee" ? "Shopee Video & Link Sub_ID" : "Clip lên giỏ & Spark Ads"}
                  value={`${liveCount} clip · ${sparkReadyCount} mã`}
                  hint={
                    ctx.platform === "shopee"
                      ? "Chuyển mã Sub_ID sang Bot Quảng Cáo Shopee"
                      : "Thu mã Spark Ads chuyển sang Bot Quảng Cáo"
                  }
                  tone="success"
                />
              </div>

              {(overCommissionKocs.length > 0 || isOverSampleCap) && (
                <div
                  role="alert"
                  className="flex flex-wrap items-center gap-2 rounded-xl border border-hairline/60 bg-raised/70 px-3.5 py-2 text-[12px] text-ink"
                >
                  <AlertTriangle size={14} className="shrink-0 text-warning" />
                  <div className="min-w-0 flex-1 text-ink-secondary">
                    {overCommissionKocs.length > 0 && (
                      <span>
                        <strong className="text-warning">Cảnh báo biên lợi nhuận:</strong>{" "}
                        <strong className="text-ink">{overCommissionKocs.length} KOC</strong>
                        {overCommissionKocs.length <= 3
                          ? ` (${overCommissionKocs.map((k) => k.name).join(", ")})`
                          : ` (${overCommissionKocs.slice(0, 2).map((k) => k.name).join(", ")} và ${overCommissionKocs.length - 2} kênh khác)`}{" "}
                        đang đặt % hoa hồng cao hơn <strong className="text-ink">Trần HH an toàn</strong> ở Tab 2.{" "}
                      </span>
                    )}
                    {isOverSampleCap && (
                      <span>
                        <strong className="text-warning">Cảnh báo ngân sách mẫu:</strong> Số mẫu Free đang giữ ({sampleActiveCount}) vượt trần{" "}
                        {studio.criteria.weeklySampleCap} mẫu/tuần ở Tab 3.
                      </span>
                    )}
                  </div>
                </div>
              )}

              <section className="rounded-2xl border border-hairline/50 bg-card p-4 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div>
                    <h2 className="text-[14px] font-semibold text-ink">
                      Bảng Phễu Duyệt KOC, Gửi Mẫu Free & Thu Hồi Video
                    </h2>
                    <p className="text-[12px] text-ink-secondary">
                      Chỉnh trực tiếp Sản phẩm, % Hoa hồng, Mẫu Free trên từng dòng KOC; bấm nút để giao {bot.name} mời (2A), nhắc 48h (2B), duyệt mẫu (2C) hoặc gửi Brief kèm USP.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void fetchFromServerMemory(true)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-full border border-hairline/50 bg-raised px-3 text-[12px] font-medium text-ink hover:bg-raised-hover"
                    >
                      <RefreshCw size={13} />
                      Đồng bộ từ Bot
                    </button>

                    <div className="inline-flex items-center gap-1 rounded-full border border-hairline/50 bg-inset p-0.5 pl-2.5">
                      <select
                        aria-label="Chọn sản phẩm mục tiêu để quét hoặc gán KOC"
                        value={effectiveTargetSku}
                        onChange={(e) => setTargetHuntSku(e.target.value)}
                        className="h-7 max-w-[210px] truncate bg-transparent pr-1 text-[12px] text-ink outline-none"
                      >
                        <option value="all" className="bg-card text-ink">
                          Mọi SKU ({studio.skus.length} SP)
                        </option>
                        {studio.skus.map((s) => (
                          <option key={s.id} value={s.name} className="bg-card text-ink">
                            {s.name} ({s.targetCommissionPct}%)
                          </option>
                        ))}
                      </select>
                      {effectiveTargetSku !== "all" && selectedIds.size > 0 && (
                        <button
                          type="button"
                          onClick={handleBulkAssignTargetSku}
                          className="inline-flex h-7 items-center gap-1 rounded-full bg-success/15 px-2.5 text-[11.5px] font-semibold text-success hover:bg-success/25"
                        >
                          Gán SP ({selectedIds.size})
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleHuntNewKocs}
                        className="inline-flex h-7 items-center gap-1.5 rounded-full bg-raised px-3 text-[12px] font-medium text-ink hover:bg-raised-hover"
                      >
                        <Search size={13} />
                        Giao AI quét KOC mới trên sàn
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => setAddingKoc((v) => !v)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-full border border-hairline/50 bg-raised px-3 text-[12px] font-medium text-ink hover:bg-raised-hover"
                    >
                      <Plus size={13} />
                      Thêm KOC
                    </button>
                    {hasDemoKocs && (
                      <button
                        type="button"
                        onClick={handleClearDemoKocs}
                        className="inline-flex h-8 items-center gap-1.5 rounded-full border border-hairline/50 bg-raised px-3 text-[12px] font-medium text-ink-secondary hover:bg-raised-hover hover:text-ink"
                      >
                        <Trash2 size={13} />
                        Xóa KOC mẫu
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-hairline/40 bg-inset/50 px-3 py-2">
                  <span className="text-[11.5px] text-ink-secondary">
                    Chuỗi hành động AI theo từng bước phễu {selectedIds.size > 0 ? `(Đang chọn ${selectedIds.size} KOC)` : "(Tích chọn KOC hoặc chạy theo nhóm trạng thái)"}:
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleBulkApproveAndInvite}
                      className="inline-flex h-8 items-center gap-1.5 rounded-full bg-accent px-3.5 text-[12px] font-semibold text-accent-ink hover:opacity-90"
                    >
                      <Send size={13} />
                      1. Duyệt & Mời (2A · {selectedIds.size})
                    </button>
                    <button
                      type="button"
                      onClick={handleFollowup48h}
                      className="inline-flex h-8 items-center gap-1.5 rounded-full border border-hairline/50 bg-raised px-3 text-[12px] font-medium text-ink hover:bg-raised-hover"
                    >
                      <Clock size={13} />
                      2. Nhắc 48h (2B · {selectedIds.size > 0 ? selectedIds.size : invitedWaitingCount})
                    </button>
                    <button
                      type="button"
                      onClick={handleApproveFreeSample}
                      className="inline-flex h-8 items-center gap-1.5 rounded-full border border-hairline/50 bg-raised px-3 text-[12px] font-medium text-ink hover:bg-raised-hover"
                    >
                      <Gift size={13} />
                      3. Duyệt cấp mẫu (2C)
                    </button>
                    <button
                      type="button"
                      onClick={handleSendBriefToSelected}
                      className="inline-flex h-8 items-center gap-1.5 rounded-full border border-hairline/50 bg-raised px-3 text-[12px] font-medium text-ink hover:bg-raised-hover"
                    >
                      <FileText size={13} />
                      4. Gửi Brief + USP
                    </button>
                    <button
                      type="button"
                      onClick={handleRemindOverdueAndSpark}
                      className="inline-flex h-8 items-center gap-1.5 rounded-full border border-warning/40 bg-warning/10 px-3 text-[12px] font-medium text-warning hover:opacity-90"
                    >
                      <Bell size={13} />
                      {ctx.platform === "tiktok" ? `5. Nhắc clip & Xin Spark (${overdueCount})` : `5. Nhắc KOC quá hạn (${overdueCount})`}
                    </button>
                  </div>
                </div>

                {addingKoc && (
                  <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-hairline/50 bg-inset/70 p-3 sm:grid-cols-2 lg:grid-cols-4">
                    <input
                      type="text"
                      placeholder="Tên kênh KOC (vd: Linh Skincare)"
                      value={newKoc.name}
                      onChange={(e) => setNewKoc({ ...newKoc, name: e.target.value })}
                      className={fieldCls}
                    />
                    <input
                      type="text"
                      placeholder="@handle (vd: @linh.skincare)"
                      value={newKoc.handle}
                      onChange={(e) => setNewKoc({ ...newKoc, handle: e.target.value })}
                      className={fieldCls}
                    />
                    <select
                      aria-label="Chọn sản phẩm chiến dịch"
                      value={newKoc.skuName || studio.skus[0]?.name || ""}
                      onChange={(e) => {
                        const matched = studio.skus.find((s) => s.name === e.target.value);
                        setNewKoc({
                          ...newKoc,
                          skuName: e.target.value,
                          commissionPct: matched?.targetCommissionPct ?? newKoc.commissionPct,
                          askSample: matched?.freeSampleEnabled ?? newKoc.askSample,
                        });
                      }}
                      className={fieldCls}
                    >
                      {studio.skus.length === 0 ? (
                        <option value="Sản phẩm chủ lực">Sản phẩm chủ lực</option>
                      ) : (
                        studio.skus.map((s) => (
                          <option key={s.id} value={s.name}>
                            {s.name} ({s.targetCommissionPct}%)
                          </option>
                        ))
                      )}
                    </select>
                    <input
                      type="number"
                      placeholder="Số Follow"
                      value={newKoc.followers}
                      onChange={(e) => setNewKoc({ ...newKoc, followers: parseNum(e.target.value) })}
                      className={fieldCls}
                    />
                    <input
                      type="number"
                      placeholder="GMV 30 ngày (VNĐ)"
                      value={newKoc.gmv30d}
                      onChange={(e) => setNewKoc({ ...newKoc, gmv30d: parseNum(e.target.value) })}
                      className={fieldCls}
                    />
                    <input
                      type="number"
                      placeholder="Tỷ lệ trả clip (%)"
                      value={newKoc.clipReturnRatePct}
                      onChange={(e) => setNewKoc({ ...newKoc, clipReturnRatePct: Math.min(100, parseNum(e.target.value)) })}
                      className={fieldCls}
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="number"
                        placeholder="% HH"
                        value={newKoc.commissionPct}
                        onChange={(e) => setNewKoc({ ...newKoc, commissionPct: Math.min(60, parseNum(e.target.value)) })}
                        className={fieldCls}
                      />
                      <label className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-hairline/50 bg-card px-2.5 text-[12px] text-ink">
                        <input
                          type="checkbox"
                          checked={newKoc.askSample}
                          onChange={(e) => setNewKoc({ ...newKoc, askSample: e.target.checked })}
                        />
                        <span className="truncate">Mẫu Free</span>
                      </label>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleAddManualKoc}
                        className="h-9 flex-1 rounded-lg bg-success px-3 text-[12px] font-semibold text-success-ink"
                      >
                        Lưu vào phễu
                      </button>
                      <button
                        type="button"
                        onClick={() => setAddingKoc(false)}
                        className="h-9 rounded-lg border border-hairline/50 bg-card px-3 text-[12px] text-ink-secondary"
                      >
                        Hủy
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                    {STAGES.map((st) => {
                      const count =
                        st.id === "all"
                          ? studio.kocs.length
                          : studio.kocs.filter((k) => k.stage === st.id).length;
                      const active = stageFilter === st.id;
                      return (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => {
                            setStageFilter(st.id);
                            setSelectedIds(new Set());
                          }}
                          className={cn(
                            "rounded-full px-3 py-1 text-[12px] font-medium whitespace-nowrap transition-colors",
                            active
                              ? "bg-success text-success-ink font-semibold"
                              : "border border-hairline/40 bg-inset text-ink-secondary hover:text-ink",
                          )}
                        >
                          {st.label} ({count})
                        </button>
                      );
                    })}
                  </div>

                  <div className="relative flex w-full items-center sm:w-64">
                    <Search size={13} className="pointer-events-none absolute left-3 text-ink-tertiary" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Tìm tên KOC, @handle, sản phẩm..."
                      className={cn(fieldCls, "h-8 pl-8 text-[12px]")}
                    />
                  </div>
                </div>

                <div className="overflow-x-auto rounded-xl border border-hairline/50 bg-inset/30">
                  <table className="w-full border-collapse text-left text-[12px]">
                    <thead>
                      <tr className="border-b border-hairline/50 bg-panel/60 text-ink-secondary">
                        <th className="w-9 px-3 py-2.5">
                          <input
                            type="checkbox"
                            aria-label="Chọn tất cả KOC"
                            checked={filteredKocs.length > 0 && filteredKocs.every((k) => selectedIds.has(k.id))}
                            onChange={(e) => toggleSelectAll(e.target.checked)}
                          />
                        </th>
                        <th className="px-3 py-2.5 font-semibold">Kênh KOC</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Follow</th>
                        <th className="px-3 py-2.5 text-right font-semibold">GMV 30 ngày</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Trả clip</th>
                        <th className="px-3 py-2.5 font-semibold">Sản phẩm chiến dịch</th>
                        <th className="px-3 py-2.5 text-right font-semibold">HH (%)</th>
                        <th className="px-3 py-2.5 font-semibold">Mẫu Free</th>
                        <th className="px-3 py-2.5 font-semibold">Trạng thái</th>
                        <th className="px-3 py-2.5 font-semibold">{ctx.sparkColLabel}</th>
                        <th className="w-9 px-2 py-2.5" />
                      </tr>
                    </thead>
                    <tbody>
                      {filteredKocs.length === 0 ? (
                        <tr>
                          <td colSpan={11} className="px-4 py-8 text-center text-ink-secondary">
                            Chưa có KOC nào trong mục này. Chọn sản phẩm và bấm <strong>Quét KOC sàn</strong> để Bot lọc KOC thật từ gian hàng về bảng chờ duyệt.
                          </td>
                        </tr>
                      ) : (
                        filteredKocs.map((koc) => {
                          const matchedSku = skuByName.get(koc.skuName.toLowerCase());
                          const maxSafePct = matchedSku?.maxSafeCommissionPct;
                          const isOverCap = maxSafePct !== undefined && koc.commissionPct > maxSafePct;
                          const hasCurrentSkuInList = studio.skus.some((s) => s.name === koc.skuName);

                          return (
                            <tr key={koc.id} className="border-b border-hairline/40 last:border-b-0 hover:bg-ink/[0.03]">
                              <td className="px-3 py-2.5">
                                <input
                                  type="checkbox"
                                  aria-label={`Chọn ${koc.name}`}
                                  checked={selectedIds.has(koc.id)}
                                  onChange={(e) => toggleSelectRow(koc.id, e.target.checked)}
                                />
                              </td>
                              <td className="px-3 py-2.5">
                                <div className="flex items-center gap-1.5 font-semibold text-ink">
                                  <span>{koc.name}</span>
                                  {koc.demo && (
                                    <span className="rounded bg-raised px-1.5 py-0.5 text-[10px] font-normal text-ink-tertiary">
                                      Mẫu
                                    </span>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => openExternalProfile(koc.handle)}
                                  className="inline-flex items-center gap-1 font-mono text-[11px] text-ink-secondary hover:text-accent-text hover:underline"
                                >
                                  <span>{koc.handle}</span>
                                  <ExternalLink size={10} />
                                </button>
                              </td>
                              <td className="px-3 py-2.5 text-right font-mono tabular-nums text-ink">
                                {numFmt.format(koc.followers)}
                              </td>
                              <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums text-ink">
                                {formatVnd(koc.gmv30d)}
                              </td>
                              <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums text-success">
                                {koc.clipReturnRatePct}%
                              </td>
                              <td className="px-3 py-2.5">
                                <select
                                  aria-label={`Sản phẩm chiến dịch của ${koc.name}`}
                                  value={koc.skuName}
                                  onChange={(e) => handleChangeKocSku(koc, e.target.value)}
                                  title={koc.skuName}
                                  className="h-7 w-48 max-w-[210px] truncate rounded-md border border-hairline/50 bg-inset px-2 text-[11.5px] text-ink outline-none focus:border-accent"
                                >
                                  {!hasCurrentSkuInList && koc.skuName && (
                                    <option value={koc.skuName} className="bg-card text-ink">
                                      {koc.skuName}
                                    </option>
                                  )}
                                  {studio.skus.length === 0 && !koc.skuName && (
                                    <option value="Sản phẩm chủ lực" className="bg-card text-ink">
                                      Sản phẩm chủ lực
                                    </option>
                                  )}
                                  {studio.skus.map((s) => (
                                    <option key={s.id} value={s.name} className="bg-card text-ink">
                                      {s.name}
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td className="px-3 py-2.5 text-right">
                                <div className="inline-flex flex-col items-end">
                                  <div className="relative inline-flex items-center">
                                    <input
                                      type="number"
                                      min={0}
                                      max={60}
                                      aria-label={`Phần trăm hoa hồng của ${koc.name}`}
                                      value={koc.commissionPct}
                                      onChange={(e) =>
                                        handlePatchKoc(koc.id, {
                                          commissionPct: Math.min(60, parseNum(e.target.value)),
                                        })
                                      }
                                      className={cn(
                                        "h-7 w-16 rounded-md border bg-inset pr-5 pl-1.5 text-right font-mono text-[11.5px] font-semibold tabular-nums outline-none",
                                        isOverCap
                                          ? "border-danger/60 text-danger focus:border-danger"
                                          : "border-hairline/50 text-success focus:border-accent",
                                      )}
                                    />
                                    <span className="pointer-events-none absolute right-1.5 text-[10.5px] text-ink-tertiary">
                                      %
                                    </span>
                                  </div>
                                  {isOverCap && (
                                    <span className="mt-0.5 text-[10px] font-semibold text-danger">
                                      Trần {maxSafePct}%!
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="px-3 py-2.5">
                                <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11.5px] text-ink">
                                  <input
                                    type="checkbox"
                                    aria-label={`Cấp mẫu Free cho ${koc.name}`}
                                    checked={koc.askSample}
                                    onChange={(e) => handlePatchKoc(koc.id, { askSample: e.target.checked })}
                                  />
                                  <span className={koc.askSample ? "text-ink" : "text-ink-tertiary"}>
                                    {koc.askSample ? "Có mẫu" : "Không"}
                                  </span>
                                </label>
                              </td>
                              <td className="px-3 py-2.5">
                                <select
                                  aria-label={`Trạng thái của ${koc.name}`}
                                  value={koc.stage}
                                  onChange={(e) =>
                                    handlePatchKoc(koc.id, {
                                      stage: e.target.value as KocStage,
                                      statusNote: "Cập nhật trực tiếp trên bảng",
                                    })
                                  }
                                  className={cn(
                                    "h-7 rounded-full border px-2.5 text-[11px] outline-none",
                                    STAGE_BADGE[koc.stage],
                                  )}
                                >
                                  {STAGE_OPTIONS.map((opt) => (
                                    <option key={opt.id} value={opt.id} className="bg-card text-ink">
                                      {opt.label}
                                    </option>
                                  ))}
                                </select>
                                <div className="mt-0.5 text-[10.5px] text-ink-tertiary">{koc.statusNote}</div>
                              </td>
                              <td className="px-3 py-2.5">
                                <div className="flex items-center gap-1.5">
                                  <input
                                    type="text"
                                    aria-label={`${ctx.sparkColLabel} của ${koc.name}`}
                                    value={koc.sparkOrSubId}
                                    placeholder={ctx.platform === "shopee" ? "Sub_ID / Link..." : "#SparkCode..."}
                                    onChange={(e) => handlePatchKoc(koc.id, { sparkOrSubId: e.target.value })}
                                    className="h-7 w-32 rounded-md border border-hairline/50 bg-inset px-2 font-mono text-[11px] text-ink outline-none focus:border-accent"
                                  />
                                  {ctx.adsBotMention &&
                                    koc.sparkOrSubId.trim() !== "" &&
                                    koc.sparkOrSubId.trim() !== "—" &&
                                    !koc.sparkOrSubId.trim().startsWith("Chờ") && (
                                      <button
                                        type="button"
                                        onClick={() => handleHandoffToAds(koc)}
                                        title={`Bàn giao sang ${ctx.adsBotMention}`}
                                        className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md bg-success/15 px-2 text-[11px] font-semibold text-success hover:bg-success/25"
                                      >
                                        <Send size={11} />
                                        Gửi Ads
                                      </button>
                                    )}
                                </div>
                              </td>
                              <td className="px-2 py-2.5">
                                <button
                                  type="button"
                                  onClick={() => handleRemoveKoc(koc.id)}
                                  title="Xóa KOC này"
                                  className="rounded p-1 text-ink-tertiary hover:bg-raised hover:text-danger"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}

          {view === "products" && (
            <section className="rounded-2xl border border-hairline/50 bg-card p-4 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-[14.5px] font-semibold text-ink">
                      Danh Sách Sản Phẩm Chiến Dịch Của Gian Hàng ({ctx.brandLabel})
                    </h2>
                    {hasDemoSkus && (
                      <span className="rounded-full bg-warning/15 px-2.5 py-0.5 text-[11px] font-semibold text-warning">
                        Đang chứa SKU minh họa
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[12px] text-ink-secondary">
                    Quản lý đúng các sản phẩm thật đang mở cho KOC của riêng gian hàng này: mức {ctx.openColLabel}, {ctx.targetColLabel}, Trần HH an toàn và 3 điểm mạnh (USP) tự động ghép vào nút <strong>Gửi Brief + USP</strong>.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {hasDemoSkus && (
                    <button
                      type="button"
                      onClick={handleClearDemoSkus}
                      className="inline-flex h-8 items-center gap-1.5 rounded-full border border-hairline/50 bg-raised px-3 text-[12px] font-medium text-ink-secondary hover:bg-raised-hover hover:text-ink"
                    >
                      <Trash2 size={13} />
                      Xóa SKU minh họa
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setAddingSku((v) => !v)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-full border border-hairline/50 bg-raised px-3 text-[12px] font-medium text-ink hover:bg-raised-hover"
                  >
                    <Plus size={13} />
                    Thêm SKU thủ công
                  </button>
                  <button
                    type="button"
                    onClick={handleSyncProductsFromShop}
                    className="inline-flex h-8 items-center gap-1.5 rounded-full bg-accent px-3.5 text-[12px] font-semibold text-accent-ink hover:opacity-90"
                  >
                    <RefreshCw size={13} />
                    Giao Bot đồng bộ sản phẩm từ Gian hàng
                  </button>
                </div>
              </div>

              {addingSku && (
                <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-hairline/50 bg-inset/70 p-3.5 sm:grid-cols-2 lg:grid-cols-4">
                  <label className="block sm:col-span-2">
                    <span className="mb-1 block text-[12px] text-ink-secondary">Tên sản phẩm thật trên gian hàng</span>
                    <input
                      type="text"
                      placeholder="Nhập tên sản phẩm mở chiến dịch KOC..."
                      value={newSku.name}
                      onChange={(e) => setNewSku({ ...newSku, name: e.target.value })}
                      className={fieldCls}
                    />
                  </label>
                  <MoneyField
                    label="Giá bán trên sàn"
                    value={newSku.listPrice}
                    onChange={(listPrice) => setNewSku({ ...newSku, listPrice })}
                  />
                  <PercentField
                    label="Trần HH tối đa an toàn"
                    value={newSku.maxSafeCommissionPct}
                    onChange={(maxSafeCommissionPct) => setNewSku({ ...newSku, maxSafeCommissionPct })}
                    max={60}
                  />
                  <PercentField
                    label={ctx.openColLabel}
                    value={newSku.openCommissionPct}
                    onChange={(openCommissionPct) => setNewSku({ ...newSku, openCommissionPct })}
                    max={50}
                  />
                  <PercentField
                    label={ctx.targetColLabel}
                    value={newSku.targetCommissionPct}
                    onChange={(targetCommissionPct) => setNewSku({ ...newSku, targetCommissionPct })}
                    max={50}
                  />
                  <label className="block sm:col-span-2">
                    <span className="mb-1 block text-[12px] text-ink-secondary">3 Điểm mạnh (USP) đưa vào Brief quay</span>
                    <input
                      type="text"
                      placeholder="Ví dụ: Kiềm dầu 8h, nâng tông mịn, dễ test trực tiếp trên video..."
                      value={newSku.usp}
                      onChange={(e) => setNewSku({ ...newSku, usp: e.target.value })}
                      className={fieldCls}
                    />
                  </label>
                  <div className="flex items-center justify-between gap-2 sm:col-span-2 lg:col-span-4">
                    <label className="inline-flex items-center gap-2 text-[12px] text-ink">
                      <input
                        type="checkbox"
                        checked={newSku.freeSampleEnabled}
                        onChange={(e) => setNewSku({ ...newSku, freeSampleEnabled: e.target.checked })}
                      />
                      <span>Cho phép KOC đạt chuẩn xin Mẫu thử Free sản phẩm này</span>
                    </label>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleAddSku}
                        className="h-8 rounded-lg bg-success px-3.5 text-[12px] font-semibold text-success-ink"
                      >
                        Lưu sản phẩm
                      </button>
                      <button
                        type="button"
                        onClick={() => setAddingSku(false)}
                        className="h-8 rounded-lg border border-hairline/50 bg-card px-3 text-[12px] text-ink-secondary"
                      >
                        Hủy
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <div className="overflow-x-auto rounded-xl border border-hairline/50 bg-inset/30">
                <table className="w-full border-collapse text-left text-[12px]">
                  <thead>
                    <tr className="border-b border-hairline/50 bg-panel/60 text-ink-secondary">
                      <th className="px-3 py-2.5 font-semibold">Sản phẩm của Shop</th>
                      <th className="w-32 px-3 py-2.5 text-right font-semibold">Giá bán sàn</th>
                      <th className="w-28 px-3 py-2.5 text-right font-semibold">{ctx.openColLabel}</th>
                      <th className="w-32 px-3 py-2.5 text-right font-semibold">{ctx.targetColLabel}</th>
                      <th className="w-28 px-3 py-2.5 text-right font-semibold">Trần HH an toàn</th>
                      <th className="w-32 px-3 py-2.5 font-semibold">Tặng Mẫu Free</th>
                      <th className="px-3 py-2.5 font-semibold">3 Điểm mạnh (USP) đưa vào Brief KOC</th>
                      <th className="w-9 px-2 py-2.5" />
                    </tr>
                  </thead>
                  <tbody>
                    {studio.skus.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="px-4 py-8 text-center text-ink-secondary">
                          Chưa có sản phẩm chiến dịch nào. Hãy bấm <strong>Giao Bot đồng bộ sản phẩm từ Gian hàng</strong> (sau khi đã đăng nhập sàn) hoặc bấm <strong>+ Thêm SKU thủ công</strong>.
                        </td>
                      </tr>
                    ) : (
                      studio.skus.map((sku) => (
                        <tr key={sku.id} className="border-b border-hairline/40 last:border-b-0 hover:bg-ink/[0.03]">
                          <td className="px-3 py-2.5">
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                aria-label="Tên sản phẩm"
                                value={sku.name}
                                onChange={(e) => handlePatchSku(sku.id, { name: e.target.value })}
                                className="h-8 w-full min-w-[210px] rounded-md border border-hairline/40 bg-inset px-2.5 font-semibold text-ink outline-none focus:border-accent"
                              />
                              {sku.demo && (
                                <span className="shrink-0 rounded bg-warning/15 px-1.5 py-0.5 text-[10px] font-semibold text-warning">
                                  Minh họa
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <input
                              type="text"
                              inputMode="numeric"
                              aria-label="Giá bán sàn"
                              value={sku.listPrice ? numFmt.format(sku.listPrice) : ""}
                              onChange={(e) => handlePatchSku(sku.id, { listPrice: parseMoney(e.target.value) })}
                              className="h-8 w-28 rounded-md border border-hairline/40 bg-inset px-2 text-right font-mono tabular-nums text-ink outline-none focus:border-accent"
                            />
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <input
                              type="number"
                              min={0}
                              max={50}
                              aria-label={ctx.openColLabel}
                              value={sku.openCommissionPct}
                              onChange={(e) => handlePatchSku(sku.id, { openCommissionPct: parseNum(e.target.value) })}
                              className="h-8 w-20 rounded-md border border-hairline/40 bg-inset px-2 text-right font-mono tabular-nums text-ink outline-none focus:border-accent"
                            />
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <input
                              type="number"
                              min={0}
                              max={50}
                              aria-label={ctx.targetColLabel}
                              value={sku.targetCommissionPct}
                              onChange={(e) => handlePatchSku(sku.id, { targetCommissionPct: parseNum(e.target.value) })}
                              className="h-8 w-20 rounded-md border border-hairline/40 bg-inset px-2 text-right font-mono font-semibold tabular-nums text-success outline-none focus:border-accent"
                            />
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <input
                              type="number"
                              min={0}
                              max={60}
                              aria-label="Trần hoa hồng an toàn"
                              value={sku.maxSafeCommissionPct}
                              onChange={(e) => handlePatchSku(sku.id, { maxSafeCommissionPct: parseNum(e.target.value) })}
                              className="h-8 w-20 rounded-md border border-hairline/40 bg-inset px-2 text-right font-mono tabular-nums text-warning outline-none focus:border-accent"
                            />
                          </td>
                          <td className="px-3 py-2.5">
                            <label className="inline-flex cursor-pointer items-center gap-1.5 text-ink">
                              <input
                                type="checkbox"
                                checked={sku.freeSampleEnabled}
                                onChange={(e) => handlePatchSku(sku.id, { freeSampleEnabled: e.target.checked })}
                              />
                              <span>{sku.freeSampleEnabled ? "Có cấp mẫu" : "Chỉ mở link"}</span>
                            </label>
                          </td>
                          <td className="px-3 py-2.5">
                            <input
                              type="text"
                              aria-label="Điểm mạnh USP"
                              value={sku.usp}
                              onChange={(e) => handlePatchSku(sku.id, { usp: e.target.value })}
                              className="h-8 w-full min-w-[240px] rounded-md border border-hairline/40 bg-inset px-2.5 text-ink-secondary outline-none focus:border-accent focus:text-ink"
                            />
                          </td>
                          <td className="px-2 py-2.5">
                            <button
                              type="button"
                              onClick={() => handleRemoveSku(sku.id)}
                              title="Xóa sản phẩm này"
                              className="rounded p-1 text-ink-tertiary hover:bg-raised hover:text-danger"
                            >
                              <Trash2 size={13} />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <div className="flex items-start gap-2 rounded-xl border border-hairline/40 bg-inset/40 px-3.5 py-2.5 text-[11.5px] text-ink-secondary">
                <Info size={14} className="mt-0.5 shrink-0 text-success" />
                <span>
                  Cần tính toán chi tiết biểu phí ngành hàng của sàn, thuế và giá hòa vốn cho SKU mới? Bạn tra cứu ở bot chuyên trách{" "}
                  <strong className="text-ink">Pricing Pro</strong> rồi điền mức <strong className="text-ink">Trần HH an toàn (%)</strong> vào bảng trên để Tab 1 tự cảnh báo nếu gán hoa hồng vượt biên lợi nhuận.
                </span>
              </div>
            </section>
          )}

          {view === "brief" && (
            <div className="flex flex-col gap-4">
              <section className="rounded-2xl border border-hairline/50 bg-card p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline/40 pb-3.5">
                  <div>
                    <h2 className="text-[14.5px] font-semibold text-ink">
                      1. Bộ Tiêu Chí Lọc KOC Tự Động Buổi Sáng
                    </h2>
                    <p className="text-[12px] text-ink-secondary">
                      {bot.name} đọc trực tiếp 4 ngưỡng này từ <code className="rounded bg-inset px-1">{KOC_MEMORY_PATH}</code> mỗi lượt quét KOC định kỳ.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleResetDefaults}
                      className="inline-flex h-8 items-center gap-1.5 rounded-full border border-hairline/50 bg-raised px-3 text-[12px] font-medium text-ink-secondary hover:bg-raised-hover hover:text-ink"
                    >
                      <RotateCcw size={13} />
                      Khôi phục mẫu chuẩn
                    </button>
                    <button
                      type="button"
                      onClick={handleHuntNewKocs}
                      className="inline-flex h-8 items-center gap-1.5 rounded-full bg-accent px-3.5 text-[12px] font-semibold text-accent-ink hover:opacity-90"
                    >
                      <Send size={13} />
                      Giao AI đi quét KOC ngay
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
                  <MoneyField
                    label="Follower tối thiểu"
                    value={studio.criteria.minFollowers}
                    onChange={(minFollowers) => patchCriteria({ minFollowers })}
                    suffix="flw"
                  />
                  <MoneyField
                    label="GMV 30 ngày tối thiểu"
                    value={studio.criteria.minGmv30d}
                    onChange={(minGmv30d) => patchCriteria({ minGmv30d })}
                  />
                  <PercentField
                    label="Tỷ lệ trả clip khi nhận mẫu"
                    value={studio.criteria.minClipReturnRatePct}
                    onChange={(minClipReturnRatePct) => patchCriteria({ minClipReturnRatePct })}
                    max={100}
                    step={5}
                  />
                  <PercentField
                    label="Trần mẫu Free tối đa / tuần"
                    value={studio.criteria.weeklySampleCap}
                    onChange={(weeklySampleCap) => patchCriteria({ weeklySampleCap: Math.round(weeklySampleCap) })}
                    max={200}
                    step={1}
                    suffix="mẫu"
                  />
                </div>

                <label className="block min-w-0">
                  <span className="mb-1 block text-[12px] text-ink-secondary">Tệp nội dung & phong cách KOC ưu tiên</span>
                  <input
                    type="text"
                    value={studio.criteria.targetNiche}
                    onChange={(e) => patchCriteria({ targetNiche: e.target.value })}
                    className={fieldCls}
                  />
                </label>
              </section>

              <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-3">
                <section className="rounded-2xl border border-hairline/50 bg-card p-4 space-y-2">
                  <div className="text-[13px] font-semibold text-ink">2A. Tin mời hợp tác lần đầu (&lt; 100 chữ)</div>
                  <p className="text-[11.5px] text-ink-secondary">Dùng cho nút <strong>1. Duyệt & Mời (2A)</strong> trên Tab 1.</p>
                  <textarea
                    rows={4}
                    value={studio.templates.firstInvite}
                    onChange={(e) => patchTemplates({ firstInvite: e.target.value })}
                    className="w-full rounded-xl border border-hairline/50 bg-inset p-3 text-[12.5px] text-ink outline-none transition-colors focus:border-accent"
                  />
                </section>

                <section className="rounded-2xl border border-hairline/50 bg-card p-4 space-y-2">
                  <div className="text-[13px] font-semibold text-ink">2B. Tin Follow-up sau 48h</div>
                  <p className="text-[11.5px] text-ink-secondary">Dùng cho nút <strong>2. Nhắc 48h (2B)</strong> khi KOC đã mời chưa phản hồi.</p>
                  <textarea
                    rows={4}
                    value={studio.templates.followup48h}
                    onChange={(e) => patchTemplates({ followup48h: e.target.value })}
                    className="w-full rounded-xl border border-hairline/50 bg-inset p-3 text-[12.5px] text-ink outline-none transition-colors focus:border-accent"
                  />
                </section>

                <section className="rounded-2xl border border-hairline/50 bg-card p-4 space-y-2">
                  <div className="text-[13px] font-semibold text-ink">2C. Tin chốt gửi mẫu & hẹn ngày trả clip</div>
                  <p className="text-[11.5px] text-ink-secondary">Dùng cho nút <strong>3. Duyệt cấp mẫu (2C)</strong> khi duyệt đơn mẫu Free.</p>
                  <textarea
                    rows={4}
                    value={studio.templates.sampleConfirm}
                    onChange={(e) => patchTemplates({ sampleConfirm: e.target.value })}
                    className="w-full rounded-xl border border-hairline/50 bg-inset p-3 text-[12.5px] text-ink outline-none transition-colors focus:border-accent"
                  />
                </section>
              </div>

              <section className="rounded-2xl border border-hairline/50 bg-card p-5 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-[14px] font-semibold text-ink">
                      3. Khung Brief Quay 1 Trang & Rào Chắn Pháp Lý Ngành Hàng
                    </h2>
                    <p className="text-[12px] text-ink-secondary">
                      Tự động ghép cùng <strong>3 Điểm mạnh USP của từng sản phẩm ở Tab 2</strong> khi bấm <strong>4. Gửi Brief + USP</strong>.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      dispatchPromptWithFlush(
                        `Hãy chạy node .agents/skills/koc-studio-sync/scripts/koc-studio.mjs criteria để đọc danh sách sản phẩm chiến dịch (kèm USP từng SKU) trong ${KOC_MEMORY_PATH} và khung rào chắn pháp lý ("${effectiveLegalGuardrail}"), sau đó soạn giúp tôi 1 bản Brief quay 1 trang hoàn chỉnh (gồm 3 USP, 3 Hook 3 giây đầu, các điều cấm kỵ trên sàn và thỏa thuận bản quyền Ads) ở chế độ bản nháp.`,
                      )
                    }
                    className="inline-flex h-8 items-center gap-1.5 rounded-full bg-accent px-3.5 text-[12px] font-semibold text-accent-ink hover:opacity-90"
                  >
                    <Sparkles size={13} />
                    Giao AI soạn Brief mẫu 1 trang
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
                  <label className="block min-w-0">
                    <span className="mb-1 block text-[12px] font-medium text-ink-secondary">
                      3 Gợi ý Hook 3 giây mở đầu & Thỏa thuận bản quyền Ads
                    </span>
                    <textarea
                      rows={5}
                      value={studio.templates.briefHooks}
                      onChange={(e) => patchTemplates({ briefHooks: e.target.value })}
                      className="w-full rounded-xl border border-hairline/50 bg-inset p-3 text-[12.5px] text-ink outline-none transition-colors focus:border-accent"
                    />
                  </label>

                  <div className="flex min-w-0 flex-col gap-2.5">
                    <div className="rounded-xl border border-warning/40 bg-warning/10 p-3">
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-warning">
                          <ShieldCheck size={14} />
                          Luật bắt buộc ngành hàng & sàn
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full border border-warning/40 bg-card px-2 py-0.5 text-[10.5px] font-semibold text-warning">
                          <Lock size={10} />
                          Khóa cứng
                        </span>
                      </div>
                      <p className="text-[12px] leading-relaxed text-ink">{ctx.lockedLegalFirewall}</p>
                    </div>

                    <label className="block min-w-0">
                      <span className="mb-1 block text-[12px] font-medium text-ink-secondary">
                        Lưu ý / Từ cấm bổ sung riêng của Shop (Tùy chọn)
                      </span>
                      <input
                        type="text"
                        placeholder="Ví dụ: Không so sánh trực tiếp tên hãng đối thủ, ưu tiên quay ánh sáng tự nhiên..."
                        value={studio.templates.customLegalNote ?? ""}
                        onChange={(e) => patchTemplates({ customLegalNote: e.target.value })}
                        className={fieldCls}
                      />
                    </label>
                  </div>
                </div>
              </section>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
