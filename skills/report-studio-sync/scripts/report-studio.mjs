#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const MEMORY_REL = "memory/report-studio.md";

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
const filePath = process.env.REPORT_MEMORY_FILE?.trim()
  ? path.resolve(process.env.REPORT_MEMORY_FILE.trim())
  : path.join(WORKSPACE_ROOT, MEMORY_REL);

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function defaultState() {
  return {
    version: 1,
    metrics: {
      reportDate: todayIso(),
      grossGmv: null,
      cancelReturnGmv: null,
      avg7dNetGmv: null,
      ordersCount: null,
      conversionRatePct: null,
      avg7dCrPct: null,
      adsSpend: null,
      cogsPct: 35,
      platformAndAffiliateFeePct: 20,
      cirCeilingPct: 15,
    },
    sources: [
      { id: "live", label: "Livestream", pct: 0 },
      { id: "video", label: "Video ngắn", pct: 0 },
      { id: "search", label: "Tìm kiếm / Gian hàng", pct: 0 },
      { id: "ads", label: "Quảng cáo", pct: 0 },
      { id: "affiliate", label: "KOC / Affiliate", pct: 0 },
    ],
    roomNotes: {
      kocSummary: "CHƯA CÓ DỮ LIỆU",
      warehouseSummary: "CHƯA CÓ DỮ LIỆU",
      cskhSummary: "CHƯA CÓ DỮ LIỆU",
    },
    health: {
      shopRating: null,
      penaltyPoints: 0,
      lateDispatchPct: 0,
      cancelOrNfrPct: 0,
      negativeReviewOrReturnPct: 0,
      chatResponsePct: 0,
      newBadReviewsToday: 0,
    },
    skuMovers: [],
    actions: [],
    history: [],
  };
}

function formatVnd(val) {
  if (val === null || val === undefined || !Number.isFinite(Number(val))) return "CHƯA CÓ DỮ LIỆU";
  return `${Math.round(Number(val)).toLocaleString("vi-VN")} ₫`;
}

function round1(val) {
  return Math.round(val * 10) / 10;
}

function computeFinancial(m = {}) {
  const gross = m.grossGmv === null || m.grossGmv === undefined ? null : Math.max(0, Number(m.grossGmv));
  const cancel = m.cancelReturnGmv === null || m.cancelReturnGmv === undefined ? 0 : Math.max(0, Number(m.cancelReturnGmv));
  const netGmv = gross !== null ? Math.max(0, gross - cancel) : null;
  const vs7dPct = netGmv !== null && m.avg7dNetGmv != null && Number(m.avg7dNetGmv) > 0
    ? round1(((netGmv - Number(m.avg7dNetGmv)) / Number(m.avg7dNetGmv)) * 100)
    : null;
  const ads = m.adsSpend === null || m.adsSpend === undefined ? null : Math.max(0, Number(m.adsSpend));
  const cirPct = netGmv !== null && netGmv > 0 && ads !== null ? round1((ads / netGmv) * 100) : null;
  const tacosPct = gross !== null && gross > 0 && ads !== null ? round1((ads / gross) * 100) : null;
  const mer = netGmv !== null && ads !== null && ads > 0 ? Math.round((netGmv / ads) * 100) / 100 : null;
  const cogsAmount = netGmv !== null ? Math.round((netGmv * Math.max(0, Number(m.cogsPct || 35))) / 100) : null;
  const feeAmount = netGmv !== null ? Math.round((netGmv * Math.max(0, Number(m.platformAndAffiliateFeePct || 20))) / 100) : null;
  const estimatedNetProfit = netGmv !== null && cogsAmount !== null && feeAmount !== null
    ? Math.round(netGmv - cogsAmount - feeAmount - (ads ?? 0))
    : null;
  const netMarginPct = netGmv !== null && netGmv > 0 && estimatedNetProfit !== null
    ? round1((estimatedNetProfit / netGmv) * 100)
    : null;
  return { netGmv, vs7dPct, cirPct, tacosPct, mer, cogsAmount, feeAmount, estimatedNetProfit, netMarginPct };
}

function evaluateStatus(state, fin, platform = "tiktok") {
  if (fin.netGmv === null && state.metrics?.ordersCount === null) {
    return {
      tone: "no_data",
      label: "CHƯA CÓ DỮ LIỆU SÀN",
      bottleneck: "Chưa có số liệu từ Seller Center — cần bấm Tổng hợp số liệu hoặc đăng nhập trình duyệt gian hàng.",
    };
  }
  const alerts = [];
  const watches = [];
  const h = state.health || {};
  const m = state.metrics || {};
  const cancelCeiling = platform === "shopee" ? 2 : 1;
  const chatTarget = platform === "shopee" ? 90 : 95;

  if (fin.estimatedNetProfit !== null && fin.estimatedNetProfit < 0) alerts.push(`Lỗ ròng ước tính ngày (${formatVnd(fin.estimatedNetProfit)})`);
  if (Number(h.penaltyPoints || 0) > 0) alerts.push(`${platform === "shopee" ? "Điểm Sao Quả Tạ" : "Điểm vi phạm sàn"} phát sinh (${h.penaltyPoints} điểm)`);
  if (Number(h.lateDispatchPct || 0) >= 2) alerts.push(`Tỷ lệ giao trễ ${h.lateDispatchPct}% chạm ngưỡng phạt (>= 2%)`);
  if (Number(h.cancelOrNfrPct || 0) >= cancelCeiling) alerts.push(`Tỷ lệ hủy/lỗi shop ${h.cancelOrNfrPct}% chạm trần (>= ${cancelCeiling}%)`);

  const effPct = platform === "shopee" ? fin.tacosPct : fin.cirPct;
  const effName = platform === "shopee" ? "TACOS" : "CIR";
  if (effPct !== null && effPct > Number(m.cirCeilingPct || 15)) {
    const msg = `${effName} ${effPct}% vượt trần cho phép (${m.cirCeilingPct}%)`;
    if (effPct >= Number(m.cirCeilingPct || 15) + 5) alerts.push(msg);
    else watches.push(msg);
  }
  if (fin.vs7dPct !== null && fin.vs7dPct <= -20) watches.push(`Net GMV giảm ${fin.vs7dPct}% so với TB 7 ngày`);
  const lowDoi = (state.skuMovers || []).filter((s) => s.doiDays !== null && Number(s.doiDays) < 7);
  if (lowDoi.length > 0) watches.push(`${lowDoi.length} SKU chủ lực có tồn khả dụng DOI < 7 ngày`);
  if (Number(h.chatResponsePct || 0) > 0 && Number(h.chatResponsePct) < chatTarget) watches.push(`Tỷ lệ phản hồi Chat ${h.chatResponsePct}% thấp hơn chuẩn ${chatTarget}%`);
  if (Number(h.newBadReviewsToday || 0) > 0) watches.push(`Phát sinh ${h.newBadReviewsToday} đánh giá 1-2 sao mới cần xử lý`);

  if (alerts.length > 0) return { tone: "alert", label: "ĐỎ · CẦN CAN THIỆP", bottleneck: alerts[0] };
  if (watches.length > 0) return { tone: "watch", label: "VÀNG · CẦN THEO DÕI", bottleneck: watches[0] };
  return { tone: "good", label: "XANH · VẬN HÀNH TỐT", bottleneck: "Các chỉ số tài chính, chi phí Ads và sức khỏe gian hàng đều trong ngưỡng an toàn." };
}

function formatZaloBulletin(state, platform = "tiktok") {
  const deptMentions = platform === "shopee"
    ? { ads: "Bộ phận Quảng Cáo Shopee", koc: "Bộ phận Book KOC Shopee", warehouse: "Bộ phận Kho Vận Shopee", cskh: "Bộ phận CSKH Shopee" }
    : { ads: "Bộ phận Quảng Cáo TikTok", koc: "Bộ phận Book KOC TikTok", warehouse: "Bộ phận Kho Vận TikTok", cskh: "Bộ phận CSKH TikTok" };
  const fin = computeFinancial(state.metrics);
  const st = evaluateStatus(state, fin, platform);
  const emoji = st.tone === "alert" ? "🔴" : st.tone === "watch" ? "🟡" : st.tone === "good" ? "🟢" : "⚪";
  const gmvStr = fin.netGmv !== null ? formatVnd(fin.netGmv) : "CHƯA CÓ DỮ LIỆU";
  const vs7dStr = fin.vs7dPct !== null ? ` (${fin.vs7dPct >= 0 ? "+" : ""}${fin.vs7dPct}% vs TB 7 ngày)` : "";
  const ordStr = state.metrics?.ordersCount != null ? `${state.metrics.ordersCount} đơn` : "CHƯA CÓ DỮ LIỆU";
  const adsStr = state.metrics?.adsSpend != null ? formatVnd(state.metrics.adsSpend) : "CHƯA CÓ DỮ LIỆU";
  const effStr = platform === "shopee"
    ? `TACOS: ${fin.tacosPct !== null ? `${fin.tacosPct}%` : "—"}`
    : `CIR: ${fin.cirPct !== null ? `${fin.cirPct}%` : "—"} | MER: ${fin.mer !== null ? `${fin.mer}x` : "—"}`;
  const profitStr = fin.estimatedNetProfit !== null ? `${formatVnd(fin.estimatedNetProfit)} (${fin.netMarginPct ?? 0}%)` : "CHƯA CÓ DỮ LIỆU";
  const rn = state.roomNotes || {};
  const topActions = (state.actions || []).slice(0, 3).map((a, i) => `${i + 1}. [${a.priority}] ${deptMentions[a.targetDept] || a.targetDept}: ${a.task}`);
  const chanLabel = platform === "shopee" ? "Gian hàng Shopee" : "Gian hàng TikTok Shop";

  return [
    `📊 BẢN TIN 60 GIÂY — ${chanLabel} (${state.metrics?.reportDate || todayIso()})`,
    `${emoji} Trạng thái: ${st.label}`,
    `• Net GMV: ${gmvStr}${vs7dStr} | ${ordStr}`,
    `• Chi Ads: ${adsStr} | ${effStr}`,
    `• Lãi ròng ước tính: ${profitStr}`,
    `• KOC: ${rn.kocSummary || "CHƯA CÓ DỮ LIỆU"}`,
    `• Kho/CSKH: ${rn.warehouseSummary || "CHƯA CÓ DỮ LIỆU"} | ${rn.cskhSummary || "CHƯA CÓ DỮ LIỆU"}`,
    `🎯 Điểm nghẽn số 1: ${st.bottleneck}`,
    ...(topActions.length > 0 ? ["👉 Ưu tiên xử lý ngay:", ...topActions] : []),
  ].join("\n");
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
  return m?.[1]?.trim() || "Dữ liệu Bảng Báo Cáo Điều Hành 60s";
}

function writeDoc(docTitle, state, platform = "tiktok") {
  state.version = 1;
  state.metrics = { ...defaultState().metrics, ...(state.metrics || {}) };
  state.sources = state.sources || defaultState().sources;
  state.roomNotes = { ...defaultState().roomNotes, ...(state.roomNotes || {}) };
  state.health = { ...defaultState().health, ...(state.health || {}) };
  state.skuMovers = state.skuMovers || [];
  state.actions = state.actions || [];
  state.history = state.history || [];

  const fin = computeFinancial(state.metrics);
  const st = evaluateStatus(state, fin, platform);
  const netStr = fin.netGmv !== null ? formatVnd(fin.netGmv) : "CHƯA CÓ DỮ LIỆU";
  const ordStr = state.metrics.ordersCount != null ? `${state.metrics.ordersCount} đơn` : "CHƯA CÓ DỮ LIỆU";
  const adsStr = state.metrics.adsSpend != null ? formatVnd(state.metrics.adsSpend) : "CHƯA CÓ DỮ LIỆU";
  const profitStr = fin.estimatedNetProfit !== null ? formatVnd(fin.estimatedNetProfit) : "CHƯA CÓ DỮ LIỆU";

  const md = [
    "---",
    `title: ${docTitle}`,
    "aliases: [báo cáo ngày, bản tin 60 giây, net gmv, cir, tacos, mer, lãi ròng, sao quả tạ, account health]",
    "---",
    "",
    `- Ngày báo cáo: ${state.metrics.reportDate} · Trạng thái: ${st.label}`,
    `- Tài chính ngày: Net GMV ${netStr} · ${ordStr} · Chi Ads ${adsStr} · Lãi ròng ước tính ${profitStr}`,
    `- Phối hợp phòng: KOC (${state.roomNotes.kocSummary}) · Kho (${state.roomNotes.warehouseSummary}) · CSKH (${state.roomNotes.cskhSummary})`,
    `- Điểm nghẽn ưu tiên: ${st.bottleneck}`,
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
function parseNullableNum(raw, prev) {
  if (raw === undefined || raw === "") return prev;
  const s = String(raw).trim().toLowerCase();
  if (s === "null" || s === "none" || s === "na" || s === "chua_co") return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : prev;
}

if (cmd === "browser-hook") {
  process.stdout.write(fs.readFileSync(path.join(__dirname, "browser-json-hook.js"), "utf8"));
  process.exit(0);
}

const { raw, state, exists } = readDoc();
const docTitle = parseTitle(raw);
const platform = getFlag("platform", "") === "shopee" || raw.toLowerCase().includes("shopee") ? "shopee" : "tiktok";

if (!cmd || cmd === "summary" || cmd === "read") {
  const fin = computeFinancial(state.metrics);
  const st = evaluateStatus(state, fin, platform);
  console.log(JSON.stringify({
    memoryFile: filePath,
    exists,
    platform,
    status: st,
    metrics: state.metrics,
    financial: fin,
    roomNotes: state.roomNotes,
    health: state.health,
    counts: {
      skuMovers: (state.skuMovers || []).length,
      actions: (state.actions || []).length,
      history: (state.history || []).length,
    },
    ...(cmd === "read" ? { state } : {}),
  }, null, 2));
} else if (cmd === "batch-json" || cmd === "write-json" || cmd === "merge-json") {
  const fileArg = args.find((a) => !a.startsWith("--"));
  const payload = JSON.parse(fileArg ? fs.readFileSync(fileArg, "utf8") : fs.readFileSync(0, "utf8"));
  if (payload.version === 1 && payload.metrics && cmd === "write-json") {
    writeDoc(docTitle, payload, platform);
    console.log(JSON.stringify({ ok: true, memoryFile: filePath, mode: "overwrite" }, null, 2));
    process.exit(0);
  }
  if (payload.metrics && typeof payload.metrics === "object") {
    state.metrics = { ...state.metrics, ...payload.metrics };
    delete state.metrics.demo;
  }
  if (payload.health && typeof payload.health === "object") {
    state.health = { ...state.health, ...payload.health };
  }
  if (payload.roomNotes && typeof payload.roomNotes === "object") {
    state.roomNotes = { ...state.roomNotes, ...payload.roomNotes };
  }
  if (Array.isArray(payload.sources)) state.sources = payload.sources;
  if (Array.isArray(payload.skuMovers)) state.skuMovers = payload.skuMovers;
  if (Array.isArray(payload.actions)) state.actions = payload.actions;
  if (payload.saveHistory === true) {
    const fin = computeFinancial(state.metrics);
    const st = evaluateStatus(state, fin, platform);
    const effPct = platform === "shopee" ? fin.tacosPct : fin.cirPct;
    const snap = {
      date: state.metrics.reportDate,
      tone: st.tone,
      netGmv: fin.netGmv,
      ordersCount: state.metrics.ordersCount,
      adsSpend: state.metrics.adsSpend,
      cirOrTacosPct: effPct,
      estimatedNetProfit: fin.estimatedNetProfit,
      headline: st.bottleneck,
    };
    state.history = [snap, ...(state.history || []).filter((h) => h.date !== snap.date)].slice(0, 30);
  }
  writeDoc(docTitle, state, platform);
  console.log(JSON.stringify({ ok: true, memoryFile: filePath, financial: computeFinancial(state.metrics) }, null, 2));
} else if (cmd === "zalo-text") {
  console.log(formatZaloBulletin(state, platform));
} else if (cmd === "clear-demo") {
  delete state.metrics.demo;
  state.metrics.grossGmv = null;
  state.metrics.cancelReturnGmv = null;
  state.metrics.avg7dNetGmv = null;
  state.metrics.ordersCount = null;
  state.metrics.conversionRatePct = null;
  state.metrics.avg7dCrPct = null;
  state.metrics.adsSpend = null;
  state.sources = (state.sources || []).map((s) => ({ ...s, pct: 0 }));
  state.skuMovers = (state.skuMovers || []).filter((s) => !s.demo);
  state.actions = (state.actions || []).filter((a) => !a.demo);
  state.health.shopRating = null;
  writeDoc(docTitle, state, platform);
  console.log(JSON.stringify({ ok: true, memoryFile: filePath, clearedDemo: true }, null, 2));
} else if (cmd === "set-metrics") {
  const m = state.metrics || {};
  if (hasFlag("date")) m.reportDate = getFlag("date", m.reportDate);
  if (hasFlag("gross")) m.grossGmv = parseNullableNum(getFlag("gross"), m.grossGmv);
  if (hasFlag("cancel")) m.cancelReturnGmv = parseNullableNum(getFlag("cancel"), m.cancelReturnGmv);
  if (hasFlag("avg7d")) m.avg7dNetGmv = parseNullableNum(getFlag("avg7d"), m.avg7dNetGmv);
  if (hasFlag("orders")) m.ordersCount = parseNullableNum(getFlag("orders"), m.ordersCount);
  if (hasFlag("cr")) m.conversionRatePct = parseNullableNum(getFlag("cr"), m.conversionRatePct);
  if (hasFlag("avg7d-cr")) m.avg7dCrPct = parseNullableNum(getFlag("avg7d-cr"), m.avg7dCrPct);
  if (hasFlag("ads")) m.adsSpend = parseNullableNum(getFlag("ads"), m.adsSpend);
  if (hasFlag("cogs-pct")) m.cogsPct = Number(getFlag("cogs-pct", String(m.cogsPct ?? 35))) || m.cogsPct;
  if (hasFlag("fee-pct")) m.platformAndAffiliateFeePct = Number(getFlag("fee-pct", String(m.platformAndAffiliateFeePct ?? 20))) || m.platformAndAffiliateFeePct;
  if (hasFlag("cir-ceiling")) m.cirCeilingPct = Number(getFlag("cir-ceiling", String(m.cirCeilingPct ?? 15))) || m.cirCeilingPct;
  if (getFlag("keep-demo", "false") !== "true") delete m.demo;
  state.metrics = m;
  writeDoc(docTitle, state, platform);
  console.log(JSON.stringify({ ok: true, memoryFile: filePath, metrics: state.metrics, financial: computeFinancial(state.metrics) }, null, 2));
} else if (cmd === "set-sources") {
  const pairs = getFlag("pairs", "");
  if (pairs) {
    const map = new Map();
    for (const part of pairs.split(",")) {
      const [k, v] = part.split("=");
      if (k && v !== undefined) map.set(k.trim(), Math.max(0, Math.min(100, Number(v) || 0)));
    }
    state.sources = (state.sources || []).map((s) => (map.has(s.id) ? { ...s, pct: map.get(s.id) } : s));
  } else if (hasFlag("id") && hasFlag("pct")) {
    const targetId = getFlag("id");
    const pct = Math.max(0, Math.min(100, Number(getFlag("pct")) || 0));
    state.sources = (state.sources || []).map((s) => (s.id === targetId ? { ...s, pct } : s));
  }
  writeDoc(docTitle, state, platform);
  console.log(JSON.stringify({ ok: true, memoryFile: filePath, sources: state.sources }, null, 2));
} else if (cmd === "set-room-notes") {
  state.roomNotes = state.roomNotes || {};
  if (hasFlag("koc")) state.roomNotes.kocSummary = getFlag("koc");
  if (hasFlag("warehouse")) state.roomNotes.warehouseSummary = getFlag("warehouse");
  if (hasFlag("cskh")) state.roomNotes.cskhSummary = getFlag("cskh");
  writeDoc(docTitle, state, platform);
  console.log(JSON.stringify({ ok: true, memoryFile: filePath, roomNotes: state.roomNotes }, null, 2));
} else if (cmd === "set-health") {
  const h = state.health || {};
  if (hasFlag("rating")) h.shopRating = parseNullableNum(getFlag("rating"), h.shopRating);
  if (hasFlag("penalty")) h.penaltyPoints = Math.max(0, Number(getFlag("penalty")) || 0);
  if (hasFlag("late")) h.lateDispatchPct = Math.max(0, Number(getFlag("late")) || 0);
  if (hasFlag("cancel")) h.cancelOrNfrPct = Math.max(0, Number(getFlag("cancel")) || 0);
  if (hasFlag("nrr")) h.negativeReviewOrReturnPct = Math.max(0, Number(getFlag("nrr")) || 0);
  if (hasFlag("chat")) h.chatResponsePct = Math.max(0, Math.min(100, Number(getFlag("chat")) || 0));
  if (hasFlag("bad-reviews")) h.newBadReviewsToday = Math.max(0, Number(getFlag("bad-reviews")) || 0);
  state.health = h;
  writeDoc(docTitle, state, platform);
  console.log(JSON.stringify({ ok: true, memoryFile: filePath, health: state.health }, null, 2));
} else if (cmd === "upsert-sku") {
  const name = getFlag("name", "").trim();
  if (!name) throw new Error("Thiếu --name 'Tên SKU'");
  const list = (state.skuMovers || []).filter((s) => !s.demo);
  const idx = list.findIndex((s) => (s.skuName || "").toLowerCase() === name.toLowerCase());
  const prev = idx >= 0 ? list[idx] : null;
  const entry = {
    id: prev?.id || `sku-${Date.now().toString(36)}`,
    skuName: name,
    ordersToday: Math.max(0, Number(getFlag("today", String(prev?.ordersToday ?? 0))) || 0),
    ordersAvg7d: Math.max(0, Number(getFlag("avg7d", String(prev?.ordersAvg7d ?? 0))) || 0),
    doiDays: hasFlag("doi") ? parseNullableNum(getFlag("doi"), prev?.doiDays ?? null) : (prev?.doiDays ?? null),
    note: getFlag("note", prev?.note || "Bot cập nhật từ Seller Center"),
  };
  if (idx >= 0) list[idx] = entry;
  else list.unshift(entry);
  state.skuMovers = list;
  writeDoc(docTitle, state, platform);
  console.log(JSON.stringify({ ok: true, memoryFile: filePath, sku: entry }, null, 2));
} else if (cmd === "remove-sku") {
  const name = getFlag("name", "").trim().toLowerCase();
  if (!name) throw new Error("Thiếu --name");
  const before = (state.skuMovers || []).length;
  state.skuMovers = (state.skuMovers || []).filter((s) => (s.skuName || "").toLowerCase() !== name);
  writeDoc(docTitle, state, platform);
  console.log(JSON.stringify({ ok: true, memoryFile: filePath, removed: before - state.skuMovers.length }, null, 2));
} else if (cmd === "upsert-action") {
  const task = getFlag("task", "").trim();
  if (!task) throw new Error("Thiếu --task 'Nội dung việc cần giao'");
  const id = getFlag("id", "").trim();
  const priority = ["P0", "P1", "P2"].includes(getFlag("priority", "P1")) ? getFlag("priority", "P1") : "P1";
  const dept = ["ads", "koc", "warehouse", "cskh"].includes(getFlag("dept", "ads")) ? getFlag("dept", "ads") : "ads";
  const list = (state.actions || []).filter((a) => !a.demo);
  const idx = id ? list.findIndex((a) => a.id === id) : list.findIndex((a) => (a.task || "").toLowerCase() === task.toLowerCase());
  const prev = idx >= 0 ? list[idx] : null;
  const entry = { id: id || prev?.id || `act-${Date.now().toString(36)}`, priority, targetDept: dept, task, dispatched: prev?.dispatched || false };
  if (idx >= 0) list[idx] = entry;
  else list.unshift(entry);
  state.actions = list;
  writeDoc(docTitle, state, platform);
  console.log(JSON.stringify({ ok: true, memoryFile: filePath, action: entry }, null, 2));
} else if (cmd === "remove-action") {
  const id = getFlag("id", "").trim();
  const task = getFlag("task", "").trim().toLowerCase();
  if (!id && !task) throw new Error("Thiếu --id hoặc --task");
  const before = (state.actions || []).length;
  state.actions = (state.actions || []).filter((a) => (id ? a.id !== id : (a.task || "").toLowerCase() !== task));
  writeDoc(docTitle, state, platform);
  console.log(JSON.stringify({ ok: true, memoryFile: filePath, removed: before - state.actions.length }, null, 2));
} else if (cmd === "save-history") {
  const fin = computeFinancial(state.metrics);
  const st = evaluateStatus(state, fin, platform);
  const effPct = platform === "shopee" ? fin.tacosPct : fin.cirPct;
  const snap = {
    date: state.metrics.reportDate,
    tone: st.tone,
    netGmv: fin.netGmv,
    ordersCount: state.metrics.ordersCount,
    adsSpend: state.metrics.adsSpend,
    cirOrTacosPct: effPct,
    estimatedNetProfit: fin.estimatedNetProfit,
    headline: st.bottleneck,
  };
  state.history = [snap, ...(state.history || []).filter((h) => h.date !== snap.date)].slice(0, 30);
  writeDoc(docTitle, state, platform);
  console.log(JSON.stringify({ ok: true, memoryFile: filePath, snapshot: snap, historyCount: state.history.length }, null, 2));
} else if (cmd === "remove-history") {
  const date = getFlag("date", "").trim();
  if (!date) throw new Error("Thiếu --date");
  const before = (state.history || []).length;
  state.history = (state.history || []).filter((h) => h.date !== date);
  writeDoc(docTitle, state, platform);
  console.log(JSON.stringify({ ok: true, memoryFile: filePath, removed: before - state.history.length }, null, 2));
} else {
  throw new Error(`Lệnh không hợp lệ: ${cmd}`);
}
