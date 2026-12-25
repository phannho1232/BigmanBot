#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const MEMORY_REL = "memory/ads-studio.md";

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
const filePath = process.env.ADS_MEMORY_FILE?.trim()
  ? path.resolve(process.env.ADS_MEMORY_FILE.trim())
  : path.join(WORKSPACE_ROOT, MEMORY_REL);

const DEFAULT_FIREWALL =
  "KỶ LUẬT QUẢNG CÁO SÀN & TƯỜNG LỬA VÙNG B (KHÓA CỨNG): (1) Draft-First: AI chỉ kiểm toán và lưu Bản nháp ngân sách, Target ROI & chiến dịch khuyến mãi sàn, chờ chủ shop duyệt trước khi áp dụng. (2) Không tăng ngân sách cho SKU tồn kho thấp dưới ngưỡng an toàn. (3) Không cam kết phóng đại sai sự thật, không dùng video dính watermark sàn đối thủ và cấm chèn SĐT, Zalo, FB, link ngoài hoặc mã QR riêng.";

const MANDATORY_TPBVSK_DISCLAIMER =
  "Thực phẩm này không phải là thuốc và không có tác dụng thay thế thuốc chữa bệnh.";

function defaultState() {
  return {
    version: 1,
    selectedBreakEvenSkuId: "",
    wallet: { balanceVnd: null, lowBalanceAlertVnd: 500000, updatedAt: "" },
    skus: [],
    campaigns: [],
    videoQueue: [],
    sparkCodes: [],
    keywords: [],
    discoveryPlacements: [
      { id: "disc-similar", label: "Sản phẩm tương tự", enabled: true, bidAdjustPct: 0, cirPct: 0, note: "" },
      { id: "disc-daily", label: "Gợi ý hôm nay", enabled: true, bidAdjustPct: 0, cirPct: 0, note: "" },
      { id: "disc-you-may-like", label: "Có thể bạn cũng thích", enabled: false, bidAdjustPct: 0, cirPct: 0, note: "" },
    ],
    listingReadiness: { ratingOk: true, reviewsCountOk: true, priceCompetitiveOk: true, stockBufferOk: true, frameAndVoucherOk: true },
    promoCampaigns: [],
    budget: {
      dailyBudgetCapVnd: 1500000,
      totalShopNetGmvVnd: 10000000,
      core70Pct: 70,
      scale20Pct: 20,
      test10Pct: 10,
      targetCirOrTacosPct: 15,
      doubleDayBoostMode: false,
      customCampaignNote: "",
    },
  };
}

function vnWordsRe(pattern) {
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:${pattern})(?![\\p{L}\\p{N}])`, "iu");
}

const PHONE_RE = /(?:(?:\+?84|0)\s*(?:3|5|7|8|9)(?:[\s.-]*\d){8})(?!\d)/;
const OFF_PLATFORM_RE = vnWordsRe("zalo|zl|facebook|fanpage|fb\\.com|messenger|telegram|viber|whatsapp|chuyển\\s*khoản\\s*riêng|stk\\s*cá\\s*nhân|quét\\s*qr\\s*riêng");
const EXTERNAL_URL_RE = /https?:\/\/(?![^\s]*(?:tiktok\.com|shopee\.vn))[^\s]+/i;
const TIKTOK_RIVAL_RE = vnWordsRe("shopee|lazada|tiki|sendo");
const SHOPEE_RIVAL_RE = vnWordsRe("tiktok|tik\\s*tok|lazada|tiki|sendo");

const COSMETICS_RULES = [
  { id: "cosmetics_medical_claim", re: vnWordsRe("đặc\\s*trị|chữa\\s*khỏi|trị\\s*dứt\\s*điểm|kem\\s*trị\\s*nám|trị\\s*sẹo\\s*rỗ|thuốc\\s*trị") },
  { id: "cosmetics_absolute_or_bleach", re: /(?:cam\s*kết\s*100%|hết\s*sạch\s*100%|khỏi\s*100%)|(?<![\p{L}\p{N}])(?:vĩnh\s*viễn|trắng\s*cấp\s*tốc|lột\s*tẩy)(?![\p{L}\p{N}])/iu },
];
const TPBVSK_RULES = [
  { id: "tpbvsk_drug_claim", re: /(?:ngừa\s*virus\s*100%)|(?<![\p{L}\p{N}])(?:thuốc\s*chữa|đặc\s*trị|chữa\s*khỏi|trị\s*dứt\s*điểm|thay\s*thuốc\s*bác\s*sĩ)(?![\p{L}\p{N}])/iu },
];
const BENEFIT_TRIGGER_RE = vnWordsRe("vitamin\\s*c|vitamin|đề\\s*kháng|oxy\\s*hóa|công\\s*dụng|bổ\\s*sung|viên\\s*uống|sức\\s*khỏe|hỗ\\s*trợ");
const OFFICIAL_DISCLAIMER_STRIP_RE = /thực\s*phẩm\s*này\s*không\s*phải\s*là\s*thuốc\s*và\s*không\s*có\s*tác\s*dụng\s*thay\s*thế\s*thuốc\s*chữa\s*bệnh\.?/giu;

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

function checkCreativeGuardrails(text, platform = "tiktok", industry = "general") {
  const raw = String(text || "").trim();
  if (!raw) return { clean: true, canPublishSafely: true, missingTpbvskDisclaimer: false, violations: [] };
  const violations = [];
  let m;
  if ((m = PHONE_RE.exec(raw))) violations.push({ id: "phone_number", matchedText: m[0] });
  if ((m = OFF_PLATFORM_RE.exec(raw))) violations.push({ id: "off_platform_contact", matchedText: m[0] });
  if ((m = EXTERNAL_URL_RE.exec(raw))) violations.push({ id: "external_url", matchedText: m[0] });
  const rivalRe = platform === "shopee" ? SHOPEE_RIVAL_RE : TIKTOK_RIVAL_RE;
  if ((m = rivalRe.exec(raw))) violations.push({ id: "rival_platform", matchedText: m[0] });

  if (industry === "cosmetics") {
    for (const r of COSMETICS_RULES) {
      if ((m = r.re.exec(raw))) violations.push({ id: r.id, matchedText: m[0] });
    }
  } else if (industry === "tpbvsk") {
    const stripped = raw.replace(OFFICIAL_DISCLAIMER_STRIP_RE, " ");
    for (const r of TPBVSK_RULES) {
      if ((m = r.re.exec(stripped))) violations.push({ id: r.id, matchedText: m[0] });
    }
  }
  let missingTpbvskDisclaimer = false;
  if (industry === "tpbvsk" && BENEFIT_TRIGGER_RE.test(raw)) {
    const hasDisc = /không\s*phải\s*là\s*thuốc/i.test(raw) && /không\s*có\s*tác\s*dụng\s*thay\s*thế\s*thuốc\s*chữa\s*bệnh/i.test(raw);
    if (!hasDisc) {
      missingTpbvskDisclaimer = true;
      violations.push({ id: "missing_tpbvsk_disclaimer", matchedText: MANDATORY_TPBVSK_DISCLAIMER });
    }
  }
  return { clean: violations.length === 0, canPublishSafely: violations.length === 0, missingTpbvskDisclaimer, violations };
}

function fmtVnd(n) {
  return `${Math.round(Number(n) || 0).toLocaleString("vi-VN")} ₫`;
}

function toNum(v, fallback = 0) {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  const cleaned = String(v ?? "").replace(/[^\d.-]/g, "");
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : fallback;
}

function nowHm() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")} hôm nay`;
}

function isGmvMax(fmt) {
  return fmt === "gmv_max" || fmt === "gmv_max_shopee";
}

function computeSkuMath(sku) {
  const net = Math.round((sku.listPrice || 0) * (1 - (sku.shopDiscountPct || 0) / 100));
  const fee = Math.round(net * ((sku.platformAndAffiliateFeePct || 0) / 100));
  const gp = net - (sku.estimatedCogs || 0) - fee;
  const marginPct = net > 0 ? Number(((gp / net) * 100).toFixed(1)) : 0;
  const breakEvenRoas = gp > 0 ? Number((net / gp).toFixed(2)) : null;
  const targetCir = marginPct - (sku.targetProfitMarginPct || 10);
  const targetScaleRoas = targetCir > 0 ? Number((100 / targetCir).toFixed(2)) : null;
  const targetCpa = Math.max(0, gp - Math.round(net * ((sku.targetProfitMarginPct || 10) / 100)));
  const minLearning = (targetCpa > 0 ? targetCpa : Math.max(50000, gp)) * 3;
  return { breakEvenRoas, targetScaleRoas, targetCpa, minLearning, stockLocked: (sku.currentStock ?? 0) <= 18 };
}

function evalDecision(camp, math) {
  const spend = Math.max(0, Number(camp.spendToday) || 0);
  const gmv = Math.max(0, Number(camp.adsGmvToday) || 0);
  const orders = Math.max(0, Number(camp.ordersToday) || 0);
  const roas = spend > 0 ? gmv / spend : 0;
  if (spend < math.minLearning) return "learning";
  if (orders === 0 || (math.breakEvenRoas !== null && roas < math.breakEvenRoas)) return "kill";
  const target = math.targetScaleRoas ?? math.breakEvenRoas ?? 2.5;
  if (roas >= target) return math.stockLocked ? "stock_locked" : "scale";
  return "hold_optimize";
}

function evalPromo(promo, sku, industry = "general") {
  const feePct = Math.min(85, Math.max(0, Number(sku?.platformAndAffiliateFeePct) || 18));
  const stackedPct = Math.min(85, Math.max(0, Number(promo.stackedShopVoucherPct) || 0));
  const effPrice = Math.max(0, Math.round((Number(promo.proposedPromoPrice) || 0) * (1 - stackedPct / 100)));
  const feeAmt = Math.round(effPrice * (feePct / 100));
  const cogs = Math.max(0, Number(sku?.estimatedCogs) || 0);
  const netProfit = effPrice - cogs - feeAmt;
  const floorPrice = cogs > 0 ? Math.ceil(cogs / Math.max(0.05, 1 - feePct / 100)) : 0;
  const netMarginPct = effPrice > 0 ? (netProfit / effPrice) * 100 : -100;
  const minMargin = Math.min(5, Math.max(2, (Number(sku?.targetProfitMarginPct) || 10) * 0.4));
  const buffer = industry === "tpbvsk" ? 3 : 2;
  const remStock = (Number(sku?.currentStock) || 0) - Math.max(0, Math.round(Number(promo.lockedStockQty) || 0));
  if (cogs <= 0) return "missing_cogs";
  if (netProfit <= 0 || effPrice < floorPrice || netMarginPct < minMargin) return "blocked_loss";
  if ((Number(promo.lockedStockQty) || 0) <= 0 || remStock < buffer) return "blocked_stock";
  return "eligible";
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
  return m?.[1]?.trim() || "Dữ liệu Bảng Quản Lý Quảng Cáo";
}

function summarize(state, platform = "tiktok", industry = "general") {
  const skuById = new Map((state.skus || []).map((s) => [s.id, s]));
  const skuMap = new Map((state.skus || []).map((s) => [s.id, computeSkuMath(s)]));
  const fallback = state.skus?.[0] ? computeSkuMath(state.skus[0]) : { breakEvenRoas: 2.5, targetScaleRoas: 3.5, targetCpa: 100000, minLearning: 300000, stockLocked: false };
  let totalSpend = 0;
  let totalGmv = 0;
  let gmvMaxCount = 0;
  let manualCount = 0;
  let killCount = 0;
  let scaleCount = 0;
  let learningCount = 0;
  let warnCount = 0;
  for (const c of state.campaigns || []) {
    if (isGmvMax(c.format)) gmvMaxCount++;
    else manualCount++;
    totalSpend += Math.max(0, Number(c.spendToday) || 0);
    totalGmv += Math.max(0, Number(c.adsGmvToday) || 0);
    const d = evalDecision(c, skuMap.get(c.skuId) || fallback);
    if (d === "kill") killCount++;
    else if (d === "scale") scaleCount++;
    else if (d === "learning") learningCount++;
    if (d === "stock_locked" || c.creativeFatigued || (platform === "tiktok" && c.hookRate3sPct > 0 && c.hookRate3sPct < 25)) warnCount++;
  }
  let promoEligible = 0;
  let promoBlocked = 0;
  for (const p of state.promoCampaigns || []) {
    const v = evalPromo(p, skuById.get(p.skuId) || state.skus?.[0], industry);
    if (v === "eligible") promoEligible++;
    else promoBlocked++;
  }
  const roas = totalSpend > 0 ? Number((totalGmv / totalSpend).toFixed(2)) : null;
  const cirPct = totalGmv > 0 ? Number(((totalSpend / totalGmv) * 100).toFixed(1)) : null;
  const tacosPct = (state.budget?.totalShopNetGmvVnd || 0) > 0 ? Number(((totalSpend / state.budget.totalShopNetGmvVnd) * 100).toFixed(1)) : null;
  return { totalSpend, totalGmv, roas, cirPct, tacosPct, gmvMaxCount, manualCount, killCount, scaleCount, learningCount, warnCount, promoEligible, promoBlocked };
}

function writeDoc(docTitle, state, platform = "tiktok", industry = "general") {
  state.version = 1;
  state.wallet = state.wallet || { balanceVnd: null, lowBalanceAlertVnd: 500000, updatedAt: "" };
  state.skus = state.skus || [];
  state.campaigns = state.campaigns || [];
  state.videoQueue = state.videoQueue || [];
  state.sparkCodes = state.sparkCodes || [];
  state.keywords = state.keywords || [];
  state.promoCampaigns = state.promoCampaigns || [];
  state.budget = { ...defaultState().budget, ...(state.budget || {}) };
  if (!state.selectedBreakEvenSkuId && state.skus[0]?.id) {
    state.selectedBreakEvenSkuId = state.skus[0].id;
  }
  const s = summarize(state, platform, industry);
  const b = state.budget;
  const roasText = s.roas !== null ? `${s.roas}x` : "Chưa chi";
  const walletText = state.wallet.balanceVnd !== null ? `${fmtVnd(state.wallet.balanceVnd)} (Cập nhật: ${state.wallet.updatedAt || "mới nhất"})` : "Chưa quét từ sàn";
  const effText = platform === "shopee"
    ? `TACOS toàn shop: ${s.tacosPct !== null ? `${s.tacosPct}%` : "Chưa có GMV"} (Mục tiêu <= ${b.targetCirOrTacosPct}%)`
    : `CIR Ads: ${s.cirPct !== null ? `${s.cirPct}%` : "Chưa có GMV"} (Mục tiêu <= ${b.targetCirOrTacosPct}%)`;

  const md = [
    "---",
    `title: ${docTitle}`,
    "aliases: [ads studio, quản lý quảng cáo, số dư ví quảng cáo, gmv max, camp thủ công, target roi, khuyến mãi sàn, roas hòa vốn, từ khóa shopee, tacos]",
    "---",
    "",
    `- Số dư Ví Quảng cáo: ${walletText}`,
    `- Ngân sách trần ngày: ${fmtVnd(b.dailyBudgetCapVnd)} · Chi tiêu hôm nay: ${fmtVnd(s.totalSpend)} · GMV Ads: ${fmtVnd(s.totalGmv)} · ROAS thực: ${roasText} · ${effText}`,
    `- Kiểm toán chiến dịch (${state.campaigns.length} camp: GMV Max ${s.gmvMaxCount} · Thủ công ${s.manualCount}): Cắt lỗ ${s.killCount} · Scale ${s.scaleCount} · Đang học ${s.learningCount}`,
    `- Chiến dịch Khuyến mãi của Sàn (${state.promoCampaigns.length} chương trình): Đủ chuẩn ĐK ${s.promoEligible} · Chặn lỗ/tồn ${s.promoBlocked}`,
    `- Kỷ luật khóa cứng: ${DEFAULT_FIREWALL}`,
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

function resolveSkuInput(rawInput, skus, fallbackId) {
  if (!rawInput) return fallbackId;
  const q = String(rawInput).trim().toLowerCase();
  const exact = skus.find((s) => s.id.toLowerCase() === q || String(s.skuCode || "").toLowerCase() === q);
  if (exact) return exact.id;
  const fuzzy = skus.find((s) => (s.name || "").toLowerCase().includes(q));
  return fuzzy ? fuzzy.id : fallbackId;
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
  const s = summarize(state, platform, industry);
  console.log(JSON.stringify({
    memoryFile: filePath,
    exists,
    platform,
    industry,
    wallet: state.wallet,
    budget: state.budget,
    skuCount: (state.skus || []).length,
    skus: (state.skus || []).slice(0, 50).map((sk) => ({ id: sk.id, skuCode: sk.skuCode || sk.id.toUpperCase(), name: sk.name, listPrice: sk.listPrice, currentStock: sk.currentStock })),
    portfolio: s,
    counts: {
      campaigns: (state.campaigns || []).length,
      gmvMax: s.gmvMaxCount,
      manual: s.manualCount,
      videoQueue: (state.videoQueue || []).length,
      sparkCodes: (state.sparkCodes || []).length,
      keywords: (state.keywords || []).length,
      promoCampaigns: (state.promoCampaigns || []).length,
    },
    oneLineForReport: `Ví Ads ${state.wallet?.balanceVnd != null ? fmtVnd(state.wallet.balanceVnd) : "chưa quét"}, Chi Ads ${fmtVnd(s.totalSpend)}, GMV Ads ${fmtVnd(s.totalGmv)}, ROAS ${s.roas !== null ? `${s.roas}x` : "chưa có"}, Camp (${s.gmvMaxCount} GMV Max / ${s.manualCount} Thủ công)`,
    ...(cmd === "read" ? { state } : {}),
  }, null, 2));
} else if (cmd === "batch-json" || cmd === "write-json" || cmd === "merge-json") {
  const fileArg = args.find((a) => !a.startsWith("--"));
  const payload = JSON.parse(fileArg ? fs.readFileSync(fileArg, "utf8") : fs.readFileSync(0, "utf8"));
  if (payload.version === 1 && Array.isArray(payload.campaigns) && cmd === "write-json") {
    writeDoc(docTitle, payload, platform, industry);
    console.log(JSON.stringify({ ok: true, memoryFile: filePath, mode: "overwrite" }, null, 2));
    process.exit(0);
  }
  if (payload.wallet && typeof payload.wallet === "object") {
    state.wallet = { ...state.wallet, ...payload.wallet, updatedAt: payload.wallet.updatedAt || nowHm() };
  }
  if (payload.budget && typeof payload.budget === "object") {
    state.budget = { ...state.budget, ...payload.budget };
  }
  if (Array.isArray(payload.skus)) {
    const skus = payload.replaceSkus === true ? [] : (state.skus || []).filter((s) => !s.demo);
    const byCode = new Map(skus.map((s, i) => [(s.skuCode || s.name || "").toLowerCase(), i]));
    payload.skus.forEach((s, idx) => {
      const name = String(s.name || s.product_name || "").trim();
      const skuCode = String(s.skuCode || s.seller_sku || `SKU-${idx + 1}`).trim();
      if (!name && !skuCode) return;
      const entry = {
        id: String(s.id || `sku-${skuCode.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${idx}`),
        skuCode,
        name: name || skuCode,
        listPrice: Math.max(0, Math.round(toNum(s.listPrice ?? s.price, 0))),
        shopDiscountPct: Math.max(0, toNum(s.shopDiscountPct, 0)),
        estimatedCogs: Math.max(0, Math.round(toNum(s.estimatedCogs ?? s.cogs, 0))),
        platformAndAffiliateFeePct: Math.max(0, toNum(s.platformAndAffiliateFeePct ?? s.feePct, 18)),
        targetProfitMarginPct: Math.max(0, toNum(s.targetProfitMarginPct, 12)),
        currentStock: Math.max(0, Math.round(toNum(s.currentStock ?? s.stock, 0))),
        registrationCode: String(s.registrationCode || ""),
      };
      const k = (skuCode || name).toLowerCase();
      if (byCode.has(k)) skus[byCode.get(k)] = { ...skus[byCode.get(k)], ...entry, id: skus[byCode.get(k)].id };
      else {
        byCode.set(k, skus.length);
        skus.push(entry);
      }
    });
    state.skus = skus;
  }
  const defaultSkuId = state.skus?.[0]?.id || "sku-1";
  if (Array.isArray(payload.campaigns)) {
    const camps = payload.replaceCampaigns === true ? [] : (state.campaigns || []).filter((c) => !c.demo);
    const byName = new Map(camps.map((c, i) => [(c.name || "").toLowerCase(), i]));
    payload.campaigns.forEach((c, idx) => {
      const name = String(c.name || c.campaign_name || "").trim();
      if (!name) return;
      const primarySku = resolveSkuInput(c.skuId || c.skuCode, state.skus || [], defaultSkuId);
      const entry = {
        id: String(c.id || `camp-${Date.now().toString(36)}-${idx}`),
        name,
        format: c.format || (platform === "shopee" ? "gmv_max_shopee" : "gmv_max"),
        status: ["active", "paused", "depleted"].includes(c.status) ? c.status : "active",
        skuId: primarySku,
        skuIds: Array.isArray(c.skuIds) && c.skuIds.length > 0 ? c.skuIds.map((x) => resolveSkuInput(x, state.skus || [], defaultSkuId)) : [primarySku],
        dailyBudget: Math.max(0, Math.round(toNum(c.dailyBudget ?? c.budget, 0))),
        targetRoi: c.targetRoi != null && Number(c.targetRoi) > 0 ? Number(Number(c.targetRoi).toFixed(2)) : null,
        spendToday: Math.max(0, Math.round(toNum(c.spendToday ?? c.cost ?? c.spend, 0))),
        adsGmvToday: Math.max(0, Math.round(toNum(c.adsGmvToday ?? c.gmv, 0))),
        ordersToday: Math.max(0, Math.round(toNum(c.ordersToday ?? c.orders, 0))),
        hookRate3sPct: Math.max(0, toNum(c.hookRate3sPct, 0)),
        ctrPct: Math.max(0, toNum(c.ctrPct ?? c.ctr, 0)),
        crPct: Math.max(0, toNum(c.crPct ?? c.cr, 0)),
        creativeFatigued: Boolean(c.creativeFatigued),
        note: String(c.note || ""),
      };
      const k = name.toLowerCase();
      if (byName.has(k)) camps[byName.get(k)] = { ...camps[byName.get(k)], ...entry, id: camps[byName.get(k)].id };
      else {
        byName.set(k, camps.length);
        camps.push(entry);
      }
    });
    state.campaigns = camps;
  }
  if (Array.isArray(payload.keywords)) {
    const kws = payload.replaceKeywords === true ? [] : (state.keywords || []).filter((k) => !k.demo);
    const byKw = new Map(kws.map((k, i) => [(k.keyword || "").toLowerCase(), i]));
    payload.keywords.forEach((k, idx) => {
      const kw = String(k.keyword || "").trim();
      if (!kw) return;
      const entry = {
        id: String(k.id || `kw-${Date.now().toString(36)}-${idx}`),
        keyword: kw,
        matchType: k.matchType === "exact" ? "exact" : "broad",
        isBrandKeyword: Boolean(k.isBrandKeyword),
        clicks: Math.max(0, Math.round(toNum(k.clicks, 0))),
        spend: Math.max(0, Math.round(toNum(k.spend ?? k.cost, 0))),
        orders: Math.max(0, Math.round(toNum(k.orders, 0))),
        gmv: Math.max(0, Math.round(toNum(k.gmv, 0))),
      };
      const key = kw.toLowerCase();
      if (byKw.has(key)) kws[byKw.get(key)] = { ...kws[byKw.get(key)], ...entry, id: kws[byKw.get(key)].id };
      else {
        byKw.set(key, kws.length);
        kws.push(entry);
      }
    });
    state.keywords = kws;
  }
  if (Array.isArray(payload.promoCampaigns)) {
    const promos = payload.replacePromos === true ? [] : (state.promoCampaigns || []).filter((p) => !p.demo);
    const byP = new Map(promos.map((p, i) => [(p.programName || "").toLowerCase(), i]));
    payload.promoCampaigns.forEach((p, idx) => {
      const programName = String(p.programName || p.name || "").trim();
      if (!programName) return;
      const entry = {
        id: String(p.id || `prm-${Date.now().toString(36)}-${idx}`),
        programName,
        campaignType: String(p.campaignType || "Campaign Sàn"),
        scheduleWindow: String(p.scheduleWindow || "Cả ngày"),
        registrationDeadline: String(p.registrationDeadline || ""),
        skuId: resolveSkuInput(p.skuId || p.sku, state.skus || [], defaultSkuId),
        proposedPromoPrice: Math.max(0, Math.round(toNum(p.proposedPromoPrice, 0))),
        stackedShopVoucherPct: Math.max(0, toNum(p.stackedShopVoucherPct, 0)),
        lockedStockQty: Math.max(0, Math.round(toNum(p.lockedStockQty, 20))),
        status: ["open_invite", "draft_saved", "registered", "skipped"].includes(p.status) ? p.status : "open_invite",
        note: String(p.note || ""),
      };
      const key = programName.toLowerCase();
      if (byP.has(key)) promos[byP.get(key)] = { ...promos[byP.get(key)], ...entry, id: promos[byP.get(key)].id };
      else {
        byP.set(key, promos.length);
        promos.push(entry);
      }
    });
    state.promoCampaigns = promos;
  }
  writeDoc(docTitle, state, platform, industry);
  console.log(JSON.stringify({
    ok: true,
    memoryFile: filePath,
    counts: { skus: state.skus.length, campaigns: state.campaigns.length, keywords: state.keywords.length, promoCampaigns: state.promoCampaigns.length },
  }, null, 2));
} else if (cmd === "import-csv") {
  const csvPath = args.find((a) => !a.startsWith("--"));
  if (!csvPath || !fs.existsSync(csvPath)) throw new Error("Truyền đường dẫn CSV/TSV hợp lệ: import-csv <path>");
  const lines = fs.readFileSync(csvPath, "utf8").replace(/^\uFEFF/, "").trim().split(/\r?\n/);
  const delim = (lines[0] || "").includes("\t") ? "\t" : (lines[0] || "").includes(";") ? ";" : ",";
  const headers = (lines[0] || "").split(delim).map((h) => h.replace(/^"|"$/g, "").trim().toLowerCase());
  const camps = (state.campaigns || []).filter((c) => !c.demo);
  const byName = new Map(camps.map((c, i) => [(c.name || "").toLowerCase(), i]));
  const defaultSkuId = state.skus?.[0]?.id || "sku-1";
  let imported = 0;
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(delim).map((c) => c.replace(/^"|"$/g, "").trim());
    const r = {};
    headers.forEach((h, idx) => { r[h] = cols[idx] || ""; });
    const name = r["tên chiến dịch"] || r["campaign name"] || r["name"] || "";
    if (!name) continue;
    const entry = {
      id: `camp-csv-${i}`,
      name,
      format: name.toLowerCase().includes("gmv") ? (platform === "shopee" ? "gmv_max_shopee" : "gmv_max") : (platform === "shopee" ? "search_ads" : "vsa"),
      status: "active",
      skuId: defaultSkuId,
      skuIds: [defaultSkuId],
      dailyBudget: Math.max(0, Math.round(toNum(r["ngân sách"] || r["budget"], 0))),
      targetRoi: null,
      spendToday: Math.max(0, Math.round(toNum(r["chi phí"] || r["chi tiêu"] || r["cost"] || r["spend"], 0))),
      adsGmvToday: Math.max(0, Math.round(toNum(r["doanh thu"] || r["gmv"], 0))),
      ordersToday: Math.max(0, Math.round(toNum(r["đơn hàng"] || r["orders"], 0))),
      hookRate3sPct: 0,
      ctrPct: Math.max(0, toNum(r["ctr"] || r["tỷ lệ nhấp"], 0)),
      crPct: Math.max(0, toNum(r["cr"] || r["tỷ lệ chuyển đổi"], 0)),
      creativeFatigued: false,
      note: `Nhập từ ${path.basename(csvPath)}`,
    };
    const k = name.toLowerCase();
    if (byName.has(k)) camps[byName.get(k)] = { ...camps[byName.get(k)], ...entry, id: camps[byName.get(k)].id };
    else {
      byName.set(k, camps.length);
      camps.push(entry);
    }
    imported++;
  }
  state.campaigns = camps;
  writeDoc(docTitle, state, platform, industry);
  console.log(JSON.stringify({ ok: true, memoryFile: filePath, importedCampaigns: imported, totalCampaigns: camps.length }, null, 2));
} else if (cmd === "check-creative") {
  console.log(JSON.stringify(checkCreativeGuardrails(getFlag("text", ""), platform, industry), null, 2));
} else if (cmd === "clear-demo") {
  state.skus = (state.skus || []).filter((s) => !s.demo);
  state.campaigns = (state.campaigns || []).filter((c) => !c.demo);
  state.videoQueue = (state.videoQueue || []).filter((v) => !v.demo);
  state.sparkCodes = (state.sparkCodes || []).filter((s) => !s.demo);
  state.keywords = (state.keywords || []).filter((k) => !k.demo);
  state.promoCampaigns = (state.promoCampaigns || []).filter((p) => !p.demo);
  writeDoc(docTitle, state, platform, industry);
  console.log(JSON.stringify({ ok: true, memoryFile: filePath, remainingSkus: state.skus.length, remainingCampaigns: state.campaigns.length, remainingPromos: state.promoCampaigns.length }, null, 2));
} else if (cmd === "set-wallet") {
  state.wallet = state.wallet || { balanceVnd: null, lowBalanceAlertVnd: 500000, updatedAt: "" };
  if (hasFlag("balance")) {
    const rawBal = getFlag("balance", "").trim();
    state.wallet.balanceVnd = rawBal === "null" || rawBal === "" ? null : Math.max(0, Number(rawBal) || 0);
  }
  if (hasFlag("alert")) state.wallet.lowBalanceAlertVnd = Math.max(50000, Number(getFlag("alert")) || 500000);
  state.wallet.updatedAt = getFlag("updated-at", nowHm());
  writeDoc(docTitle, state, platform, industry);
  console.log(JSON.stringify({ ok: true, memoryFile: filePath, wallet: state.wallet }, null, 2));
} else if (cmd === "set-budget") {
  state.budget = state.budget || {};
  if (hasFlag("cap")) state.budget.dailyBudgetCapVnd = Math.max(0, Number(getFlag("cap")) || 0);
  if (hasFlag("shop-gmv")) state.budget.totalShopNetGmvVnd = Math.max(0, Number(getFlag("shop-gmv")) || 0);
  if (hasFlag("target-pct")) state.budget.targetCirOrTacosPct = Math.max(1, Number(getFlag("target-pct")) || 15);
  if (hasFlag("double-day")) state.budget.doubleDayBoostMode = getFlag("double-day") === "true";
  if (hasFlag("note")) state.budget.customCampaignNote = getFlag("note");
  writeDoc(docTitle, state, platform, industry);
  console.log(JSON.stringify({ ok: true, memoryFile: filePath, budget: state.budget }, null, 2));
} else if (cmd === "upsert-campaign") {
  const name = getFlag("name", "").trim();
  if (!name) throw new Error("Cần truyền --name 'Tên chiến dịch'");
  const skus = state.skus || [];
  const defaultSkuId = skus[0]?.id || "sku-1";
  const list = (state.campaigns || []).filter((c) => !c.demo);
  const idx = list.findIndex((c) => (c.name || "").toLowerCase() === name.toLowerCase());
  const prev = idx >= 0 ? list[idx] : null;
  let resolvedSkuIds = Array.isArray(prev?.skuIds) && prev.skuIds.length > 0 ? [...prev.skuIds] : (prev?.skuId ? [prev.skuId] : [defaultSkuId]);
  if (hasFlag("sku-ids")) {
    const parts = getFlag("sku-ids", "").split(",").map((p) => p.trim()).filter(Boolean);
    if (parts.length > 0) resolvedSkuIds = [...new Set(parts.map((p) => resolveSkuInput(p, skus, defaultSkuId)))];
  } else if (hasFlag("sku-id")) {
    const primary = resolveSkuInput(getFlag("sku-id"), skus, defaultSkuId);
    resolvedSkuIds = [...new Set([primary, ...resolvedSkuIds.filter((x) => x !== primary)])];
  }
  const primarySkuId = resolvedSkuIds[0] || defaultSkuId;
  let targetRoi = prev?.targetRoi ?? null;
  if (hasFlag("target-roi")) {
    const rawRoi = getFlag("target-roi", "").trim();
    const parsedRoi = Number(rawRoi);
    targetRoi = rawRoi === "null" || rawRoi === "" || !Number.isFinite(parsedRoi) || parsedRoi <= 0 ? null : Number(parsedRoi.toFixed(2));
  }
  const rawStatus = getFlag("status", prev?.status || "active");
  const status = rawStatus === "paused" || rawStatus === "depleted" ? rawStatus : "active";
  const entry = {
    id: prev?.id || `camp-${Date.now().toString(36)}`,
    name,
    format: getFlag("format", prev?.format || (platform === "shopee" ? "gmv_max_shopee" : "gmv_max")),
    status,
    skuId: primarySkuId,
    skuIds: resolvedSkuIds,
    dailyBudget: hasFlag("budget") ? Math.max(0, Number(getFlag("budget")) || 0) : (prev?.dailyBudget ?? 500000),
    targetRoi,
    spendToday: hasFlag("spend") ? Math.max(0, Number(getFlag("spend")) || 0) : (prev?.spendToday ?? 0),
    adsGmvToday: hasFlag("gmv") ? Math.max(0, Number(getFlag("gmv")) || 0) : (prev?.adsGmvToday ?? 0),
    ordersToday: hasFlag("orders") ? Math.max(0, Math.round(Number(getFlag("orders")) || 0)) : (prev?.ordersToday ?? 0),
    hookRate3sPct: hasFlag("hook") ? Math.max(0, Number(getFlag("hook")) || 0) : (prev?.hookRate3sPct ?? 0),
    ctrPct: hasFlag("ctr") ? Math.max(0, Number(getFlag("ctr")) || 0) : (prev?.ctrPct ?? 0),
    crPct: hasFlag("cr") ? Math.max(0, Number(getFlag("cr")) || 0) : (prev?.crPct ?? 0),
    creativeFatigued: hasFlag("fatigued") ? getFlag("fatigued") === "true" : Boolean(prev?.creativeFatigued),
    note: getFlag("note", prev?.note || ""),
  };
  if (idx >= 0) list[idx] = entry;
  else list.unshift(entry);
  state.campaigns = list;
  writeDoc(docTitle, state, platform, industry);
  console.log(JSON.stringify({ ok: true, memoryFile: filePath, campaign: entry }, null, 2));
} else if (cmd === "upsert-promo") {
  const skus = state.skus || [];
  const defaultSku = skus[0] || { id: "sku-1", listPrice: 400000, shopDiscountPct: 5 };
  const list = (state.promoCampaigns || []).filter((p) => !p.demo);
  const idFlag = getFlag("id", "").trim();
  const programName = getFlag("program", "").trim();
  if (!idFlag && !programName) throw new Error("Cần truyền --program 'Tên chiến dịch khuyến mãi sàn' hoặc --id");
  const idx = list.findIndex((p) => (idFlag && p.id === idFlag) || (programName && (p.programName || "").toLowerCase() === programName.toLowerCase()));
  const prev = idx >= 0 ? list[idx] : null;
  const skuId = hasFlag("sku") ? resolveSkuInput(getFlag("sku"), skus, defaultSku.id) : (prev?.skuId || defaultSku.id);
  const targetSku = skus.find((s) => s.id === skuId) || defaultSku;
  const rawStatus = getFlag("status", prev?.status || "open_invite");
  const status = ["open_invite", "draft_saved", "registered", "skipped"].includes(rawStatus) ? rawStatus : "open_invite";
  const entry = {
    id: prev?.id || idFlag || `prm-${Date.now().toString(36)}`,
    programName: programName || prev?.programName || "Chiến dịch Khuyến mãi Sàn",
    campaignType: getFlag("type", prev?.campaignType || "Campaign Sàn"),
    scheduleWindow: getFlag("window", prev?.scheduleWindow || "00:00 – 23:59"),
    registrationDeadline: getFlag("deadline", prev?.registrationDeadline || ""),
    skuId,
    proposedPromoPrice: hasFlag("promo-price") ? Math.max(0, Number(getFlag("promo-price")) || 0) : (prev?.proposedPromoPrice ?? Math.round((targetSku.listPrice || 400000) * 0.9)),
    stackedShopVoucherPct: hasFlag("voucher-pct") ? Math.max(0, Number(getFlag("voucher-pct")) || 0) : (prev?.stackedShopVoucherPct ?? (targetSku.shopDiscountPct || 0)),
    lockedStockQty: hasFlag("lock-qty") ? Math.max(0, Math.round(Number(getFlag("lock-qty")) || 0)) : (prev?.lockedStockQty ?? 20),
    status,
    note: getFlag("note", prev?.note || ""),
  };
  if (idx >= 0) list[idx] = entry;
  else list.unshift(entry);
  state.promoCampaigns = list;
  writeDoc(docTitle, state, platform, industry);
  console.log(JSON.stringify({ ok: true, memoryFile: filePath, promo: entry, verdict: evalPromo(entry, targetSku, industry) }, null, 2));
} else if (cmd === "upsert-video") {
  const title = getFlag("title", "").trim();
  if (!title) throw new Error("Cần truyền --title 'Tiêu đề video'");
  const skus = state.skus || [];
  const defaultSkuId = skus[0]?.id || "sku-1";
  const list = (state.videoQueue || []).filter((v) => !v.demo);
  const idx = list.findIndex((v) => (v.title || "").toLowerCase() === title.toLowerCase());
  const prev = idx >= 0 ? list[idx] : null;
  const caption = hasFlag("caption") ? getFlag("caption") : (prev?.caption || "");
  const entry = {
    id: prev?.id || `vid-${Date.now().toString(36)}`,
    title,
    videoSourcePath: getFlag("file", prev?.videoSourcePath || "videos/clip-9x16.mp4"),
    sourceBot: getFlag("source", prev?.sourceBot || "@Sản Xuất Video AI"),
    skuId: hasFlag("sku-id") ? resolveSkuInput(getFlag("sku-id"), skus, defaultSkuId) : (prev?.skuId || defaultSkuId),
    caption,
    hashtags: getFlag("hashtags", prev?.hashtags || ""),
    scheduledAt: getFlag("schedule", prev?.scheduledAt || "20:00 hôm nay"),
    safeZoneChecked: true,
    musicCopyrightChecked: true,
    status: getFlag("status", prev?.status || "studio_draft"),
  };
  if (idx >= 0) list[idx] = entry;
  else list.unshift(entry);
  state.videoQueue = list;
  writeDoc(docTitle, state, platform, industry);
  console.log(JSON.stringify({ ok: true, memoryFile: filePath, video: entry, guardrailCheck: checkCreativeGuardrails(caption, platform, industry) }, null, 2));
} else if (cmd === "upsert-spark") {
  const code = getFlag("code", "").trim();
  if (!code) throw new Error("Cần truyền --code '#SPARK...'");
  const skus = state.skus || [];
  const defaultSkuId = skus[0]?.id || "sku-1";
  const list = (state.sparkCodes || []).filter((s) => !s.demo);
  const idx = list.findIndex((s) => (s.sparkAuthCode || "").toLowerCase() === code.toLowerCase());
  const prev = idx >= 0 ? list[idx] : null;
  const entry = {
    id: prev?.id || `spk-${Date.now().toString(36)}`,
    kocHandle: getFlag("koc", prev?.kocHandle || "@koc.partner"),
    sparkAuthCode: code,
    skuId: hasFlag("sku-id") ? resolveSkuInput(getFlag("sku-id"), skus, defaultSkuId) : (prev?.skuId || defaultSkuId),
    expiresAt: getFlag("expires", prev?.expiresAt || "30 ngày"),
    hookRate3sPct: hasFlag("hook") ? Number(getFlag("hook")) || 0 : (prev?.hookRate3sPct ?? 32),
    roas: hasFlag("roas") ? Number(getFlag("roas")) || 0 : (prev?.roas ?? 0),
    status: getFlag("status", prev?.status || "ready"),
  };
  if (idx >= 0) list[idx] = entry;
  else list.unshift(entry);
  state.sparkCodes = list;
  writeDoc(docTitle, state, platform, industry);
  console.log(JSON.stringify({ ok: true, memoryFile: filePath, spark: entry }, null, 2));
} else if (cmd === "upsert-keyword") {
  const kw = getFlag("keyword", "").trim();
  if (!kw) throw new Error("Cần truyền --keyword 'từ khóa'");
  const list = (state.keywords || []).filter((k) => !k.demo);
  const idx = list.findIndex((k) => (k.keyword || "").toLowerCase() === kw.toLowerCase());
  const prev = idx >= 0 ? list[idx] : null;
  const entry = {
    id: prev?.id || `kw-${Date.now().toString(36)}`,
    keyword: kw,
    matchType: getFlag("match", prev?.matchType || "broad") === "exact" ? "exact" : "broad",
    isBrandKeyword: hasFlag("brand") ? getFlag("brand") === "true" : Boolean(prev?.isBrandKeyword),
    clicks: hasFlag("clicks") ? Math.max(0, Math.round(Number(getFlag("clicks")) || 0)) : (prev?.clicks ?? 0),
    spend: hasFlag("spend") ? Math.max(0, Number(getFlag("spend")) || 0) : (prev?.spend ?? 0),
    orders: hasFlag("orders") ? Math.max(0, Math.round(Number(getFlag("orders")) || 0)) : (prev?.orders ?? 0),
    gmv: hasFlag("gmv") ? Math.max(0, Number(getFlag("gmv")) || 0) : (prev?.gmv ?? 0),
  };
  if (idx >= 0) list[idx] = entry;
  else list.unshift(entry);
  state.keywords = list;
  writeDoc(docTitle, state, platform, industry);
  console.log(JSON.stringify({ ok: true, memoryFile: filePath, keyword: entry }, null, 2));
} else {
  throw new Error(`Lệnh không hợp lệ: ${cmd}`);
}
