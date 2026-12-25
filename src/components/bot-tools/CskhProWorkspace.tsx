import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ClipboardCopy,
  Headset,
  MessageSquare,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  Truck,
} from "lucide-react";
import { BotAvatar } from "@/components/Avatar";
import {
  appendTpbvskDisclaimer,
  createDefaultCskhStudioState,
  CSKH_MEMORY_PATH,
  detectCskhBotContext,
  detectCustomerInquiryPriority,
  parseCskhMemoryDoc,
  readLocalCskhStudioState,
  scanCskhMessageGuardrails,
  serializeCskhMemoryDoc,
  writeLocalCskhStudioState,
  type CskhBadReviewItem,
  type CskhQuickReplyTemplate,
  type CskhReviewStatus,
  type CskhShiftSlaConfig,
  type CskhStudioState,
  type CskhTicketCategory,
  type CskhTicketItem,
  type CskhTicketPriority,
  type CskhTicketStatus,
} from "@/lib/cskh-engine";
import { cn } from "@/lib/cn";
import { api, useStore, type Bot } from "@/state/store";

type CskhTab = "triage" | "guardrail" | "playbook";
type TicketFilter = "all" | "p0" | "p1" | "open" | "resolved";

const fieldCls =
  "h-9 w-full rounded-lg border border-hairline/60 bg-inset px-2.5 text-[13px] text-ink outline-none transition-colors focus:border-accent";

const CATEGORY_OPTIONS: Array<{ id: CskhTicketCategory; label: string }> = [
  { id: "allergy_or_medical_p0", label: "🚨 Kích ứng da / Phản ứng sức khỏe (P0)" },
  { id: "off_platform_or_crisis_p0", label: "🚨 Đòi hoàn ngoài sàn / Dọa phốt (P0)" },
  { id: "packaging_damage_p1", label: "🟠 Vỡ / Rò rỉ / Rách seal / Sai món (P1)" },
  { id: "sensitive_group_p1", label: "🟠 Bầu / Bệnh nền / Thuốc kê đơn (P1)" },
  { id: "legal_doc_p1", label: "🟠 Xin phiếu công bố / Tem phụ (P1)" },
  { id: "consult_p2", label: "🟢 Tư vấn sản phẩm / Combo / HDSD (P2)" },
];

const TICKET_STATUS_OPTIONS: Array<{ id: CskhTicketStatus; label: string }> = [
  { id: "open", label: "Đang mở · Cần xử lý" },
  { id: "waiting_customer", label: "Đã hỏi · Chờ khách gửi ảnh/mã đơn" },
  { id: "resolved", label: "Đã xử lý xong" },
];

const REVIEW_STATUS_OPTIONS: Array<{ id: CskhReviewStatus; label: string }> = [
  { id: "pending_3b", label: "Chờ hoàn tất 3B" },
  { id: "replied_3b", label: "Đã nhắn riêng + Đáp công khai" },
];

const PRIORITY_BADGE: Record<CskhTicketPriority, string> = {
  P0: "border-danger/60 bg-danger/15 text-danger font-semibold",
  P1: "border-warning/50 bg-warning/15 text-warning font-semibold",
  P2: "border-success/40 bg-success/15 text-success font-semibold",
};

function parseNum(raw: string, fallback = 0): number {
  const cleaned = raw.replace(/[^\d.-]/g, "");
  if (!cleaned) return fallback;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? Math.max(0, parsed) : fallback;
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

export function CskhProWorkspace({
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
  const ctx = useMemo(() => detectCskhBotContext(botMeta), [botMeta]);

  const [view, setView] = useState<CskhTab>("triage");
  const [studio, setStudio] = useState<CskhStudioState>(() =>
    readLocalCskhStudioState(bot.id, botMeta),
  );
  const [ticketFilter, setTicketFilter] = useState<TicketFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [checkerDraft, setCheckerDraft] = useState("");
  const [addingTicket, setAddingTicket] = useState(false);
  const [addingReview, setAddingReview] = useState(false);
  const [addingTemplate, setAddingTemplate] = useState(false);

  const [newTicket, setNewTicket] = useState({
    orderCode: "",
    customerName: "",
    priority: "P1" as CskhTicketPriority,
    category: "packaging_damage_p1" as CskhTicketCategory,
    customerMessage: "",
    safeDraftReply: "",
  });

  const [newReview, setNewReview] = useState({
    orderCode: "",
    skuName: "",
    stars: 1 as 1 | 2 | 3,
    customerComment: "",
    publicReplyDraft: "",
  });

  const [newTemplate, setNewTemplate] = useState({
    title: "",
    scenario: "",
    content: "",
  });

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
    window.setTimeout(() => setToast((cur) => (cur === message ? "" : cur)), 3400);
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
    (prompt: string, nextStateOverride?: CskhStudioState) => {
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
          `/api/bots/${encodeURIComponent(bot.id)}/memory/file?path=${encodeURIComponent(CSKH_MEMORY_PATH)}`,
          { background: true },
        );
        if (doc?.text) {
          const parsed = parseCskhMemoryDoc(doc.text, botMeta);
          if (parsed) {
            setStudio(parsed);
            writeLocalCskhStudioState(bot.id, parsed);
            if (notify) flashToast("Đã đồng bộ ca trực CSKH, đánh giá & mẫu câu mới nhất từ máy chủ.");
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
    setStudio(readLocalCskhStudioState(bot.id, botMeta));
    setTicketFilter("all");
    setSearchQuery("");
    setCheckerDraft("");
    void fetchFromServerMemory(false);
    return () => {
      void flushPendingSave();
    };
  }, [bot.id, botMeta, fetchFromServerMemory, flushPendingSave]);

  const updateStudio = (updater: (prev: CskhStudioState) => CskhStudioState) => {
    setStudio((prev) => {
      const next = updater(prev);
      void syncToServerMemory(next, false);
      return next;
    });
  };

  const patchSla = (patch: Partial<CskhShiftSlaConfig>) => {
    updateStudio((prev) => ({
      ...prev,
      sla: { ...prev.sla, ...patch },
    }));
  };

  const openP0Tickets = useMemo(
    () => studio.tickets.filter((t) => t.priority === "P0" && t.status !== "resolved"),
    [studio.tickets],
  );
  const openP1Tickets = useMemo(
    () => studio.tickets.filter((t) => t.priority === "P1" && t.status !== "resolved"),
    [studio.tickets],
  );
  const pending3bReviews = useMemo(
    () => studio.reviews.filter((r) => r.status === "pending_3b"),
    [studio.reviews],
  );
  const hasDemoTickets = useMemo(() => studio.tickets.some((t) => t.demo), [studio.tickets]);
  const hasDemoReviews = useMemo(() => studio.reviews.some((r) => r.demo), [studio.reviews]);

  const filteredTickets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return studio.tickets.filter((t) => {
      if (ticketFilter === "p0" && t.priority !== "P0") return false;
      if (ticketFilter === "p1" && t.priority !== "P1") return false;
      if (ticketFilter === "open" && t.status === "resolved") return false;
      if (ticketFilter === "resolved" && t.status !== "resolved") return false;
      if (!q) return true;
      return (
        t.orderCode.toLowerCase().includes(q) ||
        t.customerName.toLowerCase().includes(q) ||
        t.customerMessage.toLowerCase().includes(q)
      );
    });
  }, [searchQuery, studio.tickets, ticketFilter]);

  const liveScan = useMemo(
    () => scanCskhMessageGuardrails(checkerDraft, ctx),
    [checkerDraft, ctx],
  );

  const handleCustomerMsgInputForNewTicket = (msg: string) => {
    const triaged = detectCustomerInquiryPriority(msg, ctx.industry);
    setNewTicket((prev) => ({
      ...prev,
      customerMessage: msg,
      priority: triaged.priority,
      category: triaged.category,
    }));
  };

  const handleAddTicket = () => {
    const msg = newTicket.customerMessage.trim();
    if (!msg) {
      flashToast("Vui lòng nhập nội dung tin nhắn hoặc vấn đề khách phản ánh.");
      return;
    }
    const created: CskhTicketItem = {
      id: `tkt-${Date.now().toString(36)}`,
      priority: newTicket.priority,
      orderCode: newTicket.orderCode.trim().toUpperCase() || "CHƯA CÓ MÃ ĐƠN",
      customerName: newTicket.customerName.trim() || "Khách hàng trên sàn",
      category: newTicket.category,
      customerMessage: msg,
      safeDraftReply: newTicket.safeDraftReply.trim(),
      status: "open",
      zaloAlerted: false,
    };
    updateStudio((prev) => ({ ...prev, tickets: [created, ...prev.tickets] }));
    setAddingTicket(false);
    setNewTicket({
      orderCode: "",
      customerName: "",
      priority: "P1",
      category: "packaging_damage_p1",
      customerMessage: "",
      safeDraftReply: "",
    });
    flashToast(`Đã thêm ca trực [${created.priority}] của khách ${created.customerName}.`);
  };

  const handlePatchTicket = (id: string, patch: Partial<CskhTicketItem>) => {
    updateStudio((prev) => ({
      ...prev,
      tickets: prev.tickets.map((t) => (t.id === id ? { ...t, ...patch, demo: undefined } : t)),
    }));
  };

  const handleRemoveTicket = (id: string) => {
    updateStudio((prev) => ({
      ...prev,
      tickets: prev.tickets.filter((t) => t.id !== id),
    }));
  };

  const handleClearDemoTickets = () => {
    updateStudio((prev) => ({
      ...prev,
      tickets: prev.tickets.filter((t) => !t.demo),
    }));
    flashToast("Đã xóa các ca trực mẫu minh họa.");
  };

  const handleAddReview = () => {
    const comment = newReview.customerComment.trim();
    if (!comment) {
      flashToast("Vui lòng nhập nội dung đánh giá của khách.");
      return;
    }
    const created: CskhBadReviewItem = {
      id: `rev-${Date.now().toString(36)}`,
      orderCode: newReview.orderCode.trim().toUpperCase() || "CHƯA RÕ ĐƠN",
      skuName: newReview.skuName.trim() || "Sản phẩm gian hàng",
      stars: newReview.stars,
      customerComment: comment,
      publicReplyDraft: newReview.publicReplyDraft.trim(),
      privateActionNote: "Cần nhắn riêng hỗ trợ trong Chat sàn",
      status: "pending_3b",
    };
    updateStudio((prev) => ({ ...prev, reviews: [created, ...prev.reviews] }));
    setAddingReview(false);
    setNewReview({
      orderCode: "",
      skuName: "",
      stars: 1,
      customerComment: "",
      publicReplyDraft: "",
    });
    flashToast(`Đã ghi nhận đánh giá ${created.stars}⭐ vào danh sách xử lý 3B.`);
  };

  const handlePatchReview = (id: string, patch: Partial<CskhBadReviewItem>) => {
    updateStudio((prev) => ({
      ...prev,
      reviews: prev.reviews.map((r) => (r.id === id ? { ...r, ...patch, demo: undefined } : r)),
    }));
  };

  const handleRemoveReview = (id: string) => {
    updateStudio((prev) => ({
      ...prev,
      reviews: prev.reviews.filter((r) => r.id !== id),
    }));
  };

  const handleClearDemoReviews = () => {
    updateStudio((prev) => ({
      ...prev,
      reviews: prev.reviews.filter((r) => !r.demo),
    }));
    flashToast("Đã xóa đánh giá mẫu minh họa.");
  };

  const handleAddQuickReply = () => {
    const title = newTemplate.title.trim();
    const content = newTemplate.content.trim();
    if (!title || !content) {
      flashToast("Vui lòng nhập tiêu đề và nội dung mẫu câu.");
      return;
    }
    const check = scanCskhMessageGuardrails(content, ctx);
    if (!check.canSendSafely) {
      flashToast("Mẫu câu đang chứa từ khóa vi phạm Vùng B hoặc thiếu khuyến cáo — vui lòng sửa sạch trước khi lưu!");
      setCheckerDraft(content);
      return;
    }
    const created: CskhQuickReplyTemplate = {
      id: `qr-${Date.now().toString(36)}`,
      title,
      scenario: newTemplate.scenario.trim() || "Mẫu trả lời riêng của shop",
      content,
    };
    updateStudio((prev) => ({
      ...prev,
      quickReplies: [created, ...prev.quickReplies],
    }));
    setAddingTemplate(false);
    setNewTemplate({ title: "", scenario: "", content: "" });
    flashToast("Đã lưu mẫu câu trả lời sạch luật vào thư viện của shop.");
  };

  const handleRemoveQuickReply = (id: string) => {
    updateStudio((prev) => ({
      ...prev,
      quickReplies: prev.quickReplies.filter((q) => q.id !== id),
    }));
  };

  const handleResetDefaults = () => {
    const fresh = createDefaultCskhStudioState(botMeta);
    updateStudio(() => fresh);
    flashToast("Đã khôi phục dữ liệu mẫu Trung tâm CSKH mặc định.");
  };

  const handleCopySafeText = async (textToCopy: string) => {
    const trimmed = textToCopy.trim();
    if (!trimmed) {
      flashToast("Chưa có nội dung câu trả lời để sao chép.");
      return;
    }
    const check = scanCskhMessageGuardrails(trimmed, ctx);
    if (!check.canSendSafely) {
      setView("guardrail");
      setCheckerDraft(trimmed);
      flashToast("Phát hiện lỗi Vùng B / Luật ngành hàng! Vui lòng xử lý cảnh báo đỏ trước khi copy gửi khách.");
      return;
    }
    try {
      await navigator.clipboard.writeText(trimmed);
      flashToast("Đã sao chép câu trả lời sạch luật vào clipboard (0 tốn token AI).");
    } catch {
      flashToast("Không thể truy cập clipboard trình duyệt.");
    }
  };

  const handleScanInboxFromPlatform = () => {
    const portal =
      ctx.platform === "shopee"
        ? "Kênh Người Bán Shopee (Shopee Chat & Quản lý Đánh giá)"
        : "TikTok Shop Seller Center (Hộp thư Chat khách hàng & Đánh giá sản phẩm)";
    const lawNote =
      ctx.industry === "tpbvsk"
        ? "bắt buộc kèm câu khuyến cáo TPBVSK khi nêu công dụng"
        : ctx.industry === "cosmetics"
          ? "cấm tuyệt đối từ đặc trị / chữa khỏi / trắng cấp tốc"
          : "trung thực đúng thông tin sản phẩm, không cam kết phóng đại";
    dispatchPromptWithFlush(
      `[QUY CHẾ ĐỌC JSON SIÊU TIẾT KIỆM TOKEN — CẤM MỞ CHỤP SNAPSHOT TỪNG HỘI THOẠI]\nHãy chạy node .agents/skills/cskh-studio-sync/scripts/cskh-studio.mjs summary để đọc chuẩn SLA (${ctx.slaWindowLabel} >= ${studio.sla.slaTargetPct}%) từ ${CSKH_MEMORY_PATH}. Sau đó mở trình duyệt ${portal} đang đăng nhập của gian hàng ${ctx.brandLabel}:\n1) Gắn ngay mã JS từ cskh-studio.mjs browser-hook qua agent_browser_eval ({ world: "page" }) và gọi window.__BMB_DRAIN__("") / window.__BMB_DOM_JSON__(100) để đọc thẳng dữ liệu JSON danh sách tin nhắn chưa phản hồi, % phản hồi Chat SLA và đánh giá 1–3 sao mới nhất.\n2) Phân loại đúng ma trận P0 / P1 / P2, soạn câu trả lời Bản nháp sạch luật (${lawNote} & 0 vi phạm VÙNG B) và ghi hàng loạt 1 lần lên Bảng CSKH qua node .agents/skills/cskh-studio-sync/scripts/cskh-studio.mjs batch-json (hoặc cskh-studio.mjs upsert-ticket / upsert-review / set-sla).\n3) Nếu phát hiện ca P0 khẩn cấp hoặc đòi giao dịch ngoài sàn, bắn ngay cảnh báo sang ${ctx.zaloAlertBotMention}.`,
    );
  };

  const handleAlertZaloP0ForTicket = (tkt: CskhTicketItem) => {
    const nextState: CskhStudioState = {
      ...studio,
      tickets: studio.tickets.map((t) =>
        t.id === tkt.id ? { ...t, zaloAlerted: true, demo: undefined } : t,
      ),
    };
    dispatchPromptWithFlush(
      `[KHẨN CẤP P0 — CSKH ${ctx.brandLabel}] Hãy dùng coordinate_bots bắn ngay chuông cảnh báo P0 về điện thoại chủ shop qua ${ctx.zaloAlertBotMention}:\n- Khách hàng: ${tkt.customerName} · Mã đơn: ${tkt.orderCode}\n- Phân loại: ${CATEGORY_OPTIONS.find((c) => c.id === tkt.category)?.label ?? tkt.category}\n- Tin nhắn khách báo: "${tkt.customerMessage}"\n- Yêu cầu nhân sự trực vào hộp thư sàn tiếp quản trong 15 phút.`,
      nextState,
    );
  };

  const handleAskWarehouseForTicket = (tkt: CskhTicketItem) => {
    dispatchPromptWithFlush(
      `Hãy dùng coordinate_bots (consult: true) phối hợp ngay với đồng đội ${ctx.warehouseBotMention} cùng phòng để kiểm tra cho đơn hàng ${tkt.orderCode} (khách ${tkt.customerName}):\n- Phản ánh của khách: "${tkt.customerMessage}"\n- Cần Kho Vận đối chiếu: Mã lô xuất FEFO, hạn sử dụng và mã video đóng gói 5 bước của đơn ${tkt.orderCode} để CSKH phản hồi chuẩn xác cho khách ngay trong chat sàn.`,
    );
  };

  const handleAiDraftTicketReply = (tkt: CskhTicketItem) => {
    dispatchPromptWithFlush(
      `Dựa trên quy chuẩn CSKH của gian hàng ${ctx.brandLabel}, hãy soạn câu trả lời Bản nháp an toàn tuyệt đối (0 vi phạm VÙNG B${ctx.industry === "tpbvsk" ? ", đủ khuyến cáo TPBVSK" : ctx.industry === "cosmetics" ? ", đúng quy định Mỹ phẩm" : ""}) cho ca [${tkt.priority}] của khách ${tkt.customerName} (Đơn: ${tkt.orderCode}):\n- Khách nhắn: "${tkt.customerMessage}"\nSau khi kiểm tra an toàn, hãy cập nhật bản nháp vào ca này trong ${CSKH_MEMORY_PATH}.`,
    );
  };

  const handleAiDraftReview3B = (rev: CskhBadReviewItem) => {
    dispatchPromptWithFlush(
      `Hãy áp dụng đúng công thức 3B (1. Bình tĩnh cảm ơn & thấu hiểu -> 2. Soạn tin nhắn riêng hỗ trợ trong Chat sàn -> 3. Soạn câu phản hồi công khai 3 câu lịch sự, tuyệt đối cấm hứa tặng tiền/quà đổi 5 sao và cấm VÙNG B) cho đánh giá ${rev.stars}⭐ đơn ${rev.orderCode} (${rev.skuName}):\n- Khách đánh giá: "${rev.customerComment}"\nCập nhật trực tiếp lên Bảng CSKH qua lệnh node .agents/skills/cskh-studio-sync/scripts/cskh-studio.mjs upsert-review --order "${rev.orderCode}".`,
    );
  };

  const handleReportReviewRootCauseToWarehouse = (rev: CskhBadReviewItem) => {
    dispatchPromptWithFlush(
      `Hãy dùng coordinate_bots chuyển thông tin lỗi gốc từ đánh giá ${rev.stars}⭐ của đơn ${rev.orderCode} (${rev.skuName}) sang đồng đội ${ctx.warehouseBotMention} cùng phòng:\n- Nội dung khách phản ánh: "${rev.customerComment}"\n- Đề nghị Kho Vận kiểm tra lại khâu đóng gói 5 bước / tuyến ĐVVC và mã lô xuất của đơn này.`,
    );
  };

  const handleAiRewriteCleanGuardrail = () => {
    const raw = checkerDraft.trim();
    if (!raw) {
      flashToast("Vui lòng nhập câu trả lời cần viết lại vào khung kiểm duyệt.");
      return;
    }
    const issues = liveScan.violations.map((v) => `- ${v.reason} (Dính: "${v.matchedText}")`).join("\n");
    dispatchPromptWithFlush(
      `Hãy viết lại câu trả lời CSKH dưới đây cho gian hàng ${ctx.brandLabel} sao cho lịch sự, tự nhiên, giữ đúng ý hỗ trợ khách nhưng SẠCH 100% các lỗi rào chắn pháp lý & VÙNG B sau:\n${issues || "- Kiểm tra chuẩn văn phong Em/Shop - Anh/Chị của gian hàng."}\n\nCâu gốc cần viết lại:\n"${raw}"`,
    );
  };

  return (
    <main
      data-bot-tool="customer-care"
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
            aria-label="Phân hệ CSKH"
          >
            <button
              type="button"
              role="tab"
              aria-selected={view === "triage"}
              onClick={() => setView("triage")}
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium whitespace-nowrap transition-colors",
                view === "triage"
                  ? "bg-success text-success-ink font-semibold"
                  : "text-ink-secondary hover:text-ink",
              )}
            >
              <Headset size={13} />
              Ca Nóng P0/P1 & Đánh Giá ({openP0Tickets.length + openP1Tickets.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={view === "guardrail"}
              onClick={() => setView("guardrail")}
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium whitespace-nowrap transition-colors",
                view === "guardrail"
                  ? "bg-success text-success-ink font-semibold"
                  : "text-ink-secondary hover:text-ink",
              )}
            >
              <ShieldCheck size={13} />
              Kiểm Duyệt Luật & Mẫu Nhanh
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={view === "playbook"}
              onClick={() => setView("playbook")}
              className={cn(
                "inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium whitespace-nowrap transition-colors",
                view === "playbook"
                  ? "bg-success text-success-ink font-semibold"
                  : "text-ink-secondary hover:text-ink",
              )}
            >
              <BookOpen size={13} />
              Sổ Tay Tư Vấn & SLA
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

          {view === "triage" && (
            <div className="flex flex-col gap-3.5">
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <KpiCard
                  label={ctx.slaWindowLabel}
                  value={`${studio.sla.currentChatResponsePct}%`}
                  hint={`Chuẩn sàn >= ${studio.sla.slaTargetPct}% · Đánh giá: ${studio.sla.shopRating !== null ? `${studio.sla.shopRating}⭐` : "—"}`}
                  tone={
                    studio.sla.currentChatResponsePct < studio.sla.slaTargetPct ? "danger" : "success"
                  }
                />
                <KpiCard
                  label="Ca khẩn cấp P0 đang mở"
                  value={`${openP0Tickets.length} ca`}
                  hint="Kích ứng / Phản ứng y tế / Đòi hoàn ngoài sàn"
                  tone={openP0Tickets.length > 0 ? "danger" : "ink"}
                />
                <KpiCard
                  label="Ca ưu tiên P1 chờ phối hợp"
                  value={`${openP1Tickets.length} ca`}
                  hint="Vỡ rò rỉ / Bầu & bệnh nền / Xin giấy công bố"
                  tone={openP1Tickets.length > 0 ? "warning" : "ink"}
                />
                <KpiCard
                  label="Đánh giá 1–3⭐ chờ quy trình 3B"
                  value={`${pending3bReviews.length} đánh giá`}
                  hint={ctx.platformHealthBadge}
                  tone={pending3bReviews.length > 0 ? "warning" : "ink"}
                />
              </div>

              {(openP0Tickets.length > 0 ||
                studio.sla.currentChatResponsePct < studio.sla.slaTargetPct) && (
                <div
                  role="alert"
                  className="flex flex-wrap items-center gap-2 rounded-xl border border-danger/50 bg-danger/10 px-3.5 py-2.5 text-[12px] text-danger"
                >
                  <ShieldAlert size={15} className="shrink-0" />
                  <div className="min-w-0 flex-1">
                    {openP0Tickets.length > 0 && (
                      <span>
                        <strong>Cảnh báo KHẨN P0 ({openP0Tickets.length} ca đang mở):</strong> Dừng tư vấn chốt đơn, hướng dẫn khách ngưng dùng an toàn ngay trong chat sàn và bấm{" "}
                        <strong>Bắn Zalo khẩn</strong> để nhân sự chuyên môn tiếp quản trong 15 phút.{" "}
                      </span>
                    )}
                    {studio.sla.currentChatResponsePct < studio.sla.slaTargetPct && (
                      <span>
                        <strong>Cảnh báo tụt SLA phản hồi Chat:</strong> Hiện ở mức{" "}
                        {studio.sla.currentChatResponsePct}% (thấp hơn chuẩn {studio.sla.slaTargetPct}%).
                      </span>
                    )}
                  </div>
                </div>
              )}

              <section className="rounded-2xl border border-hairline/50 bg-card p-4 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div>
                    <h2 className="text-[14px] font-semibold text-ink">
                      1. Hàng Đợi Trực Ca Hỗ Trợ Khách Hàng (Sàng Lọc P0 / P1 / P2)
                    </h2>
                    <p className="text-[12px] text-ink-secondary">
                      Mọi câu trả lời nháp trên bảng đều được quét tự động qua tường lửa Vùng B{ctx.industry === "tpbvsk" ? " & Luật TPBVSK" : ctx.industry === "cosmetics" ? " & Luật Mỹ phẩm" : ""} trước khi sao chép gửi khách.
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
                      onClick={handleScanInboxFromPlatform}
                      className="inline-flex h-8 items-center gap-1.5 rounded-full bg-accent px-3.5 text-[12px] font-semibold text-accent-ink hover:opacity-90"
                    >
                      <Search size={13} />
                      Giao AI quét hộp thư Chat & Đánh giá trên sàn
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddingTicket((v) => !v)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-full border border-hairline/50 bg-raised px-3 text-[12px] font-medium text-ink hover:bg-raised-hover"
                    >
                      <Plus size={13} />
                      Ghi nhận ca mới
                    </button>
                    {hasDemoTickets && (
                      <button
                        type="button"
                        onClick={handleClearDemoTickets}
                        className="inline-flex h-8 items-center gap-1.5 rounded-full border border-hairline/50 bg-raised px-3 text-[12px] font-medium text-ink-secondary hover:bg-raised-hover hover:text-ink"
                      >
                        <Trash2 size={13} />
                        Xóa ca mẫu
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { id: "all", label: `Tất cả (${studio.tickets.length})` },
                        { id: "p0", label: `🚨 Khẩn P0 (${openP0Tickets.length})` },
                        { id: "p1", label: `🟠 Ưu tiên P1 (${openP1Tickets.length})` },
                        { id: "open", label: "Đang mở" },
                        { id: "resolved", label: "Đã đóng" },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setTicketFilter(f.id)}
                        className={cn(
                          "h-7 rounded-full border px-2.5 text-[11.5px] font-medium transition-colors",
                          ticketFilter === f.id
                            ? "border-success/50 bg-success/15 text-success font-semibold"
                            : "border-hairline/50 bg-inset text-ink-secondary hover:text-ink",
                        )}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  <input
                    type="search"
                    placeholder="Tìm mã đơn, tên khách, triệu chứng..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="h-8 w-full max-w-[280px] rounded-lg border border-hairline/50 bg-inset px-2.5 text-[12px] text-ink outline-none focus:border-accent"
                  />
                </div>

                {addingTicket && (
                  <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-hairline/50 bg-inset/70 p-3 sm:grid-cols-2 lg:grid-cols-4">
                    <input
                      type="text"
                      placeholder="Tên khách hàng"
                      value={newTicket.customerName}
                      onChange={(e) => setNewTicket({ ...newTicket, customerName: e.target.value })}
                      className={fieldCls}
                    />
                    <input
                      type="text"
                      placeholder="Mã đơn hàng (nếu có)"
                      value={newTicket.orderCode}
                      onChange={(e) => setNewTicket({ ...newTicket, orderCode: e.target.value })}
                      className={fieldCls}
                    />
                    <select
                      aria-label="Mức ưu tiên ca mới"
                      value={newTicket.priority}
                      onChange={(e) =>
                        setNewTicket({ ...newTicket, priority: e.target.value as CskhTicketPriority })
                      }
                      className={fieldCls}
                    >
                      <option value="P0">P0 · Khẩn cấp (Kích ứng / Y tế / Khủng hoảng)</option>
                      <option value="P1">P1 · Ưu tiên (Vỡ rỉ / Bầu & Bệnh nền / Giấy tờ)</option>
                      <option value="P2">P2 · Tư vấn thường</option>
                    </select>
                    <select
                      aria-label="Nhóm tình huống"
                      value={newTicket.category}
                      onChange={(e) =>
                        setNewTicket({ ...newTicket, category: e.target.value as CskhTicketCategory })
                      }
                      className={fieldCls}
                    >
                      {CATEGORY_OPTIONS.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      placeholder="Dán tin nhắn khách gửi (tự động nhận diện cờ P0 / P1)..."
                      value={newTicket.customerMessage}
                      onChange={(e) => handleCustomerMsgInputForNewTicket(e.target.value)}
                      className={cn(fieldCls, "sm:col-span-2")}
                    />
                    <input
                      type="text"
                      placeholder="Bản nháp câu trả lời (có thể để trống nhờ AI soạn)"
                      value={newTicket.safeDraftReply}
                      onChange={(e) => setNewTicket({ ...newTicket, safeDraftReply: e.target.value })}
                      className={fieldCls}
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleAddTicket}
                        className="h-9 flex-1 rounded-lg bg-success px-3 text-[12px] font-semibold text-success-ink"
                      >
                        Lưu ca trực
                      </button>
                      <button
                        type="button"
                        onClick={() => setAddingTicket(false)}
                        className="h-9 rounded-lg border border-hairline/50 bg-card px-2.5 text-[12px] text-ink-secondary"
                      >
                        Hủy
                      </button>
                    </div>
                  </div>
                )}

                <div className="space-y-2.5">
                  {filteredTickets.length === 0 ? (
                    <div className="rounded-xl border border-hairline/40 bg-inset/30 px-4 py-8 text-center text-[12.5px] text-ink-secondary">
                      Không có ca trực nào khớp bộ lọc hiện tại. Bấm{" "}
                      <strong>Giao AI quét hộp thư Chat & Đánh giá trên sàn</strong> để cập nhật mới.
                    </div>
                  ) : (
                    filteredTickets.map((tkt) => {
                      const replyScan = scanCskhMessageGuardrails(tkt.safeDraftReply, ctx);
                      return (
                        <div
                          key={tkt.id}
                          className="rounded-xl border border-hairline/50 bg-inset/35 p-3.5 space-y-2.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <select
                                aria-label={`Mức ưu tiên ${tkt.customerName}`}
                                value={tkt.priority}
                                onChange={(e) =>
                                  handlePatchTicket(tkt.id, {
                                    priority: e.target.value as CskhTicketPriority,
                                  })
                                }
                                className={cn(
                                  "h-7 rounded-full border px-2.5 text-[11px] outline-none",
                                  PRIORITY_BADGE[tkt.priority],
                                )}
                              >
                                <option value="P0" className="bg-card text-ink">P0 · KHẨN</option>
                                <option value="P1" className="bg-card text-ink">P1 · ƯU TIÊN</option>
                                <option value="P2" className="bg-card text-ink">P2 · TƯ VẤN</option>
                              </select>
                              <span className="text-[13px] font-semibold text-ink">
                                {tkt.customerName}
                              </span>
                              <span className="rounded-md border border-hairline/50 bg-card px-2 py-0.5 font-mono text-[11.5px] text-ink-secondary">
                                {tkt.orderCode}
                              </span>
                              <span className="text-[11.5px] text-ink-tertiary">
                                {CATEGORY_OPTIONS.find((c) => c.id === tkt.category)?.label}
                              </span>
                              {tkt.demo && (
                                <span className="rounded bg-raised px-1.5 py-0.5 text-[10px] text-ink-tertiary">
                                  Mẫu
                                </span>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <select
                                aria-label={`Trạng thái ca ${tkt.customerName}`}
                                value={tkt.status}
                                onChange={(e) =>
                                  handlePatchTicket(tkt.id, {
                                    status: e.target.value as CskhTicketStatus,
                                  })
                                }
                                className="h-7 rounded-lg border border-hairline/50 bg-card px-2 text-[11.5px] text-ink outline-none focus:border-accent"
                              >
                                {TICKET_STATUS_OPTIONS.map((st) => (
                                  <option key={st.id} value={st.id}>
                                    {st.label}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                onClick={() => handleRemoveTicket(tkt.id)}
                                title="Xóa ca này"
                                className="rounded p-1 text-ink-tertiary hover:bg-raised hover:text-danger"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </div>

                          <div className="rounded-lg border border-hairline/40 bg-card/70 px-3 py-2 text-[12.5px] text-ink">
                            <span className="font-semibold text-ink-secondary">Khách nhắn: </span>
                            {tkt.customerMessage}
                          </div>

                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
                              <span className="font-medium text-ink-secondary">
                                Bản nháp phản hồi trên Chat sàn:
                              </span>
                              {tkt.safeDraftReply.trim() && (
                                <span
                                  className={cn(
                                    "inline-flex items-center gap-1 font-semibold",
                                    replyScan.canSendSafely ? "text-success" : "text-danger",
                                  )}
                                >
                                  {replyScan.canSendSafely ? (
                                    <>
                                      <CheckCircle2 size={12} /> Sạch Vùng B & Luật ngành
                                    </>
                                  ) : (
                                    <>
                                      <AlertTriangle size={12} /> Phát hiện {replyScan.violations.length} lỗi cần sửa
                                    </>
                                  )}
                                </span>
                              )}
                            </div>
                            <textarea
                              rows={2}
                              aria-label={`Bản nháp trả lời ${tkt.customerName}`}
                              value={tkt.safeDraftReply}
                              placeholder="Nhập bản nháp trả lời hoặc bấm 'AI soạn câu trả lời'..."
                              onChange={(e) =>
                                handlePatchTicket(tkt.id, { safeDraftReply: e.target.value })
                              }
                              className="w-full rounded-lg border border-hairline/50 bg-card p-2.5 text-[12.5px] leading-relaxed text-ink outline-none focus:border-accent"
                            />
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {tkt.priority === "P0" && (
                                <button
                                  type="button"
                                  onClick={() => handleAlertZaloP0ForTicket(tkt)}
                                  className={cn(
                                    "inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-[11.5px] font-semibold",
                                    tkt.zaloAlerted
                                      ? "border border-warning/50 bg-warning/15 text-warning"
                                      : "bg-danger text-accent-ink hover:opacity-90",
                                  )}
                                >
                                  <Send size={11} />
                                  {tkt.zaloAlerted ? "Đã báo Zalo · Bắn lại" : "🚨 Bắn chuông Zalo khẩn"}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleAskWarehouseForTicket(tkt)}
                                className="inline-flex h-7 items-center gap-1 rounded-full border border-hairline/50 bg-raised px-2.5 text-[11.5px] font-medium text-ink hover:bg-raised-hover"
                              >
                                <Truck size={11} />
                                Hỏi {ctx.warehouseBotMention}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleAiDraftTicketReply(tkt)}
                                className="inline-flex h-7 items-center gap-1 rounded-full border border-accent/40 bg-accent/15 px-2.5 text-[11.5px] font-semibold text-accent-text hover:bg-accent/25"
                              >
                                <Sparkles size={11} />
                                AI soạn câu trả lời
                              </button>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setCheckerDraft(tkt.safeDraftReply);
                                  setView("guardrail");
                                }}
                                className="inline-flex h-7 items-center gap-1 rounded-full border border-hairline/50 bg-card px-2.5 text-[11.5px] text-ink-secondary hover:bg-raised hover:text-ink"
                              >
                                <ShieldCheck size={11} />
                                Soi chi tiết
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleCopySafeText(tkt.safeDraftReply)}
                                className="inline-flex h-7 items-center gap-1 rounded-full bg-success px-3 text-[11.5px] font-semibold text-success-ink hover:opacity-90"
                              >
                                <ClipboardCopy size={11} />
                                Copy trả lời sạch luật
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </section>

              <section className="rounded-2xl border border-hairline/50 bg-card p-4 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-[14px] font-semibold text-ink">
                      2. Xử Lý Đánh Giá 1–3⭐ Theo Quy Trình 3B (Cấm Đổi Tiền/Quà Lấy 5 Sao)
                    </h2>
                    <p className="text-[12px] text-ink-secondary">
                      3B chuẩn sàn: (1) Bình tĩnh cảm ơn & nhận trách nhiệm · (2) Nhắn riêng trong Chat sàn để giải quyết quyền lợi · (3) Phản hồi công khai 3 câu lịch sự & chuyển lỗi gốc về Kho Vận.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setAddingReview((v) => !v)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-full border border-hairline/50 bg-raised px-3 text-[12px] font-medium text-ink hover:bg-raised-hover"
                    >
                      <Plus size={13} />
                      Thêm đánh giá xấu
                    </button>
                    {hasDemoReviews && (
                      <button
                        type="button"
                        onClick={handleClearDemoReviews}
                        className="inline-flex h-8 items-center gap-1.5 rounded-full border border-hairline/50 bg-raised px-3 text-[12px] font-medium text-ink-secondary hover:bg-raised-hover hover:text-ink"
                      >
                        <Trash2 size={13} />
                        Xóa đánh giá mẫu
                      </button>
                    )}
                  </div>
                </div>

                {addingReview && (
                  <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-hairline/50 bg-inset/70 p-3 sm:grid-cols-2 lg:grid-cols-5">
                    <input
                      type="text"
                      placeholder="Mã đơn hàng"
                      value={newReview.orderCode}
                      onChange={(e) => setNewReview({ ...newReview, orderCode: e.target.value })}
                      className={fieldCls}
                    />
                    <input
                      type="text"
                      placeholder="Tên sản phẩm SKU"
                      value={newReview.skuName}
                      onChange={(e) => setNewReview({ ...newReview, skuName: e.target.value })}
                      className={fieldCls}
                    />
                    <select
                      aria-label="Số sao đánh giá"
                      value={newReview.stars}
                      onChange={(e) =>
                        setNewReview({ ...newReview, stars: Number(e.target.value) as 1 | 2 | 3 })
                      }
                      className={fieldCls}
                    >
                      <option value={1}>1 ⭐ (Rất không hài lòng)</option>
                      <option value={2}>2 ⭐ (Không hài lòng)</option>
                      <option value={3}>3 ⭐ (Bình thường / Góp ý)</option>
                    </select>
                    <input
                      type="text"
                      placeholder="Nội dung khách đánh giá..."
                      value={newReview.customerComment}
                      onChange={(e) => setNewReview({ ...newReview, customerComment: e.target.value })}
                      className={fieldCls}
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleAddReview}
                        className="h-9 flex-1 rounded-lg bg-success px-3 text-[12px] font-semibold text-success-ink"
                      >
                        Lưu
                      </button>
                      <button
                        type="button"
                        onClick={() => setAddingReview(false)}
                        className="h-9 rounded-lg border border-hairline/50 bg-card px-2.5 text-[12px] text-ink-secondary"
                      >
                        Hủy
                      </button>
                    </div>
                  </div>
                )}

                <div className="space-y-2.5">
                  {studio.reviews.length === 0 ? (
                    <div className="rounded-xl border border-hairline/40 bg-inset/30 px-4 py-7 text-center text-[12px] text-ink-secondary">
                      Hiện không có đánh giá 1–3⭐ nào tồn đọng.
                    </div>
                  ) : (
                    studio.reviews.map((rev) => (
                      <div
                        key={rev.id}
                        className="rounded-xl border border-hairline/50 bg-inset/35 p-3.5 space-y-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1 rounded-full border border-warning/50 bg-warning/15 px-2.5 py-0.5 text-[11.5px] font-semibold text-warning">
                              <Star size={11} />
                              {rev.stars} Sao
                            </span>
                            <span className="font-semibold text-[13px] text-ink">{rev.skuName}</span>
                            <span className="rounded-md border border-hairline/50 bg-card px-2 py-0.5 font-mono text-[11.5px] text-ink-secondary">
                              {rev.orderCode}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <select
                              aria-label={`Trạng thái 3B ${rev.orderCode}`}
                              value={rev.status}
                              onChange={(e) =>
                                handlePatchReview(rev.id, { status: e.target.value as CskhReviewStatus })
                              }
                              className="h-7 rounded-lg border border-hairline/50 bg-card px-2 text-[11.5px] text-ink outline-none focus:border-accent"
                            >
                              {REVIEW_STATUS_OPTIONS.map((opt) => (
                                <option key={opt.id} value={opt.id}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() => handleRemoveReview(rev.id)}
                              title="Xóa đánh giá này"
                              className="rounded p-1 text-ink-tertiary hover:bg-raised hover:text-danger"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>

                        <div className="rounded-lg border border-hairline/40 bg-card/70 px-3 py-2 text-[12.5px] text-ink">
                          <span className="font-semibold text-ink-secondary">Khách đánh giá: </span>
                          {rev.customerComment}
                        </div>

                        <textarea
                          rows={2}
                          aria-label={`Phản hồi công khai ${rev.orderCode}`}
                          value={rev.publicReplyDraft}
                          placeholder="Bản nháp phản hồi công khai dưới đánh giá (3 câu lịch sự, sạch Vùng B)..."
                          onChange={(e) =>
                            handlePatchReview(rev.id, { publicReplyDraft: e.target.value })
                          }
                          className="w-full rounded-lg border border-hairline/50 bg-card p-2.5 text-[12.5px] leading-relaxed text-ink outline-none focus:border-accent"
                        />

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleAiDraftReview3B(rev)}
                              className="inline-flex h-7 items-center gap-1 rounded-full border border-accent/40 bg-accent/15 px-2.5 text-[11.5px] font-semibold text-accent-text hover:bg-accent/25"
                            >
                              <Sparkles size={11} />
                              AI soạn phản hồi 3B
                            </button>
                            <button
                              type="button"
                              onClick={() => handleReportReviewRootCauseToWarehouse(rev)}
                              className="inline-flex h-7 items-center gap-1 rounded-full border border-hairline/50 bg-raised px-2.5 text-[11.5px] font-medium text-ink hover:bg-raised-hover"
                            >
                              <Truck size={11} />
                              Báo lỗi gốc {ctx.warehouseBotMention}
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleCopySafeText(rev.publicReplyDraft)}
                            className="inline-flex h-7 items-center gap-1 rounded-full bg-success px-3 text-[11.5px] font-semibold text-success-ink hover:opacity-90"
                          >
                            <ClipboardCopy size={11} />
                            Copy câu đáp công khai
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </section>
            </div>
          )}

          {view === "guardrail" && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <section className="rounded-2xl border border-hairline/50 bg-card p-4 space-y-3.5 lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-[14px] font-semibold text-ink">
                      Trạm Soạn & Kiểm Duyệt Tin Nhắn Sạch Luật Tức Thì (0 Token AI)
                    </h2>
                    <p className="text-[12px] text-ink-secondary">
                      Dán tin nhắn dự kiến gửi khách để quét tự động Tường lửa VÙNG B ({ctx.platform === "shopee" ? "Shopee" : "TikTok Shop"}) & Luật{" "}
                      {ctx.industry === "tpbvsk" ? "TPBVSK / Vitamin" : "Mỹ phẩm"}.
                    </p>
                  </div>

                  {checkerDraft.trim() ? (
                    <span
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11.5px] font-semibold",
                        liveScan.canSendSafely
                          ? "border-success/40 bg-success/15 text-success"
                          : "border-danger/50 bg-danger/15 text-danger",
                      )}
                    >
                      {liveScan.canSendSafely ? (
                        <>
                          <CheckCircle2 size={13} />
                          SẠCH LUẬT · AN TOÀN GỬI
                        </>
                      ) : (
                        <>
                          <ShieldAlert size={13} />
                          CHẶN GỬI ({liveScan.violations.length} CẢNH BÁO)
                        </>
                      )}
                    </span>
                  ) : null}
                </div>

                <textarea
                  rows={7}
                  aria-label="Khung kiểm duyệt tin nhắn CSKH"
                  value={checkerDraft}
                  onChange={(e) => setCheckerDraft(e.target.value)}
                  placeholder={`Gõ hoặc dán câu trả lời cho khách của ${ctx.brandLabel} vào đây để kiểm tra từ cấm, SĐT, Zalo, chuyển khoản riêng...`}
                  className="w-full rounded-xl border border-hairline/60 bg-inset p-3.5 text-[13px] leading-relaxed text-ink outline-none focus:border-accent"
                />

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {ctx.mandatoryTpbvskDisclaimer && (
                      <button
                        type="button"
                        onClick={() => setCheckerDraft((cur) => appendTpbvskDisclaimer(cur))}
                        className="inline-flex h-8 items-center gap-1.5 rounded-full border border-warning/50 bg-warning/15 px-3 text-[12px] font-semibold text-warning hover:opacity-90"
                      >
                        <Plus size={13} />
                        Chèn câu khuyến cáo TPBVSK
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleAiRewriteCleanGuardrail}
                      className="inline-flex h-8 items-center gap-1.5 rounded-full bg-accent px-3.5 text-[12px] font-semibold text-accent-ink hover:opacity-90"
                    >
                      <Sparkles size={13} />
                      Nhờ AI viết lại sạch luật
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setCheckerDraft("")}
                      className="inline-flex h-8 items-center rounded-full border border-hairline/50 bg-raised px-3 text-[12px] text-ink-secondary hover:bg-raised-hover hover:text-ink"
                    >
                      Xóa trắng
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopySafeText(checkerDraft)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-full bg-success px-3.5 text-[12px] font-semibold text-success-ink hover:opacity-90"
                    >
                      <ClipboardCopy size={13} />
                      Sao chép câu trả lời (0 token)
                    </button>
                  </div>
                </div>

                {checkerDraft.trim() === "" ? (
                  <div className="rounded-xl border border-hairline/40 bg-inset/40 p-3.5 text-[12px] text-ink-secondary">
                    Chọn một mẫu câu bên phải hoặc gõ nội dung bất kỳ vào ô trên để hệ thống kiểm tra tức thì.
                  </div>
                ) : liveScan.violations.length === 0 ? (
                  <div className="flex items-center gap-2.5 rounded-xl border border-success/30 bg-success/10 p-3.5 text-[12.5px] text-success">
                    <CheckCircle2 size={16} className="shrink-0" />
                    <span>
                      Tin nhắn đạt chuẩn 100%: Không chứa dữ liệu VÙNG B (SĐT, Zalo, STK, sàn đối thủ) và tuân thủ đúng quy định pháp lý{" "}
                      {ctx.industry === "tpbvsk" ? "TPBVSK" : "Mỹ phẩm"}.
                    </span>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {liveScan.violations.map((v) => (
                      <div
                        key={v.id}
                        className={cn(
                          "rounded-xl border p-3 text-[12px] space-y-1",
                          v.severity === "block"
                            ? "border-danger/50 bg-danger/10 text-danger"
                            : "border-warning/50 bg-warning/10 text-warning",
                        )}
                      >
                        <div className="flex items-center justify-between gap-2 font-semibold">
                          <span>{v.reason}</span>
                          <span className="rounded bg-card px-2 py-0.5 font-mono text-[11px] text-ink">
                            Phát hiện: &ldquo;{v.matchedText}&rdquo;
                          </span>
                        </div>
                        <div className="text-ink-secondary">
                          <strong className="text-ink">Cách sửa an toàn: </strong>
                          {v.safeSuggestion}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="rounded-2xl border border-hairline/50 bg-card p-4 space-y-3.5 lg:col-span-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-[14px] font-semibold text-ink">
                      Thư Viện Mẫu Trả Lời Nhanh ({studio.quickReplies.length})
                    </h2>
                    <p className="text-[12px] text-ink-secondary">
                      Bộ mẫu chuẩn sổ tay {ctx.brandDisplayName} — 1 chạm đưa vào khung hoặc copy ngay.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAddingTemplate((v) => !v)}
                    className="inline-flex h-8 items-center gap-1 rounded-full border border-hairline/50 bg-raised px-3 text-[12px] font-medium text-ink hover:bg-raised-hover"
                  >
                    <Plus size={13} />
                    Thêm mẫu
                  </button>
                </div>

                {addingTemplate && (
                  <div className="space-y-2 rounded-xl border border-hairline/50 bg-inset/70 p-3">
                    <input
                      type="text"
                      placeholder="Tiêu đề mẫu câu (vd: Báo hết quà tặng kèm)"
                      value={newTemplate.title}
                      onChange={(e) => setNewTemplate({ ...newTemplate, title: e.target.value })}
                      className={fieldCls}
                    />
                    <input
                      type="text"
                      placeholder="Tình huống áp dụng"
                      value={newTemplate.scenario}
                      onChange={(e) => setNewTemplate({ ...newTemplate, scenario: e.target.value })}
                      className={fieldCls}
                    />
                    <textarea
                      rows={3}
                      placeholder="Nội dung câu trả lời sạch luật..."
                      value={newTemplate.content}
                      onChange={(e) => setNewTemplate({ ...newTemplate, content: e.target.value })}
                      className="w-full rounded-lg border border-hairline/60 bg-card p-2.5 text-[12.5px] text-ink outline-none focus:border-accent"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleAddQuickReply}
                        className="h-8 flex-1 rounded-lg bg-success px-3 text-[12px] font-semibold text-success-ink"
                      >
                        Kiểm duyệt & Lưu mẫu
                      </button>
                      <button
                        type="button"
                        onClick={() => setAddingTemplate(false)}
                        className="h-8 rounded-lg border border-hairline/50 bg-card px-3 text-[12px] text-ink-secondary"
                      >
                        Hủy
                      </button>
                    </div>
                  </div>
                )}

                <div className="space-y-2.5">
                  {studio.quickReplies.map((qr) => (
                    <div
                      key={qr.id}
                      className="rounded-xl border border-hairline/50 bg-inset/40 p-3 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-[12.5px] font-semibold text-ink">{qr.title}</div>
                          <div className="text-[11px] text-ink-tertiary">{qr.scenario}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveQuickReply(qr.id)}
                          title="Xóa mẫu này"
                          className="rounded p-1 text-ink-tertiary hover:bg-raised hover:text-danger"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                      <p className="text-[12px] leading-relaxed text-ink-secondary">{qr.content}</p>
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        <button
                          type="button"
                          onClick={() => setCheckerDraft(qr.content)}
                          className="inline-flex h-7 items-center gap-1 rounded-full border border-hairline/50 bg-card px-2.5 text-[11px] font-medium text-ink hover:bg-raised"
                        >
                          Đưa vào khung soạn
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCopySafeText(qr.content)}
                          className="inline-flex h-7 items-center gap-1 rounded-full bg-success/15 px-2.5 text-[11px] font-semibold text-success hover:bg-success/25"
                        >
                          <ClipboardCopy size={10} />
                          Copy nhanh
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}

          {view === "playbook" && (
            <div className="flex flex-col gap-4">
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <section className="rounded-2xl border border-hairline/50 bg-card p-4 space-y-3 lg:col-span-5">
                  <h2 className="text-[14px] font-semibold text-ink">{ctx.screeningTitle}</h2>
                  <div className="space-y-2">
                    {ctx.screeningQuestions.map((q) => (
                      <div
                        key={q}
                        className="rounded-xl border border-hairline/40 bg-inset/50 p-3 text-[12.5px] leading-relaxed text-ink"
                      >
                        {q}
                      </div>
                    ))}
                  </div>
                </section>

                <section className="rounded-2xl border border-hairline/50 bg-card p-4 space-y-3 lg:col-span-7">
                  <h2 className="text-[14px] font-semibold text-ink">{ctx.counselingGuideTitle}</h2>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {ctx.counselingGuideSteps.map((step) => (
                      <div
                        key={step.label}
                        className="rounded-xl border border-hairline/40 bg-inset/40 p-3 space-y-1"
                      >
                        <div className="text-[12.5px] font-semibold text-ink">{step.label}</div>
                        <p className="text-[12px] leading-relaxed text-ink-secondary">{step.detail}</p>
                      </div>
                    ))}
                  </div>
                </section>
              </div>

              <section className="rounded-2xl border border-hairline/50 bg-card p-4 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-[14px] font-semibold text-ink">
                      Cấu Hình Ca Trực, Chỉ Số Phản Hồi Chat (SLA) & Rào Chắn Khóa Cứng
                    </h2>
                    <p className="text-[12px] text-ink-secondary">
                      Lưu đồng bộ vào {CSKH_MEMORY_PATH} để Bot CSKH đọc trước mỗi ca quét 3h/lần và liên thông sang {ctx.reportBotMention} cuối ngày.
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
                    <span className="mb-1 block text-[12px] text-ink-secondary">Giờ trực CSKH của gian hàng</span>
                    <input
                      type="text"
                      value={studio.sla.workingHours}
                      onChange={(e) => patchSla({ workingHours: e.target.value })}
                      className={fieldCls}
                    />
                  </label>
                  <label className="block min-w-0">
                    <span className="mb-1 block text-[12px] text-ink-secondary">Khung giờ dọn sạch hộp thư</span>
                    <input
                      type="text"
                      value={studio.sla.sweepTimes}
                      onChange={(e) => patchSla({ sweepTimes: e.target.value })}
                      className={fieldCls}
                    />
                  </label>
                  <label className="block min-w-0">
                    <span className="mb-1 block text-[12px] text-ink-secondary">Tỷ lệ phản hồi Chat hiện tại (%)</span>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={studio.sla.currentChatResponsePct}
                      onChange={(e) =>
                        patchSla({ currentChatResponsePct: Math.min(100, parseNum(e.target.value)) })
                      }
                      className={cn(fieldCls, "font-mono tabular-nums")}
                    />
                  </label>
                  <label className="block min-w-0">
                    <span className="mb-1 block text-[12px] text-ink-secondary">Mục tiêu SLA tối thiểu (%)</span>
                    <input
                      type="number"
                      min={50}
                      max={100}
                      value={studio.sla.slaTargetPct}
                      onChange={(e) =>
                        patchSla({ slaTargetPct: Math.min(100, Math.max(50, parseNum(e.target.value, 90))) })
                      }
                      className={cn(fieldCls, "font-mono tabular-nums")}
                    />
                  </label>
                </div>

                <label className="block">
                  <span className="mb-1 block text-[12px] text-ink-secondary">
                    Ghi chú bàn giao ca trực / Lưu ý riêng của chủ shop cho Bot CSKH
                  </span>
                  <input
                    type="text"
                    value={studio.sla.handoverNote}
                    onChange={(e) => patchSla({ handoverNote: e.target.value })}
                    className={fieldCls}
                  />
                </label>

                <div className="rounded-xl border border-warning/40 bg-warning/10 p-3.5 text-[12px] leading-relaxed text-ink">
                  <div className="mb-1 flex items-center gap-1.5 font-semibold text-warning">
                    <ShieldAlert size={14} />
                    Rào Chắn Pháp Lý Ngành Hàng & Tường Lửa Vùng B (Khóa Cứng Bảo Vệ Gian Hàng)
                  </div>
                  <p className="text-ink-secondary">{ctx.lockedLegalFirewallSummary}</p>
                </div>
              </section>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
