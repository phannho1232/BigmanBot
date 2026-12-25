#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const MEMORY_REL = "memory/cskh-studio.md";

function resolveWorkspaceRoot() {
  try {
    const realScript = fs.realpathSync(__filename);
    const scriptDir = path.dirname(realScript);
    for (const rel of ["../../..", "../../../.."]) {
      const cand = path.resolve(scriptDir, rel);
      const base = path.basename(cand);
      if (base === ".agents" || base === ".claude" || base === ".grok") continue;
      if (fs.existsSync(path.join(cand, "MEMORY.md")) || fs.existsSync(path.join(cand, "memory"))) {
        return cand;
      }
    }
  } catch {}
  const cwd = process.cwd();
  const taskMatch = /^(.*)[/\\]task-workspaces[/\\]([\w-]+)(?:[/\\]|$)/.exec(cwd);
  if (taskMatch) {
    const mapped = path.join(taskMatch[1], "workspaces", taskMatch[2]);
    if (fs.existsSync(mapped)) return mapped;
  }
  return cwd;
}

const WORKSPACE_ROOT = resolveWorkspaceRoot();
const filePath = process.env.CSKH_MEMORY_FILE?.trim()
  ? path.resolve(process.env.CSKH_MEMORY_FILE.trim())
  : path.join(WORKSPACE_ROOT, MEMORY_REL);

const DEFAULT_FIREWALL =
  "TƯỜNG LỬA CSKH SÀN & VÙNG B (KHÓA CỨNG): (1) Cấm 100% gửi SĐT, Hotline, Zalo, Facebook, link ngoài, STK/mã QR chuyển khoản riêng, nhắc tên sàn đối thủ hoặc hứa tặng tiền/quà để đổi đánh giá 5 sao. (2) Giữ thái độ lịch sự, phản hồi đúng trọng tâm 2–3 ý ngắn gọn, xin mã đơn & video mở gói ngay trên khung chat sàn khi xử lý khiếu nại.";

const MANDATORY_TPBVSK_DISCLAIMER =
  "Thực phẩm này không phải là thuốc và không có tác dụng thay thế thuốc chữa bệnh.";

function defaultState(platform = "shopee") {
  return {
    version: 1,
    sla: {
      currentChatResponsePct: null,
      slaTargetPct: platform === "shopee" ? 90 : 95,
      shopRating: null,
      workingHours: "08:00 – 22:00 hàng ngày",
      handoverNote: "",
    },
    tickets: [],
    reviews: [],
    quickReplies: [],
  };
}

function vnWordsRe(pattern) {
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:${pattern})(?![\\p{L}\\p{N}])`, "iu");
}

const PHONE_RE = /(?:(?:\+?84|0)\s*(?:3|5|7|8|9)(?:[\s.-]*\d){8})(?!\d)/;
const EXTERNAL_CHAT_RE = vnWordsRe("zalo|facebook|fanpage|messenger|telegram|viber|instagram|(?:nhắn|kết\\s*bạn|add|liên\\s*hệ|qua)\\s+(?:zl|fb|ig)");
const HOTLINE_WORD_RE = vnWordsRe("hotline|số\\s*điện\\s*thoại\\s*(?:shop|riêng|cá\\s*nhân)|gọi\\s*trực\\s*tiếp\\s*số");
const OFF_PLATFORM_PAYMENT_RE = vnWordsRe("chuyển\\s*khoản\\s*(?:riêng|ngoài)|số\\s*tài\\s*khoản|stk|quét\\s*(?:mã\\s*)?qr|mã\\s*qr\\s*ngân\\s*hàng|đặt\\s*cọc\\s*trước|mua\\s*ngoài\\s*(?:sàn|rẻ\\s*hơn)");
const EXTERNAL_LINK_RE = /https?:\/\/(?![^\s/]*(?:tiktok\.com|shopee\.vn)\b)\S+/i;
const REVIEW_BRIBE_RE = vnWordsRe("tặng\\s*(?:tiền|thẻ|quà|voucher)\\s*(?:để\\s*)?(?:đổi|lấy|xin)\\s*5\\s*sao|(?:xóa|sửa)\\s*đánh\\s*giá\\s*(?:để\\s*)?(?:shop\\s*)?(?:hoàn|chuyển|tặng)");
const TIKTOK_RIVAL_RE = vnWordsRe("shopee|lazada|tiki|sendo");
const SHOPEE_RIVAL_RE = vnWordsRe("tiktok(?:\\s*shop)?|lazada|tiki|sendo");

const COSMETICS_RULES = [
  { id: "cos_medical_claim", re: vnWordsRe("đặc\\s*trị|chữa\\s*khỏi|điều\\s*trị\\s*(?:dứt\\s*điểm|khỏi|mụn|nám|viêm\\s*da)|trị\\s*dứt\\s*điểm") },
  { id: "cos_absolute_100", re: vnWordsRe("hết\\s*(?:sạch|mụn|nám)\\s*100%|khỏi\\s*vĩnh\\s*viễn|vĩnh\\s*viễn|cam\\s*kết\\s*khỏi\\s*100%") },
  { id: "cos_instant_bleach", re: vnWordsRe("trắng\\s*cấp\\s*tốc|bật\\s*tông\\s*sau\\s*\\d+|lột\\s*tẩy") },
];

const TPBVSK_RULES = [
  { id: "tpbvsk_cure_claim", re: vnWordsRe("thuốc\\s*chữa|đặc\\s*trị|chữa\\s*khỏi|điều\\s*trị\\s*khỏi|khỏi\\s*hẳn\\s*100%") },
  { id: "tpbvsk_replace_drug", re: vnWordsRe("bỏ\\s*thuốc\\s*(?:tây|bác\\s*sĩ)|uống\\s*thay\\s*thuốc|thay\\s*thế\\s*thuốc\\s*(?:bác\\s*sĩ|điều\\s*trị|kê\\s*đơn)") },
  { id: "tpbvsk_double_dose", re: vnWordsRe("uống\\s*gấp\\s*đôi|gấp\\s*đôi\\s*liều|uống\\s*bù\\s*gấp\\s*đôi") },
];

const TPBVSK_BENEFIT_RE = vnWordsRe("công\\s*dụng|tác\\s*dụng|hỗ\\s*trợ\\s*(?:tăng|bổ\\s*sung|đề\\s*kháng|miễn\\s*dịch|sức\\s*khỏe)|tăng\\s*(?:cường\\s*)?đề\\s*kháng|chống\\s*oxy\\s*hóa");

function detectContext(rawDoc, flagPlatform, flagIndustry) {
  const low = String(rawDoc || "").toLowerCase();
  const platform = flagPlatform === "shopee" || flagPlatform === "tiktok"
    ? flagPlatform
    : low.includes("shopee") ? "shopee" : "tiktok";
  const industry = ["general", "cosmetics", "tpbvsk"].includes(flagIndustry)
    ? flagIndustry
    : low.includes("tpbvsk") ? "tpbvsk" : low.includes("mỹ phẩm") ? "cosmetics" : "general";
  return { platform, industry };
}

function checkMessageGuardrails(text, platform = "tiktok", industry = "general") {
  const raw = String(text || "").trim();
  if (!raw) return { clean: true, canSendSafely: true, violations: [] };
  const violations = [];
  let m;
  if ((m = PHONE_RE.exec(raw))) violations.push({ id: "zone_b_phone", matchedText: m[0] });
  if ((m = EXTERNAL_CHAT_RE.exec(raw) || HOTLINE_WORD_RE.exec(raw))) violations.push({ id: "zone_b_external_channel", matchedText: m[0] });
  if ((m = OFF_PLATFORM_PAYMENT_RE.exec(raw))) violations.push({ id: "zone_b_off_payment", matchedText: m[0] });
  if ((m = EXTERNAL_LINK_RE.exec(raw))) violations.push({ id: "zone_b_external_link", matchedText: m[0] });
  if ((m = REVIEW_BRIBE_RE.exec(raw))) violations.push({ id: "zone_b_review_bribe", matchedText: m[0] });
  const rivalRe = platform === "shopee" ? SHOPEE_RIVAL_RE : TIKTOK_RIVAL_RE;
  if ((m = rivalRe.exec(raw))) violations.push({ id: "zone_b_rival_platform", matchedText: m[0] });

  if (industry === "cosmetics") {
    for (const r of COSMETICS_RULES) {
      if ((m = r.re.exec(raw))) violations.push({ id: r.id, matchedText: m[0] });
    }
  } else if (industry === "tpbvsk") {
    const stripped = raw
      .replace(/thực\s+phẩm\s+này\s+không\s+phải\s+là\s+thuốc\s+và\s+không\s+có\s+tác\s+dụng\s+thay\s+thế\s+thuốc\s+chữa\s+bệnh\.?/giu, " ")
      .replace(/(?:không|đừng|chớ|tránh)(?:\s+(?:tự\s+ý|bao\s+giờ|được|nên))?\s+(?:uống\s+gấp\s+đôi|gấp\s+đôi\s+liều|bỏ\s+thuốc\s+(?:tây|bác\s+sĩ)|thay\s+thế\s+thuốc\s+(?:bác\s+sĩ|điều\s+trị|kê\s+đơn))/giu, " ");
    for (const r of TPBVSK_RULES) {
      if ((m = r.re.exec(stripped))) violations.push({ id: r.id, matchedText: m[0] });
    }
    if (TPBVSK_BENEFIT_RE.test(raw)) {
      const low = raw.toLowerCase();
      if (!low.includes("không phải là thuốc") || !low.includes("không có tác dụng thay thế thuốc chữa bệnh")) {
        violations.push({ id: "tpbvsk_missing_disclaimer", matchedText: MANDATORY_TPBVSK_DISCLAIMER });
      }
    }
  }
  return { clean: violations.length === 0, canSendSafely: violations.length === 0, violations };
}

function readDoc() {
  if (!fs.existsSync(filePath)) return { raw: "", state: defaultState(), exists: false };
  const raw = fs.readFileSync(filePath, "utf8");
  const match = /```json\s*([\s\S]*?)```/.exec(raw);
  if (!match?.[1]) return { raw, state: defaultState(), exists: false };
  try {
    return { raw, state: { ...defaultState(), ...JSON.parse(match[1]) }, exists: true };
  } catch {
    return { raw, state: defaultState(), exists: false };
  }
}

function parseTitle(raw) {
  const m = /^title:\s*(.+)$/m.exec(raw);
  return m?.[1]?.trim() || "Dữ liệu Trung Tâm Trực Ca CSKH";
}

function writeDoc(docTitle, state) {
  state.version = 1;
  state.tickets = state.tickets || [];
  state.reviews = state.reviews || [];
  state.quickReplies = state.quickReplies || [];
  state.sla = { ...defaultState().sla, ...(state.sla || {}) };
  const openP0 = state.tickets.filter((t) => t.priority === "P0" && t.status !== "resolved").length;
  const openP1 = state.tickets.filter((t) => t.priority === "P1" && t.status !== "resolved").length;
  const pendingRev = state.reviews.filter((r) => r.status === "pending_3b").length;
  const ratingStr = state.sla.shopRating != null ? `${state.sla.shopRating}⭐` : "CHƯA CÓ DỮ LIỆU";
  const pctStr = state.sla.currentChatResponsePct != null ? `Hiện đạt ${state.sla.currentChatResponsePct}%` : "Chưa quét SLA";

  const md = [
    "---",
    `title: ${docTitle}`,
    "aliases: [cskh, trực chat, đánh giá 1 sao, quy trình 3b, tường lửa vùng b, tỷ lệ phản hồi chat]",
    "---",
    "",
    `- Chỉ số SLA: ${pctStr} (Mục tiêu >= ${state.sla.slaTargetPct ?? 90}%) · Đánh giá Shop: ${ratingStr}`,
    `- Hàng đợi ca trực (${state.tickets.length} ca): Đang mở ${openP0} ca KHẨN P0 · ${openP1} ca ưu tiên P1`,
    `- Đánh giá 1–3 sao cần xử lý 3B: ${pendingRev}/${state.reviews.length} đánh giá chờ hoàn tất`,
    `- Rào chắn Vùng B khóa cứng: ${DEFAULT_FIREWALL}`,
    "",
    "```json",
    JSON.stringify(state, null, 2),
    "```",
    "",
  ].join("\n");

  fs.mkdirSync(path.dirname(filePath), { recursive: true, mode: 0o700 });
  const tmpPath = `${filePath}.tmp.${process.pid}`;
  fs.writeFileSync(tmpPath, md, { encoding: "utf8", mode: 0o600 });
  fs.renameSync(tmpPath, filePath);
}

const [, , cmd, ...args] = process.argv;
const hasFlag = (name) => args.includes(`--${name}`);
function getFlag(name, fallback = "") {
  const idx = args.indexOf(`--${name}`);
  if (idx === -1 || idx + 1 >= args.length) return fallback;
  return args[idx + 1];
}

if (cmd === "browser-hook") {
  process.stdout.write(fs.readFileSync(path.join(__dirname, "browser-json-hook.js"), "utf8"));
  process.exit(0);
}

const { raw, state, exists } = readDoc();
const docTitle = parseTitle(raw);
const { platform, industry } = detectContext(raw, getFlag("platform", ""), getFlag("industry", ""));

if (!cmd || cmd === "summary" || cmd === "read") {
  const openP0 = (state.tickets || []).filter((t) => t.priority === "P0" && t.status !== "resolved").length;
  const openP1 = (state.tickets || []).filter((t) => t.priority === "P1" && t.status !== "resolved").length;
  const pendingReviews = (state.reviews || []).filter((r) => r.status === "pending_3b").length;
  console.log(JSON.stringify({
    memoryFile: filePath,
    exists,
    platform,
    industry,
    sla: state.sla,
    counts: {
      totalTickets: (state.tickets || []).length,
      openP0,
      openP1,
      totalReviews: (state.reviews || []).length,
      pendingReviews,
      quickReplies: (state.quickReplies || []).length,
    },
    oneLineForReport: `Phản hồi Chat ${state.sla?.currentChatResponsePct ?? "chưa quét"}%, ${openP0} ca P0 mở, ${pendingReviews} đánh giá 1-3⭐ chờ 3B`,
    ...(cmd === "read" ? { state } : {}),
  }, null, 2));
} else if (cmd === "batch-json" || cmd === "write-json" || cmd === "merge-json") {
  const fileArg = args.find((a) => !a.startsWith("--"));
  const payload = JSON.parse(fileArg ? fs.readFileSync(fileArg, "utf8") : fs.readFileSync(0, "utf8"));
  if (payload.version === 1 && Array.isArray(payload.tickets) && cmd === "write-json") {
    writeDoc(docTitle, payload);
    console.log(JSON.stringify({ ok: true, memoryFile: filePath, mode: "overwrite" }, null, 2));
    process.exit(0);
  }
  if (payload.sla && typeof payload.sla === "object") {
    state.sla = { ...state.sla, ...payload.sla };
  }
  if (Array.isArray(payload.tickets)) {
    const list = payload.replaceTickets === true ? [] : (state.tickets || []).filter((t) => !t.demo);
    const byKey = new Map(list.map((t, i) => [`${(t.orderCode || "").toUpperCase()}::${(t.customerName || "").toLowerCase()}`, i]));
    payload.tickets.forEach((t, idx) => {
      const orderCode = String(t.orderCode || t.order_sn || "CHƯA CÓ MÃ ĐƠN").trim().toUpperCase();
      const customerName = String(t.customerName || t.buyer_name || "Khách hàng").trim();
      const entry = {
        id: String(t.id || `tkt-${Date.now().toString(36)}-${idx}`),
        priority: ["P0", "P1", "P2"].includes(t.priority) ? t.priority : "P1",
        orderCode,
        customerName,
        category: String(t.category || "consult_p2"),
        customerMessage: String(t.customerMessage || t.msg || ""),
        safeDraftReply: String(t.safeDraftReply || t.reply || ""),
        status: ["open", "waiting_customer", "resolved"].includes(t.status) ? t.status : "open",
        zaloAlerted: Boolean(t.zaloAlerted),
      };
      const k = `${orderCode}::${customerName.toLowerCase()}`;
      if (byKey.has(k)) list[byKey.get(k)] = { ...list[byKey.get(k)], ...entry, id: list[byKey.get(k)].id };
      else {
        byKey.set(k, list.length);
        list.push(entry);
      }
    });
    state.tickets = list;
  }
  if (Array.isArray(payload.reviews)) {
    const list = payload.replaceReviews === true ? [] : (state.reviews || []).filter((r) => !r.demo);
    const byOrd = new Map(list.map((r, i) => [(r.orderCode || "").toUpperCase(), i]));
    payload.reviews.forEach((r, idx) => {
      const orderCode = String(r.orderCode || r.order_sn || `REV-${idx + 1}`).trim().toUpperCase();
      const starsNum = Number(r.stars ?? r.rating_star ?? 2);
      const entry = {
        id: String(r.id || `rev-${Date.now().toString(36)}-${idx}`),
        orderCode,
        skuName: String(r.skuName || r.product_name || "Sản phẩm gian hàng"),
        stars: [1, 2, 3].includes(starsNum) ? starsNum : 2,
        customerComment: String(r.customerComment || r.comment || ""),
        publicReplyDraft: String(r.publicReplyDraft || r.reply || ""),
        privateActionNote: String(r.privateActionNote || "Nhắn riêng trong Chat sàn + phối hợp Kho Vận"),
        status: r.status === "replied_3b" ? "replied_3b" : "pending_3b",
      };
      if (byOrd.has(orderCode)) list[byOrd.get(orderCode)] = { ...list[byOrd.get(orderCode)], ...entry, id: list[byOrd.get(orderCode)].id };
      else {
        byOrd.set(orderCode, list.length);
        list.push(entry);
      }
    });
    state.reviews = list;
  }
  writeDoc(docTitle, state);
  console.log(JSON.stringify({ ok: true, memoryFile: filePath, counts: { tickets: state.tickets.length, reviews: state.reviews.length } }, null, 2));
} else if (cmd === "check-message") {
  console.log(JSON.stringify(checkMessageGuardrails(getFlag("text", ""), platform, industry), null, 2));
} else if (cmd === "clear-demo") {
  state.tickets = (state.tickets || []).filter((t) => !t.demo);
  state.reviews = (state.reviews || []).filter((r) => !r.demo);
  writeDoc(docTitle, state);
  console.log(JSON.stringify({ ok: true, memoryFile: filePath, remainingTickets: state.tickets.length, remainingReviews: state.reviews.length }, null, 2));
} else if (cmd === "set-sla") {
  state.sla = state.sla || {};
  if (hasFlag("chat-pct")) state.sla.currentChatResponsePct = Math.max(0, Math.min(100, Number(getFlag("chat-pct")) || 0));
  if (hasFlag("target-pct")) state.sla.slaTargetPct = Math.max(50, Math.min(100, Number(getFlag("target-pct")) || 90));
  if (hasFlag("rating")) {
    const r = getFlag("rating").trim().toLowerCase();
    state.sla.shopRating = (r === "null" || r === "none") ? null : (Number(r) || state.sla.shopRating);
  }
  if (hasFlag("hours")) state.sla.workingHours = getFlag("hours");
  if (hasFlag("note")) state.sla.handoverNote = getFlag("note");
  writeDoc(docTitle, state);
  console.log(JSON.stringify({ ok: true, memoryFile: filePath, sla: state.sla }, null, 2));
} else if (cmd === "upsert-ticket") {
  const orderCode = getFlag("order", "").trim().toUpperCase();
  const customerName = getFlag("customer", "").trim();
  if (!orderCode && !customerName) throw new Error("Cần truyền --order 'MA_DON' hoặc --customer 'Tên khách'");
  const list = (state.tickets || []).filter((t) => !t.demo);
  const idx = list.findIndex((t) => (orderCode && (t.orderCode || "").toUpperCase() === orderCode) || (!orderCode && (t.customerName || "").toLowerCase() === customerName.toLowerCase()));
  const prev = idx >= 0 ? list[idx] : null;
  const reply = hasFlag("reply") ? getFlag("reply") : (prev?.safeDraftReply || "");
  const entry = {
    id: prev?.id || `tkt-${Date.now().toString(36)}`,
    priority: ["P0", "P1", "P2"].includes(getFlag("priority", prev?.priority || "P1")) ? getFlag("priority", prev?.priority || "P1") : "P1",
    orderCode: orderCode || prev?.orderCode || "CHƯA CÓ MÃ ĐƠN",
    customerName: customerName || prev?.customerName || "Khách hàng trên sàn",
    category: getFlag("category", prev?.category || "consult_p2"),
    customerMessage: getFlag("msg", prev?.customerMessage || ""),
    safeDraftReply: reply,
    status: ["open", "waiting_customer", "resolved"].includes(getFlag("status", prev?.status || "open")) ? getFlag("status", prev?.status || "open") : "open",
    zaloAlerted: hasFlag("zalo-alerted") ? getFlag("zalo-alerted") === "true" : Boolean(prev?.zaloAlerted),
  };
  if (idx >= 0) list[idx] = entry;
  else list.unshift(entry);
  state.tickets = list;
  writeDoc(docTitle, state);
  console.log(JSON.stringify({ ok: true, memoryFile: filePath, ticket: entry, guardrailCheck: checkMessageGuardrails(reply, platform, industry) }, null, 2));
} else if (cmd === "resolve-ticket") {
  const orderCode = getFlag("order", "").trim().toUpperCase();
  if (!orderCode) throw new Error("Thiếu --order");
  let updated = 0;
  state.tickets = (state.tickets || []).map((t) => {
    if ((t.orderCode || "").toUpperCase() === orderCode) {
      updated += 1;
      return { ...t, status: "resolved", demo: undefined };
    }
    return t;
  });
  writeDoc(docTitle, state);
  console.log(JSON.stringify({ ok: true, memoryFile: filePath, resolvedCount: updated }, null, 2));
} else if (cmd === "remove-ticket") {
  const orderCode = getFlag("order", "").trim().toUpperCase();
  if (!orderCode) throw new Error("Thiếu --order");
  const before = (state.tickets || []).length;
  state.tickets = (state.tickets || []).filter((t) => (t.orderCode || "").toUpperCase() !== orderCode);
  writeDoc(docTitle, state);
  console.log(JSON.stringify({ ok: true, memoryFile: filePath, removed: before - state.tickets.length }, null, 2));
} else if (cmd === "upsert-review") {
  const orderCode = getFlag("order", "").trim().toUpperCase();
  if (!orderCode) throw new Error("Thiếu --order 'MA_DON'");
  const list = (state.reviews || []).filter((r) => !r.demo);
  const idx = list.findIndex((r) => (r.orderCode || "").toUpperCase() === orderCode);
  const prev = idx >= 0 ? list[idx] : null;
  const reply = hasFlag("reply") ? getFlag("reply") : (prev?.publicReplyDraft || "");
  const starsNum = Number(getFlag("stars", String(prev?.stars ?? 2)));
  const entry = {
    id: prev?.id || `rev-${Date.now().toString(36)}`,
    orderCode,
    skuName: getFlag("sku", prev?.skuName || "Sản phẩm gian hàng"),
    stars: [1, 2, 3].includes(starsNum) ? starsNum : 2,
    customerComment: getFlag("comment", prev?.customerComment || ""),
    publicReplyDraft: reply,
    privateActionNote: getFlag("note", prev?.privateActionNote || "Nhắn riêng trong Chat sàn + báo Kho Vận"),
    status: getFlag("status", prev?.status || "pending_3b") === "replied_3b" ? "replied_3b" : "pending_3b",
  };
  if (idx >= 0) list[idx] = entry;
  else list.unshift(entry);
  state.reviews = list;
  writeDoc(docTitle, state);
  console.log(JSON.stringify({ ok: true, memoryFile: filePath, review: entry, guardrailCheck: checkMessageGuardrails(reply, platform, industry) }, null, 2));
} else if (cmd === "remove-review") {
  const orderCode = getFlag("order", "").trim().toUpperCase();
  if (!orderCode) throw new Error("Thiếu --order");
  const before = (state.reviews || []).length;
  state.reviews = (state.reviews || []).filter((r) => (r.orderCode || "").toUpperCase() !== orderCode);
  writeDoc(docTitle, state);
  console.log(JSON.stringify({ ok: true, memoryFile: filePath, removed: before - state.reviews.length }, null, 2));
} else {
  throw new Error(`Lệnh không hợp lệ: ${cmd}`);
}
