import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  MessageSquare,
  RefreshCw,
  Search,
  Send,
  Star,
} from "lucide-react";
import { BotAvatar } from "@/components/Avatar";
import { cn } from "@/lib/cn";
import {
  CSKH_MEMORY_PATH,
  parseCskhMemoryDoc,
  readLocalCskhStudioState,
  serializeCskhMemoryDoc,
  writeLocalCskhStudioState,
  type CskhBadReviewItem,
  type CskhStudioState,
  type CskhTicketItem,
  type CskhTicketStatus,
} from "@/lib/cskh-engine";
import {
  detectStudioIndustry,
  detectStudioPlatform,
  getCskhBoardLabels,
} from "@/lib/studio-industry";
import { api, type Bot } from "@/state/store";

type CskhView = "open" | "closed" | "reviews";

const STATUS_LABEL: Record<CskhTicketStatus, string> = {
  open: "Đang mở",
  waiting_customer: "Chờ khách",
  resolved: "Đã xử lý",
};

const STATUS_BADGE: Record<CskhTicketStatus, string> = {
  open: "border-warning/40 bg-warning/10 text-warning",
  waiting_customer: "border-hairline/60 bg-raised text-ink-secondary",
  resolved: "border-success/40 bg-success/10 text-success",
};

function formatPriceVnd(raw?: string): string {
  const value = (raw ?? "").trim();
  if (!value) return "";
  if (/[đ₫]|vnd/i.test(value)) return value;
  const digits = value.replace(/[^\d]/g, "");
  if (!digits) return value;
  return `${Number(digits).toLocaleString("vi-VN")}đ`;
}

function formatShortTime(raw?: string): string {
  const value = (raw ?? "").trim();
  if (!value) return "";
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) return value;
  const d = new Date(ms);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const mo = String(d.getMonth() + 1).padStart(2, "0");
  return `${hh}:${mm} · ${dd}/${mo}`;
}

export function CskhProWorkspace({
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
  const industry = useMemo(() => detectStudioIndustry(botMeta), [botMeta]);
  const platform = useMemo(() => detectStudioPlatform(botMeta), [botMeta]);
  const labels = useMemo(() => getCskhBoardLabels(industry, platform), [industry, platform]);

  const [view, setView] = useState<CskhView>("open");
  const [studio, setStudio] = useState<CskhStudioState>(() =>
    readLocalCskhStudioState(bot.id, botMeta),
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [toast, setToast] = useState("");
  const saveTimerRef = useRef<number | null>(null);
  const pendingSaveRef = useRef<{
    botId: string;
    botName: string;
    botMeta: { name?: string; title?: string; soul?: string };
    state: CskhStudioState;
  } | null>(null);

  const flashToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => setToast((cur) => (cur === message ? "" : cur)), 2800);
  }, []);

  const putServerMemory = useCallback(
    (
      targetBotId: string,
      targetBotName: string,
      targetMeta: { name?: string; title?: string; soul?: string },
      stateToSave: CskhStudioState,
    ) =>
      api(`/api/bots/${encodeURIComponent(targetBotId)}/memory/file`, {
        method: "PUT",
        body: JSON.stringify({
          path: CSKH_MEMORY_PATH,
          text: serializeCskhMemoryDoc(targetBotName, stateToSave, targetMeta),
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
    (nextState: CskhStudioState, immediate = false) => {
      writeLocalCskhStudioState(bot.id, nextState);
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      if (immediate) {
        pendingSaveRef.current = null;
        return putServerMemory(bot.id, bot.name, botMeta, nextState);
      }
      pendingSaveRef.current = { botId: bot.id, botName: bot.name, botMeta, state: nextState };
      saveTimerRef.current = window.setTimeout(() => {
        saveTimerRef.current = null;
        pendingSaveRef.current = null;
        void putServerMemory(bot.id, bot.name, botMeta, nextState);
      }, 400);
      return Promise.resolve();
    },
    [bot.id, bot.name, botMeta, putServerMemory],
  );

  const fetchFromServerMemory = useCallback(
    async (notify = false) => {
      try {
        const doc = await api<{ text?: string }>(
          `/api/bots/${encodeURIComponent(bot.id)}/memory/file?path=${encodeURIComponent(CSKH_MEMORY_PATH)}`,
          { background: true },
        );
        if (doc?.text) {
          const parsed = parseCskhMemoryDoc(doc.text, botMeta);
          if (parsed) {
            setStudio(parsed);
            writeLocalCskhStudioState(bot.id, parsed);
            if (notify) flashToast("Đã cập nhật kết quả mới nhất.");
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
    setStudio(readLocalCskhStudioState(bot.id, botMeta));
    setView("open");
    setSearchQuery("");
    void fetchFromServerMemory(false);
    return () => {
      void flushPendingSave();
    };
  }, [bot.id, botMeta, fetchFromServerMemory, flushPendingSave]);

  const openTickets = useMemo(
    () => studio.tickets.filter((t) => t.status !== "resolved"),
    [studio.tickets],
  );
  const closedTickets = useMemo(
    () => studio.tickets.filter((t) => t.status === "resolved"),
    [studio.tickets],
  );
  const pendingReviews = useMemo(
    () => studio.reviews.filter((r) => r.status !== "replied_3b"),
    [studio.reviews],
  );

  const visibleTickets = useMemo(() => {
    const base = view === "closed" ? closedTickets : openTickets;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter((t) =>
      [t.customerName, t.orderCode, t.productCode, t.productName, t.productVariant, t.customerMessage, t.safeDraftReply]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  }, [closedTickets, openTickets, searchQuery, view]);

  const visibleReviews = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return studio.reviews;
    return studio.reviews.filter((r) =>
      [r.orderCode, r.skuName, r.customerComment, r.publicReplyDraft]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  }, [searchQuery, studio.reviews]);

  const patchTicket = (id: string, patch: Partial<CskhTicketItem>) => {
    setStudio((prev) => {
      const next: CskhStudioState = {
        ...prev,
        tickets: prev.tickets.map((t) => (t.id === id ? { ...t, ...patch } : t)),
      };
      void syncToServerMemory(next, false);
      return next;
    });
  };

  const patchReview = (id: string, patch: Partial<CskhBadReviewItem>) => {
    setStudio((prev) => {
      const next: CskhStudioState = {
        ...prev,
        reviews: prev.reviews.map((r) => (r.id === id ? { ...r, ...patch } : r)),
      };
      void syncToServerMemory(next, false);
      return next;
    });
  };

  const dispatchPrompt = (prompt: string) => {
    void flushPendingSave();
    onSendToChat(prompt);
  };

  const handleScanInbox = () => {
    dispatchPrompt(
      `Mở ${labels.portalName} bằng agent_browser_open ({ noSnapshot: true }), đọc JSON hội thoại chờ trả lời kèm thẻ sản phẩm (mã SP, tên SP, phân loại/quy cách, giá, ảnh) và 3–5 tin nhắn gần nhất qua agent_browser_json rồi cập nhật 1 lần vào ${CSKH_MEMORY_PATH} bằng cskh-studio.mjs batch-json.`,
    );
  };

  const handleApproveAndSend = (tkt: CskhTicketItem) => {
    const reply = (tkt.safeDraftReply ?? "").trim();
    if (!reply) {
      flashToast("Chưa có nội dung trả lời để gửi.");
      return;
    }
    const chatUrl = tkt.chatUrl?.trim() || labels.portalUrl;
    const prod = [tkt.productCode, tkt.productName, tkt.productVariant].filter(Boolean).join(" · ");
    dispatchPrompt(
      `Tôi đã duyệt câu trả lời cho khách "${tkt.customerName}"${prod ? ` (${prod})` : ""}. Mở ${chatUrl}, gửi đúng nội dung sau và chuyển ca sang đã xử lý trong ${CSKH_MEMORY_PATH}:\n"${reply}"`,
    );
  };

  const handleApproveReview = (rev: CskhBadReviewItem) => {
    const reply = (rev.publicReplyDraft ?? "").trim();
    if (!reply) {
      flashToast("Chưa có nội dung phản hồi đánh giá.");
      return;
    }
    dispatchPrompt(
      `Tôi đã duyệt phản hồi công khai cho đánh giá ${rev.stars} sao (${rev.skuName}, đơn ${rev.orderCode}). Hãy gửi phản hồi sau lên sàn và cập nhật trạng thái trong ${CSKH_MEMORY_PATH}:\n"${reply}"`,
    );
  };

  const displayChatRate = studio.sla.currentChatResponsePct ?? studio.sla.lastKnownChatResponsePct ?? null;
  const chatRateText =
    typeof displayChatRate === "number" && Number.isFinite(displayChatRate)
      ? `${displayChatRate.toFixed(1)}%`
      : "—";

  return (
    <main
      data-bot-tool="customer-care"
      data-studio-industry={industry}
      aria-label={`Bảng kết quả CSKH — ${bot.name}`}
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
              {openTickets.length} ca đang mở · {pendingReviews.length} đánh giá chờ xử lý · Phản hồi chat: {chatRateText}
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
            onClick={handleScanInbox}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-hairline/50 bg-raised px-3 text-[12px] font-medium text-ink transition-colors hover:bg-ink/[0.06]"
          >
            <Search size={13} />
            Quét mới
          </button>
          <button
            type="button"
            data-bot-tool-switch="chat"
            onClick={() => {
              void flushPendingSave();
              onSwitchToChat();
            }}
            className="inline-flex h-8 items-center gap-1.5 rounded-full bg-accent px-3 text-[12px] font-medium text-accent-ink hover:opacity-90"
          >
            <MessageSquare size={13} />
            Quay lại Chat
          </button>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        <div className="mx-auto flex w-full max-w-[960px] flex-col gap-3">
          {toast && (
            <div role="status" className="rounded-xl border border-hairline/50 bg-card px-3.5 py-2 text-[12px] text-ink-secondary">
              {toast}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5" role="tablist" aria-label="Bộ lọc kết quả CSKH">
              {(
                [
                  { id: "open", label: `Đang mở (${openTickets.length})` },
                  { id: "closed", label: `Đã xong (${closedTickets.length})` },
                  { id: "reviews", label: `Đánh giá 1–3★ (${studio.reviews.length})` },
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

          {view !== "reviews" ? (
            visibleTickets.length === 0 ? (
              <div className="rounded-2xl border border-hairline/40 bg-card px-5 py-10 text-center text-[13px] text-ink-secondary">
                Chưa có hội thoại nào trong mục này. Nhắn lệnh trong Chat hoặc bấm <strong>Quét mới</strong>.
              </div>
            ) : (
              <div className="flex flex-col gap-2.5">
                {visibleTickets.map((tkt) => {
                  const hasProduct = Boolean(tkt.productCode || tkt.productName || tkt.productImage);
                  const history = tkt.recentMessages ?? [];
                  const sellerUrl = tkt.chatUrl?.trim() || labels.portalUrl;
                  return (
                    <article
                      key={tkt.id}
                      className="space-y-3 rounded-2xl border border-hairline/50 bg-card p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex min-w-0 flex-wrap items-center gap-2">
                          <span className="text-[13px] font-semibold text-ink">{tkt.customerName}</span>
                          {tkt.orderCode && (
                            <span className="font-mono text-[11px] text-ink-tertiary">{tkt.orderCode}</span>
                          )}
                          {tkt.lastMessageAt && (
                            <span className="text-[12px] text-ink-tertiary tabular-nums">
                              {formatShortTime(tkt.lastMessageAt)}
                            </span>
                          )}
                        </div>
                        <span
                          className={cn(
                            "rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
                            STATUS_BADGE[tkt.status],
                          )}
                        >
                          {STATUS_LABEL[tkt.status]}
                        </span>
                      </div>

                      {hasProduct && (
                        <div className="flex items-center gap-3 rounded-xl border border-hairline/40 bg-inset/60 px-3 py-2">
                          {tkt.productImage && (
                            <img
                              src={tkt.productImage}
                              alt={tkt.productName || tkt.productCode || "Sản phẩm"}
                              className="size-11 shrink-0 rounded-lg border border-hairline/40 object-cover"
                            />
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              {tkt.productCode && (
                                <span className="rounded bg-raised px-1.5 py-0.5 font-mono text-[11px] font-medium text-ink">
                                  {tkt.productCode}
                                </span>
                              )}
                              <span className="truncate text-[13px] font-medium text-ink">
                                {tkt.productName || "Sản phẩm khách đang hỏi"}
                              </span>
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[12px] text-ink-secondary">
                              {tkt.productVariant && <span>{tkt.productVariant}</span>}
                              {tkt.productPrice && (
                                <span className="font-mono font-medium text-ink tabular-nums">
                                  {formatPriceVnd(tkt.productPrice)}
                                </span>
                              )}
                              {tkt.stockSizeNote && (
                                <span className="text-ink-tertiary">{tkt.stockSizeNote}</span>
                              )}
                            </div>
                          </div>
                          {tkt.productUrl && (
                            <a
                              href={tkt.productUrl}
                              target="_blank"
                              rel="noreferrer"
                              title="Mở trang sản phẩm"
                              className="inline-flex size-7 shrink-0 items-center justify-center rounded-full text-ink-tertiary hover:bg-ink/[0.06] hover:text-ink"
                            >
                              <ExternalLink size={13} />
                            </a>
                          )}
                        </div>
                      )}

                      <div className="space-y-1.5 rounded-xl bg-inset/50 px-3 py-2.5 text-[13px]">
                        {history.length > 0 ? (
                          history.slice(-5).map((m, idx) => (
                            <div key={idx} className="flex items-baseline gap-2 leading-snug">
                              <span
                                className={cn(
                                  "shrink-0 text-[11px] font-medium",
                                  m.sender === "shop" ? "text-ink-tertiary" : "text-accent-text",
                                )}
                              >
                                {m.sender === "shop" ? "Shop:" : "Khách:"}
                              </span>
                              <span className="text-ink">{m.text}</span>
                              {m.time && (
                                <span className="ml-auto shrink-0 text-[11px] text-ink-tertiary tabular-nums">
                                  {formatShortTime(m.time)}
                                </span>
                              )}
                            </div>
                          ))
                        ) : (
                          <div className="text-ink">{tkt.customerMessage}</div>
                        )}
                      </div>

                      <div className="space-y-2">
                        <textarea
                          rows={2}
                          value={tkt.safeDraftReply}
                          onChange={(e) => patchTicket(tkt.id, { safeDraftReply: e.target.value })}
                          placeholder="Câu trả lời AI đề xuất..."
                          className="w-full rounded-xl border border-hairline/50 bg-inset px-3 py-2 text-[13px] text-ink outline-none focus:border-accent"
                        />
                        <div className="flex flex-wrap items-center justify-end gap-2">
                          <a
                            href={sellerUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-hairline/50 bg-raised px-3 text-[12px] font-medium text-ink transition-colors hover:bg-ink/[0.06]"
                          >
                            <ExternalLink size={12} />
                            {labels.openPortalLabel}
                          </a>
                          {tkt.status !== "resolved" && (
                            <button
                              type="button"
                              onClick={() => handleApproveAndSend(tkt)}
                              className="inline-flex h-8 items-center gap-1.5 rounded-full bg-success px-3.5 text-[12px] font-medium text-success-ink hover:opacity-90"
                            >
                              <Send size={12} />
                              Duyệt & gửi
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )
          ) : visibleReviews.length === 0 ? (
            <div className="rounded-2xl border border-hairline/40 bg-card px-5 py-10 text-center text-[13px] text-ink-secondary">
              Chưa có đánh giá 1–3 sao nào.
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {visibleReviews.map((rev) => (
                <article
                  key={rev.id}
                  className="space-y-2.5 rounded-2xl border border-hairline/50 bg-card p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-0.5 text-[12px] font-medium text-warning tabular-nums">
                        <Star size={12} className="fill-current" />
                        {rev.stars}★
                      </span>
                      <span className="text-[13px] font-semibold text-ink">{rev.skuName}</span>
                      {rev.orderCode && (
                        <span className="font-mono text-[11px] text-ink-tertiary">{rev.orderCode}</span>
                      )}
                    </div>
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
                        rev.status === "replied_3b"
                          ? "border-success/40 bg-success/10 text-success"
                          : "border-warning/40 bg-warning/10 text-warning",
                      )}
                    >
                      {rev.status === "replied_3b" && <CheckCircle2 size={11} />}
                      {rev.status === "replied_3b" ? "Đã phản hồi" : "Chờ phản hồi"}
                    </span>
                  </div>

                  <p className="rounded-xl bg-inset/50 px-3 py-2 text-[13px] text-ink">{rev.customerComment}</p>

                  <textarea
                    rows={2}
                    value={rev.publicReplyDraft}
                    onChange={(e) => patchReview(rev.id, { publicReplyDraft: e.target.value })}
                    placeholder="Phản hồi công khai đề xuất..."
                    className="w-full rounded-xl border border-hairline/50 bg-inset px-3 py-2 text-[13px] text-ink outline-none focus:border-accent"
                  />

                  {rev.status !== "replied_3b" && (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => handleApproveReview(rev)}
                        className="inline-flex h-8 items-center gap-1.5 rounded-full bg-success px-3.5 text-[12px] font-medium text-success-ink hover:opacity-90"
                      >
                        <Send size={12} />
                        Duyệt phản hồi
                      </button>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
