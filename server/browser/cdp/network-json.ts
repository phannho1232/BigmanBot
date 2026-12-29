import type { CdpSession, Params } from "./connection.ts";
import { reportableUrl } from "./health.ts";

const MAX_CAPTURED_ENTRIES = 60;
const MAX_CACHED_BODY_BYTES = 2 * 1024 * 1024;
const MAX_TOTAL_CACHE_BYTES = 8 * 1024 * 1024;
const DEFAULT_MAX_BYTES = 16_000;
const HARD_MAX_BYTES = 48_000;
const DEFAULT_ARRAY_LIMIT = 50;
const HARD_ARRAY_LIMIT = 300;
const MAX_STRING_CHARS = 240;

const NOISE_URL_RE = /(?:sentry|beacon|mon\.tiktok|mcs\.|analytics|log_event|heartbeat|im_ping|stat\.|stats\/qoe|ptracking|generate_204|collect|doubleclick|googlesyndication|pagead|criteo|casalemedia|openrtb|pubmatic|adnxs|rubiconproject|taboola|outbrain|manifest\.webmanifest|\/log\b|\/logging\b|\.(?:png|jpe?g|gif|webp|svg|ico|woff2?|ttf|css)(?:\?|$))/iu;
const LIKELY_JSON_URL_RE = /\/(?:api|graphql|youtubei|ajax|v\d+|search|feed|list|query)\b/iu;
const SKIP_KEY_RE = /^(?:log_pb|trackingParams|clickTrackingParams|rich_text|html|raw_html|extra_info|avatar_larger|video_play_addr|loggingDirectives|responseContext)$/iu;

const ARRAY_KEYS = [
  "list", "items", "products", "product_list", "model_list", "sku_list",
  "orders", "order_list", "package_list", "return_list",
  "campaigns", "campaign_list", "ads_list", "keywords", "keyword_list", "promotions",
  "conversations", "chats", "messages", "reviews", "comment_list", "ratings",
  "creators", "creator_list", "kocs", "sample_applications",
  "videos", "entries", "edges", "nodes", "rows", "records", "results", "data",
];

interface PendingRequest {
  url: string;
  method: string;
  type: string;
  status: number;
  contentType: string;
  session: CdpSession;
}

interface StoredEntry {
  id: string;
  requestId: string;
  session: CdpSession;
  url: string;
  method: string;
  status: number;
  contentType: string;
  capturedAt: number;
  bytes: number;
  rawBody: string | null;
  topKeys: string[];
  arrayHint: string | null;
  loading?: Promise<void>;
}

export interface NetworkJsonSummary {
  id: string;
  method: string;
  status: number;
  url: string;
  bytes: number;
  topKeys: string[];
  arrayHint?: string;
}

export interface CapturedJsonBody {
  id: string;
  method: string;
  status: number;
  url: string;
  bytes: number;
  raw: string;
  parsed: unknown;
}

function headerValue(headers: Record<string, unknown> | undefined, name: string): string {
  if (!headers) return "";
  const lower = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === lower) return String(v ?? "");
  }
  return "";
}

/** Strips standard XSSI prefixes (`for (;;);`, `while(1);`, `)]}'`) and parses JSON or newline-delimited JSON objects. */
export function parseJsonBody(raw: string): unknown | null {
  let trimmed = raw.trim();
  if (!trimmed) return null;
  trimmed = trimmed.replace(/^(?:for\s*\(\s*;\s*;\s*\)\s*;|while\s*\(\s*1\s*\)\s*;|\)\]\}'\s*)/u, "").trim();
  if (!trimmed || (trimmed[0] !== "{" && trimmed[0] !== "[")) return null;
  try {
    return JSON.parse(trimmed);
  } catch {
    const lines = trimmed.split(/\r?\n/u).map((line) => line.trim()).filter(Boolean);
    if (lines.length <= 1) return null;
    const parsed: unknown[] = [];
    for (const line of lines) {
      try {
        parsed.push(JSON.parse(line));
      } catch {
        return null;
      }
    }
    return parsed.length > 0 ? parsed : null;
  }
}

function summarizeParsed(parsed: unknown): { topKeys: string[]; arrayHint: string | null } {
  if (Array.isArray(parsed)) {
    return { topKeys: [], arrayHint: `root[${parsed.length}]` };
  }
  if (!parsed || typeof parsed !== "object") {
    return { topKeys: [], arrayHint: null };
  }
  const obj = parsed as Record<string, unknown>;
  const topKeys = Object.keys(obj).slice(0, 10);
  const roots: Array<[string, Record<string, unknown>]> = [["", obj]];
  for (const k of ["data", "result", "payload"]) {
    const child = obj[k];
    if (child && typeof child === "object" && !Array.isArray(child)) {
      roots.push([`${k}.`, child as Record<string, unknown>]);
    }
  }
  for (const [prefix, root] of roots) {
    for (const key of ARRAY_KEYS) {
      const val = root[key];
      if (Array.isArray(val) && val.length > 0) {
        return { topKeys, arrayHint: `${prefix}${key}[${val.length}]` };
      }
    }
  }
  return { topKeys, arrayHint: null };
}

function resolveDotPath(value: unknown, path: string | undefined): unknown {
  if (!path || !path.trim()) return value;
  let current: unknown = value;
  for (const segment of path.trim().split(".").filter(Boolean)) {
    if (current === null || current === undefined) return undefined;
    if (Array.isArray(current)) {
      const idx = Number.parseInt(segment, 10);
      if (!Number.isInteger(idx) || idx < 0 || idx >= current.length) return undefined;
      current = current[idx];
    } else if (typeof current === "object") {
      current = (current as Record<string, unknown>)[segment];
    } else {
      return undefined;
    }
  }
  return current;
}

function compactValue(value: unknown, arrayLimit: number, depth = 0, maxDepth = 4): unknown {
  if (value === null || value === undefined || typeof value === "number" || typeof value === "boolean") {
    return value;
  }
  if (typeof value === "string") {
    if (value.startsWith("data:image/") && value.length > 120) return "[data-url omitted]";
    return value.length > MAX_STRING_CHARS ? `${value.slice(0, MAX_STRING_CHARS - 1)}…` : value;
  }
  if (Array.isArray(value)) {
    if (depth >= maxDepth) return `[Array(${value.length})]`;
    const limit = depth === 0 ? arrayLimit : Math.min(arrayLimit, 25);
    return value.slice(0, limit).map((item) => compactValue(item, arrayLimit, depth + 1, maxDepth));
  }
  if (typeof value === "object") {
    if (depth >= maxDepth) return `{Object(${Object.keys(value as Record<string, unknown>).length} keys)}`;
    const out: Record<string, unknown> = {};
    let kept = 0;
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (kept >= 32) break;
      if (SKIP_KEY_RE.test(k) || v === undefined || v === null || v === "") continue;
      const compacted = compactValue(v, arrayLimit, depth + 1, maxDepth);
      if (compacted !== undefined && compacted !== "") {
        out[k] = compacted;
        kept++;
      }
    }
    return out;
  }
  return undefined;
}

function utf8Bytes(text: string): number {
  return Buffer.byteLength(text, "utf8");
}

function sliceUtf8(text: string, maxBytes: number): string {
  if (utf8Bytes(text) <= maxBytes) return text;
  let end = Math.min(text.length, maxBytes);
  while (end > 0 && utf8Bytes(text.slice(0, end)) > maxBytes) {
    end = Math.floor(end * 0.9);
  }
  return `${text.slice(0, Math.max(0, end))}…`;
}

export interface CompactJsonResult {
  data: unknown;
  totalBytes: number;
  truncated: boolean;
  topKeys: string[];
}

export function compactJsonForTool(
  parsed: unknown,
  options: { path?: string; limit?: number; maxBytes?: number } = {},
): CompactJsonResult {
  const target = resolveDotPath(parsed, options.path);
  const fullText = JSON.stringify(target ?? null) ?? "null";
  const totalBytes = utf8Bytes(fullText);
  const maxBytes = Math.max(1_000, Math.min(options.maxBytes ?? DEFAULT_MAX_BYTES, HARD_MAX_BYTES));
  const initialLimit = Math.max(1, Math.min(options.limit ?? DEFAULT_ARRAY_LIMIT, HARD_ARRAY_LIMIT));
  const topKeys = target && typeof target === "object" && !Array.isArray(target)
    ? Object.keys(target as Record<string, unknown>).slice(0, 12)
    : [];

  if (totalBytes <= maxBytes) {
    let truncated = false;
    const limited = JSON.stringify(target ?? null, (_, value) => {
      if (!Array.isArray(value) || value.length <= initialLimit) return value;
      truncated = true;
      return value.slice(0, initialLimit);
    });
    return { data: truncated ? JSON.parse(limited) : target ?? null, totalBytes, truncated, topKeys };
  }

  for (const [lim, depth] of [
    [initialLimit, 4],
    [Math.min(initialLimit, 30), 3],
    [Math.min(initialLimit, 15), 2],
    [Math.min(initialLimit, 8), 2],
  ] as const) {
    const compacted = compactValue(target, lim, 0, depth);
    const serialized = JSON.stringify(compacted ?? null) ?? "null";
    if (utf8Bytes(serialized) <= maxBytes) {
      return { data: compacted ?? null, totalBytes, truncated: true, topKeys };
    }
  }

  const fallback = JSON.stringify(compactValue(target, Math.min(initialLimit, 5), 0, 2) ?? null) ?? "null";
  let preview = sliceUtf8(fallback, maxBytes - 120);
  while (utf8Bytes(JSON.stringify({ preview })) > maxBytes) preview = preview.slice(0, Math.floor(preview.length * 0.8));
  return {
    data: { preview },
    totalBytes,
    truncated: true,
    topKeys,
  };
}

/** Passive per-tab CDP Network JSON ring buffer (bounded memory, zero window.fetch tampering). */
export class NetworkJsonCapture {
  readonly #pending = new Map<string, PendingRequest>();
  readonly #entries: StoredEntry[] = [];
  #seq = 0;
  #cachedBytes = 0;

  watch(session: CdpSession): () => void {
    const offs = [
      session.on("Network.requestWillBeSent", (params) => this.#onRequest(session, params)),
      session.on("Network.responseReceived", (params) => this.#onResponse(session, params)),
      session.on("Network.loadingFinished", (params) => this.#onFinished(session, params)),
      session.on("Network.loadingFailed", (params) => this.#pending.delete(this.#key(session, params.requestId))),
    ];
    return () => {
      for (const off of offs) off();
    };
  }

  clear(): void {
    this.#pending.clear();
    this.#entries.length = 0;
    this.#cachedBytes = 0;
  }

  list(options: { filter?: string; limit?: number } = {}): NetworkJsonSummary[] {
    const kw = (options.filter ?? "").trim().toLowerCase();
    const limit = Math.max(1, Math.min(options.limit ?? 20, MAX_CAPTURED_ENTRIES));
    const result: NetworkJsonSummary[] = [];
    for (let i = this.#entries.length - 1; i >= 0 && result.length < limit; i--) {
      const entry = this.#entries[i]!;
      if (kw && !entry.url.toLowerCase().includes(kw) && !(entry.arrayHint?.toLowerCase().includes(kw)) && !entry.topKeys.some((k) => k.toLowerCase().includes(kw))) {
        continue;
      }
      result.push({
        id: entry.id,
        method: entry.method,
        status: entry.status,
        url: entry.url,
        bytes: entry.bytes,
        topKeys: entry.topKeys,
        ...(entry.arrayHint ? { arrayHint: entry.arrayHint } : {}),
      });
    }
    return result;
  }

  async read(options: { id?: string; filter?: string } = {}): Promise<CapturedJsonBody | null> {
    let target = this.#findEntry(options.id, options.filter);
    if (!target && options.filter && !options.id) {
      await Promise.all(this.#entries.map(entry => entry.loading));
      target = this.#findEntry(undefined, options.filter);
    }
    if (!target) return null;
    if (target.rawBody === null) {
      target.loading ??= this.#fetchBody(target);
      await target.loading;
    }
    if (target.rawBody === null || !this.#entries.includes(target)) return null;
    const parsed = parseJsonBody(target.rawBody);
    if (parsed === null) return null;
    return {
      id: target.id,
      method: target.method,
      status: target.status,
      url: target.url,
      bytes: target.bytes,
      raw: target.rawBody,
      parsed,
    };
  }

  #findEntry(id: string | undefined, filter: string | undefined): StoredEntry | null {
    if (id) {
      return this.#entries.find((entry) => entry.id === id) ?? null;
    }
    const kw = (filter ?? "").trim().toLowerCase();
    for (let i = this.#entries.length - 1; i >= 0; i--) {
      const entry = this.#entries[i]!;
      if (!kw || entry.url.toLowerCase().includes(kw) || entry.arrayHint?.toLowerCase().includes(kw) || entry.topKeys.some((k) => k.toLowerCase().includes(kw))) {
        return entry;
      }
    }
    return null;
  }

  #key(session: CdpSession, requestId: unknown): string {
    return `${session.id ?? "root"}:${String(requestId ?? "")}`;
  }

  #onRequest(session: CdpSession, params: Params): void {
    const request = params.request as { url?: string; method?: string } | undefined;
    const url = String(request?.url ?? "");
    if (!url || !/^https?:\/\//iu.test(url) || NOISE_URL_RE.test(url)) return;
    if (this.#pending.size >= 400) {
      const first = this.#pending.keys().next().value;
      if (first !== undefined) this.#pending.delete(first);
    }
    this.#pending.set(this.#key(session, params.requestId), {
      url,
      method: String(request?.method ?? "GET"),
      type: String(params.type ?? "Other"),
      status: 0,
      contentType: "",
      session,
    });
  }

  #onResponse(session: CdpSession, params: Params): void {
    const key = this.#key(session, params.requestId);
    const pending = this.#pending.get(key);
    const response = params.response as { url?: string; status?: number; headers?: Record<string, unknown>; mimeType?: string } | undefined;
    const url = String(response?.url ?? pending?.url ?? "");
    const status = Number(response?.status ?? 0);
    const type = String(params.type ?? pending?.type ?? "Other");
    const contentType = headerValue(response?.headers, "content-type") || String(response?.mimeType ?? "");
    const isJsonContent = contentType.toLowerCase().includes("json");
    const isLikelyApi = (type === "XHR" || type === "Fetch") && LIKELY_JSON_URL_RE.test(url) && !contentType.toLowerCase().includes("html");
    if (!url || !/^https?:\/\//iu.test(url) || NOISE_URL_RE.test(url) || status < 200 || status >= 300 || (!isJsonContent && !isLikelyApi)) {
      this.#pending.delete(key);
      return;
    }
    this.#pending.set(key, {
      url,
      method: pending?.method ?? "GET",
      type,
      status,
      contentType,
      session,
    });
  }

  #onFinished(session: CdpSession, params: Params): void {
    const key = this.#key(session, params.requestId);
    const pending = this.#pending.get(key);
    this.#pending.delete(key);
    if (!pending) return;
    const encodedLen = Number(params.encodedDataLength ?? 0);
    const entry: StoredEntry = {
      id: `j${++this.#seq}`,
      requestId: String(params.requestId ?? ""),
      session,
      url: reportableUrl(pending.url),
      method: pending.method,
      status: pending.status,
      contentType: pending.contentType,
      capturedAt: Date.now(),
      bytes: Number.isFinite(encodedLen) && encodedLen > 0 ? encodedLen : 0,
      rawBody: null,
      topKeys: [],
      arrayHint: null,
    };
    this.#entries.push(entry);
    while (this.#entries.length > MAX_CAPTURED_ENTRIES) {
      const removed = this.#entries.shift();
      if (removed?.rawBody) this.#cachedBytes -= utf8Bytes(removed.rawBody);
    }
    if (encodedLen <= MAX_CACHED_BODY_BYTES) {
      entry.loading = this.#fetchBody(entry);
    }
  }

  async #fetchBody(entry: StoredEntry): Promise<void> {
    if (entry.session.detached) return;
    try {
      const result = await entry.session.send<{ body?: string; base64Encoded?: boolean }>(
        "Network.getResponseBody",
        { requestId: entry.requestId },
        { timeoutMs: 4_000, readOnly: true },
      );
      if (!this.#entries.includes(entry)) return;
      if (typeof result.body !== "string" || result.body.length === 0) return;
      const decoded = result.base64Encoded ? Buffer.from(result.body, "base64").toString("utf8") : result.body;
      const bytes = utf8Bytes(decoded);
      if (bytes > MAX_CACHED_BODY_BYTES) {
        entry.bytes = bytes;
        return;
      }
      const parsed = parseJsonBody(decoded);
      if (parsed === null) {
        const idx = this.#entries.indexOf(entry);
        if (idx >= 0) this.#entries.splice(idx, 1);
        return;
      }
      const { topKeys, arrayHint } = summarizeParsed(parsed);
      entry.bytes = bytes;
      entry.rawBody = decoded;
      entry.topKeys = topKeys;
      entry.arrayHint = arrayHint;
      this.#cachedBytes += bytes;
      this.#evictBodiesIfNeeded(entry);
    } catch {
      // Response buffer may have been evicted by Chrome before fetch completed.
    }
  }

  #evictBodiesIfNeeded(keep: StoredEntry): void {
    for (const candidate of this.#entries) {
      if (this.#cachedBytes <= MAX_TOTAL_CACHE_BYTES) break;
      if (candidate === keep || candidate.rawBody === null) continue;
      this.#cachedBytes -= utf8Bytes(candidate.rawBody);
      candidate.rawBody = null;
      candidate.loading = undefined;
    }
  }
}

/** Expression run in page world to extract structured JSON from YouTube, JSON-LD, SSR stores, or HTML tables. */
export function pageJsonExtractorExpression(options: { path?: string; limit?: number; save?: boolean } = {}): string {
  const safeLimit = Math.max(1, Math.min(options.limit ?? DEFAULT_ARRAY_LIMIT, HARD_ARRAY_LIMIT));
  const safePath = JSON.stringify(options.path ?? "");
  return `(() => {
    const LIMIT = ${safeLimit};
    const SAVE = ${Boolean(options.save)};
    const TAKE = SAVE ? Infinity : LIMIT;
    let truncated = false;
    const take = (values, count) => {
      if (SAVE || values.length <= count) return values;
      truncated = true;
      return values.slice(0, count);
    };
    const DOT_PATH = ${safePath};
    const SKIP_RE = /^(?:log_pb|trackingParams|clickTrackingParams|rich_text|html|raw_html|extra_info|avatar_larger|video_play_addr|loggingDirectives|responseContext)$/i;
    const compact = (val, depth, maxDepth) => {
      if (val === null || val === undefined || typeof val === "number" || typeof val === "boolean") return val;
      if (typeof val === "string") {
        if (val.startsWith("data:image/") && val.length > 120) return "[data-url]";
        return val.length > 240 ? val.slice(0, 239) + "…" : val;
      }
      if (Array.isArray(val)) {
        if (depth >= maxDepth) return "[Array(" + val.length + ")]";
        const lim = depth === 0 ? LIMIT : Math.min(LIMIT, 20);
        const arr = val.slice(0, lim).map((x) => compact(x, depth + 1, maxDepth));
        return arr;
      }
      if (typeof val === "object") {
        if (depth >= maxDepth) return "{Object(" + Object.keys(val).length + ")}";
        const res = {};
        let n = 0;
        for (const [k, v] of Object.entries(val)) {
          if (n >= 28) break;
          if (SKIP_RE.test(k) || v === undefined || v === null || v === "") continue;
          const c = compact(v, depth + 1, maxDepth);
          if (c !== undefined && c !== "") { res[k] = c; n++; }
        }
        return res;
      }
      return undefined;
    };
    const resolvePath = (root, p) => {
      if (!p) return root;
      let cur = root;
      for (const seg of p.split(".").filter(Boolean)) {
        if (cur === null || cur === undefined) return undefined;
        cur = Array.isArray(cur) ? cur[Number(seg)] : typeof cur === "object" ? cur[seg] : undefined;
      }
      return cur;
    };
    const out = { url: location.href.split(/[?#]/)[0], title: document.title };
    const textOf = (node) => {
      if (!node) return "";
      if (typeof node.simpleText === "string") return node.simpleText;
      if (Array.isArray(node.runs)) return node.runs.map((r) => (r && r.text) || "").join("");
      return "";
    };

    if (window.ytInitialPlayerResponse && typeof window.ytInitialPlayerResponse === "object") {
      const vd = window.ytInitialPlayerResponse.videoDetails;
      if (vd && typeof vd === "object") {
        const captions = window.ytInitialPlayerResponse.captions?.playerCaptionsTracklistRenderer?.captionTracks;
        out.youtubeVideo = {
          id: vd.videoId,
          title: vd.title,
          author: vd.author,
          channelId: vd.channelId,
          views: vd.viewCount,
          lengthSeconds: vd.lengthSeconds,
          isLive: Boolean(vd.isLiveContent),
          keywords: Array.isArray(vd.keywords) ? take(vd.keywords, 12) : undefined,
          description: typeof vd.shortDescription === "string" ? take(vd.shortDescription, 500) : undefined,
          captionLanguages: Array.isArray(captions) ? take(captions, 10).map((c) => c.languageCode) : undefined,
        };
      }
    }

    if (window.ytInitialData && typeof window.ytInitialData === "object") {
      const videos = [];
      const seen = new Set();
      const visited = new WeakSet();
      const walk = (node, depth) => {
        if (!node || typeof node !== "object" || visited.has(node)) return;
        visited.add(node);
        if (depth > (SAVE ? 128 : 14) || videos.length >= TAKE) {
          truncated = true;
          return;
        }
        if (Array.isArray(node)) {
          for (const item of node) { if (videos.length >= TAKE) { truncated = true; break; } walk(item, depth + 1); }
          return;
        }
        const vr = node.videoRenderer || node.gridVideoRenderer || node.compactVideoRenderer || node.playlistVideoRenderer;
        if (vr && typeof vr.videoId === "string" && !seen.has(vr.videoId)) {
          seen.add(vr.videoId);
          videos.push({
            id: vr.videoId,
            title: textOf(vr.title),
            channel: textOf(vr.ownerText) || textOf(vr.shortBylineText) || textOf(vr.longBylineText),
            views: textOf(vr.viewCountText) || textOf(vr.shortViewCountText),
            duration: textOf(vr.lengthText),
            published: textOf(vr.publishedTimeText),
            url: "https://www.youtube.com/watch?v=" + vr.videoId,
          });
          return;
        }
        const lockup = node.lockupViewModel;
        if (lockup && typeof lockup.contentId === "string" && lockup.contentType === "LOCKUP_CONTENT_TYPE_VIDEO" && !seen.has(lockup.contentId)) {
          seen.add(lockup.contentId);
          const meta = lockup.metadata?.lockupMetadataViewModel;
          videos.push({
            id: lockup.contentId,
            title: meta?.title?.content || "",
            url: "https://www.youtube.com/watch?v=" + lockup.contentId,
          });
          return;
        }
        for (const v of Object.values(node)) {
          if (videos.length >= TAKE) { truncated = true; break; }
          if (v && typeof v === "object") walk(v, depth + 1);
        }
      };
      walk(window.ytInitialData, 0);
      if (videos.length > 0) out.youtubeVideos = videos;
    }

    const jsonLd = [];
    for (const el of take(Array.from(document.querySelectorAll('script[type="application/ld+json"]')), 8)) {
      try {
        const parsed = JSON.parse(el.textContent || "");
        if (parsed && typeof parsed === "object") jsonLd.push(parsed);
      } catch {}
    }
    if (jsonLd.length > 0) out.jsonLd = jsonLd;

    const ssrKeys = ["__NEXT_DATA__", "__NUXT__", "__INITIAL_STATE__", "__PRELOADED_STATE__", "__MODERN_SSR_DATA__", "__APOLLO_STATE__"];
    const ssr = {};
    for (const key of ssrKeys) {
      const val = window[key];
      if (val && typeof val === "object") {
        ssr[key] = key === "__NEXT_DATA__" && val.props?.pageProps ? val.props.pageProps : val;
      }
    }
    if (Object.keys(ssr).length > 0) out.ssr = ssr;

    if (!out.youtubeVideo && !out.youtubeVideos && Object.keys(ssr).length === 0) {
      const tables = [];
      for (const tbl of take(Array.from(document.querySelectorAll("table")), 5)) {
        const headers = Array.from(tbl.querySelectorAll("thead th, thead td")).map((el) => (el.innerText || "").trim().replace(/\\s+/g, " "));
        const rows = take(Array.from(tbl.querySelectorAll("tbody tr")), LIMIT).map((tr) =>
          Array.from(tr.querySelectorAll("td, th")).map((td) => (td.innerText || "").trim().replace(/\\s+/g, " "))
        ).filter((r) => r.some(Boolean));
        if (rows.length > 0) tables.push({ headers, rows });
      }
      if (tables.length > 0) out.tables = tables;
    }

    const target = DOT_PATH ? resolvePath(out, DOT_PATH) : out;
    if (target === undefined) throw new Error("JSON path not found.");
    const encoder = new TextEncoder();
    const text = JSON.stringify(target);
    const bytes = encoder.encode(text).length;
    if (SAVE) {
      if (bytes > ${MAX_CACHED_BODY_BYTES}) throw new Error("Page JSON exceeds 2 MiB. Select a smaller jsonPath.");
      return { data: JSON.parse(text), bytes, truncated };
    }
    if (bytes <= 44000) return { data: JSON.parse(text), bytes, truncated };
    for (const maxDepth of [5, 4, 3, 2, 1]) {
      const candidate = compact(target, 0, maxDepth);
      if (encoder.encode(JSON.stringify(candidate ?? null)).length <= 44000) return { data: candidate, bytes, truncated: true };
    }
    throw new Error("Page JSON exceeds preview size. Select a smaller jsonPath.");
  })()`;
}
