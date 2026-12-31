import type { WarehouseReturnReason } from "./warehouse-engine";

export type StudioIndustry = "agriculture" | "fashion" | "cosmetics" | "tpbvsk" | "general";
export type StudioPlatform = "tiktok" | "shopee" | "facebook" | "zalo";

export interface StudioBotMeta {
  name?: string;
  title?: string;
  soul?: string;
  section?: string;
}

export const STUDIO_INDUSTRY_LABEL: Record<StudioIndustry, string> = {
  agriculture: "Vật tư nông nghiệp",
  fashion: "Thời trang",
  cosmetics: "Mỹ phẩm",
  tpbvsk: "TPBVSK",
  general: "Đa ngành",
};

function metaBlob(meta: StudioBotMeta): string {
  return [meta.name, meta.title, meta.section, meta.soul]
    .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
    .join(" ")
    .toLowerCase();
}

export function detectStudioIndustry(meta: StudioBotMeta): StudioIndustry {
  const text = metaBlob(meta);
  if (
    /vật tư nông nghiệp|vtnn|nông nghiệp|sen việt|phú điền|phân bón|đạm cá|humic|magie siêu xanh|thuốc bvtv|cây giống|nhà vườn|tưới gốc|phục hồi cây|nông dược/i.test(
      text,
    )
  ) {
    return "agriculture";
  }
  if (
    /thời trang|fashion|hpfashion|quần áo|váy đầm|chân váy|áo khoác|giày dép|bảng size|chọn size|phối đồ/i.test(
      text,
    )
  ) {
    return "fashion";
  }
  if (
    /tpbvsk|thực phẩm bảo vệ sức khỏe|vitamin|eundan|sữa công thức|sữa pha sẵn|colosbaby|nutricare|thực phẩm chức năng/i.test(
      text,
    )
  ) {
    return "tpbvsk";
  }
  if (
    /mỹ phẩm|skincare|da liễu|kangnam|ronas|serum|kem chống nắng|dưỡng da|routine da|chăm sóc da|cosmetic/i.test(
      text,
    )
  ) {
    return "cosmetics";
  }
  return "general";
}

export function detectStudioPlatform(meta: StudioBotMeta): StudioPlatform {
  const identity = [meta.name, meta.title, meta.section].filter(Boolean).join(" ").toLowerCase();
  const full = metaBlob(meta);
  if (/shopee|banhang\.shopee\.vn/i.test(identity)) return "shopee";
  if (/facebook|fanpage|page chính|page phụ|phú điền|pancake|meta ads|meta business/i.test(identity)) {
    return "facebook";
  }
  if (/zalo\s*oa|zalo/i.test(identity)) return "zalo";
  if (/tiktok|seller-vn\.tiktok\.com/i.test(identity)) return "tiktok";
  if (/shopee|banhang\.shopee\.vn/i.test(full) && !/tiktok/i.test(full)) return "shopee";
  if (/meta business|pancake|facebook/i.test(full) && !/tiktok/i.test(full)) return "facebook";
  return "tiktok";
}

export function getCskhBoardLabels(industry: StudioIndustry, platform: StudioPlatform) {
  const portal =
    platform === "shopee"
      ? {
          portalName: "Shopee Seller Center (Shopee Webchat & Đánh giá Shop)",
          portalUrl: "https://banhang.shopee.vn/webchat/conversations",
          openPortalLabel: "Mở Shopee Chat",
        }
      : platform === "facebook"
        ? {
            portalName: "Meta Business Suite / Pancake (Inbox & Bình luận Fanpage)",
            portalUrl: "https://business.facebook.com/latest/inbox",
            openPortalLabel: "Mở Inbox Page",
          }
        : platform === "zalo"
          ? {
              portalName: "Zalo OA Manager",
              portalUrl: "https://oa.zalo.me/manage/chat",
              openPortalLabel: "Mở Zalo OA",
            }
          : {
              portalName: "TikTok Shop Seller Center (Hộp thư Chat & Đánh giá)",
              portalUrl: "https://seller-vn.tiktok.com/chat",
              openPortalLabel: "Mở Seller",
            };

  const searchPlaceholder =
    industry === "agriculture"
      ? "Tìm tên khách, sản phẩm (Đạm Cá, Humic...), nội dung..."
      : industry === "fashion"
        ? "Tìm tên khách, mã mẫu, size, nội dung..."
        : "Tìm tên khách, mã đơn, sản phẩm, nội dung...";

  return {
    ...portal,
    industryBadge: STUDIO_INDUSTRY_LABEL[industry],
    searchPlaceholder,
  };
}

export function getWarehouseBoardLabels(industry: StudioIndustry, platform: StudioPlatform) {
  const portalName =
    platform === "shopee"
      ? "Shopee Seller Center"
      : platform === "facebook"
        ? "Meta Business Suite / Pancake"
        : "TikTok Shop Seller Center";

  if (industry === "agriculture") {
    return {
      portalName,
      industryBadge: STUDIO_INDUSTRY_LABEL[industry],
      skuColLabel: "Sản phẩm & mã SKU",
      specColLabel: "Quy cách (Xô / Bao)",
      lowStockSummaryLabel: "Sắp hết tồn",
      searchPlaceholder: "Tìm sản phẩm (Đạm Cá, Humic, Magie...), quy cách...",
      returnSkuColLabel: "Sản phẩm & quy cách",
      returnSealColLabel: "Video khui hàng",
      returnSealYes: "Đủ video / Nguyên bao",
      returnSealNo: "Thiếu video / Đã khui",
      returnReasonLabels: {
        bom_nguyen_seal: "Đổi ý / Nguyên bao-xô",
        damaged_leak: "Rò rỉ / Bể vỡ / Hao hụt",
        broken_seal: "Đã khui / Mất niêm phong",
        wrong_or_swap: "Giao sai loại / Thiếu kiện",
        allergy_p0: "Sự cố cháy lá / Khiếu nại P0",
      } satisfies Record<WarehouseReturnReason, string>,
    };
  }

  if (industry === "fashion") {
    return {
      portalName,
      industryBadge: STUDIO_INDUSTRY_LABEL[industry],
      skuColLabel: "Mẫu & mã SKU",
      specColLabel: "Màu / Size",
      lowStockSummaryLabel: "Sắp hết size",
      searchPlaceholder: "Tìm mã mẫu, màu sắc, size...",
      returnSkuColLabel: "Mẫu & size",
      returnSealColLabel: "Tem mác",
      returnSealYes: "Nguyên tem",
      returnSealNo: "Mất tag",
      returnReasonLabels: {
        bom_nguyen_seal: "Đổi size / Nguyên tem",
        damaged_leak: "Lỗi vải / Hư hỏng",
        broken_seal: "Mất tag / Đã thử",
        wrong_or_swap: "Sai mẫu / Nghi tráo",
        allergy_p0: "Tranh chấp P0",
      } satisfies Record<WarehouseReturnReason, string>,
    };
  }

  if (industry === "cosmetics" || industry === "tpbvsk") {
    return {
      portalName,
      industryBadge: STUDIO_INDUSTRY_LABEL[industry],
      skuColLabel: "Sản phẩm & mã SKU",
      specColLabel: "Quy cách / Lô FEFO",
      lowStockSummaryLabel: "Sắp hết tồn",
      searchPlaceholder: "Tìm tên sản phẩm, mã SKU, số lô...",
      returnSkuColLabel: "Sản phẩm & số lô",
      returnSealColLabel: "Seal niêm phong",
      returnSealYes: "Nguyên seal",
      returnSealNo: "Rách seal",
      returnReasonLabels: {
        bom_nguyen_seal: "Hoàn nguyên seal",
        damaged_leak: "Bể vỡ / Rò rỉ",
        broken_seal: "Rách seal / Đã mở",
        wrong_or_swap: "Sai hàng / Nghi tráo",
        allergy_p0: "Kích ứng / Phản ứng P0",
      } satisfies Record<WarehouseReturnReason, string>,
    };
  }

  return {
    portalName,
    industryBadge: STUDIO_INDUSTRY_LABEL[industry],
    skuColLabel: "Sản phẩm & mã SKU",
    specColLabel: "Phân loại / Quy cách",
    lowStockSummaryLabel: "Sắp hết hàng",
    searchPlaceholder: "Tìm tên sản phẩm, mã SKU, phân loại...",
    returnSkuColLabel: "Sản phẩm & phân loại",
    returnSealColLabel: "Tình trạng hàng",
    returnSealYes: "Nguyên vẹn",
    returnSealNo: "Đã mở / Hư hỏng",
    returnReasonLabels: {
      bom_nguyen_seal: "Hoàn nguyên vẹn",
      damaged_leak: "Hư hỏng / Rò rỉ",
      broken_seal: "Đã mở / Thiếu phụ kiện",
      wrong_or_swap: "Giao sai / Nghi tráo",
      allergy_p0: "Khiếu nại P0",
    } satisfies Record<WarehouseReturnReason, string>,
  };
}

export function getAdsBoardLabels(industry: StudioIndustry, platform: StudioPlatform) {
  const portalName =
    platform === "shopee"
      ? "Shopee Ads (Kênh Người Bán)"
      : platform === "facebook"
        ? "Meta Ads Manager"
        : "TikTok Shop Ads / GMV Max";

  return {
    portalName,
    industryBadge: STUDIO_INDUSTRY_LABEL[industry],
    skuColLabel: industry === "fashion" ? "Mẫu sản phẩm" : "Sản phẩm",
    searchPlaceholder:
      industry === "agriculture"
        ? "Tìm chiến dịch, sản phẩm (Đạm Cá, Humic...)..."
        : "Tìm chiến dịch, mã sản phẩm...",
  };
}

export function getKocBoardLabels(industry: StudioIndustry, platform: StudioPlatform) {
  const portalName =
    platform === "shopee"
      ? "Shopee Affiliate (AMS)"
      : "TikTok Shop Affiliate Center";

  return {
    portalName,
    industryBadge: STUDIO_INDUSTRY_LABEL[industry],
    skuColLabel: industry === "fashion" ? "Mẫu hợp tác" : "Sản phẩm hợp tác",
    searchPlaceholder:
      industry === "agriculture"
        ? "Tìm KOC nhà vườn, sản phẩm..."
        : "Tìm kênh KOC, sản phẩm...",
  };
}

export function getReportBoardLabels(industry: StudioIndustry, platform: StudioPlatform) {
  const portalName =
    platform === "shopee"
      ? "Shopee Phân Tích Bán Hàng"
      : platform === "facebook"
        ? "Meta Business Suite / Pancake"
        : "TikTok Shop Data Compass";

  const cirLabel = platform === "shopee" ? "TACOS" : "CIR";

  return {
    portalName,
    cirLabel,
    industryBadge: STUDIO_INDUSTRY_LABEL[industry],
  };
}
