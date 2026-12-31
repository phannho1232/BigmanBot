import { useCallback, useEffect, useMemo, useState } from "react";
import { MessageSquare, RefreshCw, Search } from "lucide-react";
import { BotAvatar } from "@/components/Avatar";
import { cn } from "@/lib/cn";
import {
  ADS_MEMORY_PATH,
  computeSkuBreakEven,
  detectAdsBotContext,
  evaluateAdsCampaign,
  formatLabel,
  parseAdsMemoryDoc,
  readLocalAdsStudioState,
  summarizeAdsPortfolio,
  writeLocalAdsStudioState,
  type AdsCampaignStatus,
  type AdsStudioState,
} from "@/lib/ads-engine";
import { formatVnd } from "@/lib/pricing-engine";
import {
  detectStudioIndustry,
  detectStudioPlatform,
  getAdsBoardLabels,
} from "@/lib/studio-industry";
import { api, type Bot } from "@/state/store";

type AdsView = "campaigns" | "skus";
type StatusFilter = "all" | AdsCampaignStatus;

const numFmt = new Intl.NumberFormat("vi-VN");

const STATUS_LABEL: Record<AdsCampaignStatus, string> = {
  active: "Đang chạy",
  paused: "Tạm dừng",
  depleted: "Hết ngân sách",
};

const STATUS_BADGE: Record<AdsCampaignStatus, string> = {
  active: "border-success/40 bg-success/10 text-success",
  paused: "border-hairline/60 bg-raised text-ink-secondary",
  depleted: "border-warning/40 bg-warning/10 text-warning",
};

export function AdsProWorkspace({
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
  const ctx = useMemo(() => detectAdsBotContext(botMeta), [botMeta]);
  const industry = useMemo(() => detectStudioIndustry(botMeta), [botMeta]);
  const platform = useMemo(() => detectStudioPlatform(botMeta), [botMeta]);
  const labels = useMemo(() => getAdsBoardLabels(industry, platform), [industry, platform]);

  const [view, setView] = useState<AdsView>("campaigns");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [studio, setStudio] = useState<AdsStudioState>(() =>
    readLocalAdsStudioState(bot.id, botMeta),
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
          `/api/bots/${encodeURIComponent(bot.id)}/memory/file?path=${encodeURIComponent(ADS_MEMORY_PATH)}`,
          { background: true },
        );
        if (doc?.text) {
          const parsed = parseAdsMemoryDoc(doc.text, botMeta);
          if (parsed) {
            setStudio(parsed);
            writeLocalAdsStudioState(bot.id, parsed);
            if (notify) flashToast("Đã cập nhật số liệu Ads mới nhất.");
            return;
          }
        }
      } catch {
        if (notify) flashToast("Đang hiển thị số liệu lưu gần nhất.");
      }
    },
    [bot.id, botMeta, flashToast],
  );

  useEffect(() => {
    setStudio(readLocalAdsStudioState(bot.id, botMeta));
    setView("campaigns");
    setStatusFilter("all");
    setSearchQuery("");
    void fetchFromServerMemory(false);
  }, [bot.id, botMeta, fetchFromServerMemory]);

  const skuMathById = useMemo(() => {
    const map = new Map<string, ReturnType<typeof computeSkuBreakEven>>();
    for (const sku of studio.skus) {
      map.set(sku.id, computeSkuBreakEven(sku, ctx.lowStockLockThreshold));
    }
    return map;
  }, [ctx.lowStockLockThreshold, studio.skus]);

  const portfolio = useMemo(() => summarizeAdsPortfolio(studio, ctx), [ctx, studio]);

  const evaluatedCampaigns = useMemo(
    () =>
      studio.campaigns.map((camp) => {
        const skuMath = skuMathById.get(camp.skuId);
        if (skuMath) {
          const ev = evaluateAdsCampaign(camp, skuMath, ctx);
          return { camp, status: ev.status, actualRoas: ev.actualRoas, actualCirPct: ev.actualCirPct };
        }
        const status: AdsCampaignStatus =
          camp.status ?? (camp.dailyBudget > 0 ? "active" : "paused");
        const actualRoas = camp.spendToday > 0 ? camp.adsGmvToday / camp.spendToday : 0;
        const actualCirPct = camp.adsGmvToday > 0 ? (camp.spendToday / camp.adsGmvToday) * 100 : 0;
        return { camp, status, actualRoas, actualCirPct };
      }),
    [ctx, skuMathById, studio.campaigns],
  );

  const filteredCampaigns = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return evaluatedCampaigns.filter(({ camp, status }) => {
      if (statusFilter !== "all" && status !== statusFilter) return false;
      if (!q) return true;
      return `${camp.name} ${camp.note} ${formatLabel(camp.format)}`.toLowerCase().includes(q);
    });
  }, [evaluatedCampaigns, searchQuery, statusFilter]);

  const filteredSkus = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return studio.skus;
    return studio.skus.filter((s) =>
      `${s.skuCode ?? ""} ${s.name}`.toLowerCase().includes(q),
    );
  }, [searchQuery, studio.skus]);

  const handleScanAds = () => {
    onSendToChat(
      `Mở ${labels.portalName} bằng agent_browser_open ({ noSnapshot: true }), đọc JSON số dư ví và toàn bộ chiến dịch hôm nay qua agent_browser_json rồi cập nhật 1 lần vào ${ADS_MEMORY_PATH} bằng ads-studio.mjs batch-json.`,
    );
  };

  const walletText =
    studio.wallet.balanceVnd !== null ? formatVnd(studio.wallet.balanceVnd) : "—";

  return (
    <main
      data-bot-tool="ads-management"
      data-studio-industry={industry}
      aria-label={`Bảng kết quả Quảng Cáo — ${bot.name}`}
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
              Ví Ads: {walletText} · Chi hôm nay: {formatVnd(portfolio.totalSpendToday)} · Doanh thu Ads: {formatVnd(portfolio.totalAdsGmvToday)} · ROAS: {portfolio.portfolioRoas !== null ? portfolio.portfolioRoas.toFixed(2) : "—"} · CIR: {portfolio.portfolioCirPct !== null ? `${portfolio.portfolioCirPct.toFixed(1)}%` : "—"}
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
            onClick={handleScanAds}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-hairline/50 bg-raised px-3 text-[12px] font-medium text-ink transition-colors hover:bg-ink/[0.06]"
          >
            <Search size={13} />
            Quét Ads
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
        <div className="mx-auto flex w-full max-w-[1160px] flex-col gap-3">
          {toast && (
            <div role="status" className="rounded-xl border border-hairline/50 bg-card px-3.5 py-2 text-[12px] text-ink-secondary">
              {toast}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Bảng kết quả Ads">
              <button
                type="button"
                role="tab"
                aria-selected={view === "campaigns"}
                onClick={() => setView("campaigns")}
                className={cn(
                  "h-8 rounded-full px-3 text-[12px] font-medium tabular-nums transition-colors",
                  view === "campaigns"
                    ? "border border-hairline/70 bg-raised text-ink"
                    : "text-ink-secondary hover:bg-ink/[0.06] hover:text-ink",
                )}
              >
                Chiến dịch ({studio.campaigns.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={view === "skus"}
                onClick={() => setView("skus")}
                className={cn(
                  "h-8 rounded-full px-3 text-[12px] font-medium tabular-nums transition-colors",
                  view === "skus"
                    ? "border border-hairline/70 bg-raised text-ink"
                    : "text-ink-secondary hover:bg-ink/[0.06] hover:text-ink",
                )}
              >
                Sản phẩm ({studio.skus.length})
              </button>
            </div>

            <div className="relative flex w-full items-center sm:w-64">
              <Search size={13} className="pointer-events-none absolute left-3 text-ink-tertiary" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={labels.searchPlaceholder}
                className="h-8 w-full rounded-full border border-hairline/50 bg-inset pl-8 pr-3 text-[12px] text-ink outline-none focus:border-accent"
              />
            </div>
          </div>

          {view === "campaigns" ? (
            <>
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: "all", label: `Tất cả (${evaluatedCampaigns.length})` },
                    { id: "active", label: `Đang chạy (${evaluatedCampaigns.filter((x) => x.status === "active").length})` },
                    { id: "paused", label: `Tạm dừng (${evaluatedCampaigns.filter((x) => x.status === "paused").length})` },
                    { id: "depleted", label: `Hết ngân sách (${evaluatedCampaigns.filter((x) => x.status === "depleted").length})` },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setStatusFilter(f.id)}
                    className={cn(
                      "rounded-full px-2.5 py-1 text-[12px] font-medium tabular-nums transition-colors",
                      statusFilter === f.id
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
                      <th className="px-4 py-2.5 font-medium">Chiến dịch</th>
                      <th className="px-4 py-2.5 font-medium">Trạng thái</th>
                      <th className="px-4 py-2.5 text-right font-medium">Ngân sách/ngày</th>
                      <th className="px-4 py-2.5 text-right font-medium">Chi hôm nay</th>
                      <th className="px-4 py-2.5 text-right font-medium">Doanh thu Ads</th>
                      <th className="px-4 py-2.5 text-right font-medium">Đơn</th>
                      <th className="px-4 py-2.5 text-right font-medium">ROAS · CIR</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredCampaigns.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-10 text-center text-ink-secondary">
                          Chưa có chiến dịch nào khớp bộ lọc. Nhắn lệnh trong Chat hoặc bấm <strong>Quét Ads</strong>.
                        </td>
                      </tr>
                    ) : (
                      filteredCampaigns.map(({ camp, status, actualRoas, actualCirPct }) => (
                        <tr key={camp.id} className="border-b border-hairline/35 last:border-b-0 hover:bg-ink/[0.03]">
                          <td className="px-4 py-2.5">
                            <div className="font-medium text-ink">{camp.name}</div>
                            <div className="text-[11px] text-ink-tertiary">
                              {formatLabel(camp.format)}
                              {camp.note ? ` · ${camp.note}` : ""}
                            </div>
                          </td>
                          <td className="px-4 py-2.5">
                            <span
                              className={cn(
                                "inline-flex whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
                                STATUS_BADGE[status],
                              )}
                            >
                              {STATUS_LABEL[status]}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums text-ink-secondary">
                            {formatVnd(camp.dailyBudget)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums text-ink">
                            {formatVnd(camp.spendToday)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono font-medium tabular-nums text-ink">
                            {formatVnd(camp.adsGmvToday)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums text-ink-secondary">
                            {numFmt.format(camp.ordersToday)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                            <div className="font-medium text-ink">{actualRoas.toFixed(2)}</div>
                            <div className="text-[11px] text-ink-tertiary">{actualCirPct.toFixed(1)}%</div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-hairline/50 bg-card">
              <table className="w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-hairline/50 bg-panel/50 text-[12px] text-ink-secondary">
                    <th className="px-4 py-2.5 font-medium">{labels.skuColLabel}</th>
                    <th className="px-4 py-2.5 text-right font-medium">Giá bán</th>
                    <th className="px-4 py-2.5 text-right font-medium">Tồn kho</th>
                    <th className="px-4 py-2.5 text-right font-medium">ROAS hòa vốn</th>
                    <th className="px-4 py-2.5 text-right font-medium">CIR mục tiêu</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSkus.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-10 text-center text-ink-secondary">
                        Chưa có dữ liệu sản phẩm.
                      </td>
                    </tr>
                  ) : (
                    filteredSkus.map((sku) => {
                      const math = skuMathById.get(sku.id);
                      return (
                        <tr key={sku.id} className="border-b border-hairline/35 last:border-b-0 hover:bg-ink/[0.03]">
                          <td className="px-4 py-2.5">
                            <div className="font-medium text-ink">{sku.name}</div>
                            {sku.skuCode && (
                              <div className="font-mono text-[11px] text-ink-tertiary">{sku.skuCode}</div>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums text-ink">
                            {formatVnd(math?.netSellingPrice ?? sku.listPrice)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums text-ink-secondary">
                            {numFmt.format(sku.currentStock)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums text-ink">
                            {math?.breakEvenRoas ? math.breakEvenRoas.toFixed(2) : "—"}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums text-ink-secondary">
                            {math ? `${math.targetCirPct.toFixed(1)}%` : "—"}
                          </td>
                        </tr>
                      );
                    })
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
