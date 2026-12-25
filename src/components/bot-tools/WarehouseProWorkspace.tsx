import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeftRight,
  Bell,
  Boxes,
  FileWarning,
  Lock,
  MessageSquare,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Truck,
  X,
} from "lucide-react";
import { BotAvatar } from "@/components/Avatar";
import { cn } from "@/lib/cn";
import {
  WAREHOUSE_MEMORY_PATH,
  buildEffectivePackingRules,
  computeLotInventoryMetrics,
  createDefaultWarehouseStudioState,
  detectWarehouseBotContext,
  enforceReturnQuarantine,
  evaluateFefoLot,
  isUnsafeReturnForRestock,
  lotEffectiveStock,
  parseWarehouseMemoryDoc,
  readLocalWarehouseStudioState,
  serializeWarehouseMemoryDoc,
  suggestFefoBatchForLots,
  writeLocalWarehouseStudioState,
  type FefoTier,
  type WarehouseLot,
  type WarehouseOrderStage,
  type WarehouseReturnCase,
  type WarehouseReturnDecision,
  type WarehouseReturnReason,
  type WarehouseRulesConfig,
  type WarehouseSlaOrder,
  type WarehouseStudioState,
} from "@/lib/warehouse-engine";
import { api, useStore, type Bot } from "@/state/store";

type WarehouseTab = "lots" | "orders" | "returns";

const numFmt = new Intl.NumberFormat("vi-VN");
const parseNum = (raw: string) => {
  const value = Number(raw);
  return Number.isFinite(value) ? Math.max(0, value) : 0;
};

const fieldCls =
  "h-9 w-full min-w-0 rounded-lg border border-hairline/50 bg-inset px-3 text-[13px] text-ink outline-none transition-colors focus:border-accent";

const FEFO_BADGE: Record<FefoTier, string> = {
  green: "border-success/40 bg-success/15 text-success font-semibold",
  yellow: "border-hairline/60 bg-raised text-ink font-medium",
  orange: "border-warning/50 bg-warning/15 text-warning font-semibold",
  red: "border-danger/60 bg-danger/15 text-danger font-semibold",
};

const ORDER_STAGE_OPTIONS: ReadonlyArray<{ id: WarehouseOrderStage; label: string }> = [
  { id: "waiting_pack", label: "Chờ nhặt & đóng gói" },
  { id: "packed_video", label: "Đã quay video 5 bước" },
  { id: "handed_over", label: "Đã giao ĐVVC" },
  { id: "sla_risk", label: "Nguy cơ trễ SLA" },
];

const ORDER_STAGE_BADGE: Record<WarehouseOrderStage, string> = {
  waiting_pack: "border-hairline/60 bg-raised text-ink",
  packed_video: "border-accent/40 bg-accent/15 text-accent-text font-semibold",
  handed_over: "border-success/40 bg-success/15 text-success font-semibold",
  sla_risk: "border-danger/60 bg-danger/15 text-danger font-semibold",
};

const RETURN_REASON_OPTIONS: ReadonlyArray<{ id: WarehouseReturnReason; label: string }> = [
  { id: "bom_nguyen_seal", label: "Bom hàng · Nguyên seal" },
  { id: "damaged_leak", label: "Móp vỡ / Rò rỉ vận chuyển" },
  { id: "broken_seal", label: "Rách seal / Thủng vỉ / Đã mở" },
  { id: "wrong_or_swap", label: "Sai hàng / Nghi tráo hàng" },
  { id: "allergy_p0", label: "Khách báo kích ứng / P0" },
];

const RETURN_DECISION_OPTIONS: ReadonlyArray<{ id: WarehouseReturnDecision; label: string }> = [
  { id: "restock_pending_qc", label: "Chờ QC nhập lại kho bán" },
  { id: "quarantine_locked", label: "CÁCH LY · CẤM NHẬP BÁN" },
  { id: "claim_submitted", label: "Đã khiếu nại sàn (Cách ly)" },
];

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

export function WarehouseProWorkspace({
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
  const ctx = useMemo(() => detectWarehouseBotContext(botMeta), [botMeta]);

  const [view, setView] = useState<WarehouseTab>("lots");
  const [studio, setStudio] = useState<WarehouseStudioState>(() =>
    readLocalWarehouseStudioState(bot.id, botMeta),
  );
  const [fefoFilter, setFefoFilter] = useState<
    "all" | FefoTier | "low_stock" | "in_stock" | "out_of_stock"
  >("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [visibleLimit, setVisibleLimit] = useState(100);
  const [alertDismissedKey, setAlertDismissedKey] = useState("");
  const [addingLot, setAddingLot] = useState(false);
  const [addingOrder, setAddingOrder] = useState(false);
  const [addingReturn, setAddingReturn] = useState(false);

  const defaultExpiry = useMemo(() => {
    if (ctx.industry === "general") return "";
    const d = new Date();
    d.setUTCMonth(d.getUTCMonth() + 14);
    return d.toISOString().slice(0, 10);
  }, [ctx.industry]);

  const [newLot, setNewLot] = useState({
    skuCode: "",
    skuName: "",
    spec: "",
    batchNo: "",
    expiryDate: defaultExpiry,
    posStock: 30,
    channelStock: 30,
    reservedOrders: 0,
    dailySalesAvg: 3,
    leadTimeDays: 4,
    note: "",
  });

  const [newOrder, setNewOrder] = useState({
    orderCode: "",
    skuSummary: "",
    suggestedBatch: "",
    cutoffSla: "Hôm nay · 17:00",
    carrier: ctx.platform === "shopee" ? "SPX Express" : "J&T Express",
    stage: "waiting_pack" as WarehouseOrderStage,
    packVideoRef: "",
  });

  const [newReturn, setNewReturn] = useState({
    orderCode: "",
    returnTracking: "",
    skuAndBatch: "",
    reason: "broken_seal" as WarehouseReturnReason,
    sealIntact: false,
    unboxVideoRef: "",
    claimDeadlineNote: `Khiếu nại trong ${ctx.claimWindowLabel}`,
  });

  const [toast, setToast] = useState("");
  const saveTimerRef = useRef<number | null>(null);
  const pendingSaveRef = useRef<{
    botId: string;
    botName: string;
    botMeta: { name?: string; title?: string; soul?: string };
    state: WarehouseStudioState;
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
      stateToSave: WarehouseStudioState,
    ) =>
      api(`/api/bots/${encodeURIComponent(targetBotId)}/memory/file`, {
        method: "PUT",
        body: JSON.stringify({
          path: WAREHOUSE_MEMORY_PATH,
          text: serializeWarehouseMemoryDoc(targetBotName, stateToSave, targetMeta),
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
    (nextState: WarehouseStudioState, immediate = false) => {
      writeLocalWarehouseStudioState(bot.id, nextState);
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
    (prompt: string, nextStateOverride?: WarehouseStudioState) => {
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
          `/api/bots/${encodeURIComponent(bot.id)}/memory/file?path=${encodeURIComponent(WAREHOUSE_MEMORY_PATH)}`,
          { background: true },
        );
        if (doc?.text) {
          const parsed = parseWarehouseMemoryDoc(doc.text, botMeta);
          if (parsed) {
            setStudio(parsed);
            writeLocalWarehouseStudioState(bot.id, parsed);
            if (notify) flashToast("Đã đồng bộ dữ liệu tồn kho, đơn hàng & hàng hoàn mới nhất từ máy chủ.");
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
    setStudio(readLocalWarehouseStudioState(bot.id, botMeta));
    setFefoFilter("all");
    setSearchQuery("");
    void fetchFromServerMemory(false);
    return () => {
      void flushPendingSave();
    };
  }, [bot.id, botMeta, fetchFromServerMemory, flushPendingSave]);

  const updateStudio = (updater: (prev: WarehouseStudioState) => WarehouseStudioState) => {
    setStudio((prev) => {
      const next = updater(prev);
      void syncToServerMemory(next, false);
      return next;
    });
  };

  const patchRules = (patch: Partial<WarehouseRulesConfig>) => {
    updateStudio((prev) => {
      const merged: WarehouseRulesConfig = { ...prev.rules, ...patch };
      merged.packingSopLocked = buildEffectivePackingRules(ctx, merged.customWarehouseNote);
      return { ...prev, rules: merged };
    });
  };

  const usesExpiryTracking = useMemo(
    () => ctx.industry !== "general" || studio.lots.some((l) => Boolean(l.expiryDate.trim())),
    [ctx.industry, studio.lots],
  );

  const evaluatedLots = useMemo(
    () =>
      studio.lots.map((lot) => {
        const fefo = evaluateFefoLot(lot.expiryDate, ctx);
        const metrics = computeLotInventoryMetrics(lot, fefo, studio.rules.saleMultiplier);
        const effectiveStock = lotEffectiveStock(lot);
        const isLowStock = effectiveStock < studio.rules.lowStockThreshold;
        return { lot, fefo, metrics, effectiveStock, isLowStock };
      }),
    [ctx, studio.lots, studio.rules.lowStockThreshold, studio.rules.saleMultiplier],
  );

  const filteredLots = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return evaluatedLots.filter(({ lot, fefo, metrics, isLowStock }) => {
      if (fefoFilter === "low_stock" && !isLowStock) return false;
      if (fefoFilter === "in_stock" && metrics.sellableStock <= 0) return false;
      if (fefoFilter === "out_of_stock" && metrics.sellableStock > 0) return false;
      if (
        fefoFilter !== "all" &&
        fefoFilter !== "low_stock" &&
        fefoFilter !== "in_stock" &&
        fefoFilter !== "out_of_stock" &&
        fefo.tier !== fefoFilter
      ) {
        return false;
      }
      if (
        q &&
        !lot.skuName.toLowerCase().includes(q) &&
        !lot.skuCode.toLowerCase().includes(q) &&
        !lot.batchNo.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [evaluatedLots, fefoFilter, searchQuery]);

  const visibleLots = useMemo(
    () => filteredLots.slice(0, visibleLimit),
    [filteredLots, visibleLimit],
  );

  const inStockCount = useMemo(
    () => evaluatedLots.filter((item) => item.metrics.sellableStock > 0).length,
    [evaluatedLots],
  );
  const outOfStockCount = useMemo(
    () => evaluatedLots.filter((item) => item.metrics.sellableStock === 0).length,
    [evaluatedLots],
  );

  const totalSellable = useMemo(
    () => evaluatedLots.reduce((sum, item) => sum + item.metrics.sellableStock, 0),
    [evaluatedLots],
  );
  const redLots = useMemo(
    () => evaluatedLots.filter((item) => item.fefo.tier === "red"),
    [evaluatedLots],
  );
  const orangeLots = useMemo(
    () => evaluatedLots.filter((item) => item.fefo.tier === "orange"),
    [evaluatedLots],
  );
  const lowStockLots = useMemo(
    () => evaluatedLots.filter((item) => item.isLowStock),
    [evaluatedLots],
  );
  const pendingOrderCount = useMemo(
    () => studio.orders.filter((o) => o.stage === "waiting_pack" || o.stage === "sla_risk").length,
    [studio.orders],
  );
  const slaRiskOrders = useMemo(
    () => studio.orders.filter((o) => o.stage === "sla_risk"),
    [studio.orders],
  );
  const quarantinedReturnCount = useMemo(
    () => studio.returns.filter((r) => r.decision !== "restock_pending_qc").length,
    [studio.returns],
  );

  const hasDemoLots = useMemo(() => studio.lots.some((l) => l.demo), [studio.lots]);
  const hasDemoOrders = useMemo(() => studio.orders.some((o) => o.demo), [studio.orders]);
  const hasDemoReturns = useMemo(() => studio.returns.some((r) => r.demo), [studio.returns]);

  const effectivePackingRules = useMemo(
    () => buildEffectivePackingRules(ctx, studio.rules.customWarehouseNote),
    [ctx, studio.rules.customWarehouseNote],
  );

  const handleAddLot = () => {
    const cleanName = newLot.skuName.trim();
    const cleanCode = newLot.skuCode.trim() || `SKU-${Date.now().toString(36).toUpperCase().slice(-4)}`;
    const cleanBatch = newLot.batchNo.trim() || (usesExpiryTracking ? "" : cleanCode);
    if (!cleanName || (usesExpiryTracking && !cleanBatch)) {
      flashToast(
        usesExpiryTracking
          ? "Vui lòng nhập Tên sản phẩm và Số lô (Batch)."
          : "Vui lòng nhập Tên sản phẩm / Phân loại.",
      );
      return;
    }
    const created: WarehouseLot = {
      id: `lot-${Date.now().toString(36)}`,
      skuCode: cleanCode,
      skuName: cleanName,
      spec: newLot.spec.trim() || "Tiêu chuẩn",
      batchNo: (cleanBatch || cleanCode).toUpperCase(),
      expiryDate: newLot.expiryDate,
      posStock: newLot.posStock,
      channelStock: newLot.channelStock,
      reservedOrders: newLot.reservedOrders,
      dailySalesAvg: newLot.dailySalesAvg,
      leadTimeDays: Math.max(1, newLot.leadTimeDays),
      note: newLot.note.trim() || "Thêm thủ công",
    };
    updateStudio((prev) => ({ ...prev, lots: [created, ...prev.lots] }));
    setAddingLot(false);
    setNewLot({
      skuCode: "",
      skuName: "",
      spec: "",
      batchNo: "",
      expiryDate: defaultExpiry,
      posStock: 30,
      channelStock: 30,
      reservedOrders: 0,
      dailySalesAvg: 3,
      leadTimeDays: 4,
      note: "",
    });
    flashToast(`Đã thêm lô ${created.batchNo} (${created.skuName}).`);
  };

  const handlePatchLot = (id: string, patch: Partial<WarehouseLot>) => {
    updateStudio((prev) => ({
      ...prev,
      lots: prev.lots.map((l) => (l.id === id ? { ...l, ...patch, demo: undefined } : l)),
    }));
  };

  const handleRemoveLot = (id: string) => {
    updateStudio((prev) => ({ ...prev, lots: prev.lots.filter((l) => l.id !== id) }));
  };

  const handleClearDemoLots = () => {
    updateStudio((prev) => ({ ...prev, lots: prev.lots.filter((l) => !l.demo) }));
    flashToast("Đã xóa các lô hàng minh họa.");
  };

  const handleAddOrder = () => {
    const cleanOrder = newOrder.orderCode.trim();
    if (!cleanOrder) {
      flashToast("Vui lòng nhập Mã đơn hàng cần theo dõi SLA.");
      return;
    }
    const autoBatch =
      newOrder.suggestedBatch.trim() ||
      suggestFefoBatchForLots(studio.lots, ctx, newOrder.skuSummary);
    const created: WarehouseSlaOrder = {
      id: `ord-${Date.now().toString(36)}`,
      orderCode: cleanOrder.toUpperCase(),
      skuSummary: newOrder.skuSummary.trim() || "Sản phẩm gian hàng",
      suggestedBatch: autoBatch,
      cutoffSla: newOrder.cutoffSla.trim() || "Hôm nay · 17:00",
      carrier: newOrder.carrier.trim() || "ĐVVC Sàn",
      stage: newOrder.stage,
      packVideoRef: newOrder.packVideoRef.trim() || "Chờ quay 5 bước",
    };
    updateStudio((prev) => ({ ...prev, orders: [created, ...prev.orders] }));
    setAddingOrder(false);
    setNewOrder({
      orderCode: "",
      skuSummary: "",
      suggestedBatch: "",
      cutoffSla: "Hôm nay · 17:00",
      carrier: ctx.platform === "shopee" ? "SPX Express" : "J&T Express",
      stage: "waiting_pack",
      packVideoRef: "",
    });
    flashToast(`Đã thêm đơn ${created.orderCode} vào bảng SLA.`);
  };

  const handlePatchOrder = (id: string, patch: Partial<WarehouseSlaOrder>) => {
    updateStudio((prev) => ({
      ...prev,
      orders: prev.orders.map((o) => (o.id === id ? { ...o, ...patch, demo: undefined } : o)),
    }));
  };

  const handleRemoveOrder = (id: string) => {
    updateStudio((prev) => ({ ...prev, orders: prev.orders.filter((o) => o.id !== id) }));
  };

  const handleClearDemoOrders = () => {
    updateStudio((prev) => ({ ...prev, orders: prev.orders.filter((o) => !o.demo) }));
    flashToast("Đã xóa các đơn hàng minh họa.");
  };

  const handleAddReturn = () => {
    const cleanCode = newReturn.orderCode.trim();
    if (!cleanCode) {
      flashToast("Vui lòng nhập Mã đơn hàng hoàn.");
      return;
    }
    const unsafe = isUnsafeReturnForRestock(newReturn.reason, newReturn.sealIntact);
    const created: WarehouseReturnCase = enforceReturnQuarantine({
      id: `ret-${Date.now().toString(36)}`,
      orderCode: cleanCode.toUpperCase(),
      returnTracking: newReturn.returnTracking.trim() || "Chưa nhập MVĐ hoàn",
      skuAndBatch: newReturn.skuAndBatch.trim() || "Sản phẩm hoàn về",
      reason: newReturn.reason,
      sealIntact: newReturn.sealIntact,
      decision: unsafe ? "quarantine_locked" : "restock_pending_qc",
      unboxVideoRef: newReturn.unboxVideoRef.trim() || "Chờ video khui 6 mặt",
      claimDeadlineNote: newReturn.claimDeadlineNote.trim() || `Hạn ${ctx.claimWindowLabel}`,
    });
    updateStudio((prev) => ({ ...prev, returns: [created, ...prev.returns] }));
    setAddingReturn(false);
    setNewReturn({
      orderCode: "",
      returnTracking: "",
      skuAndBatch: "",
      reason: "broken_seal",
      sealIntact: false,
      unboxVideoRef: "",
      claimDeadlineNote: `Khiếu nại trong ${ctx.claimWindowLabel}`,
    });
    flashToast(
      unsafe
        ? `Đã ghi nhận kiện hoàn ${created.orderCode} và tự động KHÓA CÁCH LY an toàn.`
        : `Đã ghi nhận kiện hoàn ${created.orderCode} (chờ QC kiểm seal).`,
    );
  };

  const handlePatchReturn = (id: string, patch: Partial<WarehouseReturnCase>) => {
    updateStudio((prev) => ({
      ...prev,
      returns: prev.returns.map((r) => {
        if (r.id !== id) return r;
        const merged = { ...r, ...patch, demo: undefined };
        if (patch.reason && patch.reason !== "bom_nguyen_seal" && patch.sealIntact === undefined) {
          merged.sealIntact = false;
        }
        return enforceReturnQuarantine(merged);
      }),
    }));
  };

  const handleRemoveReturn = (id: string) => {
    updateStudio((prev) => ({ ...prev, returns: prev.returns.filter((r) => r.id !== id) }));
  };

  const handleClearDemoReturns = () => {
    updateStudio((prev) => ({ ...prev, returns: prev.returns.filter((r) => !r.demo) }));
    flashToast("Đã xóa các kiện hoàn minh họa.");
  };

  const handleResetDefaults = () => {
    const fresh = createDefaultWarehouseStudioState(botMeta);
    updateStudio(() => fresh);
    flashToast("Đã khôi phục bộ dữ liệu mẫu Kho Vận mặc định.");
  };

  const handleScanStockFromShop = () => {
    const portal =
      ctx.platform === "shopee" ? "Kênh Người Bán Shopee (Quản lý Sản phẩm & Tồn kho)" : "TikTok Shop Seller Center (Quản lý Sản phẩm & Kho)";
    dispatchPromptWithFlush(
      `[QUY CHẾ ĐỌC JSON SIÊU TIẾT KIỆM TOKEN — CẤM LẬT TRANG CHỤP SNAPSHOT]\nHãy chạy node .agents/skills/warehouse-studio-sync/scripts/warehouse-studio.mjs summary để đọc ngưỡng cảnh báo tồn (< ${studio.rules.lowStockThreshold}) từ ${WAREHOUSE_MEMORY_PATH}. Sau đó mở trình duyệt ${portal} đang đăng nhập của gian hàng:\n1) Chạy node .agents/skills/warehouse-studio-sync/scripts/warehouse-studio.mjs browser-hook lấy mã JS gắn qua agent_browser_eval ({ world: "page" }), rồi gọi window.__BMB_DRAIN__("") / window.__BMB_FETCH_JSON__(url) / window.__BMB_DOM_JSON__(150) để đọc thẳng dữ liệu JSON danh sách sản phẩm & tồn kho (nếu shop > 200 SKU thì ưu tiên bấm Xuất file Excel/CSV của sàn rồi chạy warehouse-studio.mjs import-csv <file> — TUYỆT ĐỐI KHÔNG bấm lật từng trang kèm agent_browser_snapshot).\n2) Gom toàn bộ dữ liệu tồn kho & đơn chờ giao ghi 1 lần duy nhất qua node .agents/skills/warehouse-studio-sync/scripts/warehouse-studio.mjs batch-json (hoặc upsert-lot).`,
    );
  };

  const handleDraftLockRedOrangeLots = () => {
    const risky = evaluatedLots.filter((x) => x.fefo.tier === "red" || x.fefo.tier === "orange");
    if (risky.length === 0) {
      flashToast("Hiện tất cả các lô đều đang ở ngưỡng Xanh / Vàng an toàn.");
      return;
    }
    const listText = risky
      .map(
        ({ lot, fefo }) =>
          `- ${lot.skuName} (${lot.spec}) · Lô ${lot.batchNo} · HSD ${lot.expiryDate} (${fefo.label}) · Tồn sàn ${lot.channelStock}`,
      )
      .join("\n");
    dispatchPromptWithFlush(
      `Trên Bảng Kho Vận hiện có ${risky.length} lô chạm ngưỡng cảnh báo FEFO (ngưng xuất < ${ctx.redStopMonths} tháng, cận date < ${ctx.orangeWarnMonths} tháng):\n${listText}\n\nHãy lập phương án Bản nháp (--draft) khóa tồn các lô ĐỎ khỏi sàn, đề xuất hướng xả/thông báo rõ HSD cho lô CAM và gửi thông báo phối hợp sang ${ctx.cskhBotMention} (tuyệt đối không tự sửa tồn trực tiếp khi chủ shop chưa xác nhận).`,
    );
  };

  const handleSyncCrossChannelBuffer = () => {
    if (!ctx.peerWarehouseBotMention) return;
    const preview = evaluatedLots.slice(0, 25);
    const moreNote =
      evaluatedLots.length > 25 ? `\n... (và ${evaluatedLots.length - 25} mã khác trong ${WAREHOUSE_MEMORY_PATH})` : "";
    const summaryLines =
      preview
        .map(
          ({ lot, metrics }) =>
            `- ${lot.skuCode} (${lot.skuName}): Tồn POS=${lot.posStock}, Tồn sàn=${lot.channelStock}, Khả dụng=${metrics.sellableStock}`,
        )
        .join("\n") + moreNote;
    dispatchPromptWithFlush(
      `Hãy dùng coordinate_bots trao đổi ngay với đồng đội ${ctx.peerWarehouseBotMention} để đối chiếu tồn kho POS dùng chung đa sàn (ngưỡng cảnh báo < ${studio.rules.lowStockThreshold} phải giữ đệm ${studio.rules.crossChannelBufferPerSite} đơn vị/sàn chống bán âm kho):\n${summaryLines}\n\nLập phương án cân đối tồn đệm 2 sàn ở chế độ Bản nháp (--draft) trình chủ shop phê duyệt.`,
    );
  };

  const handleScanSlaOrders = () => {
    const portal =
      ctx.platform === "shopee"
        ? "Kênh Người Bán Shopee (Quản lý Vận chuyển / Chờ lấy hàng)"
        : "TikTok Shop Seller Center (Đơn hàng chờ xử lý / Sắp trễ hạn SLA)";
    dispatchPromptWithFlush(
      `[QUY CHẾ ĐỌC JSON SIÊU TIẾT KIỆM TOKEN — CẤM LẬT TRANG CHỤP SNAPSHOT]\nHãy mở trình duyệt ${portal} đang đăng nhập của gian hàng (${ctx.slaBadgeLabel}; Cut-off: ${studio.rules.cutoffTimeNote}), gắn mã JS từ warehouse-studio.mjs browser-hook qua agent_browser_eval ({ world: "page" }) và dùng window.__BMB_DRAIN__("") / window.__BMB_DOM_JSON__(150) để đọc JSON toàn bộ đơn chờ đóng gói hoặc sắp chạm hạn bàn giao ĐVVC, rồi cập nhật 1 lần lên Tab 2 qua node .agents/skills/warehouse-studio-sync/scripts/warehouse-studio.mjs batch-json (hoặc upsert-order).`,
    );
  };

  const handleSendZaloUrgentAlert = () => {
    const sampleLow = lowStockLots
      .slice(0, 15)
      .map((x) => `${x.lot.skuName} [Tồn ${x.effectiveStock}]`)
      .join(", ");
    const extraLow = lowStockLots.length > 15 ? ` và ${lowStockLots.length - 15} mã khác` : "";
    const lowText =
      lowStockLots.length > 0
        ? `Mã sắp đứt hàng (< ${studio.rules.lowStockThreshold}, tổng ${lowStockLots.length} mã): ${sampleLow}${extraLow}.`
        : "Tồn kho chưa có mã dưới ngưỡng khẩn.";
    const slaText =
      slaRiskOrders.length > 0
        ? `Đơn nguy cơ trễ hạn SLA (${slaRiskOrders.length} đơn): ${slaRiskOrders.slice(0, 15).map((o) => `${o.orderCode} (${o.cutoffSla})`).join(", ")}.`
        : `Đơn chờ đóng bàn giao trong ca: ${pendingOrderCount} đơn.`;
    dispatchPromptWithFlush(
      `Hãy dùng coordinate_bots bắn ngay cảnh báo vận hành kho khẩn cấp sang ${ctx.zaloAlertBotMention} cho gian hàng ${ctx.brandLabel}:\n- ${slaText}\n- ${lowText}`,
    );
  };

  const handleScanReturnsFromShop = () => {
    const portal =
      ctx.platform === "shopee"
        ? "Kênh Người Bán Shopee (Trả hàng / Hoàn tiền / Khiếu nại ĐVVC)"
        : "TikTok Shop Seller Center (Đơn hoàn trả / Khiếu nại vận chuyển)";
    const quarantineNote =
      ctx.industry === "general"
        ? "kiểm tra ngoại quan/tem mác và khóa quarantine_locked nếu kiện hàng móp vỡ hư hỏng hoặc nghi bị tráo"
        : "mọi kiện rách seal / móp vỡ / kích ứng bắt buộc khóa trạng thái quarantine_locked — cấm nhập lại kho bán";
    dispatchPromptWithFlush(
      `[QUY CHẾ ĐỌC JSON SIÊU TIẾT KIỆM TOKEN — CẤM LẬT TRANG CHỤP SNAPSHOT]\nHãy mở trình duyệt ${portal} của gian hàng, gắn mã JS từ warehouse-studio.mjs browser-hook qua agent_browser_eval ({ world: "page" }) và đọc JSON danh sách đơn hoàn trả / giao thất bại mới nhất qua window.__BMB_DRAIN__("") / window.__BMB_DOM_JSON__(100), phân loại tình trạng kiện hoàn (${quarantineNote}) rồi ghi 1 lần lên Tab 3 qua node .agents/skills/warehouse-studio-sync/scripts/warehouse-studio.mjs batch-json (hoặc upsert-return).`,
    );
  };

  const handleClaimReturnOnPlatform = (ret: WarehouseReturnCase) => {
    dispatchPromptWithFlush(
      `Hãy chuẩn bị hồ sơ khiếu nại đền bù trên sàn ở chế độ Bản nháp (--draft) trong khung hạn ${ctx.claimWindowLabel} cho kiện hoàn:\n- Mã đơn: ${ret.orderCode} · MVĐ hoàn: ${ret.returnTracking}\n- Sản phẩm & Lô: ${ret.skuAndBatch}\n- Lý do / Lỗi ghi nhận: ${RETURN_REASON_OPTIONS.find((x) => x.id === ret.reason)?.label ?? ret.reason}\n- Mã Video khui kiện 6 mặt: ${ret.unboxVideoRef}\nHãy đối chiếu thêm mã video đóng gói gốc 5 bước của đơn ${ret.orderCode} và soạn sẵn nội dung biểu mẫu khiếu nại cho chủ shop bấm nộp.`,
    );
  };

  const handleNotifyCskhForReturn = (ret: WarehouseReturnCase) => {
    const urgentTag = ret.reason === "allergy_p0" ? " [KHẨN CẤP P0 — KHÁCH BÁO KÍCH ỨNG/PHẢN ỨNG]" : "";
    dispatchPromptWithFlush(
      `Hãy dùng coordinate_bots báo ngay cho đồng đội ${ctx.cskhBotMention} cùng phòng${urgentTag}:\n- Kiện hoàn đơn ${ret.orderCode} (${ret.skuAndBatch}) · Tình trạng: ${RETURN_REASON_OPTIONS.find((x) => x.id === ret.reason)?.label ?? ret.reason} (${ret.sealIntact ? "Nguyên seal" : "Đã mất seal — Đã khóa cách ly cấm nhập lại bán"}).\n- Nhờ CSKH phối hợp chăm sóc khách trên chat sàn (tuân thủ tường lửa Vùng B) và lưu ý kiểm tra phản hồi cùng lô hàng.`,
    );
  };

  return (
    <main
      data-bot-tool="warehouse-management"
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
            aria-label="Phân hệ Kho Vận"
          >
            <button
              type="button"
              role="tab"
              aria-selected={view === "lots"}
              onClick={() => setView("lots")}
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium whitespace-nowrap transition-colors",
                view === "lots" ? "bg-success text-success-ink font-semibold" : "text-ink-secondary hover:text-ink",
              )}
            >
              <Boxes size={13} />
              {usesExpiryTracking
                ? `Tồn Kho Lô & FEFO (${numFmt.format(studio.lots.length)})`
                : `Tồn Kho & Phân Loại (${numFmt.format(studio.lots.length)})`}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={view === "orders"}
              onClick={() => setView("orders")}
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium whitespace-nowrap transition-colors",
                view === "orders" ? "bg-success text-success-ink font-semibold" : "text-ink-secondary hover:text-ink",
              )}
            >
              <Truck size={13} />
              Đơn Chờ Giao & SLA ({studio.orders.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={view === "returns"}
              onClick={() => setView("returns")}
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium whitespace-nowrap transition-colors",
                view === "returns" ? "bg-success text-success-ink font-semibold" : "text-ink-secondary hover:text-ink",
              )}
            >
              <ShieldAlert size={13} />
              Hàng Hoàn & Đóng Gói ({studio.returns.length})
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

          {view === "lots" && (
            <div className="flex flex-col gap-3.5">
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <KpiCard
                  label="Tổng tồn khả dụng trên sàn"
                  value={`${numFmt.format(totalSellable)} đv`}
                  hint={
                    usesExpiryTracking
                      ? `Theo dõi ${numFmt.format(studio.lots.length)} lô FEFO (đã trừ đơn chờ & lô khóa)`
                      : `Theo dõi ${numFmt.format(studio.lots.length)} mã SKU / phân loại (đã trừ đơn chờ)`
                  }
                  tone="success"
                />
                {usesExpiryTracking ? (
                  <KpiCard
                    label="Cảnh báo hạn dùng (FEFO)"
                    value={`${redLots.length} Đỏ · ${orangeLots.length} Cam`}
                    hint={`Chuẩn ngành: Ngưng xuất khi HSD < ${ctx.redStopMonths} tháng`}
                    tone={redLots.length > 0 ? "danger" : orangeLots.length > 0 ? "warning" : "ink"}
                  />
                ) : (
                  <KpiCard
                    label="Trạng thái mở bán SKU"
                    value={`${numFmt.format(inStockCount)} còn · ${numFmt.format(outOfStockCount)} hết`}
                    hint="Tự động mở bán không ràng buộc hạn sử dụng"
                    tone={outOfStockCount > 0 ? "warning" : "success"}
                  />
                )}
                <KpiCard
                  label={`Mã tồn thấp (< ${studio.rules.lowStockThreshold})`}
                  value={`${numFmt.format(lowStockLots.length)} mã`}
                  hint={
                    ctx.peerWarehouseBotMention
                      ? `Đa sàn: Giữ đệm ${studio.rules.crossChannelBufferPerSite}/sàn khi < ${studio.rules.lowStockThreshold}`
                      : "Cảnh báo đặt hàng bổ sung trước điểm ROP"
                  }
                  tone={lowStockLots.length > 0 ? "warning" : "ink"}
                />
                <KpiCard
                  label="Đơn chờ đóng & Cách ly hoàn"
                  value={`${pendingOrderCount} đơn · ${quarantinedReturnCount} cách ly`}
                  hint={
                    slaRiskOrders.length > 0
                      ? `Khẩn: ${slaRiskOrders.length} đơn nguy cơ trễ hạn SLA!`
                      : ctx.slaBadgeLabel
                  }
                  tone={slaRiskOrders.length > 0 ? "danger" : "ink"}
                />
              </div>

              {(redLots.length > 0 || lowStockLots.length > 0) &&
                alertDismissedKey !== `${redLots.length}:${lowStockLots.length}` && (
                  <div
                    role="alert"
                    className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-hairline/60 bg-raised/70 px-3.5 py-2 text-[12px] text-ink"
                  >
                    <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="inline-flex items-center gap-1.5 font-medium text-warning">
                        <AlertTriangle size={14} className="shrink-0" />
                        Cần lưu ý:
                      </span>
                      {redLots.length > 0 && (
                        <span className="inline-flex flex-wrap items-center gap-1.5 text-ink-secondary">
                          <span>
                            <strong className="text-danger">{numFmt.format(redLots.length)} lô</strong> chạm ngưỡng HSD Đỏ (&lt; {ctx.redStopMonths} tháng) đã khóa xuất
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setFefoFilter("red");
                              setVisibleLimit(100);
                            }}
                            className="rounded-full border border-danger/40 bg-danger/10 px-2 py-0.5 text-[11px] font-medium text-danger hover:bg-danger/20"
                          >
                            Xem lô Đỏ
                          </button>
                        </span>
                      )}
                      {lowStockLots.length > 0 && (
                        <span className="inline-flex flex-wrap items-center gap-1.5 text-ink-secondary">
                          <span>
                            <strong className="text-ink">{numFmt.format(lowStockLots.length)} mã</strong> có tồn thực tế &lt; {studio.rules.lowStockThreshold}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setFefoFilter(fefoFilter === "low_stock" ? "all" : "low_stock");
                              setVisibleLimit(100);
                            }}
                            className="rounded-full border border-hairline/60 bg-card px-2.5 py-0.5 text-[11px] font-medium text-ink hover:bg-ink/[0.06]"
                          >
                            {fefoFilter === "low_stock" ? "Hiện tất cả mã" : "Lọc mã tồn thấp"}
                          </button>
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setAlertDismissedKey(`${redLots.length}:${lowStockLots.length}`)}
                      title="Ẩn thanh thông báo này"
                      aria-label="Ẩn thanh thông báo này"
                      className="inline-flex size-6 shrink-0 items-center justify-center rounded-md text-ink-tertiary hover:bg-ink/[0.06] hover:text-ink"
                    >
                      <X size={13} />
                    </button>
                  </div>
                )}

              <section className="rounded-2xl border border-hairline/50 bg-card p-4 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div>
                    <h2 className="text-[14px] font-semibold text-ink">
                      {usesExpiryTracking
                        ? "Bảng Tồn Kho Theo Lô, Hạn Sử Dụng (FEFO) & Dự Báo Đứt Hàng (DOI / ROP)"
                        : "Bảng Quản Lý Tồn Kho SKU, Phân Loại & Dự Báo Đứt Hàng (DOI / ROP)"}
                    </h2>
                    <p className="text-[12px] text-ink-secondary">
                      {usesExpiryTracking
                        ? "Lô hết hạn trước xuất trước (FEFO). Sửa trực tiếp Hạn dùng, Tồn POS, Tồn sàn trên từng dòng để tự động tính lại số ngày đủ bán (DOI)."
                        : "Sửa trực tiếp Tồn POS, Tồn sàn, Đơn TB/ngày trên từng dòng để tự động tính tồn khả dụng và số ngày đủ bán (DOI)."}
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
                      onClick={handleScanStockFromShop}
                      className="inline-flex h-8 items-center gap-1.5 rounded-full bg-accent px-3.5 text-[12px] font-semibold text-accent-ink hover:opacity-90"
                    >
                      <Search size={13} />
                      Giao AI quét tồn kho từ Gian hàng
                    </button>
                    {ctx.peerWarehouseBotMention && (
                      <button
                        type="button"
                        onClick={handleSyncCrossChannelBuffer}
                        className="inline-flex h-8 items-center gap-1.5 rounded-full border border-success/40 bg-success/15 px-3 text-[12px] font-semibold text-success hover:bg-success/25"
                      >
                        <ArrowLeftRight size={13} />
                        Cân đối tồn đệm 2 sàn
                      </button>
                    )}
                    {usesExpiryTracking && (
                      <button
                        type="button"
                        onClick={handleDraftLockRedOrangeLots}
                        className="inline-flex h-8 items-center gap-1.5 rounded-full border border-warning/40 bg-warning/10 px-3 text-[12px] font-medium text-warning hover:opacity-90"
                      >
                        <FileWarning size={13} />
                        Xử lý lô Cận date / Đỏ ({redLots.length + orangeLots.length})
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setAddingLot((v) => !v)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-full border border-hairline/50 bg-raised px-3 text-[12px] font-medium text-ink hover:bg-raised-hover"
                    >
                      <Plus size={13} />
                      {usesExpiryTracking ? "Thêm lô" : "Thêm SKU"}
                    </button>
                    {hasDemoLots && (
                      <button
                        type="button"
                        onClick={handleClearDemoLots}
                        className="inline-flex h-8 items-center gap-1.5 rounded-full border border-hairline/50 bg-raised px-3 text-[12px] font-medium text-ink-secondary hover:bg-raised-hover hover:text-ink"
                      >
                        <Trash2 size={13} />
                        Xóa lô mẫu
                      </button>
                    )}
                  </div>
                </div>

                {addingLot && (
                  <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-hairline/50 bg-inset/70 p-3 sm:grid-cols-2 lg:grid-cols-4">
                    <input
                      type="text"
                      placeholder="Tên sản phẩm (vd: Áo sơ mi trắng Size M)"
                      value={newLot.skuName}
                      onChange={(e) => setNewLot({ ...newLot, skuName: e.target.value })}
                      className={fieldCls}
                    />
                    <input
                      type="text"
                      placeholder="Mã SKU (vd: SP-A01-M)"
                      value={newLot.skuCode}
                      onChange={(e) => setNewLot({ ...newLot, skuCode: e.target.value })}
                      className={fieldCls}
                    />
                    <input
                      type="text"
                      placeholder="Quy cách / Dung tích (vd: Tuýp 50ml)"
                      value={newLot.spec}
                      onChange={(e) => setNewLot({ ...newLot, spec: e.target.value })}
                      className={fieldCls}
                    />
                    <input
                      type="text"
                      placeholder="Số lô / Đợt nhập (vd: LOT-2608A)"
                      value={newLot.batchNo}
                      onChange={(e) => setNewLot({ ...newLot, batchNo: e.target.value })}
                      className={fieldCls}
                    />
                    <label className="block min-w-0">
                      <span className="mb-1 block text-[11.5px] text-ink-secondary">Hạn sử dụng (EXP)</span>
                      <input
                        type="date"
                        value={newLot.expiryDate}
                        onChange={(e) => setNewLot({ ...newLot, expiryDate: e.target.value })}
                        className={fieldCls}
                      />
                    </label>
                    <label className="block min-w-0">
                      <span className="mb-1 block text-[11.5px] text-ink-secondary">Tồn kho POS tổng</span>
                      <input
                        type="number"
                        min={0}
                        value={newLot.posStock}
                        onChange={(e) => setNewLot({ ...newLot, posStock: parseNum(e.target.value) })}
                        className={fieldCls}
                      />
                    </label>
                    <label className="block min-w-0">
                      <span className="mb-1 block text-[11.5px] text-ink-secondary">Tồn phân bổ sàn này</span>
                      <input
                        type="number"
                        min={0}
                        value={newLot.channelStock}
                        onChange={(e) => setNewLot({ ...newLot, channelStock: parseNum(e.target.value) })}
                        className={fieldCls}
                      />
                    </label>
                    <div className="flex items-end gap-2">
                      <button
                        type="button"
                        onClick={handleAddLot}
                        className="h-9 flex-1 rounded-lg bg-success px-3 text-[12px] font-semibold text-success-ink"
                      >
                        {usesExpiryTracking ? "Lưu lô FEFO" : "Lưu SKU"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setAddingLot(false)}
                        className="h-9 rounded-lg border border-hairline/50 bg-card px-3 text-[12px] text-ink-secondary"
                      >
                        Hủy
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                    {(usesExpiryTracking
                      ? ([
                          { id: "all", label: `Tất cả lô (${numFmt.format(evaluatedLots.length)})` },
                          { id: "green", label: `Xanh > 12th (${numFmt.format(evaluatedLots.filter((x) => x.fefo.tier === "green").length)})` },
                          { id: "yellow", label: `Vàng 6–12th (${numFmt.format(evaluatedLots.filter((x) => x.fefo.tier === "yellow").length)})` },
                          { id: "orange", label: `Cam cận date (${numFmt.format(orangeLots.length)})` },
                          { id: "red", label: `Đỏ ngưng xuất (${numFmt.format(redLots.length)})` },
                          { id: "low_stock", label: `Tồn thấp < ${studio.rules.lowStockThreshold} (${numFmt.format(lowStockLots.length)})` },
                        ] as const)
                      : ([
                          { id: "all", label: `Tất cả mã (${numFmt.format(evaluatedLots.length)})` },
                          { id: "in_stock", label: `Đang còn hàng (${numFmt.format(inStockCount)})` },
                          { id: "low_stock", label: `Tồn thấp < ${studio.rules.lowStockThreshold} (${numFmt.format(lowStockLots.length)})` },
                          { id: "out_of_stock", label: `Hết hàng (${numFmt.format(outOfStockCount)})` },
                        ] as const)
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => {
                          setFefoFilter(f.id);
                          setVisibleLimit(100);
                        }}
                        className={cn(
                          "rounded-full px-3 py-1 text-[12px] font-medium whitespace-nowrap transition-colors",
                          fefoFilter === f.id
                            ? "bg-success text-success-ink font-semibold"
                            : "border border-hairline/40 bg-inset text-ink-secondary hover:text-ink",
                        )}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  <div className="relative flex w-full items-center sm:w-64">
                    <Search size={13} className="pointer-events-none absolute left-3 text-ink-tertiary" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => {
                        setSearchQuery(e.target.value);
                        setVisibleLimit(100);
                      }}
                      placeholder={usesExpiryTracking ? "Tìm SKU, tên SP, số lô..." : "Tìm mã SKU, tên SP, phân loại..."}
                      className={cn(fieldCls, "h-8 pl-8 text-[12px]")}
                    />
                  </div>
                </div>

                <div className="overflow-x-auto rounded-xl border border-hairline/50 bg-inset/30">
                  <table className="w-full border-collapse text-left text-[12px]">
                    <thead>
                      <tr className="border-b border-hairline/50 bg-panel/60 text-ink-secondary">
                        <th className="px-3 py-2.5 font-semibold">Sản phẩm & Mã SKU</th>
                        <th className="px-3 py-2.5 font-semibold">Phân loại / Quy cách</th>
                        {usesExpiryTracking && (
                          <>
                            <th className="px-3 py-2.5 font-semibold">Số lô (Batch)</th>
                            <th className="px-3 py-2.5 font-semibold">Hạn dùng (EXP)</th>
                            <th className="px-3 py-2.5 font-semibold">Hạng FEFO</th>
                          </>
                        )}
                        <th className="px-3 py-2.5 text-right font-semibold">Tồn POS</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Tồn Sàn</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Đơn chờ</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Bán TB/ngày</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Khả dụng · DOI</th>
                        <th className="w-9 px-2 py-2.5" />
                      </tr>
                    </thead>
                    <tbody>
                      {filteredLots.length === 0 ? (
                        <tr>
                          <td colSpan={usesExpiryTracking ? 11 : 8} className="px-4 py-8 text-center text-ink-secondary">
                            Chưa có sản phẩm nào khớp bộ lọc. Bấm <strong>Giao AI quét tồn kho từ Gian hàng</strong> hoặc <strong>+ {usesExpiryTracking ? "Thêm lô" : "Thêm SKU"}</strong> để nạp dữ liệu kho.
                          </td>
                        </tr>
                      ) : (
                        visibleLots.map(({ lot, fefo, metrics, isLowStock }) => (
                          <tr key={lot.id} className="border-b border-hairline/40 last:border-b-0 hover:bg-ink/[0.03]">
                            <td className="px-3 py-2.5">
                              <div className="flex items-center gap-1.5 font-semibold text-ink">
                                <span>{lot.skuName}</span>
                                {lot.demo && (
                                  <span className="rounded bg-raised px-1.5 py-0.5 text-[10px] font-normal text-ink-tertiary">
                                    Mẫu
                                  </span>
                                )}
                              </div>
                              <div className="font-mono text-[11px] text-ink-secondary">{lot.skuCode}</div>
                            </td>
                            <td className="px-3 py-2.5 text-ink-secondary">{lot.spec}</td>
                            {usesExpiryTracking && (
                              <>
                                <td className="px-3 py-2.5">
                                  <input
                                    type="text"
                                    aria-label={`Số lô của ${lot.skuName}`}
                                    value={lot.batchNo}
                                    onChange={(e) => handlePatchLot(lot.id, { batchNo: e.target.value.toUpperCase() })}
                                    className="h-7 w-28 rounded-md border border-hairline/50 bg-inset px-2 font-mono text-[11.5px] font-semibold text-ink outline-none focus:border-accent"
                                  />
                                </td>
                                <td className="px-3 py-2.5">
                                  <input
                                    type="date"
                                    aria-label={`Hạn sử dụng lô ${lot.batchNo}`}
                                    value={lot.expiryDate}
                                    onChange={(e) => handlePatchLot(lot.id, { expiryDate: e.target.value })}
                                    className="h-7 rounded-md border border-hairline/50 bg-inset px-2 font-mono text-[11.5px] text-ink outline-none focus:border-accent"
                                  />
                                </td>
                                <td className="px-3 py-2.5">
                                  <span className={cn("inline-flex rounded-full border px-2.5 py-0.5 text-[11px] whitespace-nowrap", FEFO_BADGE[fefo.tier])}>
                                    {fefo.label}
                                  </span>
                                </td>
                              </>
                            )}
                            <td className="px-3 py-2.5 text-right">
                              <input
                                type="number"
                                min={0}
                                aria-label={`Tồn POS của ${lot.skuName}`}
                                value={lot.posStock}
                                onChange={(e) => handlePatchLot(lot.id, { posStock: parseNum(e.target.value) })}
                                className={cn(
                                  "h-7 w-16 rounded-md border bg-inset px-2 text-right font-mono text-[11.5px] font-semibold tabular-nums outline-none",
                                  isLowStock
                                    ? "border-danger/60 text-danger focus:border-danger"
                                    : "border-hairline/50 text-ink focus:border-accent",
                                )}
                              />
                            </td>
                            <td className="px-3 py-2.5 text-right">
                              <input
                                type="number"
                                min={0}
                                aria-label={`Tồn sàn của ${lot.skuName}`}
                                value={lot.channelStock}
                                onChange={(e) => handlePatchLot(lot.id, { channelStock: parseNum(e.target.value) })}
                                className="h-7 w-16 rounded-md border border-hairline/50 bg-inset px-2 text-right font-mono text-[11.5px] tabular-nums text-ink outline-none focus:border-accent"
                              />
                            </td>
                            <td className="px-3 py-2.5 text-right">
                              <input
                                type="number"
                                min={0}
                                aria-label={`Đơn chờ đóng của ${lot.skuName}`}
                                value={lot.reservedOrders}
                                onChange={(e) => handlePatchLot(lot.id, { reservedOrders: parseNum(e.target.value) })}
                                className="h-7 w-14 rounded-md border border-hairline/50 bg-inset px-2 text-right font-mono text-[11.5px] tabular-nums text-ink-secondary outline-none focus:border-accent"
                              />
                            </td>
                            <td className="px-3 py-2.5 text-right">
                              <input
                                type="number"
                                min={0}
                                aria-label={`Đơn trung bình ngày của ${lot.skuName}`}
                                value={lot.dailySalesAvg}
                                onChange={(e) => handlePatchLot(lot.id, { dailySalesAvg: parseNum(e.target.value) })}
                                className="h-7 w-14 rounded-md border border-hairline/50 bg-inset px-2 text-right font-mono text-[11.5px] tabular-nums text-ink-secondary outline-none focus:border-accent"
                              />
                            </td>
                            <td className="px-3 py-2.5 text-right">
                              <div
                                className={cn(
                                  "font-mono text-[12px] font-bold tabular-nums",
                                  !fefo.canSell || metrics.sellableStock === 0 ? "text-danger" : "text-success",
                                )}
                              >
                                {numFmt.format(metrics.sellableStock)} đv
                              </div>
                              <div className="text-[10.5px] text-ink-tertiary">
                                {metrics.doiDays !== null ? `DOI: ${metrics.doiDays} ngày · ROP: ${metrics.rop}` : "Chưa có tốc độ bán"}
                              </div>
                            </td>
                            <td className="px-2 py-2.5">
                              <button
                                type="button"
                                onClick={() => handleRemoveLot(lot.id)}
                                title="Xóa lô này"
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

                {filteredLots.length > visibleLimit && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-hairline/40 bg-inset/40 px-3.5 py-2 text-[12px] text-ink-secondary">
                    <span>
                      Đang hiển thị <strong className="text-ink">{numFmt.format(visibleLots.length)}</strong> /{" "}
                      <strong className="text-ink">{numFmt.format(filteredLots.length)}</strong> mã
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setVisibleLimit((cur) => cur + 200)}
                        className="rounded-full border border-hairline/50 bg-card px-3 py-1 text-[11.5px] font-medium text-ink hover:bg-ink/[0.06]"
                      >
                        Xem thêm 200 mã
                      </button>
                      {filteredLots.length <= 1500 && (
                        <button
                          type="button"
                          onClick={() => setVisibleLimit(filteredLots.length)}
                          className="rounded-full border border-hairline/50 bg-card px-3 py-1 text-[11.5px] font-medium text-ink-secondary hover:bg-ink/[0.06] hover:text-ink"
                        >
                          Hiện tất cả
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </section>
            </div>
          )}

          {view === "orders" && (
            <div className="flex flex-col gap-4">
              <section className="rounded-2xl border border-hairline/50 bg-card p-4 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline/40 pb-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-[14px] font-semibold text-ink">
                        Cấu Hình Ngưỡng Cảnh Báo Kho & Giờ Cut-off Bàn Giao Vận Chuyển
                      </h2>
                      <span className="rounded-full bg-success/15 px-2.5 py-0.5 text-[11px] font-semibold text-success">
                        {ctx.slaBadgeLabel}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[12px] text-ink-secondary">
                      Lịch quét tự động buổi sáng đọc trực tiếp các ngưỡng này từ <code className="rounded bg-inset px-1">{WAREHOUSE_MEMORY_PATH}</code>.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleResetDefaults}
                    className="inline-flex h-8 items-center gap-1.5 rounded-full border border-hairline/50 bg-raised px-3 text-[12px] font-medium text-ink-secondary hover:bg-raised-hover hover:text-ink"
                  >
                    <RotateCcw size={13} />
                    Khôi phục mặc định
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <label className="block min-w-0">
                    <span className="mb-1 block text-[12px] text-ink-secondary">Ngưỡng báo sắp cháy hàng (Tồn POS &lt;)</span>
                    <input
                      type="number"
                      min={1}
                      value={studio.rules.lowStockThreshold}
                      onChange={(e) => patchRules({ lowStockThreshold: Math.max(1, parseNum(e.target.value)) })}
                      className={cn(fieldCls, "font-mono tabular-nums")}
                    />
                  </label>
                  <label className="block min-w-0">
                    <span className="mb-1 block text-[12px] text-ink-secondary">
                      {ctx.peerWarehouseBotMention ? "Tồn đệm giữ lại mỗi sàn (Hộp/Vỉ)" : "Tồn đệm dự phòng an toàn"}
                    </span>
                    <input
                      type="number"
                      min={0}
                      value={studio.rules.crossChannelBufferPerSite}
                      onChange={(e) => patchRules({ crossChannelBufferPerSite: parseNum(e.target.value) })}
                      className={cn(fieldCls, "font-mono tabular-nums")}
                    />
                  </label>
                  <label className="block min-w-0">
                    <span className="mb-1 block text-[12px] text-ink-secondary">Hệ số dự báo Sale Ngày Đôi (1x – 5x)</span>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      step={0.5}
                      value={studio.rules.saleMultiplier}
                      onChange={(e) => patchRules({ saleMultiplier: Math.max(1, parseNum(e.target.value)) })}
                      className={cn(fieldCls, "font-mono tabular-nums")}
                    />
                  </label>
                  <label className="block min-w-0">
                    <span className="mb-1 block text-[12px] text-ink-secondary">Mốc giờ Cut-off bàn giao ĐVVC</span>
                    <input
                      type="text"
                      value={studio.rules.cutoffTimeNote}
                      onChange={(e) => patchRules({ cutoffTimeNote: e.target.value })}
                      className={fieldCls}
                    />
                  </label>
                </div>
              </section>

              <section className="rounded-2xl border border-hairline/50 bg-card p-4 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div>
                    <h2 className="text-[14px] font-semibold text-ink">
                      {usesExpiryTracking
                        ? "Danh Sách Đơn Chờ Đóng Gói, Ghép Lô FEFO & Kiểm Soát Trễ Hạn SLA"
                        : "Danh Sách Đơn Chờ Đóng Gói & Kiểm Soát Hạn Bàn Giao SLA"}
                    </h2>
                    <p className="text-[12px] text-ink-secondary">
                      {usesExpiryTracking
                        ? "Đảm bảo mỗi đơn đều xuất đúng lô hạn gần nhất còn chuẩn FEFO và ghi lại mã video đóng gói 5 bước (lưu ≥ 30 ngày)."
                        : "Theo dõi sát hạn chót bàn giao cho ĐVVC tránh phạt giao trễ và ghi lại mã video đóng gói để đối chiếu khiếu nại."}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleScanSlaOrders}
                      className="inline-flex h-8 items-center gap-1.5 rounded-full bg-accent px-3.5 text-[12px] font-semibold text-accent-ink hover:opacity-90"
                    >
                      <Search size={13} />
                      Giao AI rà đơn sắp trễ SLA trên sàn
                    </button>
                    <button
                      type="button"
                      onClick={handleSendZaloUrgentAlert}
                      className="inline-flex h-8 items-center gap-1.5 rounded-full border border-warning/40 bg-warning/10 px-3 text-[12px] font-semibold text-warning hover:opacity-90"
                    >
                      <Bell size={13} />
                      Bắn cảnh báo khẩn P0 sang Zalo
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddingOrder((v) => !v)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-full border border-hairline/50 bg-raised px-3 text-[12px] font-medium text-ink hover:bg-raised-hover"
                    >
                      <Plus size={13} />
                      Thêm đơn
                    </button>
                    {hasDemoOrders && (
                      <button
                        type="button"
                        onClick={handleClearDemoOrders}
                        className="inline-flex h-8 items-center gap-1.5 rounded-full border border-hairline/50 bg-raised px-3 text-[12px] font-medium text-ink-secondary hover:bg-raised-hover hover:text-ink"
                      >
                        <Trash2 size={13} />
                        Xóa đơn mẫu
                      </button>
                    )}
                  </div>
                </div>

                {addingOrder && (
                  <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-hairline/50 bg-inset/70 p-3 sm:grid-cols-2 lg:grid-cols-4">
                    <input
                      type="text"
                      placeholder="Mã đơn hàng trên sàn"
                      value={newOrder.orderCode}
                      onChange={(e) => setNewOrder({ ...newOrder, orderCode: e.target.value })}
                      className={fieldCls}
                    />
                    <input
                      type="text"
                      placeholder="Sản phẩm & Số lượng (vd: 2x Áo sơ mi Size M)"
                      value={newOrder.skuSummary}
                      onChange={(e) => setNewOrder({ ...newOrder, skuSummary: e.target.value })}
                      className={fieldCls}
                    />
                    <input
                      type="text"
                      placeholder="Hạn bàn giao SLA (vd: Hôm nay 16:30)"
                      value={newOrder.cutoffSla}
                      onChange={(e) => setNewOrder({ ...newOrder, cutoffSla: e.target.value })}
                      className={fieldCls}
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleAddOrder}
                        className="h-9 flex-1 rounded-lg bg-success px-3 text-[12px] font-semibold text-success-ink"
                      >
                        Lưu đơn SLA
                      </button>
                      <button
                        type="button"
                        onClick={() => setAddingOrder(false)}
                        className="h-9 rounded-lg border border-hairline/50 bg-card px-3 text-[12px] text-ink-secondary"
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
                        <th className="px-3 py-2.5 font-semibold">Mã đơn hàng</th>
                        <th className="px-3 py-2.5 font-semibold">Sản phẩm & SL</th>
                        <th className="px-3 py-2.5 font-semibold">
                          {usesExpiryTracking ? "Lô xuất chuẩn FEFO" : "Mã SKU / Ghi chú kho"}
                        </th>
                        <th className="px-3 py-2.5 font-semibold">Hạn chót bàn giao (SLA)</th>
                        <th className="px-3 py-2.5 font-semibold">ĐVVC</th>
                        <th className="px-3 py-2.5 font-semibold">Trạng thái xử lý</th>
                        <th className="px-3 py-2.5 font-semibold">Mã / Link Video đóng gói</th>
                        <th className="w-9 px-2 py-2.5" />
                      </tr>
                    </thead>
                    <tbody>
                      {studio.orders.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="px-4 py-8 text-center text-ink-secondary">
                            Hiện không có đơn chờ xử lý nào trong danh sách. Bấm <strong>Giao AI rà đơn sắp trễ SLA trên sàn</strong> để kiểm tra trực tiếp từ gian hàng.
                          </td>
                        </tr>
                      ) : (
                        studio.orders.map((ord) => (
                          <tr key={ord.id} className="border-b border-hairline/40 last:border-b-0 hover:bg-ink/[0.03]">
                            <td className="px-3 py-2.5 font-mono font-semibold text-ink">
                              <div className="flex items-center gap-1.5">
                                <span>{ord.orderCode}</span>
                                {ord.demo && (
                                  <span className="rounded bg-raised px-1.5 py-0.5 font-sans text-[10px] font-normal text-ink-tertiary">
                                    Mẫu
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-3 py-2.5 text-ink">{ord.skuSummary}</td>
                            <td className="px-3 py-2.5">
                              <input
                                type="text"
                                aria-label={`Lô xuất của đơn ${ord.orderCode}`}
                                value={ord.suggestedBatch}
                                onChange={(e) => handlePatchOrder(ord.id, { suggestedBatch: e.target.value })}
                                className="h-7 w-32 rounded-md border border-hairline/50 bg-inset px-2 font-mono text-[11.5px] font-semibold text-success outline-none focus:border-accent"
                              />
                            </td>
                            <td className="px-3 py-2.5 text-ink-secondary">{ord.cutoffSla}</td>
                            <td className="px-3 py-2.5 text-ink-secondary">{ord.carrier}</td>
                            <td className="px-3 py-2.5">
                              <select
                                aria-label={`Trạng thái đơn ${ord.orderCode}`}
                                value={ord.stage}
                                onChange={(e) =>
                                  handlePatchOrder(ord.id, { stage: e.target.value as WarehouseOrderStage })
                                }
                                className={cn(
                                  "h-7 rounded-full border px-2.5 text-[11px] outline-none",
                                  ORDER_STAGE_BADGE[ord.stage],
                                )}
                              >
                                {ORDER_STAGE_OPTIONS.map((opt) => (
                                  <option key={opt.id} value={opt.id} className="bg-card text-ink">
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="px-3 py-2.5">
                              <input
                                type="text"
                                aria-label={`Mã video đóng gói đơn ${ord.orderCode}`}
                                value={ord.packVideoRef}
                                placeholder="Mã video 5 bước..."
                                onChange={(e) => handlePatchOrder(ord.id, { packVideoRef: e.target.value })}
                                className="h-7 w-36 rounded-md border border-hairline/50 bg-inset px-2 font-mono text-[11px] text-ink outline-none focus:border-accent"
                              />
                            </td>
                            <td className="px-2 py-2.5">
                              <button
                                type="button"
                                onClick={() => handleRemoveOrder(ord.id)}
                                title="Xóa đơn này"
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

                {filteredLots.length > visibleLimit && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-hairline/40 bg-inset/40 px-3.5 py-2 text-[12px] text-ink-secondary">
                    <span>
                      Đang hiển thị <strong className="text-ink">{numFmt.format(visibleLots.length)}</strong> /{" "}
                      <strong className="text-ink">{numFmt.format(filteredLots.length)}</strong> mã
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setVisibleLimit((cur) => cur + 200)}
                        className="rounded-full border border-hairline/50 bg-card px-3 py-1 text-[11.5px] font-medium text-ink hover:bg-ink/[0.06]"
                      >
                        Xem thêm 200 mã
                      </button>
                      {filteredLots.length <= 1500 && (
                        <button
                          type="button"
                          onClick={() => setVisibleLimit(filteredLots.length)}
                          className="rounded-full border border-hairline/50 bg-card px-3 py-1 text-[11.5px] font-medium text-ink-secondary hover:bg-ink/[0.06] hover:text-ink"
                        >
                          Hiện tất cả
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </section>
            </div>
          )}

          {view === "returns" && (
            <div className="flex flex-col gap-4">
              <section className="rounded-2xl border border-hairline/50 bg-card p-4 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div>
                    <h2 className="text-[14px] font-semibold text-ink">
                      Bảng Kiểm Kiện Hàng Hoàn, Cách Ly An Toàn & Hồ Sơ Khiếu Nại ({ctx.claimWindowLabel})
                    </h2>
                    <p className="text-[12px] text-ink-secondary">
                      Mọi kiện hoàn rách seal, thủng vỉ, móp vỡ hoặc hoàn do kích ứng đều tự động khóa cứng vào diện <strong>CÁCH LY · CẤM NHẬP BÁN</strong>.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleScanReturnsFromShop}
                      className="inline-flex h-8 items-center gap-1.5 rounded-full bg-accent px-3.5 text-[12px] font-semibold text-accent-ink hover:opacity-90"
                    >
                      <Search size={13} />
                      Giao AI quét đơn hoàn mới trên sàn
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddingReturn((v) => !v)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-full border border-hairline/50 bg-raised px-3 text-[12px] font-medium text-ink hover:bg-raised-hover"
                    >
                      <Plus size={13} />
                      Thêm kiện hoàn
                    </button>
                    {hasDemoReturns && (
                      <button
                        type="button"
                        onClick={handleClearDemoReturns}
                        className="inline-flex h-8 items-center gap-1.5 rounded-full border border-hairline/50 bg-raised px-3 text-[12px] font-medium text-ink-secondary hover:bg-raised-hover hover:text-ink"
                      >
                        <Trash2 size={13} />
                        Xóa hoàn mẫu
                      </button>
                    )}
                  </div>
                </div>

                {addingReturn && (
                  <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-hairline/50 bg-inset/70 p-3 sm:grid-cols-2 lg:grid-cols-4">
                    <input
                      type="text"
                      placeholder="Mã đơn hàng hoàn"
                      value={newReturn.orderCode}
                      onChange={(e) => setNewReturn({ ...newReturn, orderCode: e.target.value })}
                      className={fieldCls}
                    />
                    <input
                      type="text"
                      placeholder="Mã vận đơn chiều hoàn"
                      value={newReturn.returnTracking}
                      onChange={(e) => setNewReturn({ ...newReturn, returnTracking: e.target.value })}
                      className={fieldCls}
                    />
                    <input
                      type="text"
                      placeholder="Sản phẩm & Số lô"
                      value={newReturn.skuAndBatch}
                      onChange={(e) => setNewReturn({ ...newReturn, skuAndBatch: e.target.value })}
                      className={fieldCls}
                    />
                    <select
                      aria-label="Lý do hoàn"
                      value={newReturn.reason}
                      onChange={(e) => {
                        const reason = e.target.value as WarehouseReturnReason;
                        setNewReturn({
                          ...newReturn,
                          reason,
                          sealIntact: reason === "bom_nguyen_seal" ? newReturn.sealIntact : false,
                        });
                      }}
                      className={fieldCls}
                    >
                      {RETURN_REASON_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id} className="bg-card text-ink">
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      placeholder="Mã Video khui kiện 6 mặt"
                      value={newReturn.unboxVideoRef}
                      onChange={(e) => setNewReturn({ ...newReturn, unboxVideoRef: e.target.value })}
                      className={fieldCls}
                    />
                    <label className="inline-flex h-9 items-center gap-2 rounded-lg border border-hairline/50 bg-card px-3 text-[12px] text-ink">
                      <input
                        type="checkbox"
                        checked={newReturn.sealIntact}
                        disabled={newReturn.reason !== "bom_nguyen_seal"}
                        onChange={(e) => setNewReturn({ ...newReturn, sealIntact: e.target.checked })}
                      />
                      <span>Còn nguyên seal 100%</span>
                    </label>
                    <div className="flex items-center gap-2 sm:col-span-2">
                      <button
                        type="button"
                        onClick={handleAddReturn}
                        className="h-9 flex-1 rounded-lg bg-success px-3 text-[12px] font-semibold text-success-ink"
                      >
                        Lưu biên bản khui hoàn
                      </button>
                      <button
                        type="button"
                        onClick={() => setAddingReturn(false)}
                        className="h-9 rounded-lg border border-hairline/50 bg-card px-3 text-[12px] text-ink-secondary"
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
                        <th className="px-3 py-2.5 font-semibold">Đơn & Vận đơn hoàn</th>
                        <th className="px-3 py-2.5 font-semibold">Sản phẩm & Số lô</th>
                        <th className="px-3 py-2.5 font-semibold">Lý do / Tình trạng</th>
                        <th className="px-3 py-2.5 font-semibold">Tem / Seal</th>
                        <th className="px-3 py-2.5 font-semibold">Quyết định Kho</th>
                        <th className="px-3 py-2.5 font-semibold">Video khui 6 mặt</th>
                        <th className="px-3 py-2.5 font-semibold">Phối hợp nhanh</th>
                        <th className="w-9 px-2 py-2.5" />
                      </tr>
                    </thead>
                    <tbody>
                      {studio.returns.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="px-4 py-8 text-center text-ink-secondary">
                            Chưa có kiện hoàn nào cần xử lý.
                          </td>
                        </tr>
                      ) : (
                        studio.returns.map((ret) => {
                          const unsafe = isUnsafeReturnForRestock(ret.reason, ret.sealIntact);
                          return (
                            <tr key={ret.id} className="border-b border-hairline/40 last:border-b-0 hover:bg-ink/[0.03]">
                              <td className="px-3 py-2.5">
                                <div className="flex items-center gap-1.5 font-mono font-semibold text-ink">
                                  <span>{ret.orderCode}</span>
                                  {ret.demo && (
                                    <span className="rounded bg-raised px-1.5 py-0.5 font-sans text-[10px] font-normal text-ink-tertiary">
                                      Mẫu
                                    </span>
                                  )}
                                </div>
                                <div className="font-mono text-[11px] text-ink-secondary">{ret.returnTracking}</div>
                              </td>
                              <td className="px-3 py-2.5 text-ink">
                                <div>{ret.skuAndBatch}</div>
                                <div className="text-[10.5px] text-ink-tertiary">{ret.claimDeadlineNote}</div>
                              </td>
                              <td className="px-3 py-2.5">
                                <select
                                  aria-label={`Lý do hoàn đơn ${ret.orderCode}`}
                                  value={ret.reason}
                                  onChange={(e) =>
                                    handlePatchReturn(ret.id, {
                                      reason: e.target.value as WarehouseReturnReason,
                                    })
                                  }
                                  className="h-7 rounded-md border border-hairline/50 bg-inset px-2 text-[11.5px] text-ink outline-none focus:border-accent"
                                >
                                  {RETURN_REASON_OPTIONS.map((opt) => (
                                    <option key={opt.id} value={opt.id} className="bg-card text-ink">
                                      {opt.label}
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td className="px-3 py-2.5">
                                <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11.5px]">
                                  <input
                                    type="checkbox"
                                    aria-label={`Tình trạng nguyên seal đơn ${ret.orderCode}`}
                                    checked={ret.sealIntact}
                                    disabled={ret.reason !== "bom_nguyen_seal"}
                                    onChange={(e) => handlePatchReturn(ret.id, { sealIntact: e.target.checked })}
                                  />
                                  <span className={ret.sealIntact ? "text-success" : "font-semibold text-danger"}>
                                    {ret.sealIntact ? "Nguyên seal" : "Mất seal"}
                                  </span>
                                </label>
                              </td>
                              <td className="px-3 py-2.5">
                                <select
                                  aria-label={`Quyết định kho đơn ${ret.orderCode}`}
                                  value={ret.decision}
                                  onChange={(e) =>
                                    handlePatchReturn(ret.id, {
                                      decision: e.target.value as WarehouseReturnDecision,
                                    })
                                  }
                                  className={cn(
                                    "h-7 rounded-full border px-2.5 text-[11px] outline-none",
                                    ret.decision === "restock_pending_qc"
                                      ? "border-success/40 bg-success/15 font-semibold text-success"
                                      : "border-danger/60 bg-danger/15 font-semibold text-danger",
                                  )}
                                >
                                  {RETURN_DECISION_OPTIONS.filter(
                                    (opt) => !unsafe || opt.id !== "restock_pending_qc",
                                  ).map((opt) => (
                                    <option key={opt.id} value={opt.id} className="bg-card text-ink">
                                      {opt.label}
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td className="px-3 py-2.5">
                                <input
                                  type="text"
                                  aria-label={`Video khui hoàn đơn ${ret.orderCode}`}
                                  value={ret.unboxVideoRef}
                                  placeholder="Mã video 6 mặt..."
                                  onChange={(e) => handlePatchReturn(ret.id, { unboxVideoRef: e.target.value })}
                                  className="h-7 w-32 rounded-md border border-hairline/50 bg-inset px-2 font-mono text-[11px] text-ink outline-none focus:border-accent"
                                />
                              </td>
                              <td className="px-3 py-2.5">
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handleClaimReturnOnPlatform(ret)}
                                    className="inline-flex h-7 items-center gap-1 rounded-md bg-accent/15 px-2 text-[11px] font-semibold text-accent-text hover:bg-accent/25"
                                  >
                                    Khiếu nại
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleNotifyCskhForReturn(ret)}
                                    className="inline-flex h-7 items-center gap-1 rounded-md bg-warning/15 px-2 text-[11px] font-semibold text-warning hover:bg-warning/25"
                                  >
                                    <Send size={10} />
                                    Báo CSKH
                                  </button>
                                </div>
                              </td>
                              <td className="px-2 py-2.5">
                                <button
                                  type="button"
                                  onClick={() => handleRemoveReturn(ret.id)}
                                  title="Xóa kiện hoàn này"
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

                {filteredLots.length > visibleLimit && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-hairline/40 bg-inset/40 px-3.5 py-2 text-[12px] text-ink-secondary">
                    <span>
                      Đang hiển thị <strong className="text-ink">{numFmt.format(visibleLots.length)}</strong> /{" "}
                      <strong className="text-ink">{numFmt.format(filteredLots.length)}</strong> mã
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setVisibleLimit((cur) => cur + 200)}
                        className="rounded-full border border-hairline/50 bg-card px-3 py-1 text-[11.5px] font-medium text-ink hover:bg-ink/[0.06]"
                      >
                        Xem thêm 200 mã
                      </button>
                      {filteredLots.length <= 1500 && (
                        <button
                          type="button"
                          onClick={() => setVisibleLimit(filteredLots.length)}
                          className="rounded-full border border-hairline/50 bg-card px-3 py-1 text-[11.5px] font-medium text-ink-secondary hover:bg-ink/[0.06] hover:text-ink"
                        >
                          Hiện tất cả
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </section>

              <section className="rounded-2xl border border-hairline/50 bg-card p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-2 text-[13.5px] font-semibold text-warning">
                    <ShieldCheck size={16} />
                    <span>Quy Chuẩn Đóng Gói 5 Bước, Bảo Quản & Tường Lửa Vùng B</span>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full border border-warning/40 bg-warning/10 px-2.5 py-0.5 text-[11px] font-semibold text-warning">
                    <Lock size={11} />
                    Khóa cứng theo ngành hàng
                  </span>
                </div>

                <div className="rounded-xl border border-warning/40 bg-warning/10 p-3.5 text-[12.5px] leading-relaxed text-ink">
                  {ctx.lockedPackingFirewall}
                </div>

                <label className="block min-w-0 pt-1">
                  <span className="mb-1 block text-[12px] font-medium text-ink-secondary">
                    Ghi chú vận hành bổ sung riêng của Kho (Tùy chọn — Tự động nối vào chỉ dẫn Bot: {effectivePackingRules.length > ctx.lockedPackingFirewall.length ? "Đang áp dụng" : "Trống"})
                  </span>
                  <input
                    type="text"
                    placeholder="Ví dụ: Lô Vitamin C mới để kệ tầng 2 phòng điều hòa, đơn hỏa tốc ưu tiên đóng trước 10h00..."
                    value={studio.rules.customWarehouseNote ?? ""}
                    onChange={(e) => patchRules({ customWarehouseNote: e.target.value })}
                    className={fieldCls}
                  />
                </label>
              </section>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
