import type { BotSkillTemplate } from "../../shared/new-bot-defaults";

function buildGenericJsonStudioCli(memoryFileName: string, titlePrefix: string): string {
  return `#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WORKSPACE_ROOT = path.resolve(__dirname, "../../..");
const MEMORY_FILE = path.join(WORKSPACE_ROOT, "memory", ${JSON.stringify(memoryFileName)});

function readDoc() {
  if (!fs.existsSync(MEMORY_FILE)) return null;
  const raw = fs.readFileSync(MEMORY_FILE, "utf8");
  const match = /\`\`\`json\\s*([\\s\\S]*?)\`\`\`/.exec(raw);
  if (!match || !match[1]) return null;
  try {
    return JSON.parse(match[1]);
  } catch {
    return null;
  }
}

function writeDoc(state, summaryLines = []) {
  fs.mkdirSync(path.dirname(MEMORY_FILE), { recursive: true });
  const header = [
    "---",
    ${JSON.stringify(`title: ${titlePrefix}`)},
    "---",
    "",
    ...summaryLines,
    summaryLines.length ? "" : null,
    "\`\`\`json",
    JSON.stringify(state, null, 2),
    "\`\`\`",
    "",
  ].filter((line) => line !== null).join("\\n");
  const tmp = \`\${MEMORY_FILE}.tmp.\${process.pid}\`;
  fs.writeFileSync(tmp, header, "utf8");
  fs.renameSync(tmp, MEMORY_FILE);
}

const [cmd, ...args] = process.argv.slice(2);
if (!cmd || cmd === "summary" || cmd === "read") {
  const data = readDoc();
  console.log(JSON.stringify({ memoryFile: MEMORY_FILE, exists: Boolean(data), state: data }, null, 2));
} else if (cmd === "write-json") {
  const payload = args[0] ? fs.readFileSync(args[0], "utf8") : fs.readFileSync(0, "utf8");
  const parsed = JSON.parse(payload);
  writeDoc(parsed);
  console.log(JSON.stringify({ ok: true, memoryFile: MEMORY_FILE }));
} else {
  console.log(JSON.stringify({ memoryFile: MEMORY_FILE, hint: "Use 'read', 'summary', or 'write-json [file]'." }));
}
`;
}

export const WAREHOUSE_STUDIO_SKILL: BotSkillTemplate = {
  name: "warehouse-studio-sync",
  description:
    "Đồng bộ hai chiều dữ liệu Bảng Quản Trị Kho Vận, Tồn Kho Đa Sàn & SLA Giao Hàng qua tệp memory/warehouse-studio.md.",
  warnings: [],
  source: "builtin:warehouse-studio-sync",
  enabled: true,
  text: [
    "---",
    "name: warehouse-studio-sync",
    "description: Đồng bộ hai chiều Bảng Quản Trị Kho Vận, Tồn Kho Đa Sàn & SLA Giao Hàng qua memory/warehouse-studio.md.",
    "---",
    "",
    "# Đồng bộ Bảng Quản Trị Kho Vận (`warehouse-studio-sync`)",
    "",
    "- Giao diện 3 tab Kho Vận đọc và lưu dữ liệu trực tiếp tại `memory/warehouse-studio.md`.",
    "- Đọc trạng thái hiện tại bằng: `node skills/warehouse-studio-sync/scripts/warehouse-studio.mjs read`.",
    "- Ghi cập nhật nguyên tử bằng: `node skills/warehouse-studio-sync/scripts/warehouse-studio.mjs write-json <file.json>` (hoặc truyền JSON qua stdin).",
    "- Mặc định hỗ trợ mọi ngành hàng TMĐT (Thời trang, Gia dụng, Phụ kiện không bắt buộc Hạn sử dụng; chỉ áp dụng FEFO khi sản phẩm có nhập ngày HSD hoặc shop bật chế độ FEFO).",
  ].join("\n"),
  files: [
    {
      path: "scripts/warehouse-studio.mjs",
      content: buildGenericJsonStudioCli("warehouse-studio.md", "Dữ liệu Bảng Kho Vận & Tồn Kho Đa Sàn"),
    },
  ],
};

export const CSKH_STUDIO_SKILL: BotSkillTemplate = {
  name: "cskh-studio-sync",
  description:
    "Đồng bộ hai chiều dữ liệu Trung Tâm Trực Ca CSKH, Đánh Giá & Kiểm Duyệt Vùng B Sàn TMĐT qua tệp memory/cskh-studio.md.",
  warnings: [],
  source: "builtin:cskh-studio-sync",
  enabled: true,
  text: [
    "---",
    "name: cskh-studio-sync",
    "description: Đồng bộ hai chiều Trung Tâm Trực Ca CSKH, Xử Lý Đánh Giá & Tường Lửa Vùng B qua memory/cskh-studio.md.",
    "---",
    "",
    "# Đồng bộ Trung Tâm Trực Ca CSKH (`cskh-studio-sync`)",
    "",
    "- Giao diện 3 tab CSKH đọc và lưu dữ liệu trực tiếp tại `memory/cskh-studio.md`.",
    "- Đọc trạng thái hiện tại: `node skills/cskh-studio-sync/scripts/cskh-studio.mjs read`.",
    "- Ghi cập nhật nguyên tử: `node skills/cskh-studio-sync/scripts/cskh-studio.mjs write-json <file.json>`.",
    "- Luôn giữ tường lửa Vùng B của sàn (không gửi SĐT, Zalo, link hay mã QR giao dịch ngoài sàn trong chat khách hàng).",
  ].join("\n"),
  files: [
    {
      path: "scripts/cskh-studio.mjs",
      content: buildGenericJsonStudioCli("cskh-studio.md", "Dữ liệu Trung Tâm Trực Ca CSKH"),
    },
  ],
};

export const KOC_STUDIO_SKILL: BotSkillTemplate = {
  name: "koc-studio-sync",
  description:
    "Đồng bộ hai chiều dữ liệu Bảng Quản Trị Booking KOC & Affiliate Đa Sàn qua tệp memory/koc-studio.md.",
  warnings: [],
  source: "builtin:koc-studio-sync",
  enabled: true,
  text: [
    "---",
    "name: koc-studio-sync",
    "description: Đồng bộ hai chiều Bảng Quản Trị Booking KOC, Hoa Hồng Affiliate & Mẫu Thử qua memory/koc-studio.md.",
    "---",
    "",
    "# Đồng bộ Bảng Quản Trị KOC & Affiliate (`koc-studio-sync`)",
    "",
    "- Giao diện 3 tab Book KOC đọc và lưu dữ liệu trực tiếp tại `memory/koc-studio.md`.",
    "- Đọc trạng thái hiện tại: `node skills/koc-studio-sync/scripts/koc-studio.mjs read`.",
    "- Ghi cập nhật nguyên tử: `node skills/koc-studio-sync/scripts/koc-studio.mjs write-json <file.json>`.",
  ].join("\n"),
  files: [
    {
      path: "scripts/koc-studio.mjs",
      content: buildGenericJsonStudioCli("koc-studio.md", "Dữ liệu Bảng Quản Trị KOC & Affiliate"),
    },
  ],
};

export const ADS_STUDIO_SKILL: BotSkillTemplate = {
  name: "ads-studio-sync",
  description:
    "Đồng bộ hai chiều dữ liệu Bảng Quản Lý Quảng Cáo Sàn TMĐT, Điểm Hòa Vốn ROAS & Kiểm Toán Chiến Dịch qua tệp memory/ads-studio.md.",
  warnings: [],
  source: "builtin:ads-studio-sync",
  enabled: true,
  text: [
    "---",
    "name: ads-studio-sync",
    "description: Đồng bộ hai chiều Bảng Quản Lý Quảng Cáo Sàn TMĐT, ROAS Hòa Vốn & Khuyến Mãi qua memory/ads-studio.md.",
    "---",
    "",
    "# Đồng bộ Bảng Quản Lý Quảng Cáo (`ads-studio-sync`)",
    "",
    "- Giao diện Quản Lý Quảng Cáo đọc và lưu dữ liệu trực tiếp tại `memory/ads-studio.md`.",
    "- Đọc trạng thái hiện tại: `node skills/ads-studio-sync/scripts/ads-studio.mjs read`.",
    "- Ghi cập nhật nguyên tử: `node skills/ads-studio-sync/scripts/ads-studio.mjs write-json <file.json>`.",
  ].join("\n"),
  files: [
    {
      path: "scripts/ads-studio.mjs",
      content: buildGenericJsonStudioCli("ads-studio.md", "Dữ liệu Bảng Quản Lý Quảng Cáo"),
    },
  ],
};

export const REPORT_STUDIO_SKILL: BotSkillTemplate = {
  name: "report-studio-sync",
  description:
    "Đồng bộ hai chiều dữ liệu Bảng Báo Cáo Điều Hành 60 Giây (Net GMV, CIR/TACOS, Lãi Ròng & Sức Khỏe Shop) qua tệp memory/report-studio.md.",
  warnings: [],
  source: "builtin:report-studio-sync",
  enabled: true,
  text: [
    "---",
    "name: report-studio-sync",
    "description: Đồng bộ hai chiều Bảng Báo Cáo Điều Hành 60 Giây qua memory/report-studio.md.",
    "---",
    "",
    "# Đồng bộ Bảng Báo Cáo Điều Hành (`report-studio-sync`)",
    "",
    "- Giao diện 3 tab Báo Cáo đọc và lưu dữ liệu trực tiếp tại `memory/report-studio.md`.",
    "- Đọc trạng thái hiện tại: `node skills/report-studio-sync/scripts/report-studio.mjs read`.",
    "- Ghi cập nhật nguyên tử: `node skills/report-studio-sync/scripts/report-studio.mjs write-json <file.json>`.",
  ].join("\n"),
  files: [
    {
      path: "scripts/report-studio.mjs",
      content: buildGenericJsonStudioCli("report-studio.md", "Dữ liệu Bảng Báo Cáo Điều Hành"),
    },
  ],
};

export const PRICE_MONITOR_STUDIO_SKILL: BotSkillTemplate = {
  name: "price-monitor-studio-sync",
  description:
    "Đồng bộ hai chiều dữ liệu Trung Tâm Giám Sát Phá Giá Sàn TMĐT (Bảng giá sàn MAP, Whitelist shop & Bằng chứng vi phạm) qua tệp memory/price-monitor-studio.md.",
  warnings: [],
  source: "builtin:price-monitor-studio-sync",
  enabled: true,
  text: [
    "---",
    "name: price-monitor-studio-sync",
    "description: Đồng bộ hai chiều Trung Tâm Giám Sát Phá Giá Sàn TMĐT qua memory/price-monitor-studio.md.",
    "---",
    "",
    "# Đồng bộ Trung Tâm Giám Sát Phá Giá (`price-monitor-studio-sync`)",
    "",
    "- Giao diện 3 tab Giám Sát Phá Giá đọc và lưu dữ liệu trực tiếp tại `memory/price-monitor-studio.md`.",
    "- Đọc trạng thái hiện tại: `node skills/price-monitor-studio-sync/scripts/price-monitor-studio.mjs read`.",
    "- Ghi cập nhật nguyên tử: `node skills/price-monitor-studio-sync/scripts/price-monitor-studio.mjs write-json <file.json>`.",
  ].join("\n"),
  files: [
    {
      path: "scripts/price-monitor-studio.mjs",
      content: buildGenericJsonStudioCli("price-monitor-studio.md", "Dữ liệu Trung Tâm Giám Sát Phá Giá Sàn TMĐT"),
    },
  ],
};
