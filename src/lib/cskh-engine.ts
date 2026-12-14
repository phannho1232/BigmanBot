export type CskhPlatform = "tiktok" | "shopee";
export type CskhIndustry = "cosmetics" | "tpbvsk";
export type CskhTicketPriority = "P0" | "P1" | "P2";
export type CskhTicketStatus = "open" | "waiting_customer" | "resolved";
export type CskhReviewStatus = "pending_3b" | "replied_3b";

export type CskhTicketCategory =
  | "allergy_or_medical_p0"
  | "off_platform_or_crisis_p0"
  | "packaging_damage_p1"
  | "sensitive_group_p1"
  | "legal_doc_p1"
  | "consult_p2";

export interface CskhTicketItem {
  id: string;
  demo?: boolean;
  priority: CskhTicketPriority;
  orderCode: string;
  customerName: string;
  category: CskhTicketCategory;
  customerMessage: string;
  safeDraftReply: string;
  status: CskhTicketStatus;
  zaloAlerted?: boolean;
}

export interface CskhBadReviewItem {
  id: string;
  demo?: boolean;
  orderCode: string;
  skuName: string;
  stars: 1 | 2 | 3;
  customerComment: string;
  publicReplyDraft: string;
  privateActionNote: string;
  status: CskhReviewStatus;
}

export interface CskhQuickReplyTemplate {
  id: string;
  title: string;
  scenario: string;
  content: string;
}

export interface CskhShiftSlaConfig {
  workingHours: string;
  sweepTimes: string;
  slaTargetPct: number;
  currentChatResponsePct: number;
  shopRating: number | null;
  handoverNote: string;
}

export interface CskhStudioState {
  version: 1;
  sla: CskhShiftSlaConfig;
  tickets: CskhTicketItem[];
  reviews: CskhBadReviewItem[];
  quickReplies: CskhQuickReplyTemplate[];
}

export interface CskhBotContext {
  platform: CskhPlatform;
  industry: CskhIndustry;
  brandKey: "kangnam" | "ronas" | "eundan" | "generic";
  brandDisplayName: string;
  brandLabel: string;
  headerTitle: string;
  headerSubtitle: string;
  slaWindowLabel: string;
  defaultSlaTargetPct: number;
  platformHealthBadge: string;
  mandatoryTpbvskDisclaimer: string | null;
  screeningTitle: string;
  screeningQuestions: string[];
  counselingGuideTitle: string;
  counselingGuideSteps: Array<{ label: string; detail: string }>;
  lockedLegalFirewallSummary: string;
  warehouseBotMention: string;
  reportBotMention: string;
  zaloAlertBotMention: string;
}

export interface GuardrailViolation {
  id: string;
  layer: "zone_b" | "industry_law";
  severity: "block" | "warn";
  matchedText: string;
  reason: string;
  safeSuggestion: string;
}

export interface GuardrailScanResult {
  clean: boolean;
  canSendSafely: boolean;
  missingTpbvskDisclaimer: boolean;
  violations: GuardrailViolation[];
}

const STORAGE_PREFIX = "bigman_cskh_studio_v1:";
export const CSKH_MEMORY_PATH = "memory/cskh-studio.md";

export const MANDATORY_TPBVSK_DISCLAIMER =
  "Thực phẩm này không phải là thuốc và không có tác dụng thay thế thuốc chữa bệnh.";

const COSMETICS_FIREWALL_SUMMARY =
  "TƯỜNG LỬA PHÁP LÝ MỸ PHẨM & VÙNG B (KHÓA CỨNG): (1) Cấm 100% gửi SĐT, Hotline, Zalo, FB, link ngoài, STK/QR chuyển khoản riêng, nhắc tên sàn đối thủ hoặc tặng tiền/quà đổi 5 sao. (2) Cấm claim y tế & cam kết tuyệt đối: đặc trị, chữa khỏi, hết sạch 100%, vĩnh viễn, trắng cấp tốc, lột tẩy, thuốc kê đơn. (3) Khách báo đỏ rát, ngứa, sưng, mụn nước hoặc mới peel/laser -> DỪNG bán hàng, khuyên tạm ngưng SP, xin ảnh + mã đơn trong chat sàn và chuyển khẩn P0 sang Zalo ngay.";

const TPBVSK_TIKTOK_FIREWALL_SUMMARY =
  "TƯỜNG LỬA PHÁP LÝ TPBVSK & VÙNG B TIKTOK SHOP (KHÓA CỨNG): (1) Khi nêu công dụng bắt buộc kèm nguyên văn câu: \"Thực phẩm này không phải là thuốc và không có tác dụng thay thế thuốc chữa bệnh.\" (2) Cấm 100% gửi SĐT, Zalo, FB, Shopee, STK/QR riêng, tặng tiền đổi 5 sao. (3) Cấm dùng từ thuốc chữa, đặc trị, bỏ thuốc bác sĩ, uống gấp đôi bù liều; không tự bịa liều mg/viên khi hồ sơ chưa ghi. (4) Khách báo đau bụng, buồn nôn, mề đay, sưng môi, khó thở, quá liều -> DỪNG bán hàng, khuyên ngưng dùng & đi cơ sở y tế ngay, bật chuông P0 Zalo.";

const TPBVSK_SHOPEE_FIREWALL_SUMMARY =
  "TƯỜNG LỬA PHÁP LÝ TPBVSK & VÙNG B SHOPEE (KHÓA CỨNG): (1) Bắt buộc kèm câu: \"Thực phẩm này không phải là thuốc và không có tác dụng thay thế thuốc chữa bệnh.\" khi nêu công dụng. (2) Giữ phản hồi Chat thật trong 12h >= 90% (tin nhắn tự động KHÔNG được Shopee tính SLA, giữ 0 điểm Sao Quả Tạ). (3) Cấm gửi SĐT, Zalo, FB, nhắc tên/link TikTok, STK/QR riêng hoặc gạ khách \"hủy hoàn tiền để shop chuyển khoản riêng\". (4) Phản ứng bất lợi sau uống -> khuyên ngưng dùng & đến cơ sở y tế ngay, bắn chuông P0 Zalo.";

export function detectCskhBotContext(botMeta: {
  name?: string;
  title?: string;
  soul?: string;
}): CskhBotContext {
  const nameAndTitle = `${botMeta.name ?? ""} ${botMeta.title ?? ""}`.toLowerCase();
  const fullText = `${nameAndTitle} ${botMeta.soul ?? ""}`.toLowerCase();
  const platform: CskhPlatform = nameAndTitle.includes("shopee") ? "shopee" : "tiktok";
  const isEundan = fullText.includes("eundan");
  const isTpbvsk = isEundan || fullText.includes("tpbvsk") || fullText.includes("vitamin");
  const industry: CskhIndustry = isTpbvsk ? "tpbvsk" : "cosmetics";

  let brandKey: CskhBotContext["brandKey"] = "generic";
  let brandDisplayName = industry === "tpbvsk" ? "Gian hàng TPBVSK" : "Gian hàng Mỹ phẩm";
  let brandLabel = platform === "shopee" ? "Shopee CSKH" : "TikTok Shop CSKH";
  let warehouseBotMention = platform === "shopee" ? "Bộ phận Kho Vận Shopee" : "Bộ phận Kho Vận TikTok";
  let reportBotMention = platform === "shopee" ? "Bộ phận Báo Cáo Shopee" : "Bộ phận Báo Cáo TikTok";

  if (fullText.includes("kangnam")) {
    brandKey = "kangnam";
    brandDisplayName = "Mỹ phẩm Kangnam";
    brandLabel = `${platform === "shopee" ? "Shopee" : "TikTok Shop"} · Mỹ phẩm Kangnam`;
    warehouseBotMention =
      platform === "shopee" ? "@Kho Vận · Shopee Kangnam" : "@Kho Vận · TikTok Kangnam";
    reportBotMention =
      platform === "shopee" ? "@Báo Cáo · Shopee Kangnam" : "@Báo Cáo · TikTok Kangnam";
  } else if (fullText.includes("ronas")) {
    brandKey = "ronas";
    brandDisplayName = "Mỹ phẩm Ronas";
    brandLabel = `${platform === "shopee" ? "Shopee" : "TikTok Shop"} · Mỹ phẩm Ronas`;
    warehouseBotMention =
      platform === "shopee" ? "@Kho Vận · Shopee Ronas" : "@Kho Vận · TikTok Ronas";
    reportBotMention =
      platform === "shopee" ? "@Báo Cáo · Shopee Ronas" : "@Báo Cáo · TikTok Ronas";
  } else if (isEundan) {
    brandKey = "eundan";
    brandDisplayName = "Eundan Chính Hãng";
    brandLabel = `${platform === "shopee" ? "Shopee" : "TikTok Shop"} · Eundan (TPBVSK)`;
    warehouseBotMention =
      platform === "shopee" ? "@Kho Vận · Shopee Eundan" : "@Kho Vận · TikTok Eundan";
    reportBotMention =
      platform === "shopee" ? "@Báo Cáo · Shopee Eundan" : "@Báo Cáo · TikTok Eundan";
  }

  if (industry === "tpbvsk") {
    return {
      platform,
      industry: "tpbvsk",
      brandKey,
      brandDisplayName,
      brandLabel,
      headerTitle:
        platform === "shopee"
          ? "Trung Tâm Trực Ca CSKH, Tư Vấn TPBVSK & Chống Sao Quả Tạ Shopee"
          : "Trung Tâm Trực Ca CSKH, Tư Vấn TPBVSK & Kiểm Duyệt Vùng B TikTok",
      headerSubtitle:
        platform === "shopee"
          ? "Sàng lọc y tế P0/P1, giữ phản hồi Shopee Chat 12h >= 90%, xử lý review 1–2 sao theo 3B và khóa cứng khuyến cáo TPBVSK + Vùng B."
          : "Sàng lọc y tế P0/P1, giữ phản hồi TikTok Chat 24h >= 95%, xử lý review 1–2 sao theo 3B và khóa cứng khuyến cáo TPBVSK + Vùng B.",
      slaWindowLabel:
        platform === "shopee"
          ? "Phản hồi Chat 12h (không tính tin tự động)"
          : "Phản hồi Chat 24h TikTok Shop",
      defaultSlaTargetPct: platform === "shopee" ? 90 : 95,
      platformHealthBadge:
        platform === "shopee"
          ? "Chuẩn Shopee: Chat 12h >= 90% · Shop >= 4.8⭐ · 0 Sao Quả Tạ"
          : "Chuẩn TikTok: Chat 24h >= 95% · Shop >= 4.8⭐ · NRR < 2%",
      mandatoryTpbvskDisclaimer: MANDATORY_TPBVSK_DISCLAIMER,
      screeningTitle: "3 Câu Hỏi Sàng Lọc Nhu Cầu & An Toàn Y Tế (Tối Đa 2–3 Ý / Lượt)",
      screeningQuestions: [
        "1. Người dùng & Độ tuổi: Anh/Chị mua cho bản thân hay người thân (khoảng độ tuổi nào) và muốn hỗ trợ mục tiêu sức khỏe gì?",
        "2. Sàng lọc nhóm thận trọng (Bắt buộc): Người dùng có đang mang bầu/cho con bú, có bệnh nền (đau dạ dày, sỏi thận, gan, huyết áp, tiểu đường...) hoặc đang uống thuốc kê đơn không?",
        "3. Quy cách & Liều dùng: Chỉ đọc đúng hàm lượng/số viên trên tem phụ Tiếng Việt đã xác thực; nếu hồ sơ trống thì hẹn nhân viên kiểm tra nhãn thật (tuyệt đối không bịa liều).",
      ],
      counselingGuideTitle: "4 Nhóm Đối Tượng Thận Trọng & Quy Tắc An Toàn TPBVSK",
      counselingGuideSteps: [
        {
          label: "🚨 Dừng bán & Bắn P0 ngay",
          detail:
            "Đau bụng dữ dội, buồn nôn, tiêu chảy, nổi mề đay, sưng môi/mặt, khó thở, quá liều hoặc trẻ uống nhầm -> Khuyên ngưng dùng & đến cơ sở y tế ngay, xin mã đơn, báo Zalo khẩn.",
        },
        {
          label: "🟠 Nhóm P1 cần hỏi Bác sĩ",
          detail:
            "Phụ nữ mang thai/cho con bú, trẻ nhỏ, người đau dạ dày, sỏi thận/suy thận, bệnh gan, tim mạch, tiểu đường hoặc đang dùng thuốc tây kê đơn -> Không tự khẳng định 'uống được'.",
        },
        {
          label: "💊 Quy tắc quên liều & Dùng gộp",
          detail:
            "Quên 1 cữ thì bỏ qua và uống lại cữ kế tiếp bình thường — CẤM khuyên uống gấp đôi bù liều. Uống kèm vitamin khác phải chuyển P1 soi trùng vi chất.",
        },
        {
          label: "📜 Khuyến cáo bắt buộc",
          detail: `Mọi tin nhắn nêu công dụng sản phẩm phải đính kèm nguyên văn: "${MANDATORY_TPBVSK_DISCLAIMER}"`,
        },
      ],
      lockedLegalFirewallSummary:
        platform === "shopee" ? TPBVSK_SHOPEE_FIREWALL_SUMMARY : TPBVSK_TIKTOK_FIREWALL_SUMMARY,
      warehouseBotMention,
      reportBotMention,
      zaloAlertBotMention: "@Trợ Lý Báo Cáo & Cảnh Báo Zalo",
    };
  }

  return {
    platform,
    industry: "cosmetics",
    brandKey,
    brandDisplayName,
    brandLabel,
    headerTitle: "Trung Tâm Trực Ca CSKH, Tư Vấn Da & Kiểm Duyệt Luật Mỹ Phẩm",
    headerSubtitle:
      "Sàng lọc kích ứng da P0/P1, tư vấn Routine Sáng–Tối khép kín, xử lý đánh giá 1–2 sao theo 3B và chặn từ cấm đặc trị + Vùng B.",
    slaWindowLabel: "Phản hồi Chat 24h TikTok Shop",
    defaultSlaTargetPct: 95,
    platformHealthBadge: "Chuẩn TikTok: Chat 24h >= 95% · Shop >= 4.8⭐ · NRR < 1.5–2%",
    mandatoryTpbvskDisclaimer: null,
    screeningTitle: "3 Câu Hỏi Phân Loại Tình Trạng Da (Hỏi Gọn 2–3 Ý / Lượt)",
    screeningQuestions: [
      "1. Loại da nền: Da Anh/Chị thuộc nhóm thiên dầu, khô, hỗn hợp hay nhạy cảm dễ ửng đỏ?",
      "2. Vấn đề ưu tiên số 1: Mình đang muốn tập trung chăm sóc mụn, mờ thâm/sạm nám, cấp ẩm phục hồi hay ngừa lão hóa?",
      "3. Sàng lọc an toàn: Mình có đang mang bầu/cho con bú, mới peel/laser xâm lấn hoặc đang dùng treatment mạnh (AHA/BHA/Retinol) không?",
    ],
    counselingGuideTitle: "Thứ Tự Routine Sáng / Tối Chuẩn & Nguyên Tắc Tư Vấn Mỹ Phẩm",
    counselingGuideSteps: [
      {
        label: "🚨 Cờ đỏ Da liễu P0",
        detail:
          "Đỏ rát, sưng nề, ngứa dữ dội, nổi mụn nước, chảy dịch hoặc mới peel/laser/lăn kim còn vết thương hở -> DỪNG chốt đơn, khuyên tạm ngưng SP, xin ảnh + mã đơn trong chat sàn, bắn P0 Zalo.",
      },
      {
        label: "☀️ Thứ tự Routine Buổi Sáng",
        detail:
          "Làm sạch dịu nhẹ -> Toner cân bằng (nếu dùng) -> Tinh chất/Serum (lỏng trước, đặc sau) -> Kem dưỡng mỏng -> Kem chống nắng bảo vệ.",
      },
      {
        label: "🌙 Thứ tự Routine Buổi Tối",
        detail:
          "Tẩy trang -> Sữa rửa mặt -> Toner -> Tinh chất/Serum chăm sóc chuyên sâu -> Kem dưỡng khóa ẩm (da nhạy cảm nhắc test thử vùng quai hàm/cổ tay 24h).",
      },
      {
        label: "🛍️ Quy tắc Upsell sạch luật",
        detail: `Chỉ gợi ý tối đa 1 sản phẩm bổ trợ hợp lý thuộc cùng thương hiệu ${brandDisplayName}; không báo giá hay dẫn sang hãng khác.`,
      },
    ],
    lockedLegalFirewallSummary: COSMETICS_FIREWALL_SUMMARY,
    warehouseBotMention,
    reportBotMention,
    zaloAlertBotMention: "@Trợ Lý Báo Cáo & Cảnh Báo Zalo",
  };
}

function vnWordsRe(pattern: string): RegExp {
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:${pattern})(?![\\p{L}\\p{N}])`, "iu");
}

const PHONE_RE = /(?:(?:\+?84|0)\s*(?:3|5|7|8|9)(?:[\s.-]*\d){8})(?!\d)/;
const EXTERNAL_CHAT_RE = vnWordsRe(
  "zalo|facebook|fanpage|messenger|telegram|viber|instagram|(?:nhắn|kết\\s*bạn|add|liên\\s*hệ|qua)\\s+(?:zl|fb|ig)",
);
const HOTLINE_WORD_RE = vnWordsRe(
  "hotline|số\\s*điện\\s*thoại\\s*(?:shop|riêng|cá\\s*nhân)|gọi\\s*trực\\s*tiếp\\s*số",
);
const OFF_PLATFORM_PAYMENT_RE = vnWordsRe(
  "chuyển\\s*khoản\\s*(?:riêng|ngoài)|số\\s*tài\\s*khoản|stk|quét\\s*(?:mã\\s*)?qr|mã\\s*qr\\s*ngân\\s*hàng|đặt\\s*cọc\\s*trước|mua\\s*ngoài\\s*(?:sàn|rẻ\\s*hơn)|hủy\\s*(?:yêu\\s*cầu\\s*)?(?:trả\\s*hàng|hoàn\\s*tiền)\\s*(?:để|shop)\\s*(?:chuyển|hoàn)",
);
const EXTERNAL_LINK_RE = /https?:\/\/(?![^\s/]*(?:tiktok\.com|shopee\.vn)\b)\S+/i;
const REVIEW_BRIBE_RE = vnWordsRe(
  "tặng\\s*(?:tiền|thẻ|quà|voucher)\\s*(?:để\\s*)?(?:đổi|lấy|xin)\\s*5\\s*sao|(?:xóa|sửa)\\s*đánh\\s*giá\\s*(?:để\\s*)?(?:shop\\s*)?(?:hoàn|chuyển|tặng)",
);

const TIKTOK_RIVAL_RE = vnWordsRe("shopee|lazada|tiki|sendo");
const SHOPEE_RIVAL_RE = vnWordsRe("tiktok(?:\\s*shop)?|lazada|tiki|sendo");

const COSMETICS_BANNED_RULES: Array<{
  id: string;
  re: RegExp;
  reason: string;
  safeSuggestion: string;
}> = [
  {
    id: "cos_medical_claim",
    re: vnWordsRe(
      "đặc\\s*trị|chữa\\s*khỏi|điều\\s*trị\\s*(?:dứt\\s*điểm|khỏi|mụn|nám|viêm\\s*da)|trị\\s*dứt\\s*điểm",
    ),
    reason: "Mỹ phẩm không phải thuốc — cấm dùng từ mang tính điều trị y tế.",
    safeSuggestion: 'Đổi thành: "hỗ trợ cải thiện / hỗ trợ làm dịu / chăm sóc vùng da mụn, sạm nám".',
  },
  {
    id: "cos_absolute_100",
    re: vnWordsRe(
      "hết\\s*(?:sạch|mụn|nám)\\s*100%|khỏi\\s*vĩnh\\s*viễn|vĩnh\\s*viễn|cam\\s*kết\\s*khỏi\\s*100%|không\\s*bao\\s*giờ\\s*tái\\s*phát",
    ),
    reason: "Vi phạm lỗi cam kết tuyệt đối 100% / vĩnh viễn trên sàn TMĐT.",
    safeSuggestion: 'Đổi thành: "hiệu quả tùy thuộc cơ địa, nền da và sự đều đặn khi sử dụng".',
  },
  {
    id: "cos_instant_bleach",
    re: vnWordsRe("trắng\\s*cấp\\s*tốc|bật\\s*tông\\s*sau\\s*\\d+|lột\\s*tẩy"),
    reason: "Từ khóa phóng đại công dụng làm trắng cấp tốc / lột tẩy dễ bị sàn quét khóa sản phẩm.",
    safeSuggestion: 'Đổi thành: "hỗ trợ dưỡng sáng, giúp da trông đều màu và tươi tắn hơn theo thời gian".',
  },
  {
    id: "cos_prescription_allergy",
    re: vnWordsRe(
      "thuốc\\s*kê\\s*đơn|kháng\\s*sinh\\s*trị|không\\s*bao\\s*giờ\\s*dị\\s*ứng|an\\s*toàn\\s*tuyệt\\s*đối\\s*100%",
    ),
    reason: "Không định vị mỹ phẩm như thuốc kê đơn hoặc bảo đảm không bao giờ kích ứng.",
    safeSuggestion: 'Đổi thành: "công thức dịu nhẹ theo công bố chính hãng; da nhạy cảm nên test thử vùng quai hàm/cổ tay".',
  },
];

const TPBVSK_BANNED_RULES: Array<{
  id: string;
  re: RegExp;
  reason: string;
  safeSuggestion: string;
}> = [
  {
    id: "tpbvsk_cure_claim",
    re: vnWordsRe(
      "thuốc\\s*chữa|đặc\\s*trị|chữa\\s*khỏi|điều\\s*trị\\s*khỏi|khỏi\\s*hẳn\\s*100%|ngăn\\s*ngừa\\s*hoàn\\s*toàn\\s*virus",
    ),
    reason: "TPBVSK không phải thuốc — cấm tuyệt đối khẳng định chữa bệnh hoặc ngăn ngừa 100%.",
    safeSuggestion: 'Đổi thành: "thực phẩm bảo vệ sức khỏe hỗ trợ bổ sung vi chất / hỗ trợ tăng cường đề kháng hằng ngày".',
  },
  {
    id: "tpbvsk_replace_drug",
    re: vnWordsRe(
      "bỏ\\s*thuốc\\s*(?:tây|bác\\s*sĩ)|uống\\s*thay\\s*thuốc|thay\\s*thế\\s*thuốc\\s*(?:bác\\s*sĩ|điều\\s*trị|kê\\s*đơn)",
    ),
    reason: "Nguy cơ an toàn y tế & pháp lý nghiêm trọng: cấm khuyên khách bỏ hoặc thay thuốc bác sĩ kê.",
    safeSuggestion: 'Đổi thành: "sản phẩm không thay thế thuốc điều trị; nếu đang dùng thuốc kê đơn, Anh/Chị nên hỏi ý kiến bác sĩ trước khi bổ sung".',
  },
  {
    id: "tpbvsk_double_dose",
    re: vnWordsRe(
      "uống\\s*gấp\\s*đôi|gấp\\s*đôi\\s*liều|uống\\s*bù\\s*gấp\\s*đôi|uống\\s*càng\\s*nhiều\\s*càng\\s*tốt",
    ),
    reason: "Cấm khuyên tăng liều hoặc uống gấp đôi bù liều gây nguy cơ quá liều vitamin.",
    safeSuggestion: 'Đổi thành: "dùng đúng liều khuyến nghị trên tem phụ Tiếng Việt; nếu quên 1 lần thì bỏ qua và uống lại cữ kế tiếp bình thường".',
  },
  {
    id: "tpbvsk_zero_side_effect",
    re: vnWordsRe(
      "cam\\s*kết\\s*(?:100%\\s*)?không\\s*tác\\s*dụng\\s*phụ|bác\\s*sĩ\\s*cam\\s*kết\\s*khỏi",
    ),
    reason: "Không cam kết 100% không tác dụng phụ hoặc mạo danh cam kết bác sĩ.",
    safeSuggestion: 'Đổi thành: "thông tin theo Giấy tiếp nhận bản công bố chính hãng; ngưng dùng và hỏi bác sĩ nếu có biểu hiện bất thường".',
  },
];

const TPBVSK_BENEFIT_TRIGGER_RE = vnWordsRe(
  "công\\s*dụng|tác\\s*dụng|hỗ\\s*trợ\\s*(?:tăng|bổ\\s*sung|đề\\s*kháng|sáng\\s*da|miễn\\s*dịch|sức\\s*khỏe)|tăng\\s*(?:cường\\s*)?đề\\s*kháng|chống\\s*oxy\\s*hóa|giảm\\s*mệt\\s*mỏi",
);

export function hasMandatoryTpbvskDisclaimer(text: string): boolean {
  const lower = text.toLowerCase();
  return (
    lower.includes("không phải là thuốc") &&
    lower.includes("không có tác dụng thay thế thuốc chữa bệnh")
  );
}

export function appendTpbvskDisclaimer(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return MANDATORY_TPBVSK_DISCLAIMER;
  if (hasMandatoryTpbvskDisclaimer(trimmed)) return trimmed;
  const sep = trimmed.includes("\n") ? "\n\n" : " ";
  return `${trimmed}${sep}(Lưu ý: ${MANDATORY_TPBVSK_DISCLAIMER})`;
}

export function scanCskhMessageGuardrails(
  text: string,
  ctx: Pick<CskhBotContext, "platform" | "industry">,
): GuardrailScanResult {
  const violations: GuardrailViolation[] = [];
  const raw = text.trim();
  if (!raw) {
    return {
      clean: true,
      canSendSafely: true,
      missingTpbvskDisclaimer: false,
      violations: [],
    };
  }

  const phoneMatch = PHONE_RE.exec(raw);
  if (phoneMatch) {
    violations.push({
      id: "zone_b_phone",
      layer: "zone_b",
      severity: "block",
      matchedText: phoneMatch[0],
      reason: "Tường lửa VÙNG B: Phát hiện Số điện thoại — sàn sẽ quét lỗi kéo khách giao dịch ngoài sàn.",
      safeSuggestion: "Xóa SĐT; mời khách nhắn và gửi ảnh/video trực tiếp ngay trong hộp thư Chat của sàn.",
    });
  }

  const extChatMatch = EXTERNAL_CHAT_RE.exec(raw) ?? HOTLINE_WORD_RE.exec(raw);
  if (extChatMatch) {
    violations.push({
      id: "zone_b_external_channel",
      layer: "zone_b",
      severity: "block",
      matchedText: extChatMatch[0],
      reason: "Tường lửa VÙNG B: Nhắc kênh liên hệ ngoài sàn (Zalo / Facebook / Hotline).",
      safeSuggestion: "Xóa tên kênh ngoài; giữ 100% trao đổi ở khung chat chính thức để bảo vệ điểm tài khoản.",
    });
  }

  const payMatch = OFF_PLATFORM_PAYMENT_RE.exec(raw);
  if (payMatch) {
    violations.push({
      id: "zone_b_off_payment",
      layer: "zone_b",
      severity: "block",
      matchedText: payMatch[0],
      reason: "Tường lửa VÙNG B: Gợi ý chuyển khoản riêng / STK / QR / hủy hoàn tiền chuyển ngoài sàn.",
      safeSuggestion: "Hướng dẫn khách đặt đơn hoặc bấm Trả hàng/Hoàn tiền trực tiếp ngay trên hệ thống sàn.",
    });
  }

  const linkMatch = EXTERNAL_LINK_RE.exec(raw);
  if (linkMatch) {
    violations.push({
      id: "zone_b_external_link",
      layer: "zone_b",
      severity: "block",
      matchedText: linkMatch[0],
      reason: "Tường lửa VÙNG B: Chứa đường link website bên ngoài sàn TMĐT.",
      safeSuggestion: "Xóa đường link ngoài; chỉ hướng dẫn khách bấm vào giỏ hàng / danh mục ngay trong gian hàng.",
    });
  }

  const bribeMatch = REVIEW_BRIBE_RE.exec(raw);
  if (bribeMatch) {
    violations.push({
      id: "zone_b_review_bribe",
      layer: "zone_b",
      severity: "block",
      matchedText: bribeMatch[0],
      reason: "Tường lửa VÙNG B: Hành vi tặng tiền/quà để đổi đánh giá 5 sao hoặc ép xóa đánh giá.",
      safeSuggestion: "Hỗ trợ xử lý dứt điểm vấn đề của khách theo quy trình 3B, không hứa tặng tiền đổi sao.",
    });
  }

  const rivalRe = ctx.platform === "shopee" ? SHOPEE_RIVAL_RE : TIKTOK_RIVAL_RE;
  const rivalMatch = rivalRe.exec(raw);
  if (rivalMatch) {
    violations.push({
      id: "zone_b_rival_platform",
      layer: "zone_b",
      severity: "block",
      matchedText: rivalMatch[0],
      reason:
        ctx.platform === "shopee"
          ? "Tường lửa VÙNG B Shopee: Cấm nhắc tên sàn đối thủ (TikTok / Lazada / Tiki) trong Shopee Chat."
          : "Tường lửa VÙNG B TikTok Shop: Cấm nhắc tên sàn đối thủ (Shopee / Lazada / Tiki) trong TikTok Chat.",
      safeSuggestion: `Xóa "${rivalMatch[0]}"; chỉ nhắc tên gian hàng chính hãng trên sàn hiện tại.`,
    });
  }

  const textForIndustryRules =
    ctx.industry === "tpbvsk"
      ? raw
          .replace(
            /thực\s+phẩm\s+này\s+không\s+phải\s+là\s+thuốc\s+và\s+không\s+có\s+tác\s+dụng\s+thay\s+thế\s+thuốc\s+chữa\s+bệnh\.?/giu,
            " ",
          )
          .replace(
            /(?:không|đừng|chớ|tránh)(?:\s+(?:tự\s+ý|bao\s+giờ|được|nên))?\s+(?:uống\s+gấp\s+đôi|gấp\s+đôi\s+liều|uống\s+bù\s+gấp\s+đôi|bỏ\s+thuốc\s+(?:tây|bác\s+sĩ)|uống\s+thay\s+thuốc|thay\s+thế\s+thuốc\s+(?:bác\s+sĩ|điều\s+trị|kê\s+đơn))/giu,
            " ",
          )
      : raw;
  const industryRules =
    ctx.industry === "tpbvsk" ? TPBVSK_BANNED_RULES : COSMETICS_BANNED_RULES;
  for (const rule of industryRules) {
    const m = rule.re.exec(textForIndustryRules);
    if (m) {
      violations.push({
        id: rule.id,
        layer: "industry_law",
        severity: "block",
        matchedText: m[0],
        reason: rule.reason,
        safeSuggestion: rule.safeSuggestion,
      });
    }
  }

  let missingTpbvskDisclaimer = false;
  if (
    ctx.industry === "tpbvsk" &&
    TPBVSK_BENEFIT_TRIGGER_RE.test(raw) &&
    !hasMandatoryTpbvskDisclaimer(raw)
  ) {
    missingTpbvskDisclaimer = true;
    violations.push({
      id: "tpbvsk_missing_disclaimer",
      layer: "industry_law",
      severity: "warn",
      matchedText: "Thiếu câu khuyến cáo TPBVSK",
      reason: "Tin nhắn có nêu công dụng hỗ trợ của TPBVSK nhưng chưa đính kèm câu khuyến cáo pháp lý bắt buộc.",
      safeSuggestion: `Bấm nút "+ Chèn câu khuyến cáo TPBVSK" để tự gắn câu: "${MANDATORY_TPBVSK_DISCLAIMER}"`,
    });
  }

  const hasBlock = violations.some((v) => v.severity === "block");
  return {
    clean: violations.length === 0,
    canSendSafely: !hasBlock && !missingTpbvskDisclaimer,
    missingTpbvskDisclaimer,
    violations,
  };
}

const INQUIRY_CRISIS_P0_RE = vnWordsRe(
  "bóc\\s*phốt|lừa\\s*đảo|hàng\\s*giả|hàng\\s*nhái|bồi\\s*thường|kiện|chuyển\\s*khoản\\s*riêng|hủy\\s*hoàn\\s*tiền",
);
const INQUIRY_TPBVSK_P0_RE = vnWordsRe(
  "đau\\s*bụng|buồn\\s*nôn|tiêu\\s*chảy|mề\\s*đay|phát\\s*ban|sưng\\s*môi|sưng\\s*mặt|khó\\s*thở|chóng\\s*mặt|quá\\s*liều|uống\\s*nhầm",
);
const INQUIRY_TPBVSK_P1_RE = vnWordsRe(
  "bầu|mang\\s*thai|cho\\s*con\\s*bú|trẻ\\s*em|đau\\s*dạ\\s*dày|sỏi\\s*thận|suy\\s*thận|bệnh\\s*gan|huyết\\s*áp|tiểu\\s*đường|thuốc\\s*kê\\s*đơn|thuốc\\s*tây",
);
const INQUIRY_COSMETICS_P0_RE = vnWordsRe(
  "dị\\s*ứng|kích\\s*ứng|đỏ\\s*rát|ngứa|sưng|mụn\\s*nước|chảy\\s*dịch|mới\\s*peel|mới\\s*laser|lăn\\s*kim",
);
const INQUIRY_COSMETICS_P1_RE = vnWordsRe("bầu|mang\\s*thai|cho\\s*con\\s*bú|retinol|tretinoin");
const INQUIRY_PACKAGING_P1_RE = vnWordsRe(
  "vỡ|rò\\s*rỉ|chảy|rách\\s*seal|móp|thiếu\\s*hàng|sai\\s*món|cận\\s*date|ẩm\\s*mốc",
);
const INQUIRY_LEGAL_DOC_P1_RE = vnWordsRe("công\\s*bố|giấy\\s*tờ|hóa\\s*đơn|tem\\s*phụ");

export function detectCustomerInquiryPriority(
  customerMessage: string,
  industry: CskhIndustry,
): { priority: CskhTicketPriority; category: CskhTicketCategory } {
  const msg = customerMessage.toLowerCase();
  if (INQUIRY_CRISIS_P0_RE.test(msg)) {
    return { priority: "P0", category: "off_platform_or_crisis_p0" };
  }
  if (industry === "tpbvsk") {
    if (INQUIRY_TPBVSK_P0_RE.test(msg)) {
      return { priority: "P0", category: "allergy_or_medical_p0" };
    }
    if (INQUIRY_TPBVSK_P1_RE.test(msg)) {
      return { priority: "P1", category: "sensitive_group_p1" };
    }
  } else {
    if (INQUIRY_COSMETICS_P0_RE.test(msg)) {
      return { priority: "P0", category: "allergy_or_medical_p0" };
    }
    if (INQUIRY_COSMETICS_P1_RE.test(msg)) {
      return { priority: "P1", category: "sensitive_group_p1" };
    }
  }
  if (INQUIRY_PACKAGING_P1_RE.test(msg)) {
    return { priority: "P1", category: "packaging_damage_p1" };
  }
  if (INQUIRY_LEGAL_DOC_P1_RE.test(msg)) {
    return { priority: "P1", category: "legal_doc_p1" };
  }
  return { priority: "P2", category: "consult_p2" };
}

export function createDefaultCskhStudioState(botMeta: {
  name?: string;
  title?: string;
  soul?: string;
}): CskhStudioState {
  const ctx = detectCskhBotContext(botMeta);

  if (ctx.industry === "tpbvsk") {
    const platformName = ctx.platform === "shopee" ? "Shopee" : "TikTok Shop";
    const chatName = ctx.platform === "shopee" ? "Shopee Chat" : "khung chat TikTok Shop";
    return {
      version: 1,
      sla: {
        workingHours: "08:30 – 21:30 (T2 – CN)",
        sweepTimes: "09:00 · 14:00 · 21:00",
        slaTargetPct: ctx.defaultSlaTargetPct,
        currentChatResponsePct: ctx.platform === "shopee" ? 96 : 98,
        shopRating: 4.9,
        handoverNote:
          ctx.platform === "shopee"
            ? "Ưu tiên trả lời tay các tin khách hỏi bệnh nền/mẹ bầu trong 12h để giữ chuẩn Shop Yêu Thích (tin tự động không tính SLA)."
            : "Kiểm tra kỹ câu khuyến cáo TPBVSK khi tư vấn công dụng Vitamin C Eundan.",
      },
      tickets: [
        {
          id: "tkt-ed-1",
          demo: true,
          priority: "P0",
          orderCode: ctx.platform === "shopee" ? "SP2612149012VN" : "TT58044112233",
          customerName: "Nguyễn Minh Anh",
          category: "allergy_or_medical_p0",
          customerMessage:
            "Shop ơi mình mới uống 2 viên lúc bụng đói bị cồn cào đau bụng với hơi buồn nôn thì có sao không?",
          safeDraftReply: `Dạ Anh/Chị tạm ngưng sử dụng sản phẩm ngay giúp em và uống thêm nước ấm/ăn nhẹ nhé ạ; nếu cơn đau bụng hoặc buồn nôn vẫn kéo dài hay khó chịu nhiều, Anh/Chị đi kiểm tra tại cơ sở y tế gần nhất ngay giúp em ạ. Anh/Chị cho em xin mã đơn hàng ngay tại ${chatName} để nhân viên chuyên trách bên em hỗ trợ mình lập tức nhé ạ!`,
          status: "open",
          zaloAlerted: false,
        },
        {
          id: "tkt-ed-2",
          demo: true,
          priority: "P1",
          orderCode: ctx.platform === "shopee" ? "SP2612137721VN" : "TT58039887766",
          customerName: "Trần Thanh Hương",
          category: "sensitive_group_p1",
          customerMessage: "Mình đang bầu 5 tháng và có tiền sử đau dạ dày nhẹ thì uống Vitamin C Eundan 1000mg được không shop?",
          safeDraftReply: `Dạ với mẹ bầu và người có tiền sử dạ dày, để an toàn nhất Anh/Chị nên tham khảo ý kiến bác sĩ sản khoa đang theo dõi trước khi bổ sung hàm lượng 1000mg ạ. Em xin phép chuyển nhân viên chuyên môn kiểm tra kỹ thông tin nhãn công bố của Eundan và phản hồi chi tiết ngay tại ${chatName} cho mình nhé ạ!`,
          status: "open",
        },
      ],
      reviews: [
        {
          id: "rev-ed-1",
          demo: true,
          orderCode: ctx.platform === "shopee" ? "SP2612113309VN" : "TT57998123456",
          skuName: "Hộp Vitamin C Eundan 1000mg Hàn Quốc (120 viên)",
          stars: 2,
          customerComment: "Giao hàng hơi chậm, vỏ hộp giấy bên ngoài bị móp nhẹ ở góc dù vỉ bạc bên trong còn nguyên.",
          publicReplyDraft:
            "Dạ gian hàng chính hãng Eundan chân thành cảm ơn Anh/Chị đã phản hồi và rất xin lỗi vì trải nghiệm hộp bị móp góc trong quá trình vận chuyển ạ. Bên em đã rà soát lại khâu bọc chống sốc 3 lớp cùng bộ phận Kho Vận và vừa nhắn hỗ trợ Anh/Chị trực tiếp trong hộp thư của sàn. Mong Anh/Chị kiểm tra tin nhắn để shop chăm sóc mình chu đáo nhất ạ!",
          privateActionNote: "Đã nhắn riêng xin ảnh vỏ hộp + báo Kho Vận gia cố xốp nổ 3 lớp.",
          status: "pending_3b",
        },
      ],
      quickReplies: [
        {
          id: "qr-ed-1",
          title: "1. Chào mừng & Hỏi 2–3 ý sàng lọc TPBVSK",
          scenario: "Khách mới vào hỏi chung về Vitamin Eundan",
          content:
            "Dạ gian hàng chính hãng Eundan chào Anh/Chị ạ! Để em tư vấn đúng dòng phù hợp nhất, Anh/Chị cho em biết: (1) mình mua cho ai (khoảng độ tuổi nào) & nhu cầu bổ sung gì, (2) người dùng có đang mang bầu/cho con bú, có bệnh nền (dạ dày, sỏi thận...) hay đang dùng thuốc kê đơn không ạ?",
        },
        {
          id: "qr-ed-2",
          title: "2. Tư vấn công dụng chuẩn kèm Khuyến cáo TPBVSK",
          scenario: "Khách hỏi công dụng bổ sung hằng ngày",
          content: `Dạ sản phẩm Eundan chính hãng hỗ trợ bổ sung Vitamin cho cơ thể, hỗ trợ tăng cường sức đề kháng hằng ngày theo đúng liều lượng khuyến nghị trên tem phụ Tiếng Việt ạ. (Lưu ý: ${MANDATORY_TPBVSK_DISCLAIMER})`,
        },
        {
          id: "qr-ed-3",
          title: "3. Từ chối khéo khi khách xin Zalo / SĐT (Giữ Vùng B)",
          scenario: "Khách đòi kết bạn ngoài sàn",
          content: `Dạ để bảo mật thông tin và đảm bảo đầy đủ quyền lợi đơn hàng theo quy định ${platformName}, Anh/Chị cứ nhắn và gửi hình ảnh trực tiếp ngay tại ${chatName} này giúp em nhé, nhân viên bên em trực hỗ trợ mình ngay lập tức ạ!`,
        },
        {
          id: "qr-ed-4",
          title: "4. Hướng dẫn khi khách quên uống 1 liều",
          scenario: "Khách hỏi quên uống hôm qua có cần uống bù 2 lần không",
          content:
            "Dạ nếu mình lỡ quên 1 lần uống thì cứ bỏ qua lần đó và uống lại bình thường vào cữ kế tiếp theo đúng liều trên nhãn, tuyệt đối không uống gấp đôi để bù liều Anh/Chị nhé ạ!",
        },
        {
          id: "qr-ed-5",
          title: "5. Xử lý khẩn P0 khi khách báo khó chịu / đau bụng",
          scenario: "Phản ứng bất lợi sau khi dùng",
          content: `Dạ Anh/Chị ngưng sử dụng sản phẩm ngay giúp em nhé ạ; nếu có biểu hiện khó chịu kéo dài hoặc sưng môi/khó thở/choáng, Anh/Chị đến cơ sở y tế gần nhất kiểm tra ngay giúp em ạ. Anh/Chị gửi giúp em mã đơn hàng ngay tại ${chatName} để quản lý bên em tiếp nhận hỗ trợ khẩn ngay lập tức ạ!`,
        },
      ],
    };
  }

  const isRonas = ctx.brandKey === "ronas";
  return {
    version: 1,
    sla: {
      workingHours: "08:30 – 22:00 (T2 – CN)",
      sweepTimes: "09:00 · 14:00 · 21:00",
      slaTargetPct: 95,
      currentChatResponsePct: isRonas ? 96 : 97,
      shopRating: isRonas ? 4.8 : 4.9,
      handoverNote: isRonas
        ? "Khách hỏi Tế bào gốc Ronas sau lăn kim/peel đang còn vết thương hở bắt buộc gắn P0 chuyển nhân viên chuyên môn, không tự chốt đơn."
        : "Giữ tốc độ dọn chat dưới 15 phút khung giờ trưa & tối; nhắc khách da nhạy cảm test thử vùng quai hàm.",
    },
    tickets: [
      {
        id: "tkt-cos-1",
        demo: true,
        priority: "P0",
        orderCode: isRonas ? "TT58029911002" : "TT58011229944",
        customerName: isRonas ? "Lê Ngọc Thảo" : "Phạm Thu Hà",
        category: "allergy_or_medical_p0",
        customerMessage: isRonas
          ? "Shop ơi mình mới đi peel da ở spa về hôm qua đang hơi rát đỏ, giờ bôi ống tinh chất Ronas lên thấy châm chích nóng ran!"
          : "Shop ơi mình thoa kem hôm qua nay vùng hai bên má hơi ửng đỏ với ngứa râm ran thì làm sao shop?",
        safeDraftReply: `Dạ Anh/Chị tạm ngưng sử dụng sản phẩm ngay và rửa mặt nhẹ nhàng bằng nước sạch mát giúp em nhé ạ (tạm thời chưa thoa đè thêm sản phẩm hoạt chất khác). Anh/Chị chụp giúp em tình trạng vùng da hiện tại kèm mã đơn hàng gửi trực tiếp ngay tại khung chat TikTok Shop này để chuyên viên ${ctx.brandDisplayName} vào hỗ trợ khẩn cho mình ngay lập tức ạ!`,
        status: "open",
        zaloAlerted: false,
      },
      {
        id: "tkt-cos-2",
        demo: true,
        priority: "P1",
        orderCode: isRonas ? "TT58021004512" : "TT58009871234",
        customerName: "Vũ Bảo Ngọc",
        category: "packaging_damage_p1",
        customerMessage: isRonas
          ? "Mình mới nhận hộp 10 ống Ronas mà mở ra có 1 ống thủy tinh bị nứt rỉ tinh chất ra khay rồi shop kiểm tra giúp mình."
          : "Đơn mình vừa nhận vòi pump chai serum bị lỏng rỉ một ít ra túi zip, shop đổi giúp mình nhé.",
        safeDraftReply: `Dạ ${ctx.brandDisplayName} rất xin lỗi Anh/Chị vì sự cố va đập trong quá trình vận chuyển ạ! Anh/Chị gửi giúp em ảnh/video mở kiện hàng ngay tại khung chat TikTok Shop này nhé, em đã chuyển bộ phận Kho Vận đối chiếu video đóng gói để hỗ trợ đổi/xử lý quyền lợi nhanh nhất trên sàn cho mình ạ!`,
        status: "open",
      },
    ],
    reviews: [
      {
        id: "rev-cos-1",
        demo: true,
        orderCode: isRonas ? "TT57988001122" : "TT57977112233",
        skuName: isRonas
          ? "Mặt Nạ Cấp Ẩm Phục Hồi Ronas Stem Cell"
          : "Kem Chống Nắng Phổ Rộng Kangnam 50ml",
        stars: 2,
        customerComment: "Mới dùng thử 2 ngày thấy chưa thấm nhanh như kỳ vọng, giao hàng mất 4 hôm mới tới.",
        publicReplyDraft: `Dạ gian hàng chính hãng ${ctx.brandDisplayName} cảm ơn Anh/Chị đã dành thời gian chia sẻ trải nghiệm và xin lỗi vì đơn vận chuyển chậm hơn dự kiến ạ. Chuyên viên bên em đã nhắn hướng dẫn lượng thoa & cách vỗ ráo thoáng phù hợp từng nền da trong hộp thư TikTok Shop Chat. Mong Anh/Chị kiểm tra tin nhắn để shop đồng hành hỗ trợ mình tốt nhất nhé ạ!`,
        privateActionNote: "Nhắn riêng hướng dẫn cách thoa mỏng từng lớp + báo Kho Vận theo dõi tuyến ĐVVC chậm.",
        status: "pending_3b",
      },
    ],
    quickReplies: [
      {
        id: "qr-cos-1",
        title: "1. Chào mừng & Hỏi 3 ý phân loại tình trạng da",
        scenario: "Khách mới nhắn hỏi tư vấn sản phẩm chăm sóc da",
        content: `Dạ gian hàng chính hãng ${ctx.brandDisplayName} chào Anh/Chị ạ! Để em gợi ý sản phẩm và routine sát nhất, Anh/Chị chia sẻ giúp em: (1) da mình thiên dầu, khô, hỗn hợp hay nhạy cảm, (2) vấn đề ưu tiên số 1 muốn cải thiện, và (3) mình có đang mang bầu/cho con bú hay dùng treatment mạnh không ạ?`,
      },
      {
        id: "qr-cos-2",
        title: "2. Tư vấn Routine Sáng – Tối dịu nhẹ sạch luật Mỹ phẩm",
        scenario: "Hướng dẫn thứ tự dùng sản phẩm không dính claim y tế",
        content:
          "Dạ mình dùng theo thứ tự lỏng trước – đặc sau giúp em nhé ạ: Buổi sáng Làm sạch -> Toner -> Serum -> Kem dưỡng -> Kem chống nắng; Buổi tối Tẩy trang -> Sữa rửa mặt -> Toner -> Serum -> Kem khóa ẩm. Với nền da nhạy cảm, mình test thử một lượng nhỏ ở vùng quai hàm trước để da làm quen êm ái nhất ạ!",
      },
      {
        id: "qr-cos-3",
        title: "3. Từ chối khéo khi khách xin Zalo / Hotline (Giữ Vùng B)",
        scenario: "Khách rủ gửi ảnh da qua Zalo hoặc xin SĐT",
        content:
          "Dạ để bảo mật và tuân thủ quy định bảo vệ người mua của TikTok Shop, Anh/Chị bấm biểu tượng hình ảnh gửi ảnh tình trạng da trực tiếp ngay tại khung chat này giúp em nhé, chuyên viên bên em xem và tư vấn ngay ạ!",
      },
      {
        id: "qr-cos-4",
        title: "4. Từ chối STK / QR / Mua trực tiếp ngoài sàn",
        scenario: "Khách hỏi chuyển khoản riêng hoặc mua ngoài giảm giá",
        content: `Dạ để được đảm bảo 100% quyền lợi bảo hành đổi trả chính hãng và áp các mã ưu đãi vận chuyển tốt nhất, Anh/Chị đặt đơn trực tiếp ngay trên giỏ hàng chính thức của ${ctx.brandDisplayName} tại TikTok Shop giúp em nhé ạ!`,
      },
      {
        id: "qr-cos-5",
        title: "5. Xử lý khẩn P0 khi khách báo đỏ rát / kích ứng da",
        scenario: "Dừng bán hàng, trấn an không kê thuốc, xin mã đơn",
        content:
          "Dạ Anh/Chị tạm ngưng thoa sản phẩm ngay và làm dịu nhẹ bằng nước sạch mát giúp em nhé ạ. Anh/Chị gửi giúp em ảnh vùng da hiện tại kèm mã đơn hàng ngay trong khung chat này để quản lý chuyên môn bên em tiếp nhận hỗ trợ khẩn ngay lập tức cho mình ạ!",
      },
    ],
  };
}

function normalizeCskhState(
  parsed: Partial<CskhStudioState> | null | undefined,
  fallback: CskhStudioState,
): CskhStudioState | null {
  if (
    !parsed ||
    parsed.version !== 1 ||
    !parsed.sla ||
    !Array.isArray(parsed.tickets) ||
    !Array.isArray(parsed.reviews) ||
    !Array.isArray(parsed.quickReplies)
  ) {
    return null;
  }
  return {
    version: 1,
    sla: { ...fallback.sla, ...parsed.sla },
    tickets: parsed.tickets,
    reviews: parsed.reviews,
    quickReplies: parsed.quickReplies.length > 0 ? parsed.quickReplies : fallback.quickReplies,
  };
}

export function readLocalCskhStudioState(
  botId: string,
  botMeta: { name?: string; title?: string; soul?: string },
): CskhStudioState {
  const fallback = createDefaultCskhStudioState(botMeta);
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${botId}`);
    if (!raw) return fallback;
    return normalizeCskhState(JSON.parse(raw) as Partial<CskhStudioState>, fallback) ?? fallback;
  } catch {
    return fallback;
  }
}

export function writeLocalCskhStudioState(botId: string, state: CskhStudioState): void {
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${botId}`, JSON.stringify(state));
  } catch {}
}

export function serializeCskhMemoryDoc(
  botName: string,
  state: CskhStudioState,
  botMeta: { name?: string; title?: string; soul?: string } = { name: botName },
): string {
  const ctx = detectCskhBotContext(botMeta);
  const openP0 = state.tickets.filter((t) => t.priority === "P0" && t.status !== "resolved").length;
  const openP1 = state.tickets.filter((t) => t.priority === "P1" && t.status !== "resolved").length;
  const pendingReviews = state.reviews.filter((r) => r.status === "pending_3b").length;
  const ratingStr = state.sla.shopRating !== null ? `${state.sla.shopRating}⭐` : "CHƯA CÓ DỮ LIỆU";

  return [
    "---",
    `title: Dữ liệu Trung Tâm Trực Ca CSKH — ${botName}`,
    "aliases: [cskh, trực chat, kích ứng p0, đánh giá 1 sao, quy trình 3b, tường lửa vùng b, tỷ lệ phản hồi chat]",
    "---",
    "",
    `- Chỉ số SLA (${ctx.slaWindowLabel}): Hiện đạt ${state.sla.currentChatResponsePct}% (Mục tiêu >= ${state.sla.slaTargetPct}%) · Đánh giá Shop: ${ratingStr}`,
    `- Hàng đợi ca trực (${state.tickets.length} ca): Đang mở ${openP0} ca KHẨN P0 · ${openP1} ca ưu tiên P1`,
    `- Đánh giá 1–3 sao cần xử lý 3B: ${pendingReviews}/${state.reviews.length} đánh giá chờ hoàn tất`,
    `- Rào chắn pháp lý khóa cứng: ${ctx.lockedLegalFirewallSummary}`,
    "",
    "```json",
    JSON.stringify({ ...state, version: 1 }, null, 2),
    "```",
    "",
  ].join("\n");
}

export function parseCskhMemoryDoc(
  markdown: string,
  botMeta: { name?: string; title?: string; soul?: string },
): CskhStudioState | null {
  const match = /```json\s*([\s\S]*?)```/.exec(markdown);
  if (!match?.[1]) return null;
  try {
    const fallback = createDefaultCskhStudioState(botMeta);
    return normalizeCskhState(JSON.parse(match[1]) as Partial<CskhStudioState>, fallback);
  } catch {
    return null;
  }
}
