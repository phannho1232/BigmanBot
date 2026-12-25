#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const MEMORY_REL = "memory/price-monitor-studio.md";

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
const MEMORY_FILE = process.env.PRICE_MONITOR_MEMORY_FILE?.trim()
  ? path.resolve(process.env.PRICE_MONITOR_MEMORY_FILE.trim())
  : path.join(WORKSPACE_ROOT, MEMORY_REL);

const PLATFORM_LABELS = { shopee: "Shopee", tiktok: "TikTok Shop", lazada: "Lazada" };

function defaultState() {
  return {
    version: 1,
    config: {
      platforms: { shopee: true, tiktok: true, lazada: false },
      defaultTolerancePct: 0,
      comparisonRule: "listed_price",
      scanScheduleNote: "Chạy quét theo lệnh hoặc lịch cố định 09:00 & 16:00 hàng ngày",
      zaloAlertBotMention: "@Trợ Lý Báo Cáo & Cảnh Báo Zalo",
      buyerAccountNote: "Chỉ đăng nhập 1 tài khoản mua hàng phụ trong trình duyệt của bot để tra cứu giá — không đăng nhập nick quản trị gian hàng chính.",
      lastScanAt: null,
    },
    skus: [],
    violations: [],
    whitelist: [],
  };
}

function toNum(v, fallback = 0) {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  const cleaned = String(v ?? "").replace(/[^\d.-]/g, "");
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : fallback;
}

function loadState() {
  if (!fs.existsSync(MEMORY_FILE)) return { state: defaultState(), exists: false };
  const raw = fs.readFileSync(MEMORY_FILE, "utf8");
  const match = /```json\s*([\s\S]*?)```/.exec(raw);
  if (!match || !match[1]) return { state: defaultState(), exists: false };
  try {
    const parsed = JSON.parse(match[1]);
    return { state: { ...defaultState(), ...parsed, version: 1 }, exists: true };
  } catch {
    return { state: defaultState(), exists: false };
  }
}

function serialize(state) {
  const activeSkus = (state.skus || []).filter((s) => s.active && !s.demo);
  const realViolations = (state.violations || []).filter((v) => !v.demo);
  const openCritical = realViolations.filter((v) => v.severity === "critical" && v.status !== "resolved").length;
  const openTotal = realViolations.filter((v) => v.status !== "resolved").length;
  const activePlatforms = Object.entries(state.config?.platforms || {})
    .filter(([, on]) => Boolean(on))
    .map(([k]) => PLATFORM_LABELS[k] || k)
    .join(", ");

  return [
    "---",
    "title: Dữ liệu Trung Tâm Giám Sát Phá Giá Sàn TMĐT",
    "aliases: [phá giá, giám sát giá sàn, map, whitelist shop, shopee, tiktok shop, lazada]",
    "---",
    "",
    `- Sàn đang bật giám sát: ${activePlatforms || "Chưa chọn sàn"}`,
    `- Quy tắc so sánh giá: ${
      state.config?.comparisonRule === "after_shop_voucher"
        ? "Giá sau voucher riêng của shop"
        : "Giá niêm yết của shop (chưa trừ voucher trợ giá của sàn)"
    } · Ngưỡng dung sai mặc định: ${state.config?.defaultTolerancePct ?? 0}%`,
    `- Tổng SKU theo dõi: ${activeSkus.length} SKU thật · Whitelist: ${(state.whitelist || []).length} gian hàng`,
    `- Ca phá giá đang mở: ${openTotal} ca (trong đó ${openCritical} ca NGHIÊM TRỌNG >= 15%)`,
    `- Lần quét gần nhất: ${state.config?.lastScanAt ?? "Chưa quét"}`,
    "",
    "```json",
    JSON.stringify({ ...state, version: 1 }, null, 2),
    "```",
    "",
  ].join("\n");
}

function saveState(state) {
  fs.mkdirSync(path.dirname(MEMORY_FILE), { recursive: true, mode: 0o700 });
  const tmp = `${MEMORY_FILE}.tmp.${process.pid}`;
  fs.writeFileSync(tmp, serialize(state), { encoding: "utf8", mode: 0o600 });
  fs.renameSync(tmp, MEMORY_FILE);
}

function parseFlags(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith("--")) {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith("--")) out[key] = true;
      else {
        out[key] = next;
        i++;
      }
    }
  }
  return out;
}

function classifySeverity(diffPct) {
  if (diffPct >= 15) return "critical";
  if (diffPct >= 5) return "medium";
  return "low";
}

function normalizeShop(s) {
  return String(s || "").trim().toLowerCase().replace(/\s+/g, " ");
}

function isWhitelisted(shopName, whitelist, platform) {
  const needle = normalizeShop(shopName);
  if (!needle) return false;
  return (whitelist || []).some((w) => {
    if (platform && w.platform && w.platform !== "all" && w.platform !== platform) return false;
    const target = normalizeShop(w.shopName);
    return target.length > 0 && (needle === target || needle.includes(target));
  });
}

const [cmd, ...rest] = process.argv.slice(2);
if (cmd === "browser-hook") {
  process.stdout.write(fs.readFileSync(path.join(__dirname, "browser-json-hook.js"), "utf8"));
  process.exit(0);
}

const flags = parseFlags(rest);
const { state, exists } = loadState();

if (!cmd || cmd === "summary" || cmd === "read") {
  const activeSkus = state.skus.filter((s) => s.active && !s.demo);
  const open = state.violations.filter((v) => !v.demo && v.status !== "resolved");
  console.log(JSON.stringify({
    memoryFile: MEMORY_FILE,
    exists,
    platforms: state.config.platforms,
    activeRealSkus: activeSkus.length,
    totalSkus: state.skus.length,
    whitelistCount: state.whitelist.length,
    openViolations: open.length,
    criticalOpen: open.filter((v) => v.severity === "critical").length,
    lastScanAt: state.config.lastScanAt,
    ...(cmd === "read" ? { state } : {}),
  }, null, 2));
} else if (cmd === "batch-json" || cmd === "write-json" || cmd === "merge-json") {
  const fileArg = rest.find((a) => !a.startsWith("--"));
  const payload = JSON.parse(fileArg ? fs.readFileSync(fileArg, "utf8") : fs.readFileSync(0, "utf8"));
  if (payload.version === 1 && Array.isArray(payload.skus) && cmd === "write-json") {
    saveState(payload);
    console.log(JSON.stringify({ ok: true, memoryFile: MEMORY_FILE, mode: "overwrite" }, null, 2));
    process.exit(0);
  }
  const nowStr = new Date().toISOString().slice(0, 16).replace("T", " ");
  if (Array.isArray(payload.whitelist)) {
    const wl = payload.replaceWhitelist === true ? [] : [...(state.whitelist || [])];
    payload.whitelist.forEach((w, idx) => {
      const shopName = String(w.shopName || w.name || "").trim();
      if (!shopName) return;
      if (!wl.some((x) => normalizeShop(x.shopName) === normalizeShop(shopName))) {
        wl.push({
          id: String(w.id || `wl-${Date.now().toString(36)}-${idx}`),
          shopName,
          brand: String(w.brand || "Chính hãng"),
          platform: ["all", "shopee", "tiktok", "lazada"].includes(w.platform) ? w.platform : "all",
          role: w.role === "dealer" ? "dealer" : "official",
          note: String(w.note || ""),
        });
      }
    });
    state.whitelist = wl;
  }
  if (Array.isArray(payload.skus)) {
    const skus = payload.replaceSkus === true ? [] : (state.skus || []).filter((s) => !s.demo);
    const byName = new Map(skus.map((s, i) => [normalizeShop(s.name), i]));
    payload.skus.forEach((s, idx) => {
      const name = String(s.name || s.productName || "").trim();
      const floorPrice = Math.max(0, Math.round(toNum(s.floorPrice ?? s.floor, 0)));
      if (!name || floorPrice <= 0) return;
      const entry = {
        id: String(s.id || `sku-${Date.now().toString(36)}-${idx}`),
        brand: String(s.brand || "Chính hãng"),
        name,
        skuCode: s.skuCode ? String(s.skuCode).trim().toUpperCase() : undefined,
        keywords: String(s.keywords || name).trim(),
        floorPrice,
        tolerancePct: Math.max(0, toNum(s.tolerancePct ?? state.config.defaultTolerancePct, 0)),
        active: s.active !== false,
      };
      const k = normalizeShop(name);
      if (byName.has(k)) skus[byName.get(k)] = { ...skus[byName.get(k)], ...entry, id: skus[byName.get(k)].id };
      else {
        byName.set(k, skus.length);
        skus.push(entry);
      }
    });
    state.skus = skus;
  }
  let skippedWhitelisted = 0;
  let addedViolations = 0;
  if (Array.isArray(payload.violations)) {
    const vios = payload.replaceViolations === true ? [] : (state.violations || []).filter((v) => !v.demo);
    payload.violations.forEach((v, idx) => {
      const platform = String(v.platform || "shopee").toLowerCase();
      const shopName = String(v.shopName || v.shop || "").trim();
      const productName = String(v.productName || v.product || "").trim();
      const listedPrice = Math.max(0, Math.round(toNum(v.listedPrice ?? v.listed, 0)));
      const floorPrice = Math.max(0, Math.round(toNum(v.floorPrice ?? v.floor, 0)));
      if (!shopName || !productName || listedPrice <= 0 || floorPrice <= 0 || listedPrice >= floorPrice) return;
      if (isWhitelisted(shopName, state.whitelist, platform)) {
        skippedWhitelisted++;
        return;
      }
      const diffAmount = Math.max(0, floorPrice - listedPrice);
      const diffPct = Math.round((diffAmount / floorPrice) * 1000) / 10;
      vios.unshift({
        id: String(v.id || `vio-${Date.now().toString(36)}-${idx}`),
        detectedAt: String(v.detectedAt || nowStr),
        platform,
        brand: String(v.brand || "Chính hãng"),
        productName,
        shopName,
        listedPrice,
        floorPrice,
        diffAmount,
        diffPct,
        severity: classifySeverity(diffPct),
        productUrl: String(v.productUrl || v.url || ""),
        evidenceImage: String(v.evidenceImage || v.evidence || ""),
        note: String(v.note || ""),
        status: "new",
        zaloAlerted: false,
      });
      addedViolations++;
    });
    state.violations = vios;
    state.config.lastScanAt = nowStr;
  }
  saveState(state);
  console.log(JSON.stringify({ ok: true, memoryFile: MEMORY_FILE, addedViolations, skippedWhitelisted, counts: { skus: state.skus.length, violations: state.violations.length } }, null, 2));
} else if (cmd === "import-csv") {
  const csvPath = rest.find((a) => !a.startsWith("--"));
  if (!csvPath || !fs.existsSync(csvPath)) throw new Error("Truyền đường dẫn CSV/TSV hợp lệ: import-csv <path>");
  const lines = fs.readFileSync(csvPath, "utf8").replace(/^\uFEFF/, "").trim().split(/\r?\n/);
  const delim = (lines[0] || "").includes("\t") ? "\t" : (lines[0] || "").includes(";") ? ";" : ",";
  const headers = (lines[0] || "").split(delim).map((h) => h.replace(/^"|"$/g, "").trim().toLowerCase());
  const skus = (state.skus || []).filter((s) => !s.demo);
  const byName = new Map(skus.map((s, i) => [normalizeShop(s.name), i]));
  let imported = 0;
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(delim).map((c) => c.replace(/^"|"$/g, "").trim());
    const r = {};
    headers.forEach((h, idx) => { r[h] = cols[idx] || ""; });
    const name = r["tên sản phẩm"] || r["product name"] || r["name"] || "";
    const floorPrice = Math.max(0, Math.round(toNum(r["giá sàn"] || r["giá tối thiểu"] || r["floor"] || r["map"] || r["price"], 0)));
    if (!name || floorPrice <= 0) continue;
    const entry = {
      id: `sku-csv-${i}`,
      brand: r["thương hiệu"] || r["brand"] || "Chính hãng",
      name,
      skuCode: r["mã sku"] || r["sku"] || undefined,
      keywords: r["từ khóa"] || r["keywords"] || name,
      floorPrice,
      tolerancePct: Math.max(0, toNum(r["dung sai"] || r["tolerance"], state.config.defaultTolerancePct ?? 0)),
      active: true,
    };
    const k = normalizeShop(name);
    if (byName.has(k)) skus[byName.get(k)] = { ...skus[byName.get(k)], ...entry, id: skus[byName.get(k)].id };
    else {
      byName.set(k, skus.length);
      skus.push(entry);
    }
    imported++;
  }
  state.skus = skus;
  saveState(state);
  console.log(JSON.stringify({ ok: true, memoryFile: MEMORY_FILE, importedSkus: imported, totalSkus: skus.length }, null, 2));
} else if (cmd === "list-skus") {
  console.log(JSON.stringify(state.skus.filter((s) => s.active && !s.demo), null, 2));
} else if (cmd === "list-whitelist") {
  console.log(JSON.stringify(state.whitelist, null, 2));
} else if (cmd === "upsert-sku") {
  const name = String(flags.name || "").trim();
  const floorPrice = Math.max(0, Math.round(Number(flags.floor || 0)));
  if (!name || floorPrice <= 0) {
    console.error("Missing --name or positive --floor");
    process.exit(1);
  }
  const brand = String(flags.brand || "Chính hãng");
  const keywords = String(flags.keywords || name).trim();
  const tolerancePct = Math.max(0, Number(flags.tolerance ?? state.config.defaultTolerancePct ?? 0));
  const skuCode = flags["sku-code"] ? String(flags["sku-code"]).trim().toUpperCase() : undefined;
  const idx = state.skus.findIndex((s) => normalizeShop(s.name) === normalizeShop(name));
  const entry = {
    id: idx >= 0 ? state.skus[idx].id : `sku-${Date.now().toString(36)}`,
    brand,
    name,
    skuCode,
    keywords,
    floorPrice,
    tolerancePct,
    active: true,
  };
  if (idx >= 0) state.skus[idx] = entry;
  else state.skus.unshift(entry);
  saveState(state);
  console.log(JSON.stringify({ saved: entry }, null, 2));
} else if (cmd === "add-violation") {
  const platform = String(flags.platform || "shopee").toLowerCase();
  const shopName = String(flags.shop || "").trim();
  const productName = String(flags.product || "").trim();
  const listedPrice = Math.max(0, Math.round(Number(flags.listed || 0)));
  const floorPrice = Math.max(0, Math.round(Number(flags.floor || 0)));
  if (!shopName || !productName || listedPrice <= 0 || floorPrice <= 0) {
    console.error("Missing --shop, --product, --listed, or --floor");
    process.exit(1);
  }
  if (isWhitelisted(shopName, state.whitelist, platform)) {
    console.log(JSON.stringify({ skipped: true, reason: "whitelisted", shopName }));
    process.exit(0);
  }
  const diffAmount = Math.max(0, floorPrice - listedPrice);
  const diffPct = Math.round((diffAmount / floorPrice) * 1000) / 10;
  const nowStr = new Date().toISOString().slice(0, 16).replace("T", " ");
  const record = {
    id: `vio-${Date.now().toString(36)}`,
    detectedAt: nowStr,
    platform,
    brand: String(flags.brand || "Chính hãng"),
    productName,
    shopName,
    listedPrice,
    floorPrice,
    diffAmount,
    diffPct,
    severity: classifySeverity(diffPct),
    productUrl: String(flags.url || ""),
    evidenceImage: flags.evidence ? String(flags.evidence) : "",
    note: flags.note ? String(flags.note) : "",
    status: "new",
    zaloAlerted: false,
  };
  state.violations = state.violations.filter((v) => !v.demo);
  state.violations.unshift(record);
  state.config.lastScanAt = nowStr;
  saveState(state);
  console.log(JSON.stringify({ added: record }, null, 2));
} else if (cmd === "mark-alerted") {
  const id = flags.id ? String(flags.id) : null;
  let updated = 0;
  state.violations = state.violations.map((v) => {
    if ((id && v.id === id) || (flags["all-open"] && !v.demo && v.status === "new")) {
      updated++;
      return { ...v, status: "warned", zaloAlerted: true };
    }
    return v;
  });
  saveState(state);
  console.log(JSON.stringify({ updated }));
} else if (cmd === "clear-demo") {
  state.skus = state.skus.filter((s) => !s.demo);
  state.violations = state.violations.filter((v) => !v.demo);
  saveState(state);
  console.log(JSON.stringify({ clearedDemo: true }));
} else {
  console.error("Unknown command:", cmd);
  process.exit(1);
}
