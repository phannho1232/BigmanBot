import { formatVnd } from "./pricing-engine";

export type KocPlatform = "tiktok" | "shopee";

export type KocStage =
  | "pending"
  | "approved"
  | "invited"
  | "sample_sent"
  | "overdue"
  | "live";

export interface KocCampaignSku {
  id: string;
  demo?: boolean;
  name: string;
  listPrice: number;
  openCommissionPct: number;
  targetCommissionPct: number;
  maxSafeCommissionPct: number;
  freeSampleEnabled: boolean;
  usp: string;
}

export interface KocCandidate {
  id: string;
  demo?: boolean;
  name: string;
  handle: string;
  followers: number;
  gmv30d: number;
  clipReturnRatePct: number;
  niche: string;
  skuName: string;
  commissionPct: number;
  askSample: boolean;
  stage: KocStage;
  statusNote: string;
  sparkOrSubId: string;
}

export interface KocHuntCriteria {
  minFollowers: number;
  minGmv30d: number;
  minClipReturnRatePct: number;
  weeklySampleCap: number;
  targetNiche: string;
}

export interface KocOutreachTemplates {
  firstInvite: string;
  followup48h: string;
  sampleConfirm: string;
  briefHooks: string;
  legalGuardrail: string;
  customLegalNote?: string;
}

export interface KocStudioState {
  version: 2;
  skus: KocCampaignSku[];
  criteria: KocHuntCriteria;
  templates: KocOutreachTemplates;
  kocs: KocCandidate[];
}

export interface KocBotContext {
  platform: KocPlatform;
  brandLabel: string;
  adsBotMention: string | null;
  lockedLegalFirewall: string;
  headerTitle: string;
  headerSubtitle: string;
  openColLabel: string;
  targetColLabel: string;
  sparkColLabel: string;
}

const STORAGE_PREFIX = "bigman_koc_studio_v2:";
export const KOC_MEMORY_PATH = "memory/koc-studio.md";

const COSMETICS_FIREWALL =
  "LUẬT MỸ PHẨM & SÀN (KHÓA CỨNG): Cấm tuyệt đối trong lời thoại, caption & chữ trên video: đặc trị, chữa khỏi, hết sạch mụn/nám 100%, trắng bật tông cấp tốc, thay thế liệu trình y khoa, quay vùng da tổn thương hở hoặc ghép ảnh Before-After phóng đại. Cấm kéo khách sang Zalo/SĐT/link ngoài sàn.";

const TPBVSK_TIKTOK_FIREWALL =
  'LUẬT TPBVSK & SÀN (KHÓA CỨNG): Bắt buộc chèn rõ câu: "Thực phẩm này không phải là thuốc và không có tác dụng thay thế thuốc chữa bệnh." Cấm nói đặc trị/chữa khỏi bệnh, thay thuốc kê đơn, mặc áo blouse giả danh bác sĩ/dược sĩ hoặc kéo khách ra Zalo/SĐT ngoài sàn.';

const TPBVSK_SHOPEE_FIREWALL =
  'LUẬT TPBVSK & SHOPEE (KHÓA CỨNG): Bắt buộc chèn rõ câu: "Thực phẩm này không phải là thuốc và không có tác dụng thay thế thuốc chữa bệnh." Cấm nói chữa bệnh, thay thuốc bác sĩ, giả danh y tế, đăng video dính logo sàn khác hoặc kéo khách giao dịch ngoài Shopee.';

export function buildEffectiveLegalGuardrail(
  ctx: Pick<KocBotContext, "lockedLegalFirewall">,
  customLegalNote?: string,
): string {
  const extra = customLegalNote?.trim();
  return extra
    ? `${ctx.lockedLegalFirewall} Lưu ý riêng của shop: ${extra}`
    : ctx.lockedLegalFirewall;
}

export function detectKocBotContext(botMeta: {
  name?: string;
  title?: string;
  soul?: string;
}): KocBotContext {
  const nameAndTitle = `${botMeta.name ?? ""} ${botMeta.title ?? ""}`.toLowerCase();
  const fullText = `${nameAndTitle} ${botMeta.soul ?? ""}`.toLowerCase();
  const platform: KocPlatform = nameAndTitle.includes("shopee") ? "shopee" : "tiktok";
  const isTpbvsk =
    fullText.includes("eundan") || fullText.includes("tpbvsk") || fullText.includes("vitamin");

  let brandLabel = platform === "shopee" ? "Shopee AMS" : "TikTok Shop";
  let adsBotMention: string | null =
    platform === "shopee" ? "Bộ phận Quảng Cáo Shopee" : "Bộ phận Quảng Cáo TikTok";
  if (fullText.includes("kangnam")) {
    brandLabel = `${platform === "shopee" ? "Shopee" : "TikTok Shop"} · Mỹ phẩm Kangnam`;
    adsBotMention =
      platform === "shopee"
        ? "@Quản Lý Quảng Cáo · Shopee Kangnam"
        : "@Quản Lý Quảng Cáo · TikTok Kangnam";
  } else if (fullText.includes("ronas")) {
    brandLabel = `${platform === "shopee" ? "Shopee" : "TikTok Shop"} · Mỹ phẩm Ronas`;
    adsBotMention =
      platform === "shopee"
        ? "@Quản Lý Quảng Cáo · Shopee Ronas"
        : "@Quản Lý Quảng Cáo · TikTok Ronas";
  } else if (fullText.includes("eundan")) {
    brandLabel = `${platform === "shopee" ? "Shopee" : "TikTok Shop"} · Eundan (TPBVSK)`;
    adsBotMention =
      platform === "shopee"
        ? "@Quản Lý Quảng Cáo · Shopee Eundan"
        : "@Quản Lý Quảng Cáo · TikTok Eundan";
  }

  if (platform === "shopee") {
    return {
      platform: "shopee",
      brandLabel,
      adsBotMention,
      lockedLegalFirewall: isTpbvsk ? TPBVSK_SHOPEE_FIREWALL : COSMETICS_FIREWALL,
      headerTitle: "Quản Trị KOC & Tiếp Thị Liên Kết Shopee (AMS)",
      headerSubtitle:
        "Quản lý Hoa hồng Shopee AMS & Hoa hồng Xtra, duyệt mẫu chống bùng bài, gắn Sub_ID và kiểm duyệt Brief.",
      openColLabel: "Mở toàn shop (AMS)",
      targetColLabel: "Hoa hồng Xtra (SKU)",
      sparkColLabel: "Link Video / Sub_ID",
    };
  }

  return {
    platform: "tiktok",
    brandLabel,
    adsBotMention,
    lockedLegalFirewall: isTpbvsk ? TPBVSK_TIKTOK_FIREWALL : COSMETICS_FIREWALL,
    headerTitle: "Quản Trị KOC & Affiliate TikTok Shop",
    headerSubtitle:
      "Lọc Creator ra đơn thật, quản lý hoa hồng Open/Target Collaboration, kiểm soát mẫu Free chống bùng clip & thu mã Spark Ads.",
    openColLabel: "HH Mở (Open)",
    targetColLabel: "HH Mời riêng (Target)",
    sparkColLabel: "Mã Spark Ads",
  };
}

export function createDefaultKocStudioState(botMeta: {
  name?: string;
  title?: string;
  soul?: string;
}): KocStudioState {
  const ctx = detectKocBotContext(botMeta);
  const text = `${botMeta.name ?? ""} ${botMeta.title ?? ""} ${botMeta.soul ?? ""}`.toLowerCase();

  if (ctx.platform === "shopee") {
    return {
      version: 2,
      skus: [
        {
          id: "sp-ed-1",
          demo: true,
          name: "Combo 2 Hộp Vitamin C Eundan 1000mg Hàn Quốc",
          listPrice: 595_000,
          openCommissionPct: 4,
          targetCommissionPct: 10,
          maxSafeCommissionPct: 14,
          freeSampleEnabled: true,
          usp: "Nguyên liệu Vitamin C DSM Anh Quốc, thương hiệu số 1 Hàn Quốc, dễ chốt combo tiết kiệm",
        },
        {
          id: "sp-ed-2",
          demo: true,
          name: "Hộp Vitamin C Eundan 1000mg (120 Viên)",
          listPrice: 315_000,
          openCommissionPct: 4,
          targetCommissionPct: 10,
          maxSafeCommissionPct: 15,
          freeSampleEnabled: true,
          usp: "Vỉ bạc chống ẩm bảo quản chuẩn Hàn, uống 1 viên sau bữa sáng",
        },
        {
          id: "sp-ed-3",
          demo: true,
          name: "Kẹo Ngậm Vitamin C Eundan Túi Tiện Lợi",
          listPrice: 135_000,
          openCommissionPct: 4,
          targetCommissionPct: 8,
          maxSafeCommissionPct: 12,
          freeSampleEnabled: false,
          usp: "Giá mềm dễ chốt đơn đầu phễu trên Shopee Video & Livestream",
        },
      ],
      criteria: {
        minFollowers: 8_000,
        minGmv30d: 25_000_000,
        minClipReturnRatePct: 75,
        weeklySampleCap: 8,
        targetNiche: "Shopee Video · Sống khỏe · Dinh dưỡng · Group săn sale chính hãng",
      },
      templates: {
        firstInvite:
          "Chào bạn, gian hàng chính hãng Eundan trên Shopee đang mở chiến dịch Hoa hồng Xtra 10%–12% kèm mã Voucher độc quyền cho người xem của bạn dịp sale tới. Mời bạn nhận mẫu và gắn giỏ Shopee Video / link Bio nhé!",
        followup48h:
          "Chào bạn, dòng Vitamin C Eundan 1000mg của shop đang đạt đánh giá 4.9 sao rất dễ ra đơn trên Shopee Video. Nếu bạn tham gia đợt này nhắn mình cài Hoa hồng Xtra và tạo Voucher riêng cho kênh bạn nhé!",
        sampleConfirm:
          "Shop đã lên đơn gửi mẫu Eundan kèm link Hoa hồng Xtra cho kênh bạn. Khi đăng Shopee Video bạn nhớ dùng file gốc không dính logo sàn khác để được Shopee đẩy đề xuất tối đa nha!",
        briefHooks:
          "1. Thói quen 1 viên Vitamin C sau bữa sáng cho dân văn phòng bận rộn.\n2. Soi vỉ bạc chống ẩm chuẩn Hàn Quốc của Eundan + nhắc bấm giỏ cam áp mã Shopee Video.\n3. Gắn đúng link Sub_ID để hệ thống ghi nhận đủ đơn và thưởng doanh số.",
        legalGuardrail: ctx.lockedLegalFirewall,
        customLegalNote: "",
      },
      kocs: [
        {
          id: "koc-sp-1",
          demo: true,
          name: "Góc Sống Khỏe Chuẩn",
          handle: "@gocsongkhoe.vn",
          followers: 56_000,
          gmv30d: 175_000_000,
          clipReturnRatePct: 94,
          niche: "Shopee Video & Sức khỏe",
          skuName: "Combo 2 Hộp Vitamin C Eundan 1000mg Hàn Quốc",
          commissionPct: 10,
          askSample: false,
          stage: "pending",
          statusNote: "Dữ liệu mẫu · Tỷ lệ gắn link ra đơn cao",
          sparkOrSubId: "Sub_ID: ED_GSCK",
        },
        {
          id: "koc-sp-2",
          demo: true,
          name: "Săn Sale Sức Khỏe Văn Phòng",
          handle: "@sansale.healthy",
          followers: 41_000,
          gmv30d: 92_000_000,
          clipReturnRatePct: 88,
          niche: "Review Dinh dưỡng & Văn phòng",
          skuName: "Hộp Vitamin C Eundan 1000mg (120 Viên)",
          commissionPct: 10,
          askSample: true,
          stage: "pending",
          statusNote: "Dữ liệu mẫu · Đạt chuẩn nhận mẫu Free",
          sparkOrSubId: "Sub_ID: ED_SSVP",
        },
      ],
    };
  }

  if (text.includes("eundan") || text.includes("tpbvsk") || text.includes("vitamin")) {
    return {
      version: 2,
      skus: [
        {
          id: "tt-ed-1",
          demo: true,
          name: "Vitamin C Eundan Hàn Quốc 1000mg (Hộp 120 Viên)",
          listPrice: 315_000,
          openCommissionPct: 8,
          targetCommissionPct: 12,
          maxSafeCommissionPct: 16,
          freeSampleEnabled: true,
          usp: "Nguyên liệu DSM Anh Quốc, vỉ bạc chống oxy hóa, thương hiệu quốc dân Hàn Quốc",
        },
        {
          id: "tt-ed-2",
          demo: true,
          name: "Combo 2 Hộp Vitamin C Eundan 1000mg Tiết Kiệm",
          listPrice: 595_000,
          openCommissionPct: 8,
          targetCommissionPct: 12,
          maxSafeCommissionPct: 15,
          freeSampleEnabled: true,
          usp: "Dùng đủ liệu trình gia đình, giá trị đơn cao tối ưu hoa hồng cho Creator",
        },
      ],
      criteria: {
        minFollowers: 15_000,
        minGmv30d: 40_000_000,
        minClipReturnRatePct: 75,
        weeklySampleCap: 15,
        targetNiche: "Sống khỏe · Dinh dưỡng · Gym & Fitness · Dân văn phòng",
      },
      templates: {
        firstInvite:
          "Chào bạn, gian hàng chính hãng Eundan trên TikTok Shop rất ấn tượng với kênh của bạn. Mời bạn hợp tác Target Collaboration hoa hồng 12%, hỗ trợ mẫu Free và bơm Spark Ads kéo view cho video ra đơn tốt!",
        followup48h:
          "Chào bạn, dòng Vitamin C Eundan 1000mg đang là mã bán chạy đầu bảng ngành sức khỏe của shop. Nếu bạn muốn nhận mẫu trải nghiệm tuần này thì bấm đồng ý thư mời Target để mình duyệt mẫu ngay nhé!",
        sampleConfirm:
          "Shop đã duyệt đơn mẫu Eundan Free trên TikTok Affiliate Center cho bạn. Lưu ý nhỏ khi lên clip nhớ chèn dòng khuyến cáo chuẩn TPBVSK 'Thực phẩm này không phải là thuốc...' để không bị sàn quét giỏ hàng nha!",
        briefHooks:
          "1. Mở hộp soi vỉ nhôm bảo quản viên Vitamin C Eundan chuẩn Hàn Quốc.\n2. Routine bổ sung 1 viên sau bữa sáng cho người hay làm việc căng thẳng.\n3. Thỏa thuận cấp mã Spark Ads 30–60 ngày để shop chạy quảng cáo đẩy đơn cùng kênh.",
        legalGuardrail: ctx.lockedLegalFirewall,
        customLegalNote: "",
      },
      kocs: [
        {
          id: "koc-tted-1",
          demo: true,
          name: "An Nhiên Healthy Life",
          handle: "@annhien.healthy",
          followers: 112_000,
          gmv30d: 260_000_000,
          clipReturnRatePct: 95,
          niche: "Sống khỏe & Vitamin",
          skuName: "Vitamin C Eundan Hàn Quốc 1000mg (Hộp 120 Viên)",
          commissionPct: 12,
          askSample: true,
          stage: "pending",
          statusNote: "Dữ liệu mẫu · Kênh sạch luật TPBVSK",
          sparkOrSubId: "—",
        },
        {
          id: "koc-tted-2",
          demo: true,
          name: "Hải Đăng Fitness",
          handle: "@haidang.fitness",
          followers: 49_000,
          gmv30d: 88_000_000,
          clipReturnRatePct: 84,
          niche: "Thể thao & Dinh dưỡng",
          skuName: "Vitamin C Eundan Hàn Quốc 1000mg (Hộp 120 Viên)",
          commissionPct: 12,
          askSample: true,
          stage: "pending",
          statusNote: "Dữ liệu mẫu · Đúng tệp gym & văn phòng",
          sparkOrSubId: "—",
        },
      ],
    };
  }

  if (text.includes("ronas")) {
    return {
      version: 2,
      skus: [
        {
          id: "tt-rn-1",
          demo: true,
          name: "Tế Bào Gốc Thực Vật Phục Hồi Da Ronas (Hộp 10 Ống)",
          listPrice: 590_000,
          openCommissionPct: 10,
          targetCommissionPct: 12,
          maxSafeCommissionPct: 18,
          freeSampleEnabled: true,
          usp: "Dòng dưỡng phục hồi cấp ẩm chuẩn Spa Hàn Quốc, tệp khách mua lặp lại cao",
        },
        {
          id: "tt-rn-2",
          demo: true,
          name: "Mặt Nạ Cấp Ẩm Phục Hồi Ronas Stem Cell",
          listPrice: 320_000,
          openCommissionPct: 10,
          targetCommissionPct: 12,
          maxSafeCommissionPct: 17,
          freeSampleEnabled: true,
          usp: "Phục hồi làm dịu da khô thiếu ẩm, dễ quay trải nghiệm đắp thực tế lên da",
        },
      ],
      criteria: {
        minFollowers: 10_000,
        minGmv30d: 35_000_000,
        minClipReturnRatePct: 75,
        weeklySampleCap: 10,
        targetNiche: "Skincare chuẩn Spa · Chăm da chuyên sâu · Review mỹ phẩm Hàn",
      },
      templates: {
        firstInvite:
          "Chào bạn, gian hàng chính hãng Mỹ phẩm Ronas rất hợp với tệp skincare chuẩn Spa của kênh bạn. Mời bạn hợp tác Target Collaboration hoa hồng 12%–15%, hỗ trợ mẫu Free và bơm Spark Ads đẩy đơn!",
        followup48h:
          "Chào bạn, bộ Tế bào gốc thực vật Ronas đang có tỷ lệ chuyển đổi rất tốt ở tệp khách chăm da tại nhà. Bạn check lời mời Target trên TikTok Shop để mình duyệt gửi mẫu trải nghiệm sớm nhé!",
        sampleConfirm:
          "Shop đã duyệt gửi bộ mẫu Ronas Free cho bạn rồi nhé. Mình gửi kèm 3 gợi ý góc quay test kết cấu serum thẩm thấu tự nhiên, hẹn xem clip của bạn sau 5 ngày nhận mẫu nha!",
        briefHooks:
          "1. Cận cảnh kết cấu ống tinh chất Ronas thấm mướt trên nền da khô.\n2. Quy trình cấp ẩm phục hồi da chuẩn Spa tại nhà buổi tối.\n3. Xin mã Spark Ads 30–60 ngày ngay khi clip có tín hiệu ra đơn tốt.",
        legalGuardrail: ctx.lockedLegalFirewall,
        customLegalNote: "",
      },
      kocs: [
        {
          id: "koc-rn-1",
          demo: true,
          name: "Thu Trang Spa Home",
          handle: "@thutrang.spa",
          followers: 82_000,
          gmv30d: 195_000_000,
          clipReturnRatePct: 91,
          niche: "Skincare chuẩn Spa",
          skuName: "Tế Bào Gốc Thực Vật Phục Hồi Da Ronas (Hộp 10 Ống)",
          commissionPct: 12,
          askSample: true,
          stage: "pending",
          statusNote: "Dữ liệu mẫu · Đúng tệp chăm da Spa",
          sparkOrSubId: "—",
        },
        {
          id: "koc-rn-2",
          demo: true,
          name: "Bảo Ngọc Beauty",
          handle: "@baongoc.beauty",
          followers: 61_000,
          gmv30d: 132_000_000,
          clipReturnRatePct: 78,
          niche: "Phục hồi da nhạy cảm",
          skuName: "Tế Bào Gốc Thực Vật Phục Hồi Da Ronas (Hộp 10 Ống)",
          commissionPct: 12,
          askSample: true,
          stage: "overdue",
          statusNote: "Dữ liệu mẫu · Quá hạn 3 ngày sau nhận mẫu",
          sparkOrSubId: "Chờ nhắc bài",
        },
      ],
    };
  }

  return {
    version: 2,
    skus: [
      {
        id: "tt-kn-1",
        demo: true,
        name: "Kem Chống Nắng Phổ Rộng Kangnam 50ml",
        listPrice: 420_000,
        openCommissionPct: 10,
        targetCommissionPct: 12,
        maxSafeCommissionPct: 18,
        freeSampleEnabled: true,
        usp: "Nâng tông mịn tự nhiên, kiềm dầu thoáng mặt 8h, không cay mắt",
      },
      {
        id: "tt-kn-2",
        demo: true,
        name: "Tinh Chất Dưỡng Sáng Cấp Ẩm Kangnam 30ml",
        listPrice: 550_000,
        openCommissionPct: 10,
        targetCommissionPct: 15,
        maxSafeCommissionPct: 20,
        freeSampleEnabled: true,
        usp: "Thấm nhanh không bết dính, hỗ trợ dưỡng sáng đều màu da",
      },
      {
        id: "tt-kn-3",
        demo: true,
        name: "Sữa Rửa Mặt Dịu Nhẹ Kangnam 150ml",
        listPrice: 265_000,
        openCommissionPct: 8,
        targetCommissionPct: 12,
        maxSafeCommissionPct: 16,
        freeSampleEnabled: false,
        usp: "Độ pH cân bằng dịu nhẹ, sạch bã nhờn không gây khô căng",
      },
    ],
    criteria: {
      minFollowers: 10_000,
      minGmv30d: 30_000_000,
      minClipReturnRatePct: 70,
      weeklySampleCap: 12,
      targetNiche: "Review Làm đẹp · Skincare · Chăm sóc da công sở",
    },
    templates: {
      firstInvite:
        "Chào bạn, gian hàng chính hãng Mỹ phẩm Kangnam rất thích phong cách review tự nhiên của bạn. Mời bạn hợp tác Target Collaboration hoa hồng ưu đãi 12%–15%, hỗ trợ mẫu Free và bơm Spark Ads kéo view cho clip tốt!",
      followup48h:
        "Chào bạn, dòng Kem chống nắng Kangnam đang có tỷ lệ nổ đơn rất tốt tuần này. Nếu bạn muốn trải nghiệm mẫu thử Free thì xác nhận trên TikTok Affiliate để mình duyệt gửi mẫu ngay nhé!",
      sampleConfirm:
        "Shop đã duyệt đơn mẫu Free trên TikTok Affiliate Center cho bạn rồi nhé. Khi nhận được hàng mình gửi kèm 3 gợi ý góc quay ngắn dễ lên xu hướng, hẹn xem clip của bạn sau 5 ngày nhận mẫu nha!",
      briefHooks:
        "1. Test cận cảnh chất kem chống nắng dưới nắng trưa không để lại vệt trắng.\n2. So sánh độ kiềm dầu thoáng da sau 6 tiếng đi làm văn phòng.\n3. Thỏa thuận cấp mã Spark Ads 30–60 ngày cho gian hàng khi video đạt tín hiệu đơn tốt.",
      legalGuardrail: ctx.lockedLegalFirewall,
      customLegalNote: "",
    },
    kocs: [
      {
        id: "koc-kn-1",
        demo: true,
        name: "Linh Skincare Khoa Học",
        handle: "@linh.skincare98",
        followers: 68_400,
        gmv30d: 145_000_000,
        clipReturnRatePct: 92,
        niche: "Review Skincare Hàn",
        skuName: "Kem Chống Nắng Phổ Rộng Kangnam 50ml",
        commissionPct: 12,
        askSample: true,
        stage: "pending",
        statusNote: "Dữ liệu mẫu · Tệp nữ 22-35 ra đơn đều",
        sparkOrSubId: "—",
      },
      {
        id: "koc-kn-2",
        demo: true,
        name: "Mai Anh Beauty Routine",
        handle: "@maianh.beauty",
        followers: 34_200,
        gmv30d: 78_000_000,
        clipReturnRatePct: 85,
        niche: "Chăm da công sở",
        skuName: "Tinh Chất Dưỡng Sáng Cấp Ẩm Kangnam 30ml",
        commissionPct: 15,
        askSample: true,
        stage: "pending",
        statusNote: "Dữ liệu mẫu · Đạt chuẩn nhận mẫu Free",
        sparkOrSubId: "—",
      },
      {
        id: "koc-kn-3",
        demo: true,
        name: "Ngọc Diệp Review",
        handle: "@ngocdiep.rv",
        followers: 42_000,
        gmv30d: 64_000_000,
        clipReturnRatePct: 76,
        niche: "Mỹ phẩm chính hãng",
        skuName: "Kem Chống Nắng Phổ Rộng Kangnam 50ml",
        commissionPct: 12,
        askSample: true,
        stage: "overdue",
        statusNote: "Dữ liệu mẫu · Quá hạn 2 ngày chưa gắn giỏ",
        sparkOrSubId: "Chờ nhắc bài",
      },
    ],
  };
}

function normalizeState(
  parsed: Partial<KocStudioState> | null | undefined,
  fallback: KocStudioState,
  ctx: Pick<KocBotContext, "lockedLegalFirewall">,
): KocStudioState | null {
  if (!parsed || parsed.version !== 2 || !Array.isArray(parsed.kocs) || !Array.isArray(parsed.skus)) {
    return null;
  }
  const customLegalNote = parsed.templates?.customLegalNote ?? "";
  const mergedTemplates: KocOutreachTemplates = {
    ...fallback.templates,
    ...parsed.templates,
    customLegalNote,
    legalGuardrail: buildEffectiveLegalGuardrail(ctx, customLegalNote),
  };
  return {
    version: 2,
    skus: parsed.skus,
    criteria: { ...fallback.criteria, ...parsed.criteria },
    templates: mergedTemplates,
    kocs: parsed.kocs,
  };
}

export function readLocalKocStudioState(
  botId: string,
  botMeta: { name?: string; title?: string; soul?: string },
): KocStudioState {
  const ctx = detectKocBotContext(botMeta);
  const fallback = createDefaultKocStudioState(botMeta);
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${botId}`);
    if (!raw) return fallback;
    return normalizeState(JSON.parse(raw) as Partial<KocStudioState>, fallback, ctx) ?? fallback;
  } catch {
    return fallback;
  }
}

export function writeLocalKocStudioState(botId: string, state: KocStudioState): void {
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${botId}`, JSON.stringify(state));
  } catch {}
}

export function serializeKocMemoryDoc(botName: string, state: KocStudioState): string {
  const pending = state.kocs.filter((k) => k.stage === "pending").length;
  const approved = state.kocs.filter((k) => k.stage === "approved").length;
  const overdue = state.kocs.filter((k) => k.stage === "overdue").length;
  const live = state.kocs.filter((k) => k.stage === "live").length;
  const skuSummary =
    state.skus.length === 0
      ? "Chưa nạp SKU thật (cần đồng bộ từ gian hàng hoặc thêm SKU)"
      : state.skus
          .map(
            (s) =>
              `${s.name}${s.demo ? " [Mẫu]" : ""} (${formatVnd(s.listPrice)}, Mở ${s.openCommissionPct}%, Target/Xtra ${s.targetCommissionPct}%)`,
          )
          .join("; ");

  return [
    "---",
    `title: Dữ liệu Bảng Book KOC — ${botName}`,
    "aliases: [koc studio, book koc, hoa hồng affiliate, mẫu thử free, phễu koc, spark ads]",
    "---",
    "",
    `- Sản phẩm chiến dịch (${state.skus.length} SKU): ${skuSummary}`,
    `- Tiêu chí lọc KOC tự động: Follow >= ${state.criteria.minFollowers.toLocaleString("vi-VN")}, GMV 30 ngày >= ${formatVnd(state.criteria.minGmv30d)}, Tỷ lệ trả clip >= ${state.criteria.minClipReturnRatePct}%, Trần ${state.criteria.weeklySampleCap} mẫu/tuần`,
    `- Rào chắn pháp lý: ${state.templates.legalGuardrail}`,
    `- Tổng phễu KOC (${state.kocs.length} kênh): Chờ duyệt ${pending} · Đã duyệt ${approved} · Quá hạn clip ${overdue} · Đã lên video ${live}`,
    "",
    "```json",
    JSON.stringify(state, null, 2),
    "```",
    "",
  ].join("\n");
}

export function parseKocMemoryDoc(
  markdown: string,
  botMeta: { name?: string; title?: string; soul?: string },
): KocStudioState | null {
  const match = /```json\s*([\s\S]*?)```/.exec(markdown);
  if (!match?.[1]) return null;
  try {
    const ctx = detectKocBotContext(botMeta);
    const fallback = createDefaultKocStudioState(botMeta);
    return normalizeState(JSON.parse(match[1]) as Partial<KocStudioState>, fallback, ctx);
  } catch {
    return null;
  }
}
