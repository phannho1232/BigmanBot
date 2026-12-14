import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  BookmarkCheck,
  CheckCircle2,
  ClipboardCopy,
  ListChecks,
  MessageSquare,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Settings,
  Sparkles,
  Trash2,
  TrendingUp,
} from "lucide-react";
import { BotAvatar } from "@/components/Avatar";
import { cn } from "@/lib/cn";
import { formatVnd } from "@/lib/pricing-engine";
import {
  REPORT_MEMORY_PATH,
  computeReportFinancialSummary,
  createDefaultReportStudioState,
  createEmptyNoDataReportState,
  detectReportBotContext,
  evaluateReportAnomalies,
  formatZalo60sReport,
  mentionForDept,
  parseReportMemoryDoc,
  readLocalReportStudioState,
  serializeReportMemoryDoc,
  writeLocalReportStudioState,
  type ReportAccountHealth,
  type ReportActionItem,
  type ReportFinancialMetrics,
  type ReportHistorySnapshot,
  type ReportOverallTone,
  type ReportRoomSyncNotes,
  type ReportSkuMover,
  type ReportStudioState,
  type ReportTargetDept,
} from "@/lib/report-engine";
import { api, useStore, type Bot } from "@/state/store";

type ReportTab = "executive" | "health_skus" | "actions_history";

const numFmt = new Intl.NumberFormat("vi-VN");
const parseNullableMoney = (raw: string): number | null => {
  const digits = raw.replace(/[^0-9]/g, "");
  if (!digits) return null;
  return Number(digits) || 0;
};
const parseNullableNum = (raw: string): number | null => {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const v = Number(trimmed);
  return Number.isFinite(v) ? Math.max(0, v) : null;
};
const parseNum = (raw: string) => {
  const value = Number(raw);
  return Number.isFinite(value) ? Math.max(0, value) : 0;
};

const fieldCls =
  "h-9 w-full min-w-0 rounded-lg border border-hairline/50 bg-inset px-3 text-[13px] text-ink outline-none transition-colors focus:border-accent";

const DEPT_OPTIONS: ReadonlyArray<{ id: ReportTargetDept; label: string }> = [
  { id: "ads", label: "Quảng Cáo" },
  { id: "koc", label: "Book KOC" },
  { id: "warehouse", label: "Kho Vận" },
  { id: "cskh", label: "CSKH" },
];

const TONE_BADGE: Record<ReportOverallTone, string> = {
  good: "border-success/40 bg-success/15 text-success font-semibold",
  watch: "border-warning/50 bg-warning/15 text-warning font-semibold",
  alert: "border-danger/60 bg-danger/15 text-danger font-semibold",
  no_data: "border-hairline/60 bg-raised text-ink-secondary font-medium",
};

function NullableMoneyField({
  label,
  value,
  onChange,
  suffix = "đ",
}: {
  label: string;
  value: number | null;
  onChange: (next: number | null) => void;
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
          value={value === null ? "" : numFmt.format(value)}
          placeholder="CHƯA CÓ DỮ LIỆU"
          onChange={(e) => onChange(parseNullableMoney(e.target.value))}
          className={cn(fieldCls, "pr-10 text-right font-mono font-medium tabular-nums placeholder:font-sans placeholder:text-[11px]")}
        />
        <span className="pointer-events-none absolute right-2.5 text-[11.5px] text-ink-tertiary">{suffix}</span>
      </div>
    </label>
  );
}

function NullableNumberField({
  label,
  value,
  onChange,
  suffix,
  step = 0.1,
}: {
  label: string;
  value: number | null;
  onChange: (next: number | null) => void;
  suffix: string;
  step?: number;
}) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block truncate text-[12px] text-ink-secondary">{label}</span>
      <div className="relative flex items-center">
        <input
          type="number"
          min={0}
          step={step}
          value={value === null ? "" : value}
          placeholder="Chưa có"
          onChange={(e) => onChange(parseNullableNum(e.target.value))}
          className={cn(fieldCls, "pr-11 text-right font-mono font-medium tabular-nums placeholder:font-sans placeholder:text-[11px]")}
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
          "mt-1.5 truncate font-mono text-[20px] font-bold tabular-nums",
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

export function ReportProWorkspace({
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
  const ctx = useMemo(() => detectReportBotContext(botMeta), [botMeta]);

  const [view, setView] = useState<ReportTab>("executive");
  const [studio, setStudio] = useState<ReportStudioState>(() =>
    readLocalReportStudioState(bot.id, botMeta),
  );
  const [addingSku, setAddingSku] = useState(false);
  const [addingAction, setAddingAction] = useState(false);
  const [newSku, setNewSku] = useState({
    skuName: "",
    ordersToday: 10,
    ordersAvg7d: 10,
    doiDays: "10",
    note: "",
  });
  const [newAction, setNewAction] = useState({
    priority: "P1" as "P0" | "P1" | "P2",
    targetDept: "ads" as ReportTargetDept,
    task: "",
  });
  const [toast, setToast] = useState("");
  const saveTimerRef = useRef<number | null>(null);
  const pendingSaveRef = useRef<{
    botId: string;
    botName: string;
    botMeta: { name?: string; title?: string; soul?: string };
    state: ReportStudioState;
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
      stateToSave: ReportStudioState,
    ) =>
      api(`/api/bots/${encodeURIComponent(targetBotId)}/memory/file`, {
        method: "PUT",
        body: JSON.stringify({
          path: REPORT_MEMORY_PATH,
          text: serializeReportMemoryDoc(targetBotName, stateToSave, targetMeta),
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
    (nextState: ReportStudioState, immediate = false) => {
      writeLocalReportStudioState(bot.id, nextState);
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
    (prompt: string, nextStateOverride?: ReportStudioState) => {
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
          `/api/bots/${encodeURIComponent(bot.id)}/memory/file?path=${encodeURIComponent(REPORT_MEMORY_PATH)}`,
          { background: true },
        );
        if (doc?.text) {
          const parsed = parseReportMemoryDoc(doc.text, botMeta);
          if (parsed) {
            setStudio(parsed);
            writeLocalReportStudioState(bot.id, parsed);
            if (notify) flashToast("Đã đồng bộ dữ liệu báo cáo chỉ số mới nhất từ máy chủ.");
            return;
          }
        }
        const initial = readLocalReportStudioState(bot.id, botMeta);
        await putServerMemory(bot.id, bot.name, botMeta, initial);
      } catch {
        if (notify) flashToast("Đang dùng dữ liệu báo cáo lưu cục bộ trên trình duyệt.");
      }
    },
    [bot.id, bot.name, botMeta, flashToast, putServerMemory],
  );

  useEffect(() => {
    setStudio(readLocalReportStudioState(bot.id, botMeta));
    void fetchFromServerMemory(false);
    return () => {
      void flushPendingSave();
    };
  }, [bot.id, botMeta, fetchFromServerMemory, flushPendingSave]);

  const updateStudio = (updater: (prev: ReportStudioState) => ReportStudioState) => {
    setStudio((prev) => {
      const next = updater(prev);
      void syncToServerMemory(next, false);
      return next;
    });
  };

  const patchMetrics = (patch: Partial<ReportFinancialMetrics>) => {
    updateStudio((prev) => ({
      ...prev,
      metrics: { ...prev.metrics, ...patch, demo: undefined },
    }));
  };

  const patchRoomNotes = (patch: Partial<ReportRoomSyncNotes>) => {
    updateStudio((prev) => ({
      ...prev,
      roomNotes: { ...prev.roomNotes, ...patch },
    }));
  };

  const patchHealth = (patch: Partial<ReportAccountHealth>) => {
    updateStudio((prev) => ({
      ...prev,
      health: { ...prev.health, ...patch },
    }));
  };

  const patchSourcePct = (id: string, pct: number) => {
    updateStudio((prev) => ({
      ...prev,
      sources: prev.sources.map((s) => (s.id === id ? { ...s, pct: Math.min(100, Math.max(0, pct)) } : s)),
    }));
  };

  const fin = useMemo(() => computeReportFinancialSummary(studio.metrics), [studio.metrics]);
  const anom = useMemo(() => evaluateReportAnomalies(studio, ctx), [ctx, studio]);
  const zaloBulletinText = useMemo(() => formatZalo60sReport(studio, ctx), [ctx, studio]);
  const totalSourcePct = useMemo(
    () => studio.sources.reduce((sum, s) => sum + s.pct, 0),
    [studio.sources],
  );
  const hasDemoData = useMemo(
    () =>
      Boolean(studio.metrics.demo) ||
      studio.skuMovers.some((s) => s.demo) ||
      studio.actions.some((a) => a.demo),
    [studio.actions, studio.metrics.demo, studio.skuMovers],
  );

  const handleClearDemoToNoData = () => {
    const empty = createEmptyNoDataReportState(botMeta);
    empty.history = studio.history;
    updateStudio(() => empty);
    flashToast("Đã xóa dữ liệu mẫu về trạng thái CHƯA CÓ DỮ LIỆU. Sẵn sàng quét số thật từ sàn hoặc CSV.");
  };

  const handleResetDefaults = () => {
    const fresh = createDefaultReportStudioState(botMeta);
    fresh.history = studio.history;
    updateStudio(() => fresh);
    flashToast("Đã khôi phục bộ dữ liệu mẫu minh họa.");
  };

  const handleCopyZaloReport = async () => {
    try {
      await navigator.clipboard.writeText(zaloBulletinText);
      flashToast("Đã sao chép Bản tin 60 giây vào khay nhớ tạm (0 tốn token AI).");
    } catch {
      flashToast("Không thể truy cập clipboard trình duyệt.");
    }
  };

  const handleSendZalo60sNow = () => {
    dispatchPromptWithFlush(
      `Hãy dùng coordinate_bots gửi ngay Bản tin điều hành 60 giây dưới đây sang đồng đội ${ctx.zaloBotMention} để chuyển tiếp về Zalo chủ shop:\n\n${zaloBulletinText}`,
    );
  };

  const handleAiPullFullReport = () => {
    const portal =
      ctx.platform === "shopee"
        ? "Kênh Người Bán Shopee (Phân Tích Bán Hàng / Hiệu Quả Hoạt Động / Shopee Ads)"
        : "TikTok Shop Seller Center (La Bàn Dữ Liệu / Account Health / Quảng Cáo)";
    dispatchPromptWithFlush(
      `Hãy tổng hợp báo cáo vận hành thật cho ngày ${studio.metrics.reportDate}:\n1) Mở trình duyệt ${portal} đang đăng nhập của gian hàng để đọc số liệu thật (GMV gộp, hoàn/hủy, số đơn, CR%, chi phí Ads, sức khỏe shop & Top SKU biến động — mục nào tài khoản chưa có quyền xem tuyệt đối giữ null / CHƯA CÓ DỮ LIỆU, không tự bịa số).\n2) Dùng coordinate_bots (consult: true) hỏi nhanh ${ctx.kocBotMention} (lấy tóm tắt phễu KOC), ${ctx.warehouseBotMention} (lấy đơn chờ bàn giao & mã tồn thấp < 15) và ${ctx.cskhBotMention} (lấy tỷ lệ phản hồi Chat, số ca P0 & đánh giá 1–3 sao).\n3) Ghi toàn bộ số liệu và 3 đề xuất hành động lên Bảng Báo Cáo qua script node .agents/skills/report-studio-sync/scripts/report-studio.mjs set-metrics / set-health / set-room-notes / upsert-sku / upsert-action / save-history.`,
    );
  };

  const handleAddSkuMover = () => {
    const clean = newSku.skuName.trim();
    if (!clean) {
      flashToast("Vui lòng nhập tên SKU cần theo dõi biến động.");
      return;
    }
    const created: ReportSkuMover = {
      id: `sku-${Date.now().toString(36)}`,
      skuName: clean,
      ordersToday: newSku.ordersToday,
      ordersAvg7d: newSku.ordersAvg7d,
      doiDays: parseNullableNum(newSku.doiDays),
      note: newSku.note.trim() || "Theo dõi tốc độ bán 7 ngày",
    };
    updateStudio((prev) => ({ ...prev, skuMovers: [created, ...prev.skuMovers] }));
    setAddingSku(false);
    setNewSku({ skuName: "", ordersToday: 10, ordersAvg7d: 10, doiDays: "10", note: "" });
    flashToast(`Đã thêm "${created.skuName}" vào bảng biến động SKU.`);
  };

  const handlePatchSkuMover = (id: string, patch: Partial<ReportSkuMover>) => {
    updateStudio((prev) => ({
      ...prev,
      skuMovers: prev.skuMovers.map((s) => (s.id === id ? { ...s, ...patch, demo: undefined } : s)),
    }));
  };

  const handleRemoveSkuMover = (id: string) => {
    updateStudio((prev) => ({
      ...prev,
      skuMovers: prev.skuMovers.filter((s) => s.id !== id),
    }));
  };

  const handleAddActionItem = () => {
    const clean = newAction.task.trim();
    if (!clean) {
      flashToast("Vui lòng nhập nội dung đầu việc cần giao.");
      return;
    }
    const created: ReportActionItem = {
      id: `act-${Date.now().toString(36)}`,
      priority: newAction.priority,
      targetDept: newAction.targetDept,
      task: clean,
    };
    updateStudio((prev) => ({ ...prev, actions: [created, ...prev.actions] }));
    setAddingAction(false);
    setNewAction({ priority: "P1", targetDept: "ads", task: "" });
    flashToast("Đã thêm lệnh hành động vào danh sách điều phối.");
  };

  const handlePatchAction = (id: string, patch: Partial<ReportActionItem>) => {
    updateStudio((prev) => ({
      ...prev,
      actions: prev.actions.map((a) => (a.id === id ? { ...a, ...patch, demo: undefined } : a)),
    }));
  };

  const handleRemoveAction = (id: string) => {
    updateStudio((prev) => ({
      ...prev,
      actions: prev.actions.filter((a) => a.id !== id),
    }));
  };

  const handleDispatchActionToTeammate = (act: ReportActionItem) => {
    const targetMention = mentionForDept(ctx, act.targetDept);
    const nextState: ReportStudioState = {
      ...studio,
      actions: studio.actions.map((a) =>
        a.id === act.id ? { ...a, dispatched: true, demo: undefined } : a,
      ),
    };
    dispatchPromptWithFlush(
      `Hãy dùng coordinate_bots giao ngay đầu việc ưu tiên [${act.priority}] từ Báo cáo điều hành ngày ${studio.metrics.reportDate} sang đồng đội ${targetMention}:\n- Nhiệm vụ: ${act.task}\n- Yêu cầu: Thực thi ở chế độ an toàn (--draft nếu thay đổi ngân sách/giá/tồn kho) và phản hồi kết quả lại cho phòng.`,
      nextState,
    );
  };

  const handleDispatchAnomalyFlag = (dept: ReportTargetDept, message: string) => {
    const targetMention = mentionForDept(ctx, dept);
    dispatchPromptWithFlush(
      `Từ cảnh báo bất thường trên Bảng Báo Cáo ngày ${studio.metrics.reportDate}, hãy dùng coordinate_bots chuyển ngay yêu cầu kiểm tra & xử lý sang đồng đội ${targetMention}:\n- Cảnh báo phát hiện: ${message}\n- Đề xuất phương án xử lý ở chế độ Bản nháp (--draft).`,
    );
  };

  const handleAiSuggest3Actions = () => {
    dispatchPromptWithFlush(
      `Dựa trên dữ liệu hiện tại trong ${REPORT_MEMORY_PATH} (chạy node .agents/skills/report-studio-sync/scripts/report-studio.mjs summary), hãy phân tích các điểm nghẽn tài chính / CIR / tồn kho / đánh giá và cập nhật Top 3 lệnh hành động thiết thực nhất hôm nay cho 4 bộ phận cùng phòng qua lệnh report-studio.mjs upsert-action.`,
    );
  };

  const handleSaveSnapshotToHistory = () => {
    const effPct = ctx.platform === "shopee" ? fin.tacosPct : fin.cirPct;
    const snap: ReportHistorySnapshot = {
      date: studio.metrics.reportDate,
      tone: anom.overallTone,
      netGmv: fin.netGmv,
      ordersCount: studio.metrics.ordersCount,
      adsSpend: studio.metrics.adsSpend,
      cirOrTacosPct: effPct,
      estimatedNetProfit: fin.estimatedNetProfit,
      headline: anom.topBottleneck,
    };
    updateStudio((prev) => ({
      ...prev,
      history: [snap, ...prev.history.filter((h) => h.date !== snap.date)].slice(0, 30),
    }));
    flashToast(`Đã lưu chốt số liệu ngày ${snap.date} vào lịch sử đối chiếu.`);
  };

  const handleRemoveHistoryDate = (date: string) => {
    updateStudio((prev) => ({
      ...prev,
      history: prev.history.filter((h) => h.date !== date),
    }));
  };

  return (
    <main
      data-bot-tool="daily-report"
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
            aria-label="Phân hệ Báo Cáo"
          >
            <button
              type="button"
              role="tab"
              aria-selected={view === "executive"}
              onClick={() => setView("executive")}
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium whitespace-nowrap transition-colors",
                view === "executive" ? "bg-success text-success-ink font-semibold" : "text-ink-secondary hover:text-ink",
              )}
            >
              <BarChart3 size={13} />
              Điều Hành 60s & Lãi Ròng
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={view === "health_skus"}
              onClick={() => setView("health_skus")}
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium whitespace-nowrap transition-colors",
                view === "health_skus" ? "bg-success text-success-ink font-semibold" : "text-ink-secondary hover:text-ink",
              )}
            >
              <Activity size={13} />
              Top SKU & Sức Khỏe ({anom.flags.length} cờ)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={view === "actions_history"}
              onClick={() => setView("actions_history")}
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium whitespace-nowrap transition-colors",
                view === "actions_history" ? "bg-success text-success-ink font-semibold" : "text-ink-secondary hover:text-ink",
              )}
            >
              <ListChecks size={13} />
              Giao Việc 4 Bộ Phận ({studio.actions.length})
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

          {view === "executive" && (
            <div className="flex flex-col gap-3.5">
              <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-hairline/50 bg-card p-3.5">
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2.5">
                  <input
                    type="date"
                    aria-label="Ngày báo cáo"
                    value={studio.metrics.reportDate}
                    onChange={(e) => patchMetrics({ reportDate: e.target.value })}
                    className="h-8 rounded-lg border border-hairline/50 bg-inset px-2.5 font-mono text-[12px] text-ink outline-none focus:border-accent"
                  />
                  <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11.5px]", TONE_BADGE[anom.overallTone])}>
                    {anom.overallTone === "good" ? <CheckCircle2 size={13} /> : <AlertTriangle size={13} />}
                    {anom.overallLabel}
                  </span>
                  {hasDemoData && (
                    <span className="rounded-full bg-warning/15 px-2.5 py-0.5 text-[11px] font-semibold text-warning">
                      Đang hiển thị số mẫu minh họa
                    </span>
                  )}
                  <span className="min-w-0 truncate text-[12px] text-ink-secondary" title={anom.topBottleneck}>
                    Điểm nhấn: <strong className="font-medium text-ink">{anom.topBottleneck}</strong>
                  </span>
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
                  <button
                    type="button"
                    onClick={handleAiPullFullReport}
                    className="inline-flex h-8 items-center gap-1.5 rounded-full bg-accent px-3.5 text-[12px] font-semibold text-accent-ink hover:opacity-90"
                  >
                    <Search size={13} />
                    Giao AI tổng hợp số liệu hôm nay
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyZaloReport()}
                    className="inline-flex h-8 items-center gap-1.5 rounded-full border border-hairline/50 bg-raised px-3 text-[12px] font-medium text-ink hover:bg-raised-hover"
                  >
                    <ClipboardCopy size={13} />
                    Sao chép bản tin
                  </button>
                  <button
                    type="button"
                    onClick={handleSendZalo60sNow}
                    className="inline-flex h-8 items-center gap-1.5 rounded-full border border-success/40 bg-success/15 px-3 text-[12px] font-semibold text-success hover:bg-success/25"
                  >
                    <Send size={13} />
                    Bắn sang Zalo
                  </button>
                  {hasDemoData ? (
                    <button
                      type="button"
                      onClick={handleClearDemoToNoData}
                      className="inline-flex h-8 items-center gap-1.5 rounded-full border border-hairline/50 bg-raised px-3 text-[12px] font-medium text-ink-secondary hover:bg-raised-hover hover:text-ink"
                    >
                      <Trash2 size={13} />
                      Xóa số mẫu
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleResetDefaults}
                      className="inline-flex h-8 items-center gap-1.5 rounded-full border border-hairline/50 bg-raised px-3 text-[12px] font-medium text-ink-secondary hover:bg-raised-hover hover:text-ink"
                    >
                      <RotateCcw size={13} />
                      Mẫu minh họa
                    </button>
                  )}
                </div>
              </section>

              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <KpiCard
                  label="Doanh thu thực (Net GMV)"
                  value={fin.netGmv !== null ? formatVnd(fin.netGmv) : "CHƯA CÓ DỮ LIỆU"}
                  hint={
                    fin.vs7dPct !== null
                      ? `${fin.vs7dPct >= 0 ? "+" : ""}${fin.vs7dPct}% so với TB 7 ngày (${formatVnd(studio.metrics.avg7dNetGmv ?? 0)})`
                      : "Đã trừ đơn hủy/hoàn"
                  }
                  tone={
                    fin.netGmv === null
                      ? "ink"
                      : fin.vs7dPct !== null && fin.vs7dPct <= -20
                        ? "danger"
                        : "success"
                  }
                />
                <KpiCard
                  label="Số đơn · AOV & Chuyển đổi"
                  value={
                    studio.metrics.ordersCount !== null
                      ? `${numFmt.format(studio.metrics.ordersCount)} đơn`
                      : "CHƯA CÓ DỮ LIỆU"
                  }
                  hint={`AOV: ${fin.aov !== null ? formatVnd(fin.aov) : "—"} · CR: ${studio.metrics.conversionRatePct !== null ? `${studio.metrics.conversionRatePct}%` : "—"}`}
                  tone="ink"
                />
                <KpiCard
                  label={ctx.adsEfficiencyLabel}
                  value={
                    studio.metrics.adsSpend !== null
                      ? formatVnd(studio.metrics.adsSpend)
                      : "CHƯA CÓ DỮ LIỆU"
                  }
                  hint={
                    ctx.platform === "shopee"
                      ? `TACOS: ${fin.tacosPct !== null ? `${fin.tacosPct}%` : "—"} (Trần <= ${studio.metrics.cirCeilingPct}%)`
                      : `CIR: ${fin.cirPct !== null ? `${fin.cirPct}%` : "—"} · MER: ${fin.mer !== null ? `${fin.mer}x` : "—"} (Trần <= ${studio.metrics.cirCeilingPct}%)`
                  }
                  tone={
                    ((ctx.platform === "shopee" ? fin.tacosPct : fin.cirPct) ?? 0) >
                    studio.metrics.cirCeilingPct
                      ? "warning"
                      : "ink"
                  }
                />
                <KpiCard
                  label="Lãi ròng ước tính ngày"
                  value={
                    fin.estimatedNetProfit !== null
                      ? formatVnd(fin.estimatedNetProfit)
                      : "CHƯA CÓ DỮ LIỆU"
                  }
                  hint={
                    fin.netMarginPct !== null
                      ? `Biên lãi ròng: ${fin.netMarginPct}% (sau COGS, phí sàn & Ads)`
                      : "Tự tính khi có GMV & Chi phí Ads"
                  }
                  tone={
                    fin.estimatedNetProfit === null
                      ? "ink"
                      : fin.estimatedNetProfit < 0
                        ? "danger"
                        : "success"
                  }
                />
              </div>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <section className="rounded-2xl border border-hairline/50 bg-card p-4 space-y-3.5 lg:col-span-7">
                  <div>
                    <h2 className="text-[14px] font-semibold text-ink">
                      1. Sổ Hạch Toán Doanh Thu, Chi Phí & Đối Chiếu 7 Ngày
                    </h2>
                    <p className="text-[12px] text-ink-secondary">
                      Nhập từ CSV / Seller Center hoặc để AI tự điền lúc chốt ca tối (ô để trống sẽ hiện chuẩn <strong>CHƯA CÓ DỮ LIỆU</strong>, không bịa số 0).
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    <NullableMoneyField
                      label="Doanh thu gộp (Gross GMV)"
                      value={studio.metrics.grossGmv}
                      onChange={(grossGmv) => patchMetrics({ grossGmv })}
                    />
                    <NullableMoneyField
                      label="Giá trị đơn Hoàn / Hủy"
                      value={studio.metrics.cancelReturnGmv}
                      onChange={(cancelReturnGmv) => patchMetrics({ cancelReturnGmv })}
                    />
                    <NullableMoneyField
                      label="Net GMV trung bình 7 ngày"
                      value={studio.metrics.avg7dNetGmv}
                      onChange={(avg7dNetGmv) => patchMetrics({ avg7dNetGmv })}
                    />
                    <NullableMoneyField
                      label="Tổng số đơn hàng"
                      value={studio.metrics.ordersCount}
                      onChange={(ordersCount) => patchMetrics({ ordersCount })}
                      suffix="đơn"
                    />
                    <NullableNumberField
                      label="Tỷ lệ chuyển đổi CR hôm nay"
                      value={studio.metrics.conversionRatePct}
                      onChange={(conversionRatePct) => patchMetrics({ conversionRatePct })}
                      suffix="%"
                    />
                    <NullableNumberField
                      label="Tỷ lệ CR trung bình 7 ngày"
                      value={studio.metrics.avg7dCrPct}
                      onChange={(avg7dCrPct) => patchMetrics({ avg7dCrPct })}
                      suffix="%"
                    />
                    <NullableMoneyField
                      label="Chi phí Quảng cáo (Ads ngày)"
                      value={studio.metrics.adsSpend}
                      onChange={(adsSpend) => patchMetrics({ adsSpend })}
                    />
                    <label className="block min-w-0">
                      <span className="mb-1 block truncate text-[12px] text-ink-secondary">Tỷ lệ Giá vốn hàng bán (COGS %)</span>
                      <input
                        type="number"
                        min={0}
                        max={95}
                        value={studio.metrics.cogsPct}
                        onChange={(e) => patchMetrics({ cogsPct: Math.min(95, parseNum(e.target.value)) })}
                        className={cn(fieldCls, "text-right font-mono tabular-nums")}
                      />
                    </label>
                    <label className="block min-w-0">
                      <span className="mb-1 block truncate text-[12px] text-ink-secondary">Phí sàn + Hoa hồng KOC TB (%)</span>
                      <input
                        type="number"
                        min={0}
                        max={80}
                        value={studio.metrics.platformAndAffiliateFeePct}
                        onChange={(e) =>
                          patchMetrics({ platformAndAffiliateFeePct: Math.min(80, parseNum(e.target.value)) })
                        }
                        className={cn(fieldCls, "text-right font-mono tabular-nums")}
                      />
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-hairline/40 bg-inset/50 px-3.5 py-2.5 text-[12px]">
                    <span className="text-ink-secondary">
                      Tỷ lệ hoàn/hủy ngày:{" "}
                      <strong className={cn("font-mono", (fin.cancelReturnRatePct ?? 0) > 8 ? "text-danger" : "text-ink")}>
                        {fin.cancelReturnRatePct !== null ? `${fin.cancelReturnRatePct}%` : "—"}
                      </strong>
                    </span>
                    <label className="inline-flex items-center gap-2 text-ink-secondary">
                      <span>Trần {ctx.platform === "shopee" ? "TACOS" : "CIR"} an toàn (%):</span>
                      <input
                        type="number"
                        min={1}
                        max={60}
                        value={studio.metrics.cirCeilingPct}
                        onChange={(e) => patchMetrics({ cirCeilingPct: Math.max(1, parseNum(e.target.value)) })}
                        className="h-7 w-16 rounded-md border border-hairline/50 bg-card px-2 text-right font-mono font-semibold text-warning outline-none focus:border-accent"
                      />
                    </label>
                  </div>
                </section>

                <section className="rounded-2xl border border-hairline/50 bg-card p-4 space-y-3.5 lg:col-span-5">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-[14px] font-semibold text-ink">2. Cơ Cấu Nguồn Đơn & Liên Bộ Phận</h2>
                    <span
                      className={cn(
                        "font-mono text-[11.5px] font-semibold",
                        totalSourcePct === 100 || totalSourcePct === 0 ? "text-success" : "text-warning",
                      )}
                    >
                      Tổng: {totalSourcePct}%
                    </span>
                  </div>

                  <div className="space-y-2">
                    {studio.sources.map((src) => (
                      <div key={src.id} className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-[12px]">
                          <span className="truncate text-ink-secondary">{src.label}</span>
                          <div className="inline-flex items-center gap-1">
                            <input
                              type="number"
                              min={0}
                              max={100}
                              aria-label={`Tỷ trọng ${src.label}`}
                              value={src.pct}
                              onChange={(e) => patchSourcePct(src.id, parseNum(e.target.value))}
                              className="h-6 w-14 rounded border border-hairline/50 bg-inset px-1.5 text-right font-mono text-[11.5px] text-ink outline-none focus:border-accent"
                            />
                            <span className="text-[11px] text-ink-tertiary">%</span>
                          </div>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-inset">
                          <div
                            className="h-full rounded-full bg-success transition-all"
                            style={{ width: `${Math.min(100, src.pct)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="space-y-2 border-t border-hairline/40 pt-3">
                    <div className="text-[12px] font-semibold text-ink">Tóm tắt từ các Bot cùng phòng</div>
                    <label className="block">
                      <span className="text-[11px] text-ink-tertiary">Phễu KOC ({ctx.kocBotMention})</span>
                      <input
                        type="text"
                        value={studio.roomNotes.kocSummary}
                        onChange={(e) => patchRoomNotes({ kocSummary: e.target.value })}
                        className={cn(fieldCls, "mt-0.5 h-8 text-[12px]")}
                      />
                    </label>
                    <label className="block">
                      <span className="text-[11px] text-ink-tertiary">Kho Vận & FEFO ({ctx.warehouseBotMention})</span>
                      <input
                        type="text"
                        value={studio.roomNotes.warehouseSummary}
                        onChange={(e) => patchRoomNotes({ warehouseSummary: e.target.value })}
                        className={cn(fieldCls, "mt-0.5 h-8 text-[12px]")}
                      />
                    </label>
                    <label className="block">
                      <span className="text-[11px] text-ink-tertiary">CSKH & Đánh giá ({ctx.cskhBotMention})</span>
                      <input
                        type="text"
                        value={studio.roomNotes.cskhSummary}
                        onChange={(e) => patchRoomNotes({ cskhSummary: e.target.value })}
                        className={cn(fieldCls, "mt-0.5 h-8 text-[12px]")}
                      />
                    </label>
                  </div>
                </section>
              </div>

              <section className="rounded-2xl border border-hairline/50 bg-card p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-[14px] font-semibold text-ink">
                      3. Khung Xem Trước Bản Tin Zalo Điều Hành 60 Giây
                    </h2>
                    <p className="text-[12px] text-ink-secondary">
                      Cập nhật tức thì theo mọi con số trên bảng — sao chép miễn phí (0 token) hoặc bắn thẳng qua {ctx.zaloBotMention}.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopyZaloReport()}
                      className="inline-flex h-8 items-center gap-1.5 rounded-full border border-hairline/50 bg-raised px-3 text-[12px] font-medium text-ink hover:bg-raised-hover"
                    >
                      <ClipboardCopy size={13} />
                      Sao chép nhanh (0 token)
                    </button>
                    <button
                      type="button"
                      onClick={handleSendZalo60sNow}
                      className="inline-flex h-8 items-center gap-1.5 rounded-full bg-success px-3.5 text-[12px] font-semibold text-success-ink hover:opacity-90"
                    >
                      <Send size={13} />
                      Bắn về Zalo chủ shop
                    </button>
                  </div>
                </div>
                <pre
                  aria-label="Nội dung bản tin Zalo 60 giây"
                  className="overflow-x-auto whitespace-pre-wrap rounded-xl border border-hairline/50 bg-inset p-3.5 font-mono text-[12px] leading-relaxed text-ink"
                >
                  {zaloBulletinText}
                </pre>
              </section>
            </div>
          )}

          {view === "health_skus" && (
            <div className="flex flex-col gap-4">
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <section className="rounded-2xl border border-hairline/50 bg-card p-4 space-y-3 lg:col-span-5">
                  <div>
                    <h2 className="text-[14px] font-semibold text-ink">
                      Sức Khỏe Gian Hàng ({ctx.platform === "shopee" ? "Sao Quả Tạ Shopee" : "Account Health TikTok"})
                    </h2>
                    <p className="text-[12px] text-ink-secondary">
                      Chỉnh số thực tế hoặc để AI quét; vượt ngưỡng chuẩn sàn sẽ tự bật cờ cảnh báo bên phải.
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <NullableNumberField
                      label="Điểm đánh giá Shop (Mục tiêu >= 4.8)"
                      value={studio.health.shopRating}
                      onChange={(shopRating) => patchHealth({ shopRating })}
                      suffix="⭐"
                    />
                    <label className="block min-w-0">
                      <span className="mb-1 block truncate text-[12px] text-ink-secondary">{ctx.penaltyLabel} (Mục tiêu 0)</span>
                      <input
                        type="number"
                        min={0}
                        value={studio.health.penaltyPoints}
                        onChange={(e) => patchHealth({ penaltyPoints: parseNum(e.target.value) })}
                        className={cn(
                          fieldCls,
                          "text-right font-mono tabular-nums",
                          studio.health.penaltyPoints > 0 && "border-danger/60 text-danger",
                        )}
                      />
                    </label>
                    <label className="block min-w-0">
                      <span className="mb-1 block truncate text-[12px] text-ink-secondary">{ctx.lateRateLabel} (&lt; 2%)</span>
                      <input
                        type="number"
                        min={0}
                        step={0.1}
                        value={studio.health.lateDispatchPct}
                        onChange={(e) => patchHealth({ lateDispatchPct: parseNum(e.target.value) })}
                        className={cn(
                          fieldCls,
                          "text-right font-mono tabular-nums",
                          studio.health.lateDispatchPct >= 2 && "border-danger/60 text-danger",
                        )}
                      />
                    </label>
                    <label className="block min-w-0">
                      <span className="mb-1 block truncate text-[12px] text-ink-secondary">
                        {ctx.cancelRateLabel} (&lt; {ctx.cancelCeilingPct}%)
                      </span>
                      <input
                        type="number"
                        min={0}
                        step={0.1}
                        value={studio.health.cancelOrNfrPct}
                        onChange={(e) => patchHealth({ cancelOrNfrPct: parseNum(e.target.value) })}
                        className={cn(
                          fieldCls,
                          "text-right font-mono tabular-nums",
                          studio.health.cancelOrNfrPct >= ctx.cancelCeilingPct && "border-warning/60 text-warning",
                        )}
                      />
                    </label>
                    <label className="block min-w-0">
                      <span className="mb-1 block truncate text-[12px] text-ink-secondary">
                        Phản hồi Chat (&gt;= {ctx.chatTargetPct}%)
                      </span>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={studio.health.chatResponsePct}
                        onChange={(e) => patchHealth({ chatResponsePct: Math.min(100, parseNum(e.target.value)) })}
                        className={cn(fieldCls, "text-right font-mono tabular-nums")}
                      />
                    </label>
                    <label className="block min-w-0">
                      <span className="mb-1 block truncate text-[12px] text-ink-secondary">Số đánh giá 1–2⭐ mới hôm nay</span>
                      <input
                        type="number"
                        min={0}
                        value={studio.health.newBadReviewsToday}
                        onChange={(e) => patchHealth({ newBadReviewsToday: parseNum(e.target.value) })}
                        className={cn(
                          fieldCls,
                          "text-right font-mono tabular-nums",
                          studio.health.newBadReviewsToday >= 2 && "border-danger/60 text-danger",
                        )}
                      />
                    </label>
                  </div>
                </section>

                <section className="rounded-2xl border border-hairline/50 bg-card p-4 space-y-3 lg:col-span-7">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h2 className="text-[14px] font-semibold text-ink">
                        Radar Quét Bất Thường Tự Động ({anom.flags.length} cờ phát hiện)
                      </h2>
                      <p className="text-[12px] text-ink-secondary">
                        Tự động bắt các tín hiệu tụt GMV/CR &gt; 20%, lố trần CIR/TACOS, nguy cơ đứt tồn DOI &lt; 7 ngày hoặc phát sinh điểm phạt.
                      </p>
                    </div>
                  </div>

                  {anom.flags.length === 0 ? (
                    <div className="flex items-center gap-2.5 rounded-xl border border-success/30 bg-success/10 p-4 text-[12.5px] text-success">
                      <CheckCircle2 size={16} className="shrink-0" />
                      <span>
                        {anom.overallTone === "no_data"
                          ? "Chưa có dữ liệu nạp vào để quét bất thường."
                          : "Tuyệt vời! Toàn bộ chỉ số tài chính, quảng cáo, tồn kho và SLA gian hàng đều đang nằm trong ngưỡng an toàn."}
                      </span>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {anom.flags.map((flag, idx) => (
                        <div
                          key={`${flag.dept}-${idx}`}
                          className={cn(
                            "flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-[12px]",
                            flag.level === "red"
                              ? "border-danger/50 bg-danger/10 text-danger"
                              : "border-warning/40 bg-warning/10 text-warning",
                          )}
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-2">
                            <AlertTriangle size={14} className="shrink-0" />
                            <span>{flag.message}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDispatchAnomalyFlag(flag.dept, flag.message)}
                            className="inline-flex h-7 shrink-0 items-center gap-1 rounded-full bg-card px-2.5 text-[11px] font-semibold text-ink hover:bg-raised"
                          >
                            <Send size={10} />
                            Giao {DEPT_OPTIONS.find((d) => d.id === flag.dept)?.label}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>

              <section className="rounded-2xl border border-hairline/50 bg-card p-4 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-[14px] font-semibold text-ink">
                      Bảng Đối Chiếu Top SKU Tăng Nóng & Top SKU Tụt Đơn (So Với TB 7 Ngày)
                    </h2>
                    <p className="text-[12px] text-ink-secondary">
                      Bắt sớm mã đang bùng đơn có DOI &lt; 7 ngày để báo Kho Vận nhập hàng, hoặc mã tụt đơn sâu để báo Quảng Cáo / KOC kéo lại.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setAddingSku((v) => !v)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-full border border-hairline/50 bg-raised px-3 text-[12px] font-medium text-ink hover:bg-raised-hover"
                  >
                    <Plus size={13} />
                    Thêm SKU theo dõi
                  </button>
                </div>

                {addingSku && (
                  <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-hairline/50 bg-inset/70 p-3 sm:grid-cols-2 lg:grid-cols-5">
                    <input
                      type="text"
                      placeholder="Tên sản phẩm SKU"
                      value={newSku.skuName}
                      onChange={(e) => setNewSku({ ...newSku, skuName: e.target.value })}
                      className={cn(fieldCls, "sm:col-span-2")}
                    />
                    <input
                      type="number"
                      min={0}
                      placeholder="Đơn hôm nay"
                      value={newSku.ordersToday}
                      onChange={(e) => setNewSku({ ...newSku, ordersToday: parseNum(e.target.value) })}
                      className={fieldCls}
                    />
                    <input
                      type="number"
                      min={0}
                      placeholder="Đơn TB 7 ngày"
                      value={newSku.ordersAvg7d}
                      onChange={(e) => setNewSku({ ...newSku, ordersAvg7d: parseNum(e.target.value) })}
                      className={fieldCls}
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleAddSkuMover}
                        className="h-9 flex-1 rounded-lg bg-success px-3 text-[12px] font-semibold text-success-ink"
                      >
                        Lưu SKU
                      </button>
                      <button
                        type="button"
                        onClick={() => setAddingSku(false)}
                        className="h-9 rounded-lg border border-hairline/50 bg-card px-2.5 text-[12px] text-ink-secondary"
                      >
                        Hủy
                      </button>
                    </div>
                  </div>
                )}

                <div className="overflow-x-auto rounded-xl border border-hairline/50 bg-inset/30">
                  <table className="w-full border-collapse text-left text-[12px]">
                    <thead>
                      <tr className="border-b border-hairline/50 bg-panel/60 text-ink-secondary">
                        <th className="px-3 py-2.5 font-semibold">Sản phẩm (SKU)</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Đơn hôm nay</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Đơn TB 7 ngày</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Biến động</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Đủ bán (DOI)</th>
                        <th className="px-3 py-2.5 font-semibold">Nhận xét / Nguyên nhân</th>
                        <th className="px-3 py-2.5 font-semibold">Điều phối</th>
                        <th className="w-9 px-2 py-2.5" />
                      </tr>
                    </thead>
                    <tbody>
                      {studio.skuMovers.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="px-4 py-8 text-center text-ink-secondary">
                            Chưa có dữ liệu biến động SKU. Bấm <strong>Giao AI tổng hợp số liệu hôm nay</strong> hoặc <strong>+ Thêm SKU theo dõi</strong>.
                          </td>
                        </tr>
                      ) : (
                        studio.skuMovers.map((sku) => {
                          const deltaPct =
                            sku.ordersAvg7d > 0
                              ? Math.round(((sku.ordersToday - sku.ordersAvg7d) / sku.ordersAvg7d) * 100)
                              : 0;
                          const lowDoi = sku.doiDays !== null && sku.doiDays < 7;
                          return (
                            <tr key={sku.id} className="border-b border-hairline/40 last:border-b-0 hover:bg-ink/[0.03]">
                              <td className="px-3 py-2.5 font-semibold text-ink">
                                <div className="flex items-center gap-1.5">
                                  <TrendingUp size={13} className={deltaPct >= 0 ? "text-success" : "text-danger"} />
                                  <span>{sku.skuName}</span>
                                  {sku.demo && (
                                    <span className="rounded bg-raised px-1.5 py-0.5 text-[10px] font-normal text-ink-tertiary">
                                      Mẫu
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="px-3 py-2.5 text-right">
                                <input
                                  type="number"
                                  min={0}
                                  aria-label={`Đơn hôm nay ${sku.skuName}`}
                                  value={sku.ordersToday}
                                  onChange={(e) => handlePatchSkuMover(sku.id, { ordersToday: parseNum(e.target.value) })}
                                  className="h-7 w-16 rounded-md border border-hairline/50 bg-inset px-2 text-right font-mono font-semibold tabular-nums text-ink outline-none focus:border-accent"
                                />
                              </td>
                              <td className="px-3 py-2.5 text-right">
                                <input
                                  type="number"
                                  min={0}
                                  aria-label={`Đơn TB 7 ngày ${sku.skuName}`}
                                  value={sku.ordersAvg7d}
                                  onChange={(e) => handlePatchSkuMover(sku.id, { ordersAvg7d: parseNum(e.target.value) })}
                                  className="h-7 w-16 rounded-md border border-hairline/50 bg-inset px-2 text-right font-mono tabular-nums text-ink-secondary outline-none focus:border-accent"
                                />
                              </td>
                              <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums">
                                <span className={deltaPct >= 0 ? "text-success" : deltaPct <= -20 ? "text-danger" : "text-warning"}>
                                  {deltaPct >= 0 ? `+${deltaPct}%` : `${deltaPct}%`}
                                </span>
                              </td>
                              <td className="px-3 py-2.5 text-right">
                                <input
                                  type="number"
                                  min={0}
                                  aria-label={`DOI ${sku.skuName}`}
                                  value={sku.doiDays ?? ""}
                                  placeholder="—"
                                  onChange={(e) =>
                                    handlePatchSkuMover(sku.id, { doiDays: parseNullableNum(e.target.value) })
                                  }
                                  className={cn(
                                    "h-7 w-16 rounded-md border bg-inset px-2 text-right font-mono font-semibold tabular-nums outline-none",
                                    lowDoi ? "border-danger/60 text-danger" : "border-hairline/50 text-ink",
                                  )}
                                />
                              </td>
                              <td className="px-3 py-2.5">
                                <input
                                  type="text"
                                  aria-label={`Ghi chú ${sku.skuName}`}
                                  value={sku.note}
                                  onChange={(e) => handlePatchSkuMover(sku.id, { note: e.target.value })}
                                  className="h-7 w-full min-w-[200px] rounded-md border border-hairline/40 bg-inset px-2 text-ink-secondary outline-none focus:border-accent focus:text-ink"
                                />
                              </td>
                              <td className="px-3 py-2.5">
                                {lowDoi ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleDispatchAnomalyFlag(
                                        "warehouse",
                                        `SKU "${sku.skuName}" đang bán ${sku.ordersToday} đơn/ngày, tồn DOI chỉ còn ${sku.doiDays} ngày (< 7 ngày).`,
                                      )
                                    }
                                    className="inline-flex h-7 items-center gap-1 rounded-md bg-warning/15 px-2 text-[11px] font-semibold text-warning hover:bg-warning/25"
                                  >
                                    Báo Kho Vận
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleDispatchAnomalyFlag(
                                        "ads",
                                        `Kiểm tra phân phối Ads / hiển thị cho SKU "${sku.skuName}" (biến động ${deltaPct}% so với TB 7 ngày).`,
                                      )
                                    }
                                    className="inline-flex h-7 items-center gap-1 rounded-md bg-accent/15 px-2 text-[11px] font-semibold text-accent-text hover:bg-accent/25"
                                  >
                                    Báo Quảng Cáo
                                  </button>
                                )}
                              </td>
                              <td className="px-2 py-2.5">
                                <button
                                  type="button"
                                  onClick={() => handleRemoveSkuMover(sku.id)}
                                  title="Xóa dòng này"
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

          {view === "actions_history" && (
            <div className="flex flex-col gap-4">
              <section className="rounded-2xl border border-hairline/50 bg-card p-4 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div>
                    <h2 className="text-[14px] font-semibold text-ink">
                      Top Lệnh Hành Động Điều Phối Sang 4 Bộ Phận Cùng Phòng
                    </h2>
                    <p className="text-[12px] text-ink-secondary">
                      Biến số liệu báo cáo thành đầu việc cụ thể giao thẳng 1 chạm sang {ctx.adsBotMention}, {ctx.kocBotMention}, {ctx.warehouseBotMention} hoặc {ctx.cskhBotMention}.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleAiSuggest3Actions}
                      className="inline-flex h-8 items-center gap-1.5 rounded-full bg-accent px-3.5 text-[12px] font-semibold text-accent-ink hover:opacity-90"
                    >
                      <Sparkles size={13} />
                      Giao AI đề xuất 3 việc ưu tiên
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddingAction((v) => !v)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-full border border-hairline/50 bg-raised px-3 text-[12px] font-medium text-ink hover:bg-raised-hover"
                    >
                      <Plus size={13} />
                      Thêm đầu việc
                    </button>
                  </div>
                </div>

                {addingAction && (
                  <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-hairline/50 bg-inset/70 p-3 sm:grid-cols-12">
                    <select
                      aria-label="Mức ưu tiên"
                      value={newAction.priority}
                      onChange={(e) =>
                        setNewAction({ ...newAction, priority: e.target.value as "P0" | "P1" | "P2" })
                      }
                      className={cn(fieldCls, "sm:col-span-2")}
                    >
                      <option value="P0">P0 · Khẩn</option>
                      <option value="P1">P1 · Trong ca</option>
                      <option value="P2">P2 · Tối ưu</option>
                    </select>
                    <select
                      aria-label="Bộ phận nhận việc"
                      value={newAction.targetDept}
                      onChange={(e) =>
                        setNewAction({ ...newAction, targetDept: e.target.value as ReportTargetDept })
                      }
                      className={cn(fieldCls, "sm:col-span-3")}
                    >
                      {DEPT_OPTIONS.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.label} ({mentionForDept(ctx, d.id)})
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      placeholder="Nhập đầu việc cụ thể và chỉ số cần đạt..."
                      value={newAction.task}
                      onChange={(e) => setNewAction({ ...newAction, task: e.target.value })}
                      className={cn(fieldCls, "sm:col-span-5")}
                    />
                    <div className="flex items-center gap-2 sm:col-span-2">
                      <button
                        type="button"
                        onClick={handleAddActionItem}
                        className="h-9 flex-1 rounded-lg bg-success px-3 text-[12px] font-semibold text-success-ink"
                      >
                        Lưu
                      </button>
                      <button
                        type="button"
                        onClick={() => setAddingAction(false)}
                        className="h-9 rounded-lg border border-hairline/50 bg-card px-2.5 text-[12px] text-ink-secondary"
                      >
                        Hủy
                      </button>
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  {studio.actions.length === 0 ? (
                    <div className="rounded-xl border border-hairline/40 bg-inset/30 px-4 py-7 text-center text-[12px] text-ink-secondary">
                      Chưa có đầu việc điều phối nào. Bấm <strong>Giao AI đề xuất 3 việc ưu tiên</strong> hoặc <strong>+ Thêm đầu việc</strong>.
                    </div>
                  ) : (
                    studio.actions.map((act) => (
                      <div
                        key={act.id}
                        className="flex flex-wrap items-center gap-2.5 rounded-xl border border-hairline/50 bg-inset/40 p-3"
                      >
                        <select
                          aria-label="Đổi mức ưu tiên"
                          value={act.priority}
                          onChange={(e) =>
                            handlePatchAction(act.id, { priority: e.target.value as "P0" | "P1" | "P2" })
                          }
                          className={cn(
                            "h-7 rounded-full border px-2.5 text-[11px] font-semibold outline-none",
                            act.priority === "P0"
                              ? "border-danger/60 bg-danger/15 text-danger"
                              : act.priority === "P1"
                                ? "border-warning/50 bg-warning/15 text-warning"
                                : "border-hairline/60 bg-raised text-ink",
                          )}
                        >
                          <option value="P0" className="bg-card text-ink">P0</option>
                          <option value="P1" className="bg-card text-ink">P1</option>
                          <option value="P2" className="bg-card text-ink">P2</option>
                        </select>

                        <select
                          aria-label="Đổi bộ phận nhận việc"
                          value={act.targetDept}
                          onChange={(e) =>
                            handlePatchAction(act.id, { targetDept: e.target.value as ReportTargetDept })
                          }
                          className="h-7 rounded-md border border-hairline/50 bg-card px-2 text-[11.5px] font-medium text-ink outline-none focus:border-accent"
                        >
                          {DEPT_OPTIONS.map((d) => (
                            <option key={d.id} value={d.id} className="bg-card text-ink">
                              {d.label}
                            </option>
                          ))}
                        </select>

                        <input
                          type="text"
                          aria-label="Nội dung công việc"
                          value={act.task}
                          onChange={(e) => handlePatchAction(act.id, { task: e.target.value })}
                          className="h-8 min-w-[240px] flex-1 rounded-md border border-hairline/40 bg-card px-2.5 text-[12.5px] text-ink outline-none focus:border-accent"
                        />

                        <button
                          type="button"
                          onClick={() => handleDispatchActionToTeammate(act)}
                          className={cn(
                            "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[11.5px] font-semibold transition-colors",
                            act.dispatched
                              ? "border border-success/40 bg-success/15 text-success"
                              : "bg-success text-success-ink hover:opacity-90",
                          )}
                        >
                          <Send size={11} />
                          {act.dispatched ? "Đã giao · Giao lại" : `Giao ${DEPT_OPTIONS.find((d) => d.id === act.targetDept)?.label}`}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleRemoveAction(act.id)}
                          title="Xóa việc này"
                          className="rounded p-1 text-ink-tertiary hover:bg-raised hover:text-danger"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </section>

              <section className="rounded-2xl border border-hairline/50 bg-card p-4 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div>
                    <h2 className="text-[14px] font-semibold text-ink">
                      Nhật Ký Lưu Chốt Báo Cáo Các Ngày ({studio.history.length} ngày đã lưu)
                    </h2>
                    <p className="text-[12px] text-ink-secondary">
                      Lưu lại kết quả chốt cuối mỗi ngày để chủ shop theo dõi đà tăng trưởng doanh thu và lãi ròng qua từng ngày.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleSaveSnapshotToHistory}
                    className="inline-flex h-8 items-center gap-1.5 rounded-full border border-success/40 bg-success/15 px-3.5 text-[12px] font-semibold text-success hover:bg-success/25"
                  >
                    <BookmarkCheck size={13} />
                    Chốt lưu ngày {studio.metrics.reportDate} vào lịch sử
                  </button>
                </div>

                <div className="overflow-x-auto rounded-xl border border-hairline/50 bg-inset/30">
                  <table className="w-full border-collapse text-left text-[12px]">
                    <thead>
                      <tr className="border-b border-hairline/50 bg-panel/60 text-ink-secondary">
                        <th className="px-3 py-2.5 font-semibold">Ngày</th>
                        <th className="px-3 py-2.5 font-semibold">Trạng thái</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Net GMV</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Số đơn</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Chi Ads</th>
                        <th className="px-3 py-2.5 text-right font-semibold">{ctx.platform === "shopee" ? "TACOS" : "CIR"}</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Lãi ròng ước tính</th>
                        <th className="px-3 py-2.5 font-semibold">Điểm nhấn ngày</th>
                        <th className="w-9 px-2 py-2.5" />
                      </tr>
                    </thead>
                    <tbody>
                      {studio.history.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="px-4 py-7 text-center text-ink-secondary">
                            Chưa có bản lưu lịch sử nào. Bấm <strong>Chốt lưu ngày vào lịch sử</strong> (hoặc để Routine tối 20:15–20:30 tự động lưu).
                          </td>
                        </tr>
                      ) : (
                        studio.history.map((h) => (
                          <tr key={h.date} className="border-b border-hairline/40 last:border-b-0 hover:bg-ink/[0.03]">
                            <td className="px-3 py-2.5 font-mono font-semibold text-ink">{h.date}</td>
                            <td className="px-3 py-2.5">
                              <span className={cn("inline-flex rounded-full border px-2 py-0.5 text-[10.5px]", TONE_BADGE[h.tone])}>
                                {h.tone === "good" ? "Tốt" : h.tone === "watch" ? "Chú ý" : h.tone === "alert" ? "Báo động" : "Chưa có"}
                              </span>
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums text-ink">
                              {h.netGmv !== null ? formatVnd(h.netGmv) : "—"}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono tabular-nums text-ink">
                              {h.ordersCount !== null ? numFmt.format(h.ordersCount) : "—"}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono tabular-nums text-ink-secondary">
                              {h.adsSpend !== null ? formatVnd(h.adsSpend) : "—"}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono tabular-nums text-ink">
                              {h.cirOrTacosPct !== null ? `${h.cirOrTacosPct}%` : "—"}
                            </td>
                            <td
                              className={cn(
                                "px-3 py-2.5 text-right font-mono font-semibold tabular-nums",
                                (h.estimatedNetProfit ?? 0) < 0 ? "text-danger" : "text-success",
                              )}
                            >
                              {h.estimatedNetProfit !== null ? formatVnd(h.estimatedNetProfit) : "—"}
                            </td>
                            <td className="max-w-[260px] truncate px-3 py-2.5 text-ink-secondary" title={h.headline}>
                              {h.headline}
                            </td>
                            <td className="px-2 py-2.5">
                              <button
                                type="button"
                                onClick={() => handleRemoveHistoryDate(h.date)}
                                title="Xóa bản lưu này"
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
              </section>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
