#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const MEMORY_REL = "memory/warehouse-studio.md";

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
const filePath = process.env.WAREHOUSE_MEMORY_FILE?.trim()
  ? path.resolve(process.env.WAREHOUSE_MEMORY_FILE.trim())
  : path.join(WORKSPACE_ROOT, MEMORY_REL);

const DEFAULT_SOP =
  "QUY CHUẨN ĐÓNG GÓI 5 BƯỚC & TƯỜNG LỬA VÙNG B (KHÓA CỨNG): (1) Quay video đóng gói liên tục 1 khung hình rõ mã vận đơn & đủ sản phẩm/phân loại trước khi niêm phong. (2) Kiểm tra đúng Mã SKU, Màu sắc, Kích cỡ/Phân loại & ngoại quan nguyên vẹn trước khi đóng túi/hộp chống sốc phù hợp. (3) Hàng hoàn về bắt buộc quay video mở kiện đối chiếu mã vận đơn để kiểm tra ngoại quan/tem mác trước khi nhập lại kho hoặc bấm Khiếu nại sàn trong hạn SLA. (4) Cấm tuyệt đối bỏ thư cảm ơn/card có SĐT, Zalo, Facebook, mã QR chuyển khoản riêng hoặc điều hướng ngoài sàn (VÙNG B).";

function defaultState() {
  return {
    version: 1,
    lots: [],
    orders: [],
    returns: [],
    rules: {
      lowStockThreshold: 15,
      crossChannelBufferPerSite: 3,
      cutoffTimeNote: "Đơn phát sinh trước 14:00 bàn giao trong ngày; sau 14:00 bàn giao trước 11:00 trưa hôm sau.",
      saleMultiplier: 1,
      packingSopLocked: DEFAULT_SOP,
      customWarehouseNote: "",
    },
  };
}

function detectIndustry(rawDoc, flagIndustry) {
  if (flagIndustry === "cosmetics" || flagIndustry === "tpbvsk" || flagIndustry === "general") {
    return flagIndustry;
  }
  const low = String(rawDoc || "").toLowerCase();
  if (low.includes("tpbvsk") || low.includes("thực phẩm bảo vệ sức khỏe")) return "tpbvsk";
  if (low.includes("hsd mỹ phẩm") || low.includes("luật mỹ phẩm")) return "cosmetics";
  return "general";
}

function evaluateFefo(expiryDate, industry = "general") {
  const trimmed = String(expiryDate || "").trim();
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? Date.parse(`${trimmed}T00:00:00Z`) : NaN;
  if (!Number.isFinite(parsed)) {
    if (industry === "cosmetics" || industry === "tpbvsk") {
      return { tier: "red", canSell: false };
    }
    return { tier: "green", canSell: true };
  }
  const redStop = industry === "tpbvsk" ? 4 : 3;
  const months = (parsed - Date.now()) / (30.4375 * 86400000);
  if (months < redStop) return { tier: "red", canSell: false };
  if (months < 6) return { tier: "orange", canSell: true };
  if (months <= 12) return { tier: "yellow", canSell: true };
  return { tier: "green", canSell: true };
}

function enforceQuarantine(ret, industry = "general") {
  const alwaysUnsafe =
    ret.reason === "allergy_p0" || ret.reason === "damaged_leak" || ret.reason === "wrong_or_swap";
  const strictUnsafe =
    industry !== "general" && (!ret.sealIntact || ret.reason !== "bom_nguyen_seal");
  if ((alwaysUnsafe || strictUnsafe) && ret.decision === "restock_pending_qc") {
    return { ...ret, decision: "quarantine_locked" };
  }
  return ret;
}

function readDoc() {
  if (!fs.existsSync(filePath)) {
    return { raw: "", state: defaultState(), exists: false };
  }
  const raw = fs.readFileSync(filePath, "utf8");
  const match = /```json\s*([\s\S]*?)```/.exec(raw);
  if (!match?.[1]) {
    return { raw, state: defaultState(), exists: false };
  }
  try {
    return { raw, state: { ...defaultState(), ...JSON.parse(match[1]) }, exists: true };
  } catch {
    return { raw, state: defaultState(), exists: false };
  }
}

function parseTitle(raw) {
  const m = /^title:\s*(.+)$/m.exec(raw);
  return m?.[1]?.trim() || "Dữ liệu Bảng Kho Vận & Tồn Kho Đa Sàn";
}

function writeDoc(docTitle, state, industry = "general") {
  state.version = 1;
  state.lots = state.lots || [];
  state.orders = state.orders || [];
  state.returns = (state.returns || []).map((r) => enforceQuarantine(r, industry));
  state.rules = { ...defaultState().rules, ...state.rules };
  const lowThresh = Number(state.rules.lowStockThreshold || 15);

  let redCount = 0;
  let orangeCount = 0;
  let lowStockCount = 0;
  let totalSellable = 0;
  for (const lot of state.lots) {
    const fefo = evaluateFefo(lot.expiryDate, industry);
    const sellable = fefo.canSell
      ? Math.max(0, Number(lot.channelStock ?? lot.posStock ?? 0) - Number(lot.reservedOrders || 0))
      : 0;
    totalSellable += sellable;
    if (fefo.tier === "red") redCount += 1;
    if (fefo.tier === "orange") orangeCount += 1;
    const effStock = Number(lot.posStock || 0) > 0 ? Number(lot.posStock || 0) : Number(lot.channelStock || 0);
    if (effStock < lowThresh) lowStockCount += 1;
  }
  const waitingOrders = state.orders.filter((o) => o.stage === "waiting_pack" || o.stage === "sla_risk").length;
  const slaRiskOrders = state.orders.filter((o) => o.stage === "sla_risk").length;
  const quarantinedReturns = state.returns.filter((r) => r.decision === "quarantine_locked").length;

  const md = [
    "---",
    `title: ${docTitle}`,
    "aliases: [kho vận, tồn kho pos, tồn kho đa sàn, đơn trễ sla, hàng hoàn, sao quả tạ]",
    "---",
    "",
    `- Tồn kho (${state.lots.length} mã/lô · Tổng khả dụng mở bán ${totalSellable}): Tồn thấp (< ${lowThresh}) ${lowStockCount} mã · Cảnh báo cận/hết HSD: Đỏ ${redCount} / Cam ${orangeCount}`,
    `- Đơn hàng & SLA (${state.orders.length} đơn theo dõi): Chờ đóng/bàn giao ${waitingOrders} đơn · Nguy cơ trễ SLA ${slaRiskOrders} đơn`,
    `- Hàng hoàn & QC (${state.returns.length} kiện): Đang khóa cách ly ${quarantinedReturns} kiện`,
    `- Quy chuẩn đóng gói & an toàn: ${state.rules.packingSopLocked}`,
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

function parseDelimitedText(rawText) {
  const clean = rawText.replace(/^\uFEFF/, "").trim();
  if (!clean) return [];
  const firstLine = clean.split(/\r?\n/)[0] || "";
  const delim = firstLine.includes("\t") ? "\t" : firstLine.split(";").length > firstLine.split(",").length ? ";" : ",";
  const rows = [];
  let row = [];
  let cell = "";
  let inQuotes = false;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"' && clean[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delim) {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && clean[i + 1] === "\n") i++;
      row.push(cell.trim());
      if (row.some(Boolean)) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some(Boolean)) rows.push(row);
  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.toLowerCase().trim());
  return rows.slice(1).map((r) => {
    const obj = {};
    headers.forEach((h, idx) => {
      if (h) obj[h] = r[idx] ?? "";
    });
    return obj;
  });
}

function pickField(obj, patterns, fallback = "") {
  for (const [k, v] of Object.entries(obj)) {
    const lk = k.toLowerCase();
    if (patterns.some((p) => lk.includes(p)) && v !== undefined && v !== null && String(v).trim() !== "") {
      return String(v).trim();
    }
  }
  return fallback;
}

function toNum(v, fallback = 0) {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  const cleaned = String(v ?? "").replace(/[^\d.-]/g, "");
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : fallback;
}

function normalizeLotInput(raw, idxSeed = 0) {
  const skuCode = String(raw.skuCode || raw.seller_sku || raw.sku_id || raw.model_sku || raw.code || `SKU-${idxSeed + 1}`).trim();
  const skuName = String(raw.skuName || raw.name || raw.product_name || raw.item_name || skuCode).trim();
  const spec = String(raw.spec || raw.variation || raw.model_name || raw.tier_variation || "Tiêu chuẩn").trim();
  const batchNo = String(raw.batchNo || raw.batch || skuCode).trim();
  const expiryDate = /^\d{4}-\d{2}-\d{2}$/.test(String(raw.expiryDate || raw.exp || "").trim())
    ? String(raw.expiryDate || raw.exp).trim()
    : "";
  const channelStock = Math.max(0, Math.round(toNum(raw.channelStock ?? raw.stock ?? raw.normal_stock ?? raw.available_stock ?? raw.posStock, 0)));
  const posStock = Math.max(0, Math.round(toNum(raw.posStock ?? raw.total_stock ?? channelStock, channelStock)));
  return {
    id: String(raw.id || `lot-${skuCode.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${idxSeed}`),
    skuCode,
    skuName,
    spec,
    batchNo,
    expiryDate,
    posStock,
    channelStock,
    reservedOrders: Math.max(0, Math.round(toNum(raw.reservedOrders ?? raw.reserved_stock, 0))),
    dailySalesAvg: Math.max(0, toNum(raw.dailySalesAvg ?? raw.daily_sales, 1)),
    leadTimeDays: Math.max(1, Math.round(toNum(raw.leadTimeDays, 4))),
    note: String(raw.note || "Đồng bộ JSON từ gian hàng"),
  };
}

const [, , cmd, ...args] = process.argv;
function getFlag(name, fallback = "") {
  const idx = args.indexOf(`--${name}`);
  if (idx === -1 || idx + 1 >= args.length) return fallback;
  return args[idx + 1];
}

const { raw, state, exists } = readDoc();
const docTitle = parseTitle(raw);
const industry = detectIndustry(raw, getFlag("industry", ""));

if (cmd === "browser-hook") {
  const hookPath = path.join(__dirname, "browser-json-hook.js");
  process.stdout.write(fs.readFileSync(hookPath, "utf8"));
  process.exit(0);
}

if (!cmd || cmd === "summary" || cmd === "read") {
  console.log(JSON.stringify({
    memoryFile: filePath,
    exists,
    industry,
    rules: state.rules,
    counts: {
      lots: (state.lots || []).length,
      orders: (state.orders || []).length,
      returns: (state.returns || []).length,
    },
    ...(cmd === "read" ? { state } : {}),
  }, null, 2));
} else if (cmd === "batch-json" || cmd === "write-json" || cmd === "merge-json") {
  const fileArg = args.find((a) => !a.startsWith("--"));
  const payloadRaw = fileArg ? fs.readFileSync(fileArg, "utf8") : fs.readFileSync(0, "utf8");
  const payload = JSON.parse(payloadRaw);

  if (payload.version === 1 && Array.isArray(payload.lots) && cmd === "write-json") {
    writeDoc(docTitle, payload, industry);
    console.log(JSON.stringify({ ok: true, memoryFile: filePath, mode: "overwrite", counts: { lots: payload.lots.length } }, null, 2));
    process.exit(0);
  }

  let lots = (state.lots || []).filter((l) => !l.demo);
  if (payload.replaceLots === true) lots = [];
  if (Array.isArray(payload.lots)) {
    const byKey = new Map(lots.map((l, i) => [`${(l.skuCode || "").toLowerCase()}::${(l.spec || "").toLowerCase()}`, i]));
    payload.lots.forEach((item, idx) => {
      const norm = normalizeLotInput(item, lots.length + idx);
      const k = `${norm.skuCode.toLowerCase()}::${norm.spec.toLowerCase()}`;
      if (byKey.has(k)) {
        const pos = byKey.get(k);
        lots[pos] = { ...lots[pos], ...norm, id: lots[pos].id };
      } else {
        byKey.set(k, lots.length);
        lots.push(norm);
      }
    });
  }
  state.lots = lots;

  if (Array.isArray(payload.orders)) {
    let orders = payload.replaceOrders === true ? [] : (state.orders || []).filter((o) => !o.demo);
    const byOrd = new Map(orders.map((o, i) => [(o.orderCode || "").toUpperCase(), i]));
    payload.orders.forEach((o, idx) => {
      const orderCode = String(o.orderCode || o.order_sn || o.order_id || "").trim().toUpperCase();
      if (!orderCode) return;
      const entry = {
        id: String(o.id || `ord-${orderCode.toLowerCase()}-${idx}`),
        orderCode,
        skuSummary: String(o.skuSummary || o.items || o.product_name || "Đơn hàng trên sàn"),
        suggestedBatch: String(o.suggestedBatch || "Theo SKU"),
        cutoffSla: String(o.cutoffSla || o.ship_by_date || "Trong hạn SLA"),
        carrier: String(o.carrier || o.shipping_carrier || "ĐVVC Sàn"),
        stage: ["waiting_pack", "packed_video", "handed_over", "sla_risk"].includes(o.stage) ? o.stage : "waiting_pack",
        packVideoRef: String(o.packVideoRef || "Chờ quay 5 bước"),
      };
      if (byOrd.has(orderCode)) orders[byOrd.get(orderCode)] = { ...orders[byOrd.get(orderCode)], ...entry };
      else {
        byOrd.set(orderCode, orders.length);
        orders.push(entry);
      }
    });
    state.orders = orders;
  }

  if (Array.isArray(payload.returns)) {
    let returns = payload.replaceReturns === true ? [] : (state.returns || []).filter((r) => !r.demo);
    const byRet = new Map(returns.map((r, i) => [(r.orderCode || "").toUpperCase(), i]));
    payload.returns.forEach((r, idx) => {
      const orderCode = String(r.orderCode || r.order_sn || r.return_sn || "").trim().toUpperCase();
      if (!orderCode) return;
      const reason = String(r.reason || "bom_nguyen_seal");
      const sealIntact = r.sealIntact !== undefined ? Boolean(r.sealIntact) : reason === "bom_nguyen_seal";
      const entry = enforceQuarantine({
        id: String(r.id || `ret-${orderCode.toLowerCase()}-${idx}`),
        orderCode,
        returnTracking: String(r.returnTracking || r.tracking_number || "Đang cập nhật"),
        skuAndBatch: String(r.skuAndBatch || r.skuName || "Sản phẩm hoàn"),
        reason,
        sealIntact,
        decision: r.decision || "restock_pending_qc",
        unboxVideoRef: String(r.unboxVideoRef || "Chờ video mở hộp"),
        claimDeadlineNote: String(r.claimDeadlineNote || "Trong hạn khiếu nại sàn"),
      }, industry);
      if (byRet.has(orderCode)) returns[byRet.get(orderCode)] = { ...returns[byRet.get(orderCode)], ...entry };
      else {
        byRet.set(orderCode, returns.length);
        returns.push(entry);
      }
    });
    state.returns = returns;
  }

  if (payload.rules && typeof payload.rules === "object") {
    state.rules = { ...state.rules, ...payload.rules };
  }

  writeDoc(docTitle, state, industry);
  console.log(JSON.stringify({
    ok: true,
    memoryFile: filePath,
    counts: { lots: state.lots.length, orders: state.orders.length, returns: state.returns.length },
  }, null, 2));
} else if (cmd === "import-csv") {
  const csvPath = args.find((a) => !a.startsWith("--"));
  if (!csvPath || !fs.existsSync(csvPath)) throw new Error("Truyền đường dẫn file CSV/TSV hợp lệ: import-csv <path>");
  const rows = parseDelimitedText(fs.readFileSync(csvPath, "utf8"));
  let lots = getFlag("replace", "false") === "true" ? [] : (state.lots || []).filter((l) => !l.demo);
  const byKey = new Map(lots.map((l, i) => [`${(l.skuCode || "").toLowerCase()}::${(l.spec || "").toLowerCase()}`, i]));
  let imported = 0;
  rows.forEach((r, idx) => {
    const skuName = pickField(r, ["tên sản phẩm", "product name", "item name", "ten sp", "name"]);
    const skuCode = pickField(r, ["mã phân loại", "sku phân loại", "seller sku", "sku code", "mã sku", "sku"], `SKU-${idx + 1}`);
    if (!skuName && !skuCode) return;
    const spec = pickField(r, ["tên phân loại", "variation", "phân loại", "size", "màu", "spec"], "Tiêu chuẩn");
    const stockStr = pickField(r, ["tồn kho", "stock", "quantity", "số lượng", "khả dụng"], "0");
    const expStr = pickField(r, ["hạn sử dụng", "expiry", "hsd", "exp"], "");
    const norm = normalizeLotInput({ skuCode, skuName: skuName || skuCode, spec, channelStock: stockStr, posStock: stockStr, expiryDate: expStr, note: `Nhập từ file ${path.basename(csvPath)}` }, lots.length + idx);
    const k = `${norm.skuCode.toLowerCase()}::${norm.spec.toLowerCase()}`;
    if (byKey.has(k)) lots[byKey.get(k)] = { ...lots[byKey.get(k)], ...norm, id: lots[byKey.get(k)].id };
    else {
      byKey.set(k, lots.length);
      lots.push(norm);
    }
    imported++;
  });
  state.lots = lots;
  writeDoc(docTitle, state, industry);
  console.log(JSON.stringify({ ok: true, memoryFile: filePath, importedRows: imported, totalLots: state.lots.length }, null, 2));
} else if (cmd === "list-lots") {
  console.log(JSON.stringify(state.lots || [], null, 2));
} else if (cmd === "list-orders") {
  console.log(JSON.stringify(state.orders || [], null, 2));
} else if (cmd === "list-returns") {
  console.log(JSON.stringify(state.returns || [], null, 2));
} else if (cmd === "clear-demo-lots") {
  state.lots = (state.lots || []).filter((l) => !l.demo);
  writeDoc(docTitle, state, industry);
  console.log(JSON.stringify({ ok: true, memoryFile: filePath, remainingLots: state.lots.length }, null, 2));
} else if (cmd === "clear-demo-orders") {
  state.orders = (state.orders || []).filter((o) => !o.demo);
  writeDoc(docTitle, state, industry);
  console.log(JSON.stringify({ ok: true, memoryFile: filePath, remainingOrders: state.orders.length }, null, 2));
} else if (cmd === "clear-demo-returns") {
  state.returns = (state.returns || []).filter((r) => !r.demo);
  writeDoc(docTitle, state, industry);
  console.log(JSON.stringify({ ok: true, memoryFile: filePath, remainingReturns: state.returns.length }, null, 2));
} else if (cmd === "upsert-lot") {
  const batch = getFlag("batch", "").trim().toUpperCase();
  const code = getFlag("code", "").trim();
  const name = getFlag("name", "").trim();
  if (!batch && !name && !code) throw new Error("Cần truyền --code, --batch hoặc --name");
  const list = (state.lots || []).filter((l) => !l.demo);
  const idx = list.findIndex((l) =>
    (code && (l.skuCode || "").toLowerCase() === code.toLowerCase()) ||
    (batch && (l.batchNo || "").toUpperCase() === batch) ||
    (!batch && !code && (l.skuName || "").toLowerCase() === name.toLowerCase())
  );
  const prev = idx >= 0 ? list[idx] : null;
  const entry = {
    id: prev?.id || `lot-${Date.now().toString(36)}`,
    skuCode: code || prev?.skuCode || batch || `SKU-${Date.now().toString(36).toUpperCase().slice(-4)}`,
    skuName: name || prev?.skuName || "Sản phẩm gian hàng",
    spec: getFlag("spec", prev?.spec || "Tiêu chuẩn"),
    batchNo: batch || prev?.batchNo || code || `SKU-${Date.now().toString(36).toUpperCase().slice(-4)}`,
    expiryDate: getFlag("exp", prev?.expiryDate ?? ""),
    posStock: Number(getFlag("pos", String(prev?.posStock ?? 0))) || 0,
    channelStock: Number(getFlag("channel", String(prev?.channelStock ?? prev?.posStock ?? 0))) || 0,
    reservedOrders: Number(getFlag("reserved", String(prev?.reservedOrders ?? 0))) || 0,
    dailySalesAvg: Number(getFlag("daily", String(prev?.dailySalesAvg ?? 1))) || 0,
    leadTimeDays: Math.max(1, Number(getFlag("lead", String(prev?.leadTimeDays ?? 4))) || 4),
    note: getFlag("note", prev?.note || "Bot cập nhật từ gian hàng"),
  };
  if (idx >= 0) list[idx] = entry;
  else list.unshift(entry);
  state.lots = list;
  writeDoc(docTitle, state, industry);
  console.log(JSON.stringify({ ok: true, memoryFile: filePath, lot: entry }, null, 2));
} else if (cmd === "remove-lot") {
  const batch = getFlag("batch", "").trim().toUpperCase();
  const code = getFlag("code", "").trim().toLowerCase();
  if (!batch && !code) throw new Error("Thiếu --batch hoặc --code");
  const before = (state.lots || []).length;
  state.lots = (state.lots || []).filter((l) =>
    batch ? (l.batchNo || "").toUpperCase() !== batch : (l.skuCode || "").toLowerCase() !== code
  );
  writeDoc(docTitle, state, industry);
  console.log(JSON.stringify({ ok: true, memoryFile: filePath, removed: before - state.lots.length }, null, 2));
} else if (cmd === "upsert-order") {
  const orderCode = getFlag("order", "").trim().toUpperCase();
  if (!orderCode) throw new Error("Thiếu --order 'Mã_Đơn'");
  const list = (state.orders || []).filter((o) => !o.demo);
  const idx = list.findIndex((o) => (o.orderCode || "").toUpperCase() === orderCode);
  const prev = idx >= 0 ? list[idx] : null;
  const entry = {
    id: prev?.id || `ord-${Date.now().toString(36)}`,
    orderCode,
    skuSummary: getFlag("sku", prev?.skuSummary || "Sản phẩm gian hàng"),
    suggestedBatch: getFlag("batch", prev?.suggestedBatch || "Theo SKU"),
    cutoffSla: getFlag("cutoff", prev?.cutoffSla || "Trong ngày"),
    carrier: getFlag("carrier", prev?.carrier || "ĐVVC Sàn"),
    stage: getFlag("stage", prev?.stage || "waiting_pack"),
    packVideoRef: getFlag("video", prev?.packVideoRef || "Chờ quay 5 bước"),
  };
  if (idx >= 0) list[idx] = entry;
  else list.unshift(entry);
  state.orders = list;
  writeDoc(docTitle, state, industry);
  console.log(JSON.stringify({ ok: true, memoryFile: filePath, order: entry }, null, 2));
} else if (cmd === "remove-order") {
  const orderCode = getFlag("order", "").trim().toUpperCase();
  if (!orderCode) throw new Error("Thiếu --order");
  const before = (state.orders || []).length;
  state.orders = (state.orders || []).filter((o) => (o.orderCode || "").toUpperCase() !== orderCode);
  writeDoc(docTitle, state, industry);
  console.log(JSON.stringify({ ok: true, memoryFile: filePath, removed: before - state.orders.length }, null, 2));
} else if (cmd === "upsert-return") {
  const orderCode = getFlag("order", "").trim().toUpperCase();
  if (!orderCode) throw new Error("Thiếu --order 'Mã_Đơn_Hoàn'");
  const list = (state.returns || []).filter((r) => !r.demo);
  const idx = list.findIndex((r) => (r.orderCode || "").toUpperCase() === orderCode);
  const prev = idx >= 0 ? list[idx] : null;
  const reason = getFlag("reason", prev?.reason || "bom_nguyen_seal");
  const sealFlag = getFlag("seal", prev ? String(prev.sealIntact) : (reason === "bom_nguyen_seal" ? "true" : "false"));
  const sealIntact = sealFlag === "true";
  const rawDecision = getFlag("decision", prev?.decision || "restock_pending_qc");
  const entry = enforceQuarantine({
    id: prev?.id || `ret-${Date.now().toString(36)}`,
    orderCode,
    returnTracking: getFlag("tracking", prev?.returnTracking || "Đang cập nhật"),
    skuAndBatch: getFlag("sku", prev?.skuAndBatch || "Sản phẩm hoàn"),
    reason,
    sealIntact,
    decision: rawDecision,
    unboxVideoRef: getFlag("video", prev?.unboxVideoRef || "Chờ video mở kiện"),
    claimDeadlineNote: getFlag("note", prev?.claimDeadlineNote || "Kiểm tra hạn khiếu nại"),
  }, industry);
  if (idx >= 0) list[idx] = entry;
  else list.unshift(entry);
  state.returns = list;
  writeDoc(docTitle, state, industry);
  console.log(JSON.stringify({ ok: true, memoryFile: filePath, returnCase: entry }, null, 2));
} else if (cmd === "remove-return") {
  const orderCode = getFlag("order", "").trim().toUpperCase();
  if (!orderCode) throw new Error("Thiếu --order");
  const before = (state.returns || []).length;
  state.returns = (state.returns || []).filter((r) => (r.orderCode || "").toUpperCase() !== orderCode);
  writeDoc(docTitle, state, industry);
  console.log(JSON.stringify({ ok: true, memoryFile: filePath, removed: before - state.returns.length }, null, 2));
} else {
  throw new Error(`Lệnh không hợp lệ: ${cmd}`);
}
