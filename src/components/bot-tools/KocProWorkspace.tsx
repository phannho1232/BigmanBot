import { useCallback, useEffect, useMemo, useState } from "react";
import { MessageSquare, RefreshCw, Search } from "lucide-react";
import { BotAvatar } from "@/components/Avatar";
import { cn } from "@/lib/cn";
import {
  KOC_MEMORY_PATH,
  detectKocBotContext,
  parseKocMemoryDoc,
  readLocalKocStudioState,
  writeLocalKocStudioState,
  type KocStage,
  type KocStudioState,
} from "@/lib/koc-engine";
import { formatVnd } from "@/lib/pricing-engine";
import {
  detectStudioIndustry,
  detectStudioPlatform,
  getKocBoardLabels,
} from "@/lib/studio-industry";
import { api, type Bot } from "@/state/store";

type KocView = "kocs" | "skus";

const numFmt = new Intl.NumberFormat("vi-VN");

const STAGE_LABEL: Record<KocStage, string> = {
  pending: "Chờ duyệt",
  approved: "Đã duyệt",
  invited: "Đã mời",
  sample_sent: "Đã gửi mẫu",
  overdue: "Quá hạn clip",
  live: "Đã lên video",
};

const STAGE_BADGE: Record<KocStage, string> = {
  pending: "border-warning/40 bg-warning/10 text-warning",
  approved: "border-hairline/60 bg-raised text-ink",
  invited: "border-hairline/60 bg-raised text-ink-secondary",
  sample_sent: "border-accent/40 bg-accent/10 text-accent-text",
  overdue: "border-danger/40 bg-danger/10 text-danger",
  live: "border-success/40 bg-success/10 text-success",
};

export function KocProWorkspace({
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
  const ctx = useMemo(() => detectKocBotContext(botMeta), [botMeta]);
  const industry = useMemo(() => detectStudioIndustry(botMeta), [botMeta]);
  const platform = useMemo(() => detectStudioPlatform(botMeta), [botMeta]);
  const labels = useMemo(() => getKocBoardLabels(industry, platform), [industry, platform]);

  const [view, setView] = useState<KocView>("kocs");
  const [stageFilter, setStageFilter] = useState<"all" | KocStage>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [studio, setStudio] = useState<KocStudioState>(() =>
    readLocalKocStudioState(bot.id, botMeta),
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
          `/api/bots/${encodeURIComponent(bot.id)}/memory/file?path=${encodeURIComponent(KOC_MEMORY_PATH)}`,
          { background: true },
        );
        if (doc?.text) {
          const parsed = parseKocMemoryDoc(doc.text, botMeta);
          if (parsed) {
            setStudio(parsed);
            writeLocalKocStudioState(bot.id, parsed);
            if (notify) flashToast("Đã cập nhật danh sách KOC mới nhất.");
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
    setStudio(readLocalKocStudioState(bot.id, botMeta));
    setView("kocs");
    setStageFilter("all");
    setSearchQuery("");
    void fetchFromServerMemory(false);
  }, [bot.id, botMeta, fetchFromServerMemory]);

  const counts = useMemo(() => {
    let pending = 0;
    let sampleSent = 0;
    let overdue = 0;
    let live = 0;
    for (const k of studio.kocs) {
      if (k.stage === "pending") pending += 1;
      if (k.stage === "sample_sent") sampleSent += 1;
      if (k.stage === "overdue") overdue += 1;
      if (k.stage === "live") live += 1;
    }
    return { pending, sampleSent, overdue, live };
  }, [studio.kocs]);

  const filteredKocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return studio.kocs.filter((k) => {
      if (stageFilter !== "all" && k.stage !== stageFilter) return false;
      if (!q) return true;
      return `${k.name} ${k.handle} ${k.skuName} ${k.statusNote} ${k.sparkOrSubId}`
        .toLowerCase()
        .includes(q);
    });
  }, [searchQuery, stageFilter, studio.kocs]);

  const filteredSkus = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return studio.skus;
    return studio.skus.filter((s) => `${s.name} ${s.usp}`.toLowerCase().includes(q));
  }, [searchQuery, studio.skus]);

  const handleScanKoc = () => {
    onSendToChat(
      `Mở ${labels.portalName} bằng agent_browser_open ({ noSnapshot: true }), đọc JSON tiến độ KOC, đơn mẫu thử và sản phẩm chiến dịch qua agent_browser_json rồi cập nhật 1 lần vào ${KOC_MEMORY_PATH} bằng koc-studio.mjs batch-json.`,
    );
  };

  return (
    <main
      data-bot-tool="koc-booking"
      data-studio-industry={industry}
      aria-label={`Bảng kết quả KOC — ${bot.name}`}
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
              {studio.kocs.length} KOC · Chờ duyệt: {counts.pending} · Đã gửi mẫu: {counts.sampleSent} · Đã lên video: {counts.live} · {studio.skus.length} sản phẩm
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
            onClick={handleScanKoc}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-hairline/50 bg-raised px-3 text-[12px] font-medium text-ink transition-colors hover:bg-ink/[0.06]"
          >
            <Search size={13} />
            Quét KOC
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
            <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Bảng kết quả KOC">
              <button
                type="button"
                role="tab"
                aria-selected={view === "kocs"}
                onClick={() => setView("kocs")}
                className={cn(
                  "h-8 rounded-full px-3 text-[12px] font-medium tabular-nums transition-colors",
                  view === "kocs"
                    ? "border border-hairline/70 bg-raised text-ink"
                    : "text-ink-secondary hover:bg-ink/[0.06] hover:text-ink",
                )}
              >
                Danh sách KOC ({studio.kocs.length})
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

          {view === "kocs" ? (
            <>
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: "all", label: `Tất cả (${studio.kocs.length})` },
                    { id: "pending", label: `Chờ duyệt (${counts.pending})` },
                    { id: "sample_sent", label: `Đã gửi mẫu (${counts.sampleSent})` },
                    { id: "overdue", label: `Quá hạn (${counts.overdue})` },
                    { id: "live", label: `Đã lên video (${counts.live})` },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setStageFilter(f.id)}
                    className={cn(
                      "rounded-full px-2.5 py-1 text-[12px] font-medium tabular-nums transition-colors",
                      stageFilter === f.id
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
                      <th className="px-4 py-2.5 font-medium">Kênh KOC</th>
                      <th className="px-4 py-2.5 text-right font-medium">Follow</th>
                      <th className="px-4 py-2.5 text-right font-medium">GMV 30 ngày</th>
                      <th className="px-4 py-2.5 font-medium">{labels.skuColLabel}</th>
                      <th className="px-4 py-2.5 text-right font-medium">Hoa hồng</th>
                      <th className="px-4 py-2.5 font-medium">Trạng thái</th>
                      <th className="px-4 py-2.5 font-medium">{ctx.sparkColLabel}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredKocs.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-10 text-center text-ink-secondary">
                          Chưa có KOC nào trong mục này. Nhắn lệnh trong Chat hoặc bấm <strong>Quét KOC</strong>.
                        </td>
                      </tr>
                    ) : (
                      filteredKocs.map((koc) => (
                        <tr key={koc.id} className="border-b border-hairline/35 last:border-b-0 hover:bg-ink/[0.03]">
                          <td className="px-4 py-2.5">
                            <div className="font-medium text-ink">{koc.name}</div>
                            <div className="text-[11px] text-ink-tertiary">{koc.handle}</div>
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums text-ink-secondary">
                            {numFmt.format(koc.followers)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums text-ink">
                            {formatVnd(koc.gmv30d)}
                          </td>
                          <td className="px-4 py-2.5">
                            <div className="text-ink">{koc.skuName || "—"}</div>
                            {koc.statusNote && (
                              <div className="text-[11px] text-ink-tertiary">{koc.statusNote}</div>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums text-ink">
                            {koc.commissionPct}%
                          </td>
                          <td className="px-4 py-2.5">
                            <span
                              className={cn(
                                "inline-flex whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
                                STAGE_BADGE[koc.stage],
                              )}
                            >
                              {STAGE_LABEL[koc.stage]}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 font-mono text-[12px] text-ink-secondary">
                            {koc.sparkOrSubId || "—"}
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
                    <th className="px-4 py-2.5 text-right font-medium">Giá niêm yết</th>
                    <th className="px-4 py-2.5 text-right font-medium">{ctx.openColLabel}</th>
                    <th className="px-4 py-2.5 text-right font-medium">{ctx.targetColLabel}</th>
                    <th className="px-4 py-2.5 text-right font-medium">Mẫu Free</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSkus.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-10 text-center text-ink-secondary">
                        Chưa có sản phẩm chiến dịch nào.
                      </td>
                    </tr>
                  ) : (
                    filteredSkus.map((sku) => (
                      <tr key={sku.id} className="border-b border-hairline/35 last:border-b-0 hover:bg-ink/[0.03]">
                        <td className="px-4 py-2.5">
                          <div className="font-medium text-ink">{sku.name}</div>
                          {sku.usp && <div className="text-[11px] text-ink-tertiary">{sku.usp}</div>}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-ink">
                          {formatVnd(sku.listPrice)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-ink-secondary">
                          {sku.openCommissionPct}%
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono font-medium tabular-nums text-ink">
                          {sku.targetCommissionPct}%
                        </td>
                        <td className="px-4 py-2.5 text-right text-[12px] text-ink-secondary">
                          {sku.freeSampleEnabled ? "Có" : "Không"}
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
