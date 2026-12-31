import { useCallback, useEffect, useMemo, useState } from "react";
import { MessageSquare, RefreshCw, Search } from "lucide-react";
import { BotAvatar } from "@/components/Avatar";
import { cn } from "@/lib/cn";
import {
  detectStudioIndustry,
  detectStudioPlatform,
  getWarehouseBoardLabels,
} from "@/lib/studio-industry";
import {
  WAREHOUSE_MEMORY_PATH,
  computeLotInventoryMetrics,
  detectWarehouseBotContext,
  evaluateFefoLot,
  lotEffectiveStock,
  parseWarehouseMemoryDoc,
  readLocalWarehouseStudioState,
  writeLocalWarehouseStudioState,
  type WarehouseOrderStage,
  type WarehouseReturnDecision,
  type WarehouseStudioState,
} from "@/lib/warehouse-engine";
import { api, type Bot } from "@/state/store";

type WarehouseView = "lots" | "orders" | "returns";
type StockFilter = "all" | "in_stock" | "low_stock" | "out_of_stock";

const numFmt = new Intl.NumberFormat("vi-VN");

const ORDER_STAGE_LABEL: Record<WarehouseOrderStage, string> = {
  waiting_pack: "Chờ đóng gói",
  packed_video: "Đã đóng gói",
  handed_over: "Đã giao ĐVVC",
  sla_risk: "Sắp trễ SLA",
};

const RETURN_DECISION_LABEL: Record<WarehouseReturnDecision, string> = {
  restock_pending_qc: "QC nhập lại kho",
  quarantine_locked: "Tách kho lỗi",
  claim_submitted: "Đã khiếu nại",
};

export function WarehouseProWorkspace({
  bot,
  onSwitchToChat,
  onSendToChat,
}: {
  bot: Bot;
  onSwitchToChat: () => void;
  onSendToChat: (prompt: string) => void;
}) {
  const botMeta = useMemo(
    () => ({ name: bot.name, title: bot.title, soul: bot.soul, section: bot.section }),
    [bot.name, bot.section, bot.soul, bot.title],
  );
  const ctx = useMemo(() => detectWarehouseBotContext(botMeta), [botMeta]);
  const industry = useMemo(() => detectStudioIndustry(botMeta), [botMeta]);
  const platform = useMemo(() => detectStudioPlatform(botMeta), [botMeta]);
  const labels = useMemo(() => getWarehouseBoardLabels(industry, platform), [industry, platform]);

  const [view, setView] = useState<WarehouseView>("lots");
  const [stockFilter, setStockFilter] = useState<StockFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [visibleLimit, setVisibleLimit] = useState(100);
  const [studio, setStudio] = useState<WarehouseStudioState>(() =>
    readLocalWarehouseStudioState(bot.id, botMeta),
  );
  const [toast, setToast] = useState("");

  const flashToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => setToast((cur) => (cur === message ? "" : cur)), 2800);
  }, []);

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
            if (notify) flashToast("Đã cập nhật dữ liệu kho mới nhất.");
            return;
          }
        }
      } catch {
        if (notify) flashToast("Đang hiển thị dữ liệu lưu gần nhất.");
      }
    },
    [bot.id, botMeta, flashToast],
  );

  useEffect(() => {
    setStudio(readLocalWarehouseStudioState(bot.id, botMeta));
    setView("lots");
    setStockFilter("all");
    setSearchQuery("");
    setVisibleLimit(100);
    void fetchFromServerMemory(false);
  }, [bot.id, botMeta, fetchFromServerMemory]);

  const evaluatedLots = useMemo(
    () =>
      studio.lots.map((lot) => {
        const fefo = evaluateFefoLot(lot.expiryDate, ctx);
        const metrics = computeLotInventoryMetrics(lot, fefo, studio.rules.saleMultiplier);
        const effectiveStock = lotEffectiveStock(lot);
        const isOut = effectiveStock <= 0;
        const isLow = effectiveStock > 0 && effectiveStock < studio.rules.lowStockThreshold;
        return { lot, metrics, effectiveStock, isOut, isLow };
      }),
    [ctx, studio.lots, studio.rules.lowStockThreshold, studio.rules.saleMultiplier],
  );

  const summary = useMemo(() => {
    let totalSellable = 0;
    let inStock = 0;
    let lowStock = 0;
    let outOfStock = 0;
    for (const item of evaluatedLots) {
      totalSellable += item.metrics.sellableStock;
      if (item.isOut) outOfStock += 1;
      else inStock += 1;
      if (item.isLow) lowStock += 1;
    }
    return { totalSellable, inStock, lowStock, outOfStock };
  }, [evaluatedLots]);

  const filteredLots = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return evaluatedLots.filter(({ lot, isOut, isLow }) => {
      if (stockFilter === "in_stock" && isOut) return false;
      if (stockFilter === "low_stock" && !isLow) return false;
      if (stockFilter === "out_of_stock" && !isOut) return false;
      if (!q) return true;
      return `${lot.skuCode} ${lot.skuName} ${lot.spec}`.toLowerCase().includes(q);
    });
  }, [evaluatedLots, searchQuery, stockFilter]);

  const visibleLots = useMemo(
    () => filteredLots.slice(0, visibleLimit),
    [filteredLots, visibleLimit],
  );

  const handleScanWarehouse = () => {
    onSendToChat(
      `Mở ${labels.portalName} bằng agent_browser_open ({ noSnapshot: true }), đọc JSON tồn kho và đơn chờ giao qua agent_browser_json rồi cập nhật 1 lần vào ${WAREHOUSE_MEMORY_PATH} bằng warehouse-studio.mjs batch-json.`,
    );
  };

  return (
    <main
      data-bot-tool="warehouse-management"
      data-studio-industry={industry}
      aria-label={`Bảng kết quả Kho — ${bot.name}`}
      className="flex min-h-0 flex-1 flex-col overflow-hidden bg-app text-ink"
    >
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-hairline/50 bg-panel/80 px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5 pl-9 md:pl-0">
          <BotAvatar bot={bot} size={30} animated={false} label={bot.name} />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-[14px] font-semibold text-ink">{bot.name}</h1>
              <span className="shrink-0 rounded-full border border-hairline/60 bg-raised px-2 py-0.5 text-[11px] text-ink-secondary">
                {labels.industryBadge}
              </span>
            </div>
            <p className="truncate text-[12px] text-ink-tertiary tabular-nums">
              {numFmt.format(studio.lots.length)} mã · Tồn khả dụng: {numFmt.format(summary.totalSellable)} · {labels.lowStockSummaryLabel}: {numFmt.format(summary.lowStock)} · Đơn chờ: {studio.orders.length}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void fetchFromServerMemory(true)}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-hairline/50 bg-raised px-3 text-[12px] font-medium text-ink transition-colors hover:bg-ink/[0.06]"
          >
            <RefreshCw size={13} />
            Cập nhật
          </button>
          <button
            type="button"
            onClick={handleScanWarehouse}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-hairline/50 bg-raised px-3 text-[12px] font-medium text-ink transition-colors hover:bg-ink/[0.06]"
          >
            <Search size={13} />
            Quét kho
          </button>
          <button
            type="button"
            data-bot-tool-switch="chat"
            onClick={onSwitchToChat}
            className="inline-flex h-8 items-center gap-1.5 rounded-full bg-accent px-3 text-[12px] font-medium text-accent-ink hover:opacity-90"
          >
            <MessageSquare size={13} />
            Quay lại Chat
          </button>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        <div className="mx-auto flex w-full max-w-[1100px] flex-col gap-3">
          {toast && (
            <div role="status" className="rounded-xl border border-hairline/50 bg-card px-3.5 py-2 text-[12px] text-ink-secondary">
              {toast}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Bảng kết quả kho">
              {(
                [
                  { id: "lots", label: `Tồn kho (${numFmt.format(studio.lots.length)})` },
                  { id: "orders", label: `Đơn chờ giao (${studio.orders.length})` },
                  { id: "returns", label: `Hàng hoàn (${studio.returns.length})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={view === tab.id}
                  onClick={() => setView(tab.id)}
                  className={cn(
                    "h-8 rounded-full px-3 text-[12px] font-medium tabular-nums transition-colors",
                    view === tab.id
                      ? "border border-hairline/70 bg-raised text-ink"
                      : "text-ink-secondary hover:bg-ink/[0.06] hover:text-ink",
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {view === "lots" && (
              <div className="relative flex w-full items-center sm:w-64">
                <Search size={13} className="pointer-events-none absolute left-3 text-ink-tertiary" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setVisibleLimit(100);
                  }}
                  placeholder={labels.searchPlaceholder}
                  className="h-8 w-full rounded-full border border-hairline/50 bg-inset pl-8 pr-3 text-[12px] text-ink outline-none focus:border-accent"
                />
              </div>
            )}
          </div>

          {view === "lots" && (
            <>
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: "all", label: `Tất cả (${numFmt.format(evaluatedLots.length)})` },
                    { id: "in_stock", label: `Còn hàng (${numFmt.format(summary.inStock)})` },
                    { id: "low_stock", label: `Sắp hết < ${studio.rules.lowStockThreshold} (${numFmt.format(summary.lowStock)})` },
                    { id: "out_of_stock", label: `Hết hàng (${numFmt.format(summary.outOfStock)})` },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      setStockFilter(f.id);
                      setVisibleLimit(100);
                    }}
                    className={cn(
                      "rounded-full px-2.5 py-1 text-[12px] font-medium tabular-nums transition-colors",
                      stockFilter === f.id
                        ? "border border-hairline/70 bg-card text-ink"
                        : "text-ink-tertiary hover:bg-ink/[0.06] hover:text-ink",
                    )}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="overflow-x-auto rounded-2xl border border-hairline/50 bg-card">
                <table className="w-full border-collapse text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-hairline/50 bg-panel/50 text-[12px] text-ink-secondary">
                      <th className="px-4 py-2.5 font-medium">{labels.skuColLabel}</th>
                      <th className="px-4 py-2.5 font-medium">{labels.specColLabel}</th>
                      <th className="px-4 py-2.5 text-right font-medium">Tồn kho</th>
                      <th className="px-4 py-2.5 text-right font-medium">Đơn chờ</th>
                      <th className="px-4 py-2.5 text-right font-medium">Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleLots.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-10 text-center text-ink-secondary">
                          Chưa có dữ liệu tồn kho phù hợp. Nhắn lệnh trong Chat hoặc bấm <strong>Quét kho</strong>.
                        </td>
                      </tr>
                    ) : (
                      visibleLots.map(({ lot, effectiveStock, isOut, isLow }) => (
                        <tr key={lot.id} className="border-b border-hairline/35 last:border-b-0 hover:bg-ink/[0.03]">
                          <td className="px-4 py-2.5">
                            <div className="font-medium text-ink">{lot.skuName}</div>
                            <div className="font-mono text-[11px] text-ink-tertiary">{lot.skuCode}</div>
                          </td>
                          <td className="px-4 py-2.5 text-ink-secondary">{lot.spec || "—"}</td>
                          <td className="px-4 py-2.5 text-right font-mono font-medium tabular-nums text-ink">
                            {numFmt.format(effectiveStock)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums text-ink-secondary">
                            {numFmt.format(lot.reservedOrders)}
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            <span
                              className={cn(
                                "inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
                                isOut
                                  ? "border-danger/40 bg-danger/10 text-danger"
                                  : isLow
                                    ? "border-warning/40 bg-warning/10 text-warning"
                                    : "border-success/40 bg-success/10 text-success",
                              )}
                            >
                              {isOut ? "Hết hàng" : isLow ? "Sắp hết" : "Còn hàng"}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {filteredLots.length > visibleLimit && (
                <div className="flex items-center justify-between text-[12px] text-ink-secondary">
                  <span className="tabular-nums">
                    Hiển thị {numFmt.format(visibleLots.length)} / {numFmt.format(filteredLots.length)} mã
                  </span>
                  <button
                    type="button"
                    onClick={() => setVisibleLimit((cur) => cur + 200)}
                    className="rounded-full border border-hairline/50 bg-raised px-3 py-1 font-medium text-ink hover:bg-ink/[0.06]"
                  >
                    Xem thêm 200 mã
                  </button>
                </div>
              )}
            </>
          )}

          {view === "orders" && (
            <div className="overflow-x-auto rounded-2xl border border-hairline/50 bg-card">
              <table className="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-hairline/50 bg-panel/50 text-[12px] text-ink-secondary">
                    <th className="px-4 py-2.5 font-medium">Mã đơn</th>
                    <th className="px-4 py-2.5 font-medium">Sản phẩm</th>
                    <th className="px-4 py-2.5 font-medium">Hạn SLA</th>
                    <th className="px-4 py-2.5 font-medium">ĐVVC</th>
                    <th className="px-4 py-2.5 text-right font-medium">Trạng thái</th>
                  </tr>
                </thead>
                <tbody>
                  {studio.orders.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-10 text-center text-ink-secondary">
                        Không có đơn chờ giao nào.
                      </td>
                    </tr>
                  ) : (
                    studio.orders.map((ord) => (
                      <tr key={ord.id} className="border-b border-hairline/35 last:border-b-0 hover:bg-ink/[0.03]">
                        <td className="px-4 py-2.5 font-mono text-[12px] font-medium text-ink">{ord.orderCode}</td>
                        <td className="px-4 py-2.5 text-ink">{ord.skuSummary}</td>
                        <td className="px-4 py-2.5 text-ink-secondary">{ord.cutoffSla || "—"}</td>
                        <td className="px-4 py-2.5 text-ink-secondary">{ord.carrier || "—"}</td>
                        <td className="px-4 py-2.5 text-right">
                          <span
                            className={cn(
                              "inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
                              ord.stage === "sla_risk"
                                ? "border-danger/40 bg-danger/10 text-danger"
                                : ord.stage === "handed_over"
                                  ? "border-success/40 bg-success/10 text-success"
                                  : "border-hairline/60 bg-raised text-ink-secondary",
                            )}
                          >
                            {ORDER_STAGE_LABEL[ord.stage]}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {view === "returns" && (
            <div className="overflow-x-auto rounded-2xl border border-hairline/50 bg-card">
              <table className="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-hairline/50 bg-panel/50 text-[12px] text-ink-secondary">
                    <th className="px-4 py-2.5 font-medium">Đơn & vận đơn</th>
                    <th className="px-4 py-2.5 font-medium">{labels.returnSkuColLabel}</th>
                    <th className="px-4 py-2.5 font-medium">Lý do</th>
                    <th className="px-4 py-2.5 font-medium">{labels.returnSealColLabel}</th>
                    <th className="px-4 py-2.5 text-right font-medium">Xử lý</th>
                  </tr>
                </thead>
                <tbody>
                  {studio.returns.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-10 text-center text-ink-secondary">
                        Chưa có kiện hàng hoàn nào.
                      </td>
                    </tr>
                  ) : (
                    studio.returns.map((ret) => (
                      <tr key={ret.id} className="border-b border-hairline/35 last:border-b-0 hover:bg-ink/[0.03]">
                        <td className="px-4 py-2.5">
                          <div className="font-mono text-[12px] font-medium text-ink">{ret.orderCode}</div>
                          <div className="font-mono text-[11px] text-ink-tertiary">{ret.returnTracking}</div>
                        </td>
                        <td className="px-4 py-2.5 text-ink">{ret.skuAndBatch}</td>
                        <td className="px-4 py-2.5 text-ink-secondary">{labels.returnReasonLabels[ret.reason]}</td>
                        <td className="px-4 py-2.5 text-ink-secondary">
                          {ret.sealIntact ? labels.returnSealYes : labels.returnSealNo}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <span
                            className={cn(
                              "inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
                              ret.decision === "restock_pending_qc"
                                ? "border-success/40 bg-success/10 text-success"
                                : "border-danger/40 bg-danger/10 text-danger",
                            )}
                          >
                            {RETURN_DECISION_LABEL[ret.decision]}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
