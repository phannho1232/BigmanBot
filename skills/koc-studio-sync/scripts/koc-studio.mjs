#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const MEMORY_REL = "memory/koc-studio.md";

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
const filePath = process.env.KOC_MEMORY_FILE?.trim()
  ? path.resolve(process.env.KOC_MEMORY_FILE.trim())
  : path.join(WORKSPACE_ROOT, MEMORY_REL);

const DEFAULT_FIREWALL =
  "QUY TẮC NỘI DUNG AFFILIATE & VÙNG B SÀN (KHÓA CỨNG): Video/livestream phải trung thực đúng tính năng & chất liệu thực tế của sản phẩm, không cam kết phóng đại sai sự thật, không dùng nhạc vi phạm bản quyền, không dính watermark/logo sàn đối thủ và tuyệt đối không chèn SĐT, Zalo, Facebook, link ngoài hay QR riêng điều hướng khách rời sàn.";

function defaultState() {
  return {
    version: 2,
    skus: [],
    criteria: {
      minFollowers: 10000,
      minGmv30d: 30000000,
      minClipReturnRatePct: 75,
      weeklySampleCap: 10,
      targetNiche: "Review trải nghiệm thực tế · Đúng tệp khách hàng mục tiêu của shop",
    },
    templates: {
      firstInvite: "Chào bạn, gian hàng chính hãng bên mình rất thích phong cách review tự nhiên của kênh bạn. Mời bạn hợp tác Affiliate với mức hoa hồng ưu đãi, hỗ trợ gửi mẫu Free và đẩy Spark Ads cho clip hiệu quả!",
      followup48h: "Chào bạn, các mã sản phẩm chủ lực của shop đang có tỷ lệ chuyển đổi rất tốt. Nếu bạn tham gia chiến dịch tuần này nhắn mình xác nhận phân loại để gửi mẫu ngay nhé!",
      sampleConfirm: "Shop đã lên đơn gửi sản phẩm mẫu kèm lời mời hoa hồng trên sàn cho kênh bạn. Khi nhận hàng bạn lên clip trải nghiệm tự nhiên và gắn đúng sản phẩm vào giỏ hàng giúp shop nha!",
      briefHooks: "1. 3 giây đầu (Hook): Quay cận cảnh trải nghiệm/chất liệu nổi bật của sản phẩm.\n2. Thân bài: Nêu rõ ưu điểm sử dụng thực tế phù hợp tệp người xem.\n3. CTA: Nhắc bấm giỏ hàng áp voucher ưu đãi trên sàn.",
      legalGuardrail: DEFAULT_FIREWALL,
      customLegalNote: "",
    },
    kocs: [],
  };
}

function formatVnd(n) {
  return `${Math.round(Number(n) || 0).toLocaleString("vi-VN")} đ`;
}

function toNum(v, fallback = 0) {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  const cleaned = String(v ?? "").replace(/[^\d.-]/g, "");
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : fallback;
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
  return m?.[1]?.trim() || "Dữ liệu Bảng Quản Trị KOC & Affiliate";
}

function writeDoc(docTitle, state) {
  state.version = 2;
  delete state.activeTier;
  const kocs = state.kocs || [];
  const skus = state.skus || [];
  const pending = kocs.filter((k) => k.stage === "pending").length;
  const approved = kocs.filter((k) => k.stage === "approved").length;
  const overdue = kocs.filter((k) => k.stage === "overdue").length;
  const live = kocs.filter((k) => k.stage === "live").length;
  const skuSummary = skus.length === 0
    ? "Chưa nạp SKU (cần đồng bộ từ gian hàng hoặc thêm SKU)"
    : `${skus.length} SKU đang mở chiến dịch`;

  const md = [
    "---",
    `title: ${docTitle}`,
    "aliases: [koc studio, book koc, hoa hồng affiliate, mẫu thử free, phễu koc, spark ads]",
    "---",
    "",
    `- Sản phẩm chiến dịch: ${skuSummary}`,
    `- Tiêu chí lọc KOC tự động: Follow >= ${Number(state.criteria?.minFollowers || 0).toLocaleString("vi-VN")}, GMV 30 ngày >= ${formatVnd(state.criteria?.minGmv30d)}, Tỷ lệ trả clip >= ${state.criteria?.minClipReturnRatePct ?? 75}%, Trần ${state.criteria?.weeklySampleCap ?? 10} mẫu/tuần`,
    `- Quy tắc nội dung & Vùng B: ${state.templates?.legalGuardrail || DEFAULT_FIREWALL}`,
    `- Tổng phễu KOC (${kocs.length} kênh): Chờ duyệt ${pending} · Đã duyệt ${approved} · Quá hạn clip ${overdue} · Đã lên video ${live}`,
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

if (!cmd || cmd === "criteria" || cmd === "summary" || cmd === "read") {
  console.log(JSON.stringify({
    memoryFile: filePath,
    exists,
    criteria: state.criteria,
    templates: state.templates,
    skuCount: (state.skus || []).length,
    kocCount: (state.kocs || []).length,
    skus: (state.skus || []).slice(0, 50),
    ...(cmd === "read" ? { state } : {}),
  }, null, 2));
} else if (cmd === "batch-json" || cmd === "write-json" || cmd === "merge-json") {
  const fileArg = args.find((a) => !a.startsWith("--"));
  const payload = JSON.parse(fileArg ? fs.readFileSync(fileArg, "utf8") : fs.readFileSync(0, "utf8"));
  if ((payload.version === 2 || payload.version === 1) && Array.isArray(payload.kocs) && cmd === "write-json") {
    writeDoc(docTitle, payload);
    console.log(JSON.stringify({ ok: true, memoryFile: filePath, mode: "overwrite" }, null, 2));
    process.exit(0);
  }
  if (Array.isArray(payload.skus)) {
    const list = payload.replaceSkus === true ? [] : (state.skus || []).filter((s) => !s.demo);
    const byName = new Map(list.map((s, i) => [(s.name || "").toLowerCase(), i]));
    payload.skus.forEach((s, idx) => {
      const name = String(s.name || s.product_name || s.title || "").trim();
      if (!name) return;
      const openPct = toNum(s.openCommissionPct ?? s.open_rate ?? s.open, 8);
      const targetPct = toNum(s.targetCommissionPct ?? s.target_rate ?? s.target, Math.max(openPct, 12));
      const entry = {
        id: String(s.id || `sku-${Date.now().toString(36)}-${idx}`),
        name,
        listPrice: Math.max(0, Math.round(toNum(s.listPrice ?? s.price, 0))),
        openCommissionPct: openPct,
        targetCommissionPct: targetPct,
        maxSafeCommissionPct: toNum(s.maxSafeCommissionPct, Math.max(targetPct + 4, 15)),
        freeSampleEnabled: s.freeSampleEnabled !== false,
        usp: String(s.usp || "Sản phẩm chính hãng của gian hàng"),
      };
      const k = name.toLowerCase();
      if (byName.has(k)) list[byName.get(k)] = { ...list[byName.get(k)], ...entry, id: list[byName.get(k)].id };
      else {
        byName.set(k, list.length);
        list.push(entry);
      }
    });
    state.skus = list;
  }
  if (Array.isArray(payload.kocs)) {
    const list = payload.replaceKocs === true ? [] : (state.kocs || []).filter((k) => !k.demo);
    const byHandle = new Map(list.map((k, i) => [(k.handle || "").toLowerCase(), i]));
    const defaultSku = state.skus?.[0]?.name || "Sản phẩm chủ lực";
    const defaultPct = state.skus?.[0]?.targetCommissionPct ?? 12;
    payload.kocs.forEach((k, idx) => {
      const rawH = String(k.handle || k.username || k.unique_id || "").trim();
      if (!rawH) return;
      const handle = rawH.startsWith("@") ? rawH : `@${rawH}`;
      const entry = {
        id: String(k.id || `koc-${Date.now().toString(36)}-${idx}`),
        name: String(k.name || k.nickname || handle.slice(1)),
        handle,
        followers: Math.max(0, Math.round(toNum(k.followers ?? k.follower_count, 0))),
        gmv30d: Math.max(0, Math.round(toNum(k.gmv30d ?? k.gmv, 0))),
        clipReturnRatePct: Math.max(0, Math.min(100, Math.round(toNum(k.clipReturnRatePct ?? k.post_rate, 80)))),
        niche: String(k.niche || k.category || state.criteria?.targetNiche || "Review"),
        skuName: String(k.skuName || defaultSku),
        commissionPct: toNum(k.commissionPct, defaultPct),
        askSample: k.askSample !== false,
        stage: ["pending", "approved", "invited", "sample_sent", "overdue", "live"].includes(k.stage) ? k.stage : "pending",
        statusNote: String(k.statusNote || "Đồng bộ JSON từ Affiliate Center"),
        sparkOrSubId: String(k.sparkOrSubId || "—"),
      };
      const hk = handle.toLowerCase();
      if (byHandle.has(hk)) list[byHandle.get(hk)] = { ...list[byHandle.get(hk)], ...entry, id: list[byHandle.get(hk)].id };
      else {
        byHandle.set(hk, list.length);
        list.push(entry);
      }
    });
    state.kocs = list;
  }
  writeDoc(docTitle, state);
  console.log(JSON.stringify({ ok: true, memoryFile: filePath, counts: { skus: state.skus.length, kocs: state.kocs.length } }, null, 2));
} else if (cmd === "import-csv") {
  const csvPath = args.find((a) => !a.startsWith("--"));
  if (!csvPath || !fs.existsSync(csvPath)) throw new Error("Truyền đường dẫn CSV/TSV hợp lệ: import-csv <path>");
  const lines = fs.readFileSync(csvPath, "utf8").replace(/^\uFEFF/, "").trim().split(/\r?\n/);
  if (lines.length < 2) throw new Error("File CSV trống");
  const delim = lines[0].includes("\t") ? "\t" : lines[0].includes(";") ? ";" : ",";
  const headers = lines[0].split(delim).map((h) => h.replace(/^"|"$/g, "").trim().toLowerCase());
  const skus = (state.skus || []).filter((s) => !s.demo);
  const byName = new Map(skus.map((s, i) => [(s.name || "").toLowerCase(), i]));
  let imported = 0;
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(delim).map((c) => c.replace(/^"|"$/g, "").trim());
    const row = {};
    headers.forEach((h, idx) => { row[h] = cols[idx] || ""; });
    const name = row["tên sản phẩm"] || row["product name"] || row["name"] || "";
    if (!name) continue;
    const price = toNum(row["giá"] || row["price"] || 0, 0);
    const openPct = toNum(row["hoa hồng mở"] || row["open"] || 8, 8);
    const targetPct = toNum(row["hoa hồng mục tiêu"] || row["target"] || row["xtra"] || 12, 12);
    const entry = {
      id: `sku-csv-${i}`,
      name,
      listPrice: price,
      openCommissionPct: openPct,
      targetCommissionPct: targetPct,
      maxSafeCommissionPct: Math.max(targetPct + 4, 15),
      freeSampleEnabled: true,
      usp: "Nhập từ file CSV gian hàng",
    };
    const k = name.toLowerCase();
    if (byName.has(k)) skus[byName.get(k)] = { ...skus[byName.get(k)], ...entry, id: skus[byName.get(k)].id };
    else {
      byName.set(k, skus.length);
      skus.push(entry);
    }
    imported++;
  }
  state.skus = skus;
  writeDoc(docTitle, state);
  console.log(JSON.stringify({ ok: true, memoryFile: filePath, importedSkus: imported, totalSkus: skus.length }, null, 2));
} else if (cmd === "list") {
  const stage = getFlag("stage", "");
  const rows = stage ? (state.kocs || []).filter((k) => k.stage === stage) : (state.kocs || []);
  console.log(JSON.stringify(rows, null, 2));
} else if (cmd === "list-skus") {
  console.log(JSON.stringify(state.skus || [], null, 2));
} else if (cmd === "clear-demo-skus") {
  state.skus = (state.skus || []).filter((s) => !s.demo);
  writeDoc(docTitle, state);
  console.log(JSON.stringify({ ok: true, memoryFile: filePath, remainingSkus: state.skus.length }, null, 2));
} else if (cmd === "clear-demo-kocs") {
  state.kocs = (state.kocs || []).filter((k) => !k.demo);
  writeDoc(docTitle, state);
  console.log(JSON.stringify({ ok: true, memoryFile: filePath, remainingKocs: state.kocs.length }, null, 2));
} else if (cmd === "upsert-sku") {
  const name = getFlag("name", "").trim();
  if (!name) throw new Error("Thiếu --name 'Tên sản phẩm'");
  const list = (state.skus || []).filter((s) => !s.demo);
  const idx = list.findIndex((s) => (s.name || "").toLowerCase() === name.toLowerCase());
  const prev = idx >= 0 ? list[idx] : null;
  const openPct = Number(getFlag("open", String(prev?.openCommissionPct ?? 8))) || 0;
  const targetPct = Number(getFlag("target", String(prev?.targetCommissionPct ?? 12))) || 0;
  const entry = {
    id: prev?.id || `sku-${Date.now().toString(36)}`,
    name,
    listPrice: Number(getFlag("price", String(prev?.listPrice ?? 0))) || 0,
    openCommissionPct: openPct,
    targetCommissionPct: targetPct,
    maxSafeCommissionPct: Number(getFlag("max-safe", String(prev?.maxSafeCommissionPct ?? Math.max(targetPct + 4, 15)))) || 15,
    freeSampleEnabled: getFlag("sample", prev ? String(prev.freeSampleEnabled) : "true") !== "false",
    usp: getFlag("usp", prev?.usp || "Sản phẩm chính hãng của gian hàng"),
  };
  if (idx >= 0) list[idx] = entry;
  else list.unshift(entry);
  state.skus = list;
  writeDoc(docTitle, state);
  console.log(JSON.stringify({ ok: true, memoryFile: filePath, sku: entry }, null, 2));
} else if (cmd === "upsert") {
  const handleRaw = getFlag("handle", "").trim();
  if (!handleRaw) throw new Error("Thiếu --handle @ten_kenh");
  const handle = handleRaw.startsWith("@") ? handleRaw : `@${handleRaw}`;
  const list = (state.kocs || []).filter((k) => !k.demo);
  const idx = list.findIndex((k) => (k.handle || "").toLowerCase() === handle.toLowerCase());
  const prev = idx >= 0 ? list[idx] : null;
  const defaultSku = state.skus?.[0]?.name || "Sản phẩm chủ lực";
  const defaultPct = state.skus?.[0]?.targetCommissionPct ?? 12;
  const entry = {
    id: prev?.id || `koc-${Date.now().toString(36)}`,
    name: getFlag("name", prev?.name || handle.replace(/^@/, "")),
    handle,
    followers: Number(getFlag("followers", String(prev?.followers ?? 0))) || 0,
    gmv30d: Number(getFlag("gmv", String(prev?.gmv30d ?? 0))) || 0,
    clipReturnRatePct: Number(getFlag("rate", String(prev?.clipReturnRatePct ?? 80))) || 80,
    niche: getFlag("niche", prev?.niche || state.criteria?.targetNiche || "Review"),
    skuName: getFlag("sku", prev?.skuName || defaultSku),
    commissionPct: Number(getFlag("pct", String(prev?.commissionPct ?? defaultPct))) || defaultPct,
    askSample: getFlag("sample", prev ? String(prev.askSample) : "true") !== "false",
    stage: getFlag("stage", prev?.stage || "pending"),
    statusNote: getFlag("note", prev?.statusNote || "Bot cập nhật từ gian hàng"),
    sparkOrSubId: getFlag("spark", prev?.sparkOrSubId || "—"),
  };
  if (idx >= 0) list[idx] = entry;
  else list.unshift(entry);
  state.kocs = list;
  writeDoc(docTitle, state);
  console.log(JSON.stringify({ ok: true, memoryFile: filePath, koc: entry }, null, 2));
} else if (cmd === "set-stage") {
  const handleRaw = getFlag("handle", "").trim();
  const stage = getFlag("stage", "").trim();
  const note = getFlag("note", "").trim();
  const spark = getFlag("spark", "").trim();
  if (!handleRaw || !stage) throw new Error("Cần truyền --handle và --stage (pending|approved|invited|sample_sent|overdue|live)");
  const handle = handleRaw.startsWith("@") ? handleRaw : `@${handleRaw}`;
  const target = (state.kocs || []).find((k) => (k.handle || "").toLowerCase() === handle.toLowerCase());
  if (!target) throw new Error(`Không tìm thấy KOC ${handle} trong phễu`);
  target.stage = stage;
  if (note) target.statusNote = note;
  if (spark) target.sparkOrSubId = spark;
  delete target.demo;
  writeDoc(docTitle, state);
  console.log(JSON.stringify({ ok: true, memoryFile: filePath, koc: target }, null, 2));
} else if (cmd === "remove-koc") {
  const handleRaw = getFlag("handle", "").trim();
  if (!handleRaw) throw new Error("Thiếu --handle @ten_kenh");
  const handle = handleRaw.startsWith("@") ? handleRaw : `@${handleRaw}`;
  const before = (state.kocs || []).length;
  state.kocs = (state.kocs || []).filter((k) => (k.handle || "").toLowerCase() !== handle.toLowerCase());
  writeDoc(docTitle, state);
  console.log(JSON.stringify({ ok: true, memoryFile: filePath, removed: before - state.kocs.length }, null, 2));
} else {
  throw new Error(`Lệnh không hợp lệ: ${cmd}`);
}
