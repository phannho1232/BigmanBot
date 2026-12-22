import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ExternalLink,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Tag,
  Trash2,
} from "lucide-react";
import { BotAvatar } from "@/components/Avatar";
import { cn } from "@/lib/cn";
import {
  createDefaultPriceMonitorState,
  evaluatePriceAgainstFloor,
  formatVnd,
  parsePriceMonitorMemoryDoc,
  PLATFORM_LABELS,
  PRICE_MONITOR_MEMORY_PATH,
  readLocalPriceMonitorState,
  serializePriceMonitorMemoryDoc,
  writeLocalPriceMonitorState,
  type PriceBrand,
  type PriceComparisonRule,
  type PriceFloorSku,
  type PriceMonitorConfig,
  type PriceMonitorStudioState,
  type PricePlatform,
  type PriceViolationRecord,
  type ViolationSeverity,
  type ViolationStatus,
  type WhitelistRole,
  type WhitelistShopEntry,
} from "@/lib/price-monitor-engine";
import { api, useStore, type Bot } from "@/state/store";

type MonitorTab = "violations" | "floor-prices" | "config";
type PlatformFilter = "all" | PricePlatform;
type SeverityFilter = "all" | ViolationSeverity;
type StatusFilter = "all" | "open" | ViolationStatus;

const fieldCls =
  "h-9 w-full rounded-lg border border-hairline/60 bg-inset px-2.5 text-[13px] text-ink outline-none transition-colors focus:border-accent";

const BRAND_OPTIONS: readonly PriceBrand[] = ["Kangnam", "Ronas", "Eundan", "Khác"];

const SEVERITY_META: Record<ViolationSeverity, { label: string; cls: string }> = {
  critical: {
    label: "Nghiêm trọng (>=15%)",
    cls: "border-danger/60 bg-danger/15 text-danger font-semibold",
  },
  medium: {
    label: "Trung bình (5–15%)",
    cls: "border-warning/50 bg-warning/15 text-warning font-semibold",
  },
  low: {
    label: "Nhẹ (<5%)",
    cls: "border-accent/40 bg-accent/10 text-accent-text font-semibold",
  },
};

const VIOLATION_STATUS_OPTIONS: Array<{ id: ViolationStatus; label: string }> = [
  { id: "new", label: "Mới phát hiện" },
  { id: "warned", label: "Đã cảnh báo" },
  { id: "resolved", label: "Đã xử lý" },
];

function parsePositiveInt(raw: string, fallback = 0): number {
  const cleaned = raw.replace(/[^\d]/g, "");
  if (!cleaned) return fallback;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? Math.max(0, Math.round(parsed)) : fallback;
}

function parsePct(raw: string, fallback = 0): number {
  const cleaned = raw.replace(/[^\d.]/g, "");
  if (!cleaned) return fallback;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? Math.min(50, Math.max(0, parsed)) : fallback;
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
      <div className="text-[11px] font-medium tracking-wide text-ink-secondary uppercase">
        {label}
      </div>
      <div
        className={cn(
          "mt-1 font-mono text-[19px] font-bold tabular-nums",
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

export function PriceMonitorProWorkspace({
  bot,
  onSwitchToChat,
  onSendToChat,
}: {
  bot: Bot;
  onSwitchToChat: () => void;
  onSendToChat: (prompt: string) => void;
}) {
  const { dispatch } = useStore();
  const [view, setView] = useState<MonitorTab>("violations");
  const [studio, setStudio] = useState<PriceMonitorStudioState>(() =>
    readLocalPriceMonitorState(bot.id),
  );
  const [platformFilter, setPlatformFilter] = useState<PlatformFilter>("all");
  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("open");
  const [searchQuery, setSearchQuery] = useState("");
  const [skuSearch, setSkuSearch] = useState("");

  const [addingSku, setAddingSku] = useState(false);
  const [newSku, setNewSku] = useState({
    brand: "Kangnam" as PriceBrand,
    name: "",
    skuCode: "",
    keywords: "",
    floorPrice: "",
    tolerancePct: "0",
  });

  const [addingViolation, setAddingViolation] = useState(false);
  const [newViolation, setNewViolation] = useState({
    platform: "shopee" as PricePlatform,
    brand: "Eundan" as PriceBrand,
    productName: "",
    shopName: "",
    listedPrice: "",
    floorPrice: "",
    productUrl: "",
    note: "",
  });

  const [newWhitelist, setNewWhitelist] = useState({
    shopName: "",
    brand: "Kangnam" as PriceBrand,
    platform: "all" as PricePlatform | "all",
    role: "dealer" as WhitelistRole,
    note: "",
  });

  const [toast, setToast] = useState("");
  const saveTimerRef = useRef<number | null>(null);
  const pendingSaveRef = useRef<{
    botId: string;
    botName: string;
    state: PriceMonitorStudioState;
  } | null>(null);

  const flashToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => setToast((cur) => (cur === message ? "" : cur)), 3400);
  }, []);

  const putServerMemory = useCallback(
    (targetBotId: string, targetBotName: string, stateToSave: PriceMonitorStudioState) =>
      api(`/api/bots/${encodeURIComponent(targetBotId)}/memory/file`, {
        method: "PUT",
        body: JSON.stringify({
          path: PRICE_MONITOR_MEMORY_PATH,
          text: serializePriceMonitorMemoryDoc(targetBotName, stateToSave),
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
    (nextState: PriceMonitorStudioState, immediate = false) => {
      writeLocalPriceMonitorState(bot.id, nextState);
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      if (immediate) {
        pendingSaveRef.current = null;
        return putServerMemory(bot.id, bot.name, nextState);
      }
      pendingSaveRef.current = {
        botId: bot.id,
        botName: bot.name,
        state: nextState,
      };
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
    (prompt: string, nextStateOverride?: PriceMonitorStudioState) => {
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
          `/api/bots/${encodeURIComponent(bot.id)}/memory/file?path=${encodeURIComponent(PRICE_MONITOR_MEMORY_PATH)}`,
          { background: true },
        );
        if (doc?.text) {
          const parsed = parsePriceMonitorMemoryDoc(doc.text);
          if (parsed) {
            setStudio(parsed);
            writeLocalPriceMonitorState(bot.id, parsed);
            if (notify) flashToast("Đã đồng bộ dữ liệu phá giá & bảng giá sàn mới nhất từ Bot.");
            return;
          }
        }
        const initial = readLocalPriceMonitorState(bot.id);
        await putServerMemory(bot.id, bot.name, initial);
      } catch {
        if (notify) flashToast("Đang dùng dữ liệu lưu cục bộ trên trình duyệt.");
      }
    },
    [bot.id, bot.name, flashToast, putServerMemory],
  );

  useEffect(() => {
    setStudio(readLocalPriceMonitorState(bot.id));
    setPlatformFilter("all");
    setSeverityFilter("all");
    setStatusFilter("open");
    setSearchQuery("");
    void fetchFromServerMemory(false);
    return () => {
      void flushPendingSave();
    };
  }, [bot.id, fetchFromServerMemory, flushPendingSave]);

  const updateStudio = (updater: (prev: PriceMonitorStudioState) => PriceMonitorStudioState) => {
    setStudio((prev) => {
      const next = updater(prev);
      void syncToServerMemory(next, false);
      return next;
    });
  };

  const patchConfig = (patch: Partial<PriceMonitorConfig>) => {
    updateStudio((prev) => ({
      ...prev,
      config: { ...prev.config, ...patch },
    }));
  };

  const togglePlatform = (platform: PricePlatform) => {
    updateStudio((prev) => ({
      ...prev,
      config: {
        ...prev.config,
        platforms: {
          ...prev.config.platforms,
          [platform]: !prev.config.platforms[platform],
        },
      },
    }));
  };

  const activeSkus = useMemo(() => studio.skus.filter((s) => s.active), [studio.skus]);
  const openViolations = useMemo(
    () => studio.violations.filter((v) => v.status !== "resolved"),
    [studio.violations],
  );
  const criticalOpen = useMemo(
    () => openViolations.filter((v) => v.severity === "critical"),
    [openViolations],
  );
  const mediumOpen = useMemo(
    () => openViolations.filter((v) => v.severity === "medium"),
    [openViolations],
  );
  const hasDemoData = useMemo(
    () => studio.skus.some((s) => s.demo) || studio.violations.some((v) => v.demo),
    [studio.skus, studio.violations],
  );

  const filteredViolations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return studio.violations.filter((v) => {
      if (platformFilter !== "all" && v.platform !== platformFilter) return false;
      if (severityFilter !== "all" && v.severity !== severityFilter) return false;
      if (statusFilter === "open" && v.status === "resolved") return false;
      if (statusFilter !== "all" && statusFilter !== "open" && v.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        v.productName.toLowerCase().includes(q) ||
        v.shopName.toLowerCase().includes(q) ||
        v.brand.toLowerCase().includes(q)
      );
    });
  }, [platformFilter, searchQuery, severityFilter, statusFilter, studio.violations]);

  const filteredSkus = useMemo(() => {
    const q = skuSearch.trim().toLowerCase();
    if (!q) return studio.skus;
    return studio.skus.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.brand.toLowerCase().includes(q) ||
        (s.skuCode ?? "").toLowerCase().includes(q) ||
        s.keywords.toLowerCase().includes(q),
    );
  }, [skuSearch, studio.skus]);

  const activePlatformNames = useMemo(
    () =>
      (Object.entries(studio.config.platforms) as Array<[PricePlatform, boolean]>)
        .filter(([, on]) => on)
        .map(([p]) => PLATFORM_LABELS[p]),
    [studio.config.platforms],
  );

  const handleRunScanNow = () => {
    const realSkus = studio.skus.filter((s) => s.active && !s.demo);
    const platformsText =
      activePlatformNames.length > 0 ? activePlatformNames.join(", ") : "Shopee, TikTok Shop";
    if (realSkus.length === 0) {
      dispatchPromptWithFlush(
        `Hãy đọc bảng giá sàn và whitelist từ memory/price-monitor-studio.md. Hiện chưa có SKU thật nào (chỉ có SKU mẫu) — hãy nhắc tôi gửi nhanh danh sách sản phẩm + giá sàn tối thiểu (hoặc file Excel) để cập nhật vào Trung Tâm Giám Sát Phá Giá trước khi quét trên ${platformsText}.`,
      );
      return;
    }
    const skuLines = realSkus
      .slice(0, 15)
      .map(
        (s) =>
          `- [${s.brand}] ${s.name} | Từ khóa: "${s.keywords}" | Giá sàn: ${formatVnd(s.floorPrice)} (dung sai ${s.tolerancePct}%)`,
      )
      .join("\n");
    dispatchPromptWithFlush(
      `Hãy quét phá giá ngay trên các sàn: ${platformsText} cho ${realSkus.length} SKU đang bật trong memory/price-monitor-studio.md.\nQuy tắc: bỏ qua toàn bộ shop trong Whitelist, đối chiếu theo ${
        studio.config.comparisonRule === "listed_price"
          ? "giá niêm yết của shop (chưa trừ voucher sàn)"
          : "giá sau voucher của shop"
      }, chụp ảnh bằng chứng lưu vào evidence/ và ghi kết quả phá giá mới vào memory/price-monitor-studio.md bằng lệnh price-monitor-studio.mjs để bảng Giao diện cập nhật tự động.\n\nDanh sách SKU ưu tiên:\n${skuLines}`,
    );
  };

  const handleSendZaloAlert = () => {
    const targets = openViolations.filter((v) => !v.demo);
    if (targets.length === 0) {
      flashToast("Chưa có ca phá giá thật nào đang mở để bắn cảnh báo Zalo.");
      return;
    }
    const summaryLines = targets
      .slice(0, 10)
      .map(
        (v) =>
          `- [${SEVERITY_META[v.severity].label}] ${PLATFORM_LABELS[v.platform]} · ${v.shopName} · ${v.productName}: bán ${formatVnd(v.listedPrice)} (sàn ${formatVnd(v.floorPrice)}, thấp hơn ${v.diffPct}%) · ${v.productUrl}`,
      )
      .join("\n");
    dispatchPromptWithFlush(
      `Hãy tổng hợp ${targets.length} ca phá giá đang mở dưới đây và gửi cảnh báo ngắn gọn kèm link shop & mức chênh lệch tới ${studio.config.zaloAlertBotMention}, đồng thời đánh dấu đã cảnh báo trong memory/price-monitor-studio.md:\n\n${summaryLines}`,
    );
  };

  const handleClearDemoData = () => {
    updateStudio((prev) => ({
      ...prev,
      skus: prev.skus.filter((s) => !s.demo),
      violations: prev.violations.filter((v) => !v.demo),
    }));
    flashToast("Đã xóa toàn bộ dữ liệu mẫu minh họa.");
  };

  const handleAddSku = () => {
    const name = newSku.name.trim();
    const floorPrice = parsePositiveInt(newSku.floorPrice, 0);
    if (!name || floorPrice <= 0) {
      flashToast("Vui lòng nhập Tên sản phẩm và Giá sàn tối thiểu (> 0đ).");
      return;
    }
    const created: PriceFloorSku = {
      id: `sku-${Date.now().toString(36)}`,
      brand: newSku.brand,
      name,
      skuCode: newSku.skuCode.trim().toUpperCase() || undefined,
      keywords: newSku.keywords.trim() || name,
      floorPrice,
      tolerancePct: parsePct(newSku.tolerancePct, studio.config.defaultTolerancePct),
      active: true,
    };
    updateStudio((prev) => ({ ...prev, skus: [created, ...prev.skus] }));
    setAddingSku(false);
    setNewSku({
      brand: newSku.brand,
      name: "",
      skuCode: "",
      keywords: "",
      floorPrice: "",
      tolerancePct: String(studio.config.defaultTolerancePct),
    });
    flashToast(`Đã thêm SKU "${created.name}" — giá sàn ${formatVnd(created.floorPrice)}.`);
  };

  const handlePatchSku = (id: string, patch: Partial<PriceFloorSku>) => {
    updateStudio((prev) => ({
      ...prev,
      skus: prev.skus.map((s) => (s.id === id ? { ...s, ...patch, demo: undefined } : s)),
    }));
  };

  const handleRemoveSku = (id: string) => {
    updateStudio((prev) => ({
      ...prev,
      skus: prev.skus.filter((s) => s.id !== id),
    }));
  };

  const handleAddViolation = () => {
    const productName = newViolation.productName.trim();
    const shopName = newViolation.shopName.trim();
    const listedPrice = parsePositiveInt(newViolation.listedPrice, 0);
    const floorPrice = parsePositiveInt(newViolation.floorPrice, 0);
    if (!productName || !shopName || listedPrice <= 0 || floorPrice <= 0) {
      flashToast("Vui lòng nhập đủ Tên SP, Tên Shop, Giá bán và Giá sàn.");
      return;
    }
    const evalRes = evaluatePriceAgainstFloor(listedPrice, floorPrice, 0);
    const created: PriceViolationRecord = {
      id: `vio-${Date.now().toString(36)}`,
      detectedAt: new Date().toLocaleString("vi-VN"),
      platform: newViolation.platform,
      brand: newViolation.brand,
      productName,
      shopName,
      listedPrice,
      floorPrice,
      diffAmount: evalRes.diffAmount,
      diffPct: evalRes.diffPct,
      severity: evalRes.severity,
      productUrl: newViolation.productUrl.trim() || "https://shopee.vn",
      note: newViolation.note.trim() || undefined,
      status: "new",
      zaloAlerted: false,
    };
    updateStudio((prev) => ({ ...prev, violations: [created, ...prev.violations] }));
    setAddingViolation(false);
    setNewViolation({
      platform: "shopee",
      brand: "Eundan",
      productName: "",
      shopName: "",
      listedPrice: "",
      floorPrice: "",
      productUrl: "",
      note: "",
    });
    flashToast(`Đã ghi nhận ca phá giá của "${created.shopName}".`);
  };

  const handlePatchViolation = (id: string, patch: Partial<PriceViolationRecord>) => {
    updateStudio((prev) => ({
      ...prev,
      violations: prev.violations.map((v) =>
        v.id === id ? { ...v, ...patch, demo: undefined } : v,
      ),
    }));
  };

  const handleRemoveViolation = (id: string) => {
    updateStudio((prev) => ({
      ...prev,
      violations: prev.violations.filter((v) => v.id !== id),
    }));
  };

  const handleAddWhitelist = () => {
    const shopName = newWhitelist.shopName.trim();
    if (!shopName) {
      flashToast("Vui lòng nhập tên gian hàng cần đưa vào Whitelist.");
      return;
    }
    const created: WhitelistShopEntry = {
      id: `wl-${Date.now().toString(36)}`,
      shopName,
      brand: newWhitelist.brand,
      platform: newWhitelist.platform,
      role: newWhitelist.role,
      note: newWhitelist.note.trim() || undefined,
    };
    updateStudio((prev) => ({ ...prev, whitelist: [created, ...prev.whitelist] }));
    setNewWhitelist({
      shopName: "",
      brand: newWhitelist.brand,
      platform: "all",
      role: "dealer",
      note: "",
    });
    flashToast(`Đã thêm "${created.shopName}" vào danh sách Whitelist.`);
  };

  const handleRemoveWhitelist = (id: string) => {
    updateStudio((prev) => ({
      ...prev,
      whitelist: prev.whitelist.filter((w) => w.id !== id),
    }));
  };

  const handleResetDefault = () => {
    const fresh = createDefaultPriceMonitorState();
    setStudio(fresh);
    void syncToServerMemory(fresh, true);
    flashToast("Đã khôi phục cấu hình & whitelist mặc định.");
  };

  return (
    <main
      data-bot-tool="price-monitoring"
      aria-label="Trung Tâm Giám Sát Phá Giá Sàn TMĐT"
      className="flex min-h-0 flex-1 flex-col overflow-hidden bg-app text-ink"
    >
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-hairline/50 bg-panel/80 px-4 py-3 backdrop-blur-md">
        <div className="flex min-w-0 items-center gap-3 pl-9 md:pl-0">
          <BotAvatar bot={bot} size={34} animated={false} label={bot.name} />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-[15px] font-semibold text-ink">
                Trung Tâm Giám Sát Phá Giá Sàn TMĐT
              </h1>
              <span className="rounded-full bg-danger/15 px-2.5 py-0.5 text-[11px] font-semibold text-danger">
                {activePlatformNames.join(" · ") || "Chưa bật sàn"}
              </span>
            </div>
            <p className="truncate text-[12px] text-ink-secondary">
              So sánh giá niêm yết theo bảng MAP, lọc Whitelist gian hàng chính hãng và lưu bằng chứng phá giá.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="flex items-center gap-1 overflow-x-auto rounded-full border border-hairline/40 bg-inset p-0.5"
            role="tablist"
            aria-label="Phân hệ giám sát phá giá"
          >
            <button
              type="button"
              role="tab"
              aria-selected={view === "violations"}
              onClick={() => setView("violations")}
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium whitespace-nowrap transition-colors",
                view === "violations"
                  ? "bg-success text-success-ink font-semibold"
                  : "text-ink-secondary hover:text-ink",
              )}
            >
              <ShieldAlert size={13} />
              Ca Phá Giá & Bằng Chứng ({openViolations.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={view === "floor-prices"}
              onClick={() => setView("floor-prices")}
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium whitespace-nowrap transition-colors",
                view === "floor-prices"
                  ? "bg-success text-success-ink font-semibold"
                  : "text-ink-secondary hover:text-ink",
              )}
            >
              <Tag size={13} />
              Bảng Giá Sàn MAP ({activeSkus.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={view === "config"}
              onClick={() => setView("config")}
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium whitespace-nowrap transition-colors",
                view === "config"
                  ? "bg-success text-success-ink font-semibold"
                  : "text-ink-secondary hover:text-ink",
              )}
            >
              <SlidersHorizontal size={13} />
              Whitelist & Cấu Hình ({studio.whitelist.length})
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
            <div
              role="status"
              className="rounded-xl border border-success/30 bg-success/10 px-3.5 py-2 text-[12px] text-success"
            >
              {toast}
            </div>
          )}

          {hasDemoData && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warning/40 bg-warning/10 px-3.5 py-2 text-[12px] text-warning">
              <span>
                Đang hiển thị dữ liệu mẫu minh họa để dễ hình dung bố cục. Bạn có thể sửa trực tiếp hoặc xóa nhanh để nạp bảng giá sàn thật.
              </span>
              <button
                type="button"
                onClick={handleClearDemoData}
                className="inline-flex h-7 items-center gap-1 rounded-full border border-warning/40 bg-card px-2.5 text-[11.5px] font-semibold text-warning hover:bg-raised"
              >
                <Trash2 size={12} />
                Xóa dữ liệu mẫu
              </button>
            </div>
          )}

          {view === "violations" && (
            <div className="flex flex-col gap-3.5">
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <KpiCard
                  label="SKU đang giám sát"
                  value={`${activeSkus.length} mã`}
                  hint={`Tổng ${studio.skus.length} SKU · Whitelist ${studio.whitelist.length} shop`}
                  tone="ink"
                />
                <KpiCard
                  label="Ca phá giá đang mở"
                  value={`${openViolations.length} ca`}
                  hint={`Lần quét gần nhất: ${studio.config.lastScanAt ?? "Chưa quét"}`}
                  tone={openViolations.length > 0 ? "warning" : "success"}
                />
                <KpiCard
                  label="Mức nghiêm trọng (>=15%)"
                  value={`${criticalOpen.length} ca`}
                  hint="Ưu tiên lập hồ sơ & bắn cảnh báo Zalo ngay"
                  tone={criticalOpen.length > 0 ? "danger" : "ink"}
                />
                <KpiCard
                  label="Mức trung bình (5–15%)"
                  value={`${mediumOpen.length} ca`}
                  hint={`Dung sai mặc định: ${studio.config.defaultTolerancePct}%`}
                  tone={mediumOpen.length > 0 ? "warning" : "ink"}
                />
              </div>

              <section className="space-y-3.5 rounded-2xl border border-hairline/50 bg-card p-4">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div>
                    <h2 className="text-[14px] font-semibold text-ink">
                      Danh Sách Ca Phá Giá & Bằng Chứng Thực Tế
                    </h2>
                    <p className="text-[12px] text-ink-secondary">
                      Bot tự động ghi ca vi phạm vào đây sau mỗi lần quét. Bạn có thể mở link shop, đổi trạng thái xử lý hoặc bắn cảnh báo Zalo.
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
                    <button
                      type="button"
                      onClick={handleSendZaloAlert}
                      className="inline-flex h-8 items-center gap-1.5 rounded-full border border-danger/40 bg-danger/10 px-3 text-[12px] font-semibold text-danger hover:bg-danger/15"
                    >
                      <Send size={13} />
                      Bắn cảnh báo Zalo
                    </button>
                    <button
                      type="button"
                      onClick={handleRunScanNow}
                      className="inline-flex h-8 items-center gap-1.5 rounded-full bg-accent px-3.5 text-[12px] font-semibold text-accent-ink hover:opacity-90"
                    >
                      <Search size={13} />
                      Quét phá giá ngay
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative min-w-[210px] flex-1">
                    <Search
                      size={14}
                      className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-ink-tertiary"
                    />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Tìm theo tên sản phẩm, tên shop hoặc nhãn hàng..."
                      className={cn(fieldCls, "pl-8")}
                    />
                  </div>
                  <select
                    aria-label="Lọc theo sàn"
                    value={platformFilter}
                    onChange={(e) => setPlatformFilter(e.target.value as PlatformFilter)}
                    className={cn(fieldCls, "w-auto min-w-[130px]")}
                  >
                    <option value="all">Tất cả sàn</option>
                    <option value="shopee">Shopee</option>
                    <option value="tiktok">TikTok Shop</option>
                    <option value="lazada">Lazada</option>
                  </select>
                  <select
                    aria-label="Lọc theo mức độ"
                    value={severityFilter}
                    onChange={(e) => setSeverityFilter(e.target.value as SeverityFilter)}
                    className={cn(fieldCls, "w-auto min-w-[155px]")}
                  >
                    <option value="all">Tất cả mức độ</option>
                    <option value="critical">Nghiêm trọng (&gt;=15%)</option>
                    <option value="medium">Trung bình (5–15%)</option>
                    <option value="low">Nhẹ (&lt;5%)</option>
                  </select>
                  <select
                    aria-label="Lọc theo trạng thái"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                    className={cn(fieldCls, "w-auto min-w-[140px]")}
                  >
                    <option value="open">Đang mở</option>
                    <option value="all">Tất cả trạng thái</option>
                    <option value="new">Mới phát hiện</option>
                    <option value="warned">Đã cảnh báo</option>
                    <option value="resolved">Đã xử lý</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => setAddingViolation((v) => !v)}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-hairline/50 bg-raised px-3 text-[12px] font-medium text-ink hover:bg-raised-hover"
                  >
                    <Plus size={13} />
                    Ghi tay ca phá giá
                  </button>
                </div>

                {addingViolation && (
                  <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-hairline/50 bg-inset/60 p-3 md:grid-cols-3">
                    <select
                      value={newViolation.platform}
                      onChange={(e) =>
                        setNewViolation((p) => ({ ...p, platform: e.target.value as PricePlatform }))
                      }
                      className={fieldCls}
                    >
                      <option value="shopee">Shopee</option>
                      <option value="tiktok">TikTok Shop</option>
                      <option value="lazada">Lazada</option>
                    </select>
                    <select
                      value={newViolation.brand}
                      onChange={(e) =>
                        setNewViolation((p) => ({ ...p, brand: e.target.value as PriceBrand }))
                      }
                      className={fieldCls}
                    >
                      {BRAND_OPTIONS.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={newViolation.shopName}
                      onChange={(e) => setNewViolation((p) => ({ ...p, shopName: e.target.value }))}
                      placeholder="Tên gian hàng phá giá"
                      className={fieldCls}
                    />
                    <input
                      type="text"
                      value={newViolation.productName}
                      onChange={(e) =>
                        setNewViolation((p) => ({ ...p, productName: e.target.value }))
                      }
                      placeholder="Tên sản phẩm bị phá giá"
                      className={cn(fieldCls, "md:col-span-2")}
                    />
                    <input
                      type="text"
                      value={newViolation.productUrl}
                      onChange={(e) =>
                        setNewViolation((p) => ({ ...p, productUrl: e.target.value }))
                      }
                      placeholder="Link sản phẩm trên sàn (https://...)"
                      className={fieldCls}
                    />
                    <input
                      type="text"
                      value={newViolation.listedPrice}
                      onChange={(e) =>
                        setNewViolation((p) => ({ ...p, listedPrice: e.target.value }))
                      }
                      placeholder="Giá shop đang bán (VNĐ)"
                      className={fieldCls}
                    />
                    <input
                      type="text"
                      value={newViolation.floorPrice}
                      onChange={(e) =>
                        setNewViolation((p) => ({ ...p, floorPrice: e.target.value }))
                      }
                      placeholder="Giá sàn MAP (VNĐ)"
                      className={fieldCls}
                    />
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setAddingViolation(false)}
                        className="h-9 rounded-lg border border-hairline/50 bg-card px-3 text-[12px] text-ink-secondary hover:text-ink"
                      >
                        Hủy
                      </button>
                      <button
                        type="button"
                        onClick={handleAddViolation}
                        className="h-9 rounded-lg bg-success px-3.5 text-[12px] font-semibold text-success-ink hover:opacity-90"
                      >
                        Lưu ca vi phạm
                      </button>
                    </div>
                  </div>
                )}

                {filteredViolations.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-hairline/60 bg-inset/40 px-4 py-8 text-center text-[12.5px] text-ink-secondary">
                    Chưa có ca phá giá nào khớp bộ lọc hiện tại. Hãy nhập SKU ở tab{" "}
                    <strong>Bảng Giá Sàn MAP</strong> rồi bấm <strong>Quét phá giá ngay</strong>.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {filteredViolations.map((item) => {
                      const sev = SEVERITY_META[item.severity];
                      return (
                        <article
                          key={item.id}
                          className="rounded-xl border border-hairline/50 bg-inset/40 p-3.5"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={cn(
                                    "rounded-full border px-2 py-0.5 text-[11px]",
                                    sev.cls,
                                  )}
                                >
                                  {sev.label}
                                </span>
                                <span className="rounded-full border border-hairline/50 bg-card px-2 py-0.5 text-[11px] font-medium text-ink">
                                  {PLATFORM_LABELS[item.platform]}
                                </span>
                                <span className="rounded-full bg-raised px-2 py-0.5 text-[11px] text-ink-secondary">
                                  {item.brand}
                                </span>
                                {item.demo && (
                                  <span className="rounded-full bg-warning/15 px-2 py-0.5 text-[10.5px] font-semibold text-warning">
                                    Mẫu
                                  </span>
                                )}
                                <span className="text-[11px] text-ink-tertiary">
                                  {item.detectedAt}
                                </span>
                              </div>

                              <div className="text-[13.5px] font-semibold text-ink">
                                {item.productName}
                              </div>
                              <div className="text-[12.5px] text-ink-secondary">
                                Gian hàng: <strong className="text-ink">{item.shopName}</strong>
                              </div>

                              <div className="flex flex-wrap items-center gap-3 pt-1 font-mono text-[12.5px] tabular-nums">
                                <span className="text-danger font-bold">
                                  Đang bán: {formatVnd(item.listedPrice)}
                                </span>
                                <span className="text-ink-secondary">
                                  Giá sàn: {formatVnd(item.floorPrice)}
                                </span>
                                <span className="rounded bg-danger/10 px-1.5 py-0.5 text-[11.5px] font-semibold text-danger">
                                  -{formatVnd(item.diffAmount)} (-{item.diffPct}%)
                                </span>
                              </div>

                              {item.note && (
                                <p className="pt-1 text-[12px] text-ink-tertiary">{item.note}</p>
                              )}
                              {item.evidenceImage && (
                                <p className="text-[11.5px] text-ink-secondary">
                                  Ảnh bằng chứng: <code>{item.evidenceImage}</code>
                                </p>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              {item.productUrl && (
                                <a
                                  href={item.productUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-hairline/50 bg-card px-2.5 text-[12px] font-medium text-ink hover:bg-raised"
                                >
                                  <ExternalLink size={12} />
                                  Mở link shop
                                </a>
                              )}
                              <select
                                aria-label={`Trạng thái ${item.shopName}`}
                                value={item.status}
                                onChange={(e) =>
                                  handlePatchViolation(item.id, {
                                    status: e.target.value as ViolationStatus,
                                  })
                                }
                                className="h-8 rounded-lg border border-hairline/50 bg-card px-2 text-[12px] text-ink outline-none focus:border-accent"
                              >
                                {VIOLATION_STATUS_OPTIONS.map((opt) => (
                                  <option key={opt.id} value={opt.id}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                onClick={() => handleRemoveViolation(item.id)}
                                title="Xóa ca này"
                                aria-label="Xóa ca này"
                                className="inline-flex size-8 items-center justify-center rounded-lg border border-hairline/50 bg-card text-ink-tertiary hover:border-danger/40 hover:text-danger"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          )}

          {view === "floor-prices" && (
            <section className="space-y-3.5 rounded-2xl border border-hairline/50 bg-card p-4">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div>
                  <h2 className="text-[14px] font-semibold text-ink">
                    Bảng Giá Sàn Tối Thiểu (MAP) — Lưu Hai Chiều Với Bot
                  </h2>
                  <p className="text-[12px] text-ink-secondary">
                    Mọi SKU thêm hoặc chỉnh giá ở đây đều tự đồng bộ xuống <code>{PRICE_MONITOR_MEMORY_PATH}</code> để bot dùng ngay khi quét sàn.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAddingSku((v) => !v)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full bg-success px-3.5 text-[12px] font-semibold text-success-ink hover:opacity-90"
                >
                  <Plus size={13} />
                  Thêm SKU giá sàn
                </button>
              </div>

              <div className="relative max-w-md">
                <Search
                  size={14}
                  className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-ink-tertiary"
                />
                <input
                  type="text"
                  value={skuSearch}
                  onChange={(e) => setSkuSearch(e.target.value)}
                  placeholder="Tìm mã SKU, tên sản phẩm hoặc từ khóa..."
                  className={cn(fieldCls, "pl-8")}
                />
              </div>

              {addingSku && (
                <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-hairline/50 bg-inset/60 p-3 md:grid-cols-3">
                  <select
                    value={newSku.brand}
                    onChange={(e) =>
                      setNewSku((p) => ({ ...p, brand: e.target.value as PriceBrand }))
                    }
                    className={fieldCls}
                  >
                    {BRAND_OPTIONS.map((b) => (
                      <option key={b} value={b}>
                        Nhãn hàng: {b}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={newSku.name}
                    onChange={(e) => setNewSku((p) => ({ ...p, name: e.target.value }))}
                    placeholder="Tên sản phẩm (VD: Vitamin C Eundan 60v)"
                    className={cn(fieldCls, "md:col-span-2")}
                  />
                  <input
                    type="text"
                    value={newSku.skuCode}
                    onChange={(e) => setNewSku((p) => ({ ...p, skuCode: e.target.value }))}
                    placeholder="Mã SKU (không bắt buộc)"
                    className={fieldCls}
                  />
                  <input
                    type="text"
                    value={newSku.keywords}
                    onChange={(e) => setNewSku((p) => ({ ...p, keywords: e.target.value }))}
                    placeholder="Từ khóa tìm trên sàn (VD: vitamin c eundan 1000mg)"
                    className={cn(fieldCls, "md:col-span-2")}
                  />
                  <input
                    type="text"
                    value={newSku.floorPrice}
                    onChange={(e) => setNewSku((p) => ({ ...p, floorPrice: e.target.value }))}
                    placeholder="Giá sàn tối thiểu (VNĐ, VD: 220000)"
                    className={fieldCls}
                  />
                  <input
                    type="text"
                    value={newSku.tolerancePct}
                    onChange={(e) => setNewSku((p) => ({ ...p, tolerancePct: e.target.value }))}
                    placeholder="Dung sai cho phép (%, mặc định 0)"
                    className={fieldCls}
                  />
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setAddingSku(false)}
                      className="h-9 rounded-lg border border-hairline/50 bg-card px-3 text-[12px] text-ink-secondary hover:text-ink"
                    >
                      Hủy
                    </button>
                    <button
                      type="button"
                      onClick={handleAddSku}
                      className="h-9 rounded-lg bg-success px-3.5 text-[12px] font-semibold text-success-ink hover:opacity-90"
                    >
                      Lưu SKU
                    </button>
                  </div>
                </div>
              )}

              <div className="overflow-x-auto rounded-xl border border-hairline/50">
                <table className="w-full min-w-[780px] border-collapse text-left text-[12.5px]">
                  <thead className="bg-inset text-[11px] font-semibold tracking-wide text-ink-secondary uppercase">
                    <tr>
                      <th className="px-3 py-2.5">Bật</th>
                      <th className="px-3 py-2.5">Nhãn hàng</th>
                      <th className="px-3 py-2.5">Sản phẩm & Từ khóa tìm kiếm</th>
                      <th className="px-3 py-2.5">Giá sàn MAP (VNĐ)</th>
                      <th className="px-3 py-2.5">Dung sai (%)</th>
                      <th className="px-3 py-2.5 text-right">Xóa</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hairline/40 bg-card">
                    {filteredSkus.map((sku) => (
                      <tr key={sku.id} className={cn(!sku.active && "opacity-60")}>
                        <td className="px-3 py-2.5">
                          <input
                            type="checkbox"
                            checked={sku.active}
                            onChange={(e) => handlePatchSku(sku.id, { active: e.target.checked })}
                            aria-label={`Theo dõi ${sku.name}`}
                          />
                        </td>
                        <td className="px-3 py-2.5 font-medium text-ink">
                          {sku.brand}
                          {sku.demo && (
                            <span className="ml-1.5 rounded bg-warning/15 px-1.5 py-0.5 text-[10px] font-semibold text-warning">
                              Mẫu
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="font-medium text-ink">{sku.name}</div>
                          <div className="text-[11.5px] text-ink-tertiary">
                            {sku.skuCode ? `${sku.skuCode} · ` : ""}
                            Từ khóa: {sku.keywords}
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          <input
                            type="text"
                            value={String(sku.floorPrice)}
                            onChange={(e) =>
                              handlePatchSku(sku.id, {
                                floorPrice: parsePositiveInt(e.target.value, sku.floorPrice),
                              })
                            }
                            aria-label={`Giá sàn ${sku.name}`}
                            className="h-8 w-32 rounded-lg border border-hairline/60 bg-inset px-2 font-mono text-[12.5px] tabular-nums text-ink outline-none focus:border-accent"
                          />
                        </td>
                        <td className="px-3 py-2.5">
                          <input
                            type="text"
                            value={String(sku.tolerancePct)}
                            onChange={(e) =>
                              handlePatchSku(sku.id, {
                                tolerancePct: parsePct(e.target.value, sku.tolerancePct),
                              })
                            }
                            aria-label={`Dung sai ${sku.name}`}
                            className="h-8 w-20 rounded-lg border border-hairline/60 bg-inset px-2 font-mono text-[12.5px] tabular-nums text-ink outline-none focus:border-accent"
                          />
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleRemoveSku(sku.id)}
                            aria-label={`Xóa ${sku.name}`}
                            className="inline-flex size-7 items-center justify-center rounded-lg text-ink-tertiary hover:bg-danger/10 hover:text-danger"
                          >
                            <Trash2 size={13} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {view === "config" && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <section className="space-y-3.5 rounded-2xl border border-hairline/50 bg-card p-4">
                <div>
                  <h2 className="text-[14px] font-semibold text-ink">
                    1. Danh Sách Gian Hàng Bỏ Qua (Whitelist)
                  </h2>
                  <p className="text-[12px] text-ink-secondary">
                    Gian hàng chính hãng & đại lý được cấp phép bán — bot sẽ bỏ qua khi quét để không báo nhầm.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    value={newWhitelist.shopName}
                    onChange={(e) =>
                      setNewWhitelist((p) => ({ ...p, shopName: e.target.value }))
                    }
                    placeholder="Tên gian hàng cần thêm..."
                    className={fieldCls}
                  />
                  <div className="flex gap-2">
                    <select
                      value={newWhitelist.brand}
                      onChange={(e) =>
                        setNewWhitelist((p) => ({ ...p, brand: e.target.value as PriceBrand }))
                      }
                      className={fieldCls}
                    >
                      {BRAND_OPTIONS.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={handleAddWhitelist}
                      className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg bg-success px-3 text-[12px] font-semibold text-success-ink hover:opacity-90"
                    >
                      <Plus size={13} />
                      Thêm
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  {studio.whitelist.map((entry) => (
                    <div
                      key={entry.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-hairline/40 bg-inset/50 px-3 py-2 text-[12.5px]"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <ShieldCheck size={13} className="shrink-0 text-success" />
                          <span className="truncate font-medium text-ink">{entry.shopName}</span>
                          <span className="rounded bg-card px-1.5 py-0.5 text-[10.5px] text-ink-secondary">
                            {entry.brand}
                          </span>
                          <span className="rounded bg-success/10 px-1.5 py-0.5 text-[10.5px] font-medium text-success">
                            {entry.role === "official" ? "Chính hãng" : "Đại lý"}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveWhitelist(entry.id)}
                        aria-label={`Gỡ ${entry.shopName}`}
                        className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg text-ink-tertiary hover:bg-danger/10 hover:text-danger"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              </section>

              <section className="space-y-4 rounded-2xl border border-hairline/50 bg-card p-4">
                <div>
                  <h2 className="text-[14px] font-semibold text-ink">
                    2. Cấu Hình Sàn Quét, Ngưỡng Báo & Bảo Mật Nick
                  </h2>
                  <p className="text-[12px] text-ink-secondary">
                    Thiết lập quy tắc đối chiếu giá và an toàn tài khoản khi bot dùng trình duyệt quét sàn.
                  </p>
                </div>

                <div className="space-y-2">
                  <div className="text-[12px] font-semibold text-ink">Sàn TMĐT đang giám sát</div>
                  <div className="flex flex-wrap gap-2">
                    {(["shopee", "tiktok", "lazada"] as PricePlatform[]).map((platform) => {
                      const active = studio.config.platforms[platform];
                      return (
                        <button
                          key={platform}
                          type="button"
                          onClick={() => togglePlatform(platform)}
                          className={cn(
                            "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[12px] font-medium transition-colors",
                            active
                              ? "border-success/50 bg-success/15 text-success font-semibold"
                              : "border-hairline/50 bg-inset text-ink-secondary hover:text-ink",
                          )}
                        >
                          {PLATFORM_LABELS[platform]}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="space-y-1 text-[12px]">
                    <span className="font-medium text-ink">Quy tắc so sánh giá</span>
                    <select
                      value={studio.config.comparisonRule}
                      onChange={(e) =>
                        patchConfig({ comparisonRule: e.target.value as PriceComparisonRule })
                      }
                      className={fieldCls}
                    >
                      <option value="listed_price">
                        Giá niêm yết của shop (không tính voucher sàn)
                      </option>
                      <option value="after_shop_voucher">Giá sau voucher riêng của shop</option>
                    </select>
                  </label>
                  <label className="space-y-1 text-[12px]">
                    <span className="font-medium text-ink">Ngưỡng dung sai mặc định (%)</span>
                    <input
                      type="text"
                      value={String(studio.config.defaultTolerancePct)}
                      onChange={(e) =>
                        patchConfig({
                          defaultTolerancePct: parsePct(
                            e.target.value,
                            studio.config.defaultTolerancePct,
                          ),
                        })
                      }
                      className={fieldCls}
                    />
                  </label>
                </div>

                <label className="block space-y-1 text-[12px]">
                  <span className="font-medium text-ink">Lịch quét & đầu mối cảnh báo Zalo</span>
                  <input
                    type="text"
                    value={studio.config.scanScheduleNote}
                    onChange={(e) => patchConfig({ scanScheduleNote: e.target.value })}
                    className={fieldCls}
                  />
                </label>

                <div className="flex items-start gap-2.5 rounded-xl border border-warning/40 bg-warning/10 p-3 text-[12px] text-warning">
                  <AlertTriangle size={15} className="mt-0.5 shrink-0" />
                  <div>
                    <div className="font-semibold">Lưu ý an toàn tài khoản quét Shopee / TikTok</div>
                    <p className="mt-0.5 text-ink-secondary">{studio.config.buyerAccountNote}</p>
                  </div>
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={handleResetDefault}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-hairline/50 bg-raised px-3 text-[12px] text-ink-secondary hover:text-ink"
                  >
                    Khôi phục mặc định
                  </button>
                </div>
              </section>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
