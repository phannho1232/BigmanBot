import { useCallback, useEffect, useMemo, useState } from "react";
import { ClipboardCopy, MessageSquare, RefreshCw, Search } from "lucide-react";
import { BotAvatar } from "@/components/Avatar";
import { cn } from "@/lib/cn";
import { formatVnd } from "@/lib/pricing-engine";
import {
  REPORT_MEMORY_PATH,
  computeReportFinancialSummary,
  detectReportBotContext,
  evaluateReportAnomalies,
  formatZalo60sReport,
  parseReportMemoryDoc,
  readLocalReportStudioState,
  writeLocalReportStudioState,
  type ReportOverallTone,
  type ReportStudioState,
  type ReportTargetDept,
} from "@/lib/report-engine";
import {
  detectStudioIndustry,
  detectStudioPlatform,
  getReportBoardLabels,
} from "@/lib/studio-industry";
import { api, type Bot } from "@/state/store";

type ReportView = "summary" | "skus" | "history";

const numFmt = new Intl.NumberFormat("vi-VN");

const DEPT_LABEL: Record<ReportTargetDept, string> = {
  ads: "Quảng Cáo",
  koc: "Book KOC",
  warehouse: "Kho Vận",
  cskh: "CSKH",
};

const TONE_BADGE: Record<ReportOverallTone, string> = {
  good: "border-success/40 bg-success/10 text-success",
  watch: "border-warning/40 bg-warning/10 text-warning",
  alert: "border-danger/40 bg-danger/10 text-danger",
  no_data: "border-hairline/60 bg-raised text-ink-secondary",
};

export function ReportProWorkspace({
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
  const ctx = useMemo(() => detectReportBotContext(botMeta), [botMeta]);
  const industry = useMemo(() => detectStudioIndustry(botMeta), [botMeta]);
  const platform = useMemo(() => detectStudioPlatform(botMeta), [botMeta]);
  const labels = useMemo(() => getReportBoardLabels(industry, platform), [industry, platform]);

  const [view, setView] = useState<ReportView>("summary");
  const [studio, setStudio] = useState<ReportStudioState>(() =>
    readLocalReportStudioState(bot.id, botMeta),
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
          `/api/bots/${encodeURIComponent(bot.id)}/memory/file?path=${encodeURIComponent(REPORT_MEMORY_PATH)}`,
          { background: true },
        );
        if (doc?.text) {
          const parsed = parseReportMemoryDoc(doc.text, botMeta);
          if (parsed) {
            setStudio(parsed);
            writeLocalReportStudioState(bot.id, parsed);
            if (notify) flashToast("Đã cập nhật báo cáo mới nhất.");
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
    setStudio(readLocalReportStudioState(bot.id, botMeta));
    setView("summary");
    void fetchFromServerMemory(false);
  }, [bot.id, botMeta, fetchFromServerMemory]);

  const fin = useMemo(() => computeReportFinancialSummary(studio.metrics), [studio.metrics]);
  const evalResult = useMemo(
    () => evaluateReportAnomalies(studio, ctx),
    [ctx, studio],
  );

  const handlePullReport = () => {
    onSendToChat(
      `Mở ${labels.portalName} bằng agent_browser_open ({ noSnapshot: true }), đọc JSON số liệu doanh thu, đơn hàng, chi phí Ads và sức khỏe gian hàng hôm nay qua agent_browser_json rồi cập nhật vào ${REPORT_MEMORY_PATH} bằng report-studio.mjs set-metrics.`,
    );
  };

  const handleCopy60s = async () => {
    const text = formatZalo60sReport(studio, ctx);
    try {
      await navigator.clipboard.writeText(text);
      flashToast("Đã sao chép bản tin 60 giây.");
    } catch {
      flashToast("Không sao chép được vào clipboard.");
    }
  };

  const cirVal = platform === "shopee" ? fin.tacosPct : fin.cirPct;

  return (
    <main
      data-bot-tool="daily-report"
      data-studio-industry={industry}
      aria-label={`Bảng báo cáo — ${bot.name}`}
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
              Ngày {studio.metrics.reportDate || "—"} · {evalResult.overallLabel}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void handleCopy60s()}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-hairline/50 bg-raised px-3 text-[12px] font-medium text-ink transition-colors hover:bg-ink/[0.06]"
          >
            <ClipboardCopy size={13} />
            Chép bản tin 60s
          </button>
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
            onClick={handlePullReport}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-hairline/50 bg-raised px-3 text-[12px] font-medium text-ink transition-colors hover:bg-ink/[0.06]"
          >
            <Search size={13} />
            Tổng hợp mới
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

          <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Bảng kết quả báo cáo">
            {(
              [
                { id: "summary", label: "Tổng quan 60s" },
                { id: "skus", label: `Sản phẩm & Việc cần làm (${studio.skuMovers.length + studio.actions.length})` },
                { id: "history", label: `Lịch sử (${studio.history.length})` },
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

          {view === "summary" && (
            <>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded-2xl border border-hairline/50 bg-card p-3.5">
                  <div className="text-[12px] text-ink-tertiary">Doanh thu thuần</div>
                  <div className="mt-1 font-mono text-[16px] font-semibold tabular-nums text-ink">
                    {fin.netGmv !== null ? formatVnd(fin.netGmv) : "—"}
                  </div>
                  <div className="mt-0.5 text-[11px] text-ink-secondary tabular-nums">
                    {fin.vs7dPct !== null ? `${fin.vs7dPct >= 0 ? "+" : ""}${fin.vs7dPct}% vs 7 ngày` : "Chưa có dữ liệu"}
                  </div>
                </div>
                <div className="rounded-2xl border border-hairline/50 bg-card p-3.5">
                  <div className="text-[12px] text-ink-tertiary">Đơn hàng · AOV</div>
                  <div className="mt-1 font-mono text-[16px] font-semibold tabular-nums text-ink">
                    {studio.metrics.ordersCount !== null ? numFmt.format(studio.metrics.ordersCount) : "—"}
                  </div>
                  <div className="mt-0.5 text-[11px] text-ink-secondary tabular-nums">
                    AOV: {fin.aov !== null ? formatVnd(fin.aov) : "—"}
                  </div>
                </div>
                <div className="rounded-2xl border border-hairline/50 bg-card p-3.5">
                  <div className="text-[12px] text-ink-tertiary">Chi Ads · {labels.cirLabel}</div>
                  <div className="mt-1 font-mono text-[16px] font-semibold tabular-nums text-ink">
                    {studio.metrics.adsSpend !== null ? formatVnd(studio.metrics.adsSpend) : "—"}
                  </div>
                  <div className="mt-0.5 text-[11px] text-ink-secondary tabular-nums">
                    {labels.cirLabel}: {cirVal !== null ? `${cirVal.toFixed(1)}%` : "—"} · MER: {fin.mer !== null ? fin.mer.toFixed(2) : "—"}
                  </div>
                </div>
                <div className="rounded-2xl border border-hairline/50 bg-card p-3.5">
                  <div className="text-[12px] text-ink-tertiary">Lợi nhuận ước tính</div>
                  <div className="mt-1 font-mono text-[16px] font-semibold tabular-nums text-ink">
                    {fin.estimatedNetProfit !== null ? formatVnd(fin.estimatedNetProfit) : "—"}
                  </div>
                  <div className="mt-0.5 text-[11px] text-ink-secondary tabular-nums">
                    Biên ròng: {fin.netMarginPct !== null ? `${fin.netMarginPct.toFixed(1)}%` : "—"}
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-hairline/50 bg-card p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-[13px] font-semibold text-ink">Sức khỏe gian hàng & Cảnh báo</h2>
                  <span className={cn("rounded-full border px-2.5 py-0.5 text-[11px] font-medium", TONE_BADGE[evalResult.overallTone])}>
                    {evalResult.overallLabel}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-[12px] text-ink-secondary sm:grid-cols-4">
                  <div className="rounded-xl bg-inset/50 px-3 py-2">
                    <div className="text-[11px] text-ink-tertiary">Đánh giá shop</div>
                    <div className="font-mono font-medium text-ink tabular-nums">
                      {studio.health.shopRating !== null ? `${studio.health.shopRating.toFixed(2)}★` : "—"}
                    </div>
                  </div>
                  <div className="rounded-xl bg-inset/50 px-3 py-2">
                    <div className="text-[11px] text-ink-tertiary">{ctx.penaltyLabel}</div>
                    <div className="font-mono font-medium text-ink tabular-nums">{studio.health.penaltyPoints}</div>
                  </div>
                  <div className="rounded-xl bg-inset/50 px-3 py-2">
                    <div className="text-[11px] text-ink-tertiary">{ctx.lateRateLabel}</div>
                    <div className="font-mono font-medium text-ink tabular-nums">{studio.health.lateDispatchPct}%</div>
                  </div>
                  <div className="rounded-xl bg-inset/50 px-3 py-2">
                    <div className="text-[11px] text-ink-tertiary">Phản hồi chat</div>
                    <div className="font-mono font-medium text-ink tabular-nums">{studio.health.chatResponsePct}%</div>
                  </div>
                </div>
                {evalResult.flags.length > 0 && (
                  <ul className="space-y-1 pt-1 text-[12px]">
                    {evalResult.flags.map((flag, i) => (
                      <li
                        key={i}
                        className={cn(
                          "rounded-lg px-2.5 py-1.5",
                          flag.level === "red"
                            ? "bg-danger/10 text-danger"
                            : "bg-warning/10 text-warning",
                        )}
                      >
                        <strong>[{DEPT_LABEL[flag.dept]}]</strong> {flag.message}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          )}

          {view === "skus" && (
            <div className="space-y-3">
              <div className="overflow-x-auto rounded-2xl border border-hairline/50 bg-card">
                <table className="w-full border-collapse text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-hairline/50 bg-panel/50 text-[12px] text-ink-secondary">
                      <th className="px-4 py-2.5 font-medium">Sản phẩm nổi bật</th>
                      <th className="px-4 py-2.5 text-right font-medium">Đơn hôm nay</th>
                      <th className="px-4 py-2.5 text-right font-medium">TB 7 ngày</th>
                      <th className="px-4 py-2.5 font-medium">Ghi chú</th>
                    </tr>
                  </thead>
                  <tbody>
                    {studio.skuMovers.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-4 py-8 text-center text-ink-secondary">
                          Chưa có dữ liệu sản phẩm hôm nay.
                        </td>
                      </tr>
                    ) : (
                      studio.skuMovers.map((s) => (
                        <tr key={s.id} className="border-b border-hairline/35 last:border-b-0">
                          <td className="px-4 py-2.5 font-medium text-ink">{s.skuName}</td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums text-ink">{numFmt.format(s.ordersToday)}</td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums text-ink-secondary">{numFmt.format(s.ordersAvg7d)}</td>
                          <td className="px-4 py-2.5 text-ink-secondary">{s.note || "—"}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-hairline/50 bg-card">
                <table className="w-full border-collapse text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-hairline/50 bg-panel/50 text-[12px] text-ink-secondary">
                      <th className="px-4 py-2.5 font-medium">Ưu tiên</th>
                      <th className="px-4 py-2.5 font-medium">Bộ phận</th>
                      <th className="px-4 py-2.5 font-medium">Đầu việc cần xử lý</th>
                    </tr>
                  </thead>
                  <tbody>
                    {studio.actions.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="px-4 py-8 text-center text-ink-secondary">
                          Không có việc tồn đọng.
                        </td>
                      </tr>
                    ) : (
                      studio.actions.map((act) => (
                        <tr key={act.id} className="border-b border-hairline/35 last:border-b-0">
                          <td className="px-4 py-2.5 font-mono text-[12px] font-semibold text-ink">{act.priority}</td>
                          <td className="px-4 py-2.5 text-ink-secondary">{DEPT_LABEL[act.targetDept]}</td>
                          <td className="px-4 py-2.5 text-ink">{act.task}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {view === "history" && (
            <div className="overflow-x-auto rounded-2xl border border-hairline/50 bg-card">
              <table className="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-hairline/50 bg-panel/50 text-[12px] text-ink-secondary">
                    <th className="px-4 py-2.5 font-medium">Ngày</th>
                    <th className="px-4 py-2.5 text-right font-medium">Doanh thu thuần</th>
                    <th className="px-4 py-2.5 text-right font-medium">Đơn</th>
                    <th className="px-4 py-2.5 text-right font-medium">{labels.cirLabel}</th>
                    <th className="px-4 py-2.5 font-medium">Tóm tắt</th>
                  </tr>
                </thead>
                <tbody>
                  {studio.history.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-ink-secondary">
                        Chưa có lịch sử báo cáo.
                      </td>
                    </tr>
                  ) : (
                    studio.history.map((snap, i) => (
                      <tr key={`${snap.date}-${i}`} className="border-b border-hairline/35 last:border-b-0">
                        <td className="px-4 py-2.5 font-mono text-[12px] text-ink">{snap.date}</td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-ink">
                          {snap.netGmv !== null ? formatVnd(snap.netGmv) : "—"}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-ink-secondary">
                          {snap.ordersCount !== null ? numFmt.format(snap.ordersCount) : "—"}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-ink-secondary">
                          {snap.cirOrTacosPct !== null ? `${snap.cirOrTacosPct.toFixed(1)}%` : "—"}
                        </td>
                        <td className="px-4 py-2.5 text-ink-secondary">{snap.headline}</td>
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
