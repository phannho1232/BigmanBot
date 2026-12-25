import type { BotSkillTemplate } from "../../shared/new-bot-defaults";
import browserJsonHookJs from "../../skills/warehouse-studio-sync/scripts/browser-json-hook.js?raw";

import warehouseSkillMd from "../../skills/warehouse-studio-sync/SKILL.md?raw";
import warehouseStudioMjs from "../../skills/warehouse-studio-sync/scripts/warehouse-studio.mjs?raw";

import cskhSkillMd from "../../skills/cskh-studio-sync/SKILL.md?raw";
import cskhStudioMjs from "../../skills/cskh-studio-sync/scripts/cskh-studio.mjs?raw";

import kocSkillMd from "../../skills/koc-studio-sync/SKILL.md?raw";
import kocStudioMjs from "../../skills/koc-studio-sync/scripts/koc-studio.mjs?raw";

import adsSkillMd from "../../skills/ads-studio-sync/SKILL.md?raw";
import adsStudioMjs from "../../skills/ads-studio-sync/scripts/ads-studio.mjs?raw";

import reportSkillMd from "../../skills/report-studio-sync/SKILL.md?raw";
import reportStudioMjs from "../../skills/report-studio-sync/scripts/report-studio.mjs?raw";

import priceMonitorSkillMd from "../../skills/price-monitor-studio-sync/SKILL.md?raw";
import priceMonitorStudioMjs from "../../skills/price-monitor-studio-sync/scripts/price-monitor-studio.mjs?raw";

export const WAREHOUSE_STUDIO_SKILL: BotSkillTemplate = {
  name: "warehouse-studio-sync",
  description:
    "Đồng bộ hai chiều Bảng Quản Trị Kho Vận, Tồn Kho Đa Sàn & SLA Giao Hàng qua memory/warehouse-studio.md với cơ chế đọc JSON & nhập Batch siêu tiết kiệm token.",
  warnings: [],
  source: "builtin:warehouse-studio-sync",
  enabled: true,
  text: warehouseSkillMd,
  files: [
    { path: "scripts/warehouse-studio.mjs", content: warehouseStudioMjs },
    { path: "scripts/browser-json-hook.js", content: browserJsonHookJs },
  ],
};

export const CSKH_STUDIO_SKILL: BotSkillTemplate = {
  name: "cskh-studio-sync",
  description:
    "Đồng bộ hai chiều Trung Tâm Trực Ca CSKH, Xử Lý Đánh Giá & Kiểm Duyệt Vùng B qua memory/cskh-studio.md với cơ chế đọc JSON siêu tiết kiệm token.",
  warnings: [],
  source: "builtin:cskh-studio-sync",
  enabled: true,
  text: cskhSkillMd,
  files: [
    { path: "scripts/cskh-studio.mjs", content: cskhStudioMjs },
    { path: "scripts/browser-json-hook.js", content: browserJsonHookJs },
  ],
};

export const KOC_STUDIO_SKILL: BotSkillTemplate = {
  name: "koc-studio-sync",
  description:
    "Đồng bộ hai chiều Bảng Quản Trị Booking KOC, Hoa Hồng Affiliate & Mẫu Thử qua memory/koc-studio.md với cơ chế đọc JSON & nhập Batch siêu tiết kiệm token.",
  warnings: [],
  source: "builtin:koc-studio-sync",
  enabled: true,
  text: kocSkillMd,
  files: [
    { path: "scripts/koc-studio.mjs", content: kocStudioMjs },
    { path: "scripts/browser-json-hook.js", content: browserJsonHookJs },
  ],
};

export const ADS_STUDIO_SKILL: BotSkillTemplate = {
  name: "ads-studio-sync",
  description:
    "Đồng bộ hai chiều Bảng Quản Lý Quảng Cáo Sàn TMĐT, Điểm Hòa Vốn ROAS & Kiểm Toán Chiến Dịch qua memory/ads-studio.md với cơ chế đọc JSON & nhập Batch siêu tiết kiệm token.",
  warnings: [],
  source: "builtin:ads-studio-sync",
  enabled: true,
  text: adsSkillMd,
  files: [
    { path: "scripts/ads-studio.mjs", content: adsStudioMjs },
    { path: "scripts/browser-json-hook.js", content: browserJsonHookJs },
  ],
};

export const REPORT_STUDIO_SKILL: BotSkillTemplate = {
  name: "report-studio-sync",
  description:
    "Đồng bộ hai chiều Bảng Báo Cáo Điều Hành 60 Giây (Net GMV, CIR/TACOS, Lãi Ròng & Sức Khỏe Shop) qua memory/report-studio.md với cơ chế đọc JSON siêu tiết kiệm token.",
  warnings: [],
  source: "builtin:report-studio-sync",
  enabled: true,
  text: reportSkillMd,
  files: [
    { path: "scripts/report-studio.mjs", content: reportStudioMjs },
    { path: "scripts/browser-json-hook.js", content: browserJsonHookJs },
  ],
};

export const PRICE_MONITOR_STUDIO_SKILL: BotSkillTemplate = {
  name: "price-monitor-studio-sync",
  description:
    "Đồng bộ hai chiều Trung Tâm Giám Sát Phá Giá Sàn TMĐT (Bảng giá sàn MAP, Whitelist shop & Bằng chứng vi phạm) qua memory/price-monitor-studio.md với cơ chế đọc JSON siêu tiết kiệm token.",
  warnings: [],
  source: "builtin:price-monitor-studio-sync",
  enabled: true,
  text: priceMonitorSkillMd,
  files: [
    { path: "scripts/price-monitor-studio.mjs", content: priceMonitorStudioMjs },
    { path: "scripts/browser-json-hook.js", content: browserJsonHookJs },
  ],
};
