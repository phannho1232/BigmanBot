import { randomBytes, timingSafeEqual } from "node:crypto";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { writeFileAtomic } from "./atomic.ts";
import { DATA_DIR } from "./config.ts";
import type { PromptPart } from "./system-prompt.ts";

export const DEFAULT_APIZALO_BASE_URL = "https://apizalo.com";
export const APIZALO_POLL_INTERVAL_MS = 60_000;
const MAX_RECENT_MESSAGES = 50;
const REQUEST_TIMEOUT_MS = 12_000;

export interface ApiZaloAccountSummary {
  id: string;
  name: string;
  phone: string;
  avatar: string | null;
  isOnline: boolean;
  strangerMessagesCount: number;
  addFriendCount: number;
}

export interface ApiZaloIncomingMessage {
  id: string;
  zaloAccountId: string;
  senderId: string;
  senderName: string;
  content: string;
  messageType: string;
  createdAt: string;
  source: "poll" | "webhook";
}

interface StoredApiZaloConfig {
  baseUrl: string;
  apiKey: string;
  webhookUrl?: string;
  webhookSecret: string;
  pollingEnabled: boolean;
  pollIntervalMs: number;
  lastPollAt?: number;
  lastMessageAt?: string;
  lastError?: string | null;
  lastIncomingCount?: number;
  accounts?: ApiZaloAccountSummary[];
  recentMessages?: ApiZaloIncomingMessage[];
  updatedAt: number;
}

export interface ApiZaloPublicStatus {
  connected: boolean;
  baseUrl: string;
  apiKeyMasked?: string;
  webhookUrl: string;
  webhookReceiverPath: string;
  webhookToken?: string;
  pollingEnabled: boolean;
  pollIntervalMs: number;
  lastPollAt: number | null;
  lastMessageAt: string | null;
  lastError: string | null;
  lastIncomingCount: number;
  accounts: ApiZaloAccountSummary[];
  recentMessages: ApiZaloIncomingMessage[];
}

function storagePath(customFile?: string): string {
  return customFile ?? join(DATA_DIR, "apizalo.json");
}

function readStore(customFile?: string): Partial<StoredApiZaloConfig> {
  const file = storagePath(customFile);
  if (!existsSync(file)) return {};
  try {
    const parsed = JSON.parse(readFileSync(file, "utf8"));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Partial<StoredApiZaloConfig>) : {};
  } catch {
    return {};
  }
}

function writeStore(next: Partial<StoredApiZaloConfig>, customFile?: string): void {
  const file = storagePath(customFile);
  mkdirSync(dirname(file), { recursive: true });
  writeFileAtomic(file, JSON.stringify(next, null, 2));
}

function ensureWebhookSecret(store: Partial<StoredApiZaloConfig>): string {
  return typeof store.webhookSecret === "string" && store.webhookSecret.length >= 16
    ? store.webhookSecret
    : randomBytes(24).toString("hex");
}

function normalizeBaseUrl(raw: string | undefined): string | null {
  const trimmed = (raw ?? "").trim() || DEFAULT_APIZALO_BASE_URL;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
  return parsed.origin;
}

function normalizeWebhookUrl(raw: string | undefined): string | null {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return "";
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
  return parsed.href;
}

function maskApiKey(key: string): string {
  if (key.length <= 10) return "••••";
  return `${key.slice(0, 6)}••••${key.slice(-4)}`;
}

function normalizeAccount(raw: unknown): ApiZaloAccountSummary | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;
  const id = typeof record.id === "string" || typeof record.id === "number" ? String(record.id) : "";
  if (!id) return null;
  const stats = record.stats && typeof record.stats === "object" ? (record.stats as Record<string, unknown>) : {};
  return {
    id,
    name: typeof record.name === "string" ? record.name : (typeof record.phone === "string" ? record.phone : id),
    phone: typeof record.phone === "string" ? record.phone : "",
    avatar: typeof record.avatar === "string" ? record.avatar : null,
    isOnline: Boolean(record.is_online),
    strangerMessagesCount: typeof stats.stranger_messages_count === "number" ? stats.stranger_messages_count : 0,
    addFriendCount: typeof stats.add_friend_count === "number" ? stats.add_friend_count : 0,
  };
}

function authHeaders(apiKey: string): Record<string, string> {
  return {
    "x-api-key": apiKey,
    Authorization: `Bearer ${apiKey}`,
    Accept: "application/json",
    "Content-Type": "application/json",
  };
}

function mergeRecentMessages(
  existing: readonly ApiZaloIncomingMessage[],
  incoming: readonly ApiZaloIncomingMessage[],
): { messages: ApiZaloIncomingMessage[]; added: ApiZaloIncomingMessage[] } {
  const seen = new Set(existing.map((item) => item.id));
  const added: ApiZaloIncomingMessage[] = [];
  for (const item of incoming) {
    if (!item.id || seen.has(item.id)) continue;
    seen.add(item.id);
    added.push(item);
  }
  const combined = [...added, ...existing]
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, MAX_RECENT_MESSAGES);
  return { messages: combined, added };
}

export function getApiZaloStatus(customFile?: string, includeWebhookToken = true): ApiZaloPublicStatus {
  const store = readStore(customFile);
  let webhookSecret = store.webhookSecret;
  if (typeof webhookSecret !== "string" || webhookSecret.length < 16) {
    webhookSecret = ensureWebhookSecret(store);
    if (includeWebhookToken) {
      writeStore({ ...store, webhookSecret, updatedAt: store.updatedAt ?? Date.now() }, customFile);
    }
  }
  const baseUrl = normalizeBaseUrl(store.baseUrl) ?? DEFAULT_APIZALO_BASE_URL;
  const connected = typeof store.apiKey === "string" && store.apiKey.trim().length > 0;
  const path = `/api/apizalo/webhook-receiver?token=${webhookSecret}`;
  return {
    connected,
    baseUrl,
    ...(connected && store.apiKey ? { apiKeyMasked: maskApiKey(store.apiKey) } : {}),
    webhookUrl: typeof store.webhookUrl === "string" ? store.webhookUrl : "",
    webhookReceiverPath: includeWebhookToken ? path : "/api/apizalo/webhook-receiver",
    ...(includeWebhookToken ? { webhookToken: webhookSecret } : {}),
    pollingEnabled: store.pollingEnabled !== false,
    pollIntervalMs: typeof store.pollIntervalMs === "number" && store.pollIntervalMs >= 15_000
      ? store.pollIntervalMs
      : APIZALO_POLL_INTERVAL_MS,
    lastPollAt: typeof store.lastPollAt === "number" ? store.lastPollAt : null,
    lastMessageAt: typeof store.lastMessageAt === "string" ? store.lastMessageAt : null,
    lastError: typeof store.lastError === "string" ? store.lastError : null,
    lastIncomingCount: typeof store.lastIncomingCount === "number" ? store.lastIncomingCount : 0,
    accounts: Array.isArray(store.accounts) ? store.accounts : [],
    recentMessages: Array.isArray(store.recentMessages) ? store.recentMessages : [],
  };
}

export async function apiZaloFetch(
  path: string,
  init: { method?: string; body?: unknown; apiKey?: string; baseUrl?: string } = {},
  customFile?: string,
): Promise<{ ok: true; data: any } | { ok: false; status: number; error: string }> {
  const store = readStore(customFile);
  const apiKey = (init.apiKey ?? store.apiKey ?? "").trim();
  const baseUrl = normalizeBaseUrl(init.baseUrl ?? store.baseUrl);
  if (!apiKey) return { ok: false, status: 400, error: "Chưa kết nối ApiZalo API Key." };
  if (!baseUrl) return { ok: false, status: 400, error: "Địa chỉ ApiZalo không hợp lệ." };
  try {
    const response = await fetch(`${baseUrl}${path}`, {
      method: init.method ?? "GET",
      headers: authHeaders(apiKey),
      ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    const data: any = await response.json().catch(() => null);
    if (!response.ok) {
      const msg = typeof data?.message === "string"
        ? data.message
        : typeof data?.error === "string"
          ? data.error
          : `ApiZalo trả về lỗi HTTP ${response.status}.`;
      return { ok: false, status: response.status >= 400 && response.status < 500 ? response.status : 502, error: msg };
    }
    return { ok: true, data };
  } catch (err) {
    return {
      ok: false,
      status: 502,
      error: `Không kết nối được tới ${baseUrl}: ${err instanceof Error ? err.message : "lỗi mạng"}`,
    };
  }
}

export async function connectApiZalo(
  input: { baseUrl?: string; apiKey: string; webhookUrl?: string; pollingEnabled?: boolean },
  customFile?: string,
): Promise<{ ok: true; status: ApiZaloPublicStatus } | { ok: false; status: number; error: string }> {
  const apiKey = input.apiKey.trim();
  if (!apiKey) return { ok: false, status: 400, error: "Vui lòng nhập API Key từ apizalo.com." };
  const baseUrl = normalizeBaseUrl(input.baseUrl);
  if (!baseUrl) return { ok: false, status: 400, error: "URL máy chủ ApiZalo phải bắt đầu bằng https:// hoặc http://." };
  const webhookUrl = normalizeWebhookUrl(input.webhookUrl);
  if (webhookUrl === null) return { ok: false, status: 400, error: "Webhook URL không hợp lệ." };

  const settingsRes = await apiZaloFetch("/api/v1/user/settings", { apiKey, baseUrl }, customFile);
  if (!settingsRes.ok) {
    const status = settingsRes.status === 401 || settingsRes.status === 403 ? 401 : settingsRes.status;
    return { ok: false, status, error: settingsRes.error };
  }

  const accountsRes = await apiZaloFetch("/api/v1/zalo/accounts", { apiKey, baseUrl }, customFile);
  const accounts = accountsRes.ok && Array.isArray(accountsRes.data?.accounts)
    ? accountsRes.data.accounts.map(normalizeAccount).filter((item: ApiZaloAccountSummary | null): item is ApiZaloAccountSummary => item !== null)
    : [];

  let resolvedWebhookUrl = webhookUrl || (typeof settingsRes.data?.webhook_url === "string" ? settingsRes.data.webhook_url : "");
  if (webhookUrl) {
    const syncRes = await apiZaloFetch("/api/v1/user/webhook", { method: "POST", body: { webhook_url: webhookUrl }, apiKey, baseUrl }, customFile);
    if (!syncRes.ok) return { ok: false, status: syncRes.status, error: `API Key hợp lệ nhưng không cập nhật được Webhook URL: ${syncRes.error}` };
    resolvedWebhookUrl = webhookUrl;
  }

  const prev = readStore(customFile);
  writeStore({
    ...prev,
    baseUrl,
    apiKey,
    webhookUrl: resolvedWebhookUrl,
    webhookSecret: ensureWebhookSecret(prev),
    pollingEnabled: input.pollingEnabled ?? prev.pollingEnabled ?? true,
    pollIntervalMs: prev.pollIntervalMs ?? APIZALO_POLL_INTERVAL_MS,
    lastError: null,
    accounts,
    updatedAt: Date.now(),
  }, customFile);

  return { ok: true, status: getApiZaloStatus(customFile) };
}

export async function updateApiZaloWebhook(
  input: { webhookUrl: string; syncRemote?: boolean },
  customFile?: string,
): Promise<{ ok: true; status: ApiZaloPublicStatus } | { ok: false; status: number; error: string }> {
  const webhookUrl = normalizeWebhookUrl(input.webhookUrl);
  if (webhookUrl === null) return { ok: false, status: 400, error: "Webhook URL không hợp lệ." };
  const store = readStore(customFile);
  if (input.syncRemote && store.apiKey) {
    const syncRes = await apiZaloFetch("/api/v1/user/webhook", { method: "POST", body: { webhook_url: webhookUrl } }, customFile);
    if (!syncRes.ok) return { ok: false, status: syncRes.status, error: syncRes.error };
  }
  writeStore({
    ...store,
    webhookUrl,
    webhookSecret: ensureWebhookSecret(store),
    updatedAt: Date.now(),
  }, customFile);
  return { ok: true, status: getApiZaloStatus(customFile) };
}

export function setApiZaloPolling(enabled: boolean, customFile?: string): ApiZaloPublicStatus {
  const store = readStore(customFile);
  writeStore({
    ...store,
    webhookSecret: ensureWebhookSecret(store),
    pollingEnabled: enabled,
    pollIntervalMs: store.pollIntervalMs ?? APIZALO_POLL_INTERVAL_MS,
    updatedAt: Date.now(),
  }, customFile);
  return getApiZaloStatus(customFile);
}

export function disconnectApiZalo(customFile?: string): ApiZaloPublicStatus {
  const store = readStore(customFile);
  writeStore({
    baseUrl: normalizeBaseUrl(store.baseUrl) ?? DEFAULT_APIZALO_BASE_URL,
    webhookUrl: "",
    webhookSecret: ensureWebhookSecret(store),
    pollingEnabled: false,
    pollIntervalMs: APIZALO_POLL_INTERVAL_MS,
    accounts: [],
    recentMessages: [],
    lastError: null,
    lastIncomingCount: 0,
    updatedAt: Date.now(),
  }, customFile);
  return getApiZaloStatus(customFile);
}

export async function pollApiZaloMessages(
  customFile?: string,
  onNewMessages?: (messages: ApiZaloIncomingMessage[]) => void,
): Promise<{ ok: true; status: ApiZaloPublicStatus; added: ApiZaloIncomingMessage[] } | { ok: false; status: number; error: string }> {
  const store = readStore(customFile);
  if (!store.apiKey?.trim()) return { ok: false, status: 400, error: "Chưa kết nối ApiZalo API Key." };

  const params = new URLSearchParams({ direction: "incoming", limit: "50" });
  if (typeof store.lastMessageAt === "string" && store.lastMessageAt.trim()) {
    params.set("since", store.lastMessageAt.trim());
  }

  const res = await apiZaloFetch(`/api/v1/messages?${params.toString()}`, {}, customFile);
  const now = Date.now();
  const latest = readStore(customFile);
  if (latest.apiKey?.trim() !== store.apiKey.trim()) {
    return { ok: false, status: 409, error: "Cấu hình ApiZalo đã thay đổi trong lúc kiểm tra tin nhắn." };
  }
  if (!res.ok) {
    writeStore({ ...latest, lastPollAt: now, lastError: res.error, updatedAt: now }, customFile);
    return { ok: false, status: res.status, error: res.error };
  }

  const rows: unknown[] = Array.isArray(res.data?.data) ? res.data.data : [];
  const parsed: ApiZaloIncomingMessage[] = [];
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const item = row as Record<string, unknown>;
    const createdAt = typeof item.created_at === "string" ? item.created_at : new Date(now).toISOString();
    const senderId = typeof item.sender_id === "string" ? item.sender_id : "";
    const content = typeof item.content === "string" ? item.content : "";
    const rawId = item.id !== undefined && item.id !== null ? String(item.id) : `${senderId}-${createdAt}-${content.slice(0, 24)}`;
    parsed.push({
      id: rawId,
      zaloAccountId: typeof item.zalo_account_id === "string" ? item.zalo_account_id : "",
      senderId,
      senderName: typeof item.sender_name === "string" ? item.sender_name : senderId,
      content,
      messageType: typeof item.message_type === "string" ? item.message_type : "text",
      createdAt,
      source: "poll",
    });
  }

  const existing = Array.isArray(latest.recentMessages) ? latest.recentMessages : [];
  const { messages, added } = mergeRecentMessages(existing, parsed);
  const newestAt = messages[0]?.createdAt ?? latest.lastMessageAt;

  writeStore({
    ...latest,
    lastPollAt: now,
    lastMessageAt: newestAt,
    lastError: null,
    lastIncomingCount: added.length,
    recentMessages: messages,
    updatedAt: now,
  }, customFile);

  if (added.length > 0 && onNewMessages) onNewMessages(added);
  return { ok: true, status: getApiZaloStatus(customFile), added };
}

export function verifyApiZaloWebhookToken(supplied: string | undefined, customFile?: string): boolean {
  if (!supplied) return false;
  const store = readStore(customFile);
  if (typeof store.webhookSecret !== "string" || !store.webhookSecret) return false;
  const a = Buffer.from(supplied);
  const b = Buffer.from(store.webhookSecret);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function recordApiZaloWebhookPayload(
  payload: unknown,
  customFile?: string,
  onNewMessages?: (messages: ApiZaloIncomingMessage[]) => void,
): ApiZaloIncomingMessage | null {
  if (!payload || typeof payload !== "object") return null;
  const root = payload as Record<string, unknown>;
  const data = root.data && typeof root.data === "object" ? (root.data as Record<string, unknown>) : {};
  const ts = typeof root.timestamp === "number" ? root.timestamp : Date.now();
  const createdAt = new Date(ts).toISOString();
  const senderId = typeof data.from_uid === "string" ? data.from_uid : "";
  const content = typeof data.message === "string" ? data.message : "";
  const message: ApiZaloIncomingMessage = {
    id: `wh-${typeof root.zalo_account_id === "string" ? root.zalo_account_id : "zalo"}-${ts}-${senderId}`,
    zaloAccountId: typeof root.zalo_account_id === "string" ? root.zalo_account_id : "",
    senderId,
    senderName: typeof data.from_name === "string" ? data.from_name : senderId,
    content,
    messageType: typeof data.message_type === "string" ? data.message_type : "text",
    createdAt,
    source: "webhook",
  };
  const store = readStore(customFile);
  const existing = Array.isArray(store.recentMessages) ? store.recentMessages : [];
  const { messages, added } = mergeRecentMessages(existing, [message]);
  writeStore({
    ...store,
    lastMessageAt: messages[0]?.createdAt ?? store.lastMessageAt,
    recentMessages: messages,
    updatedAt: Date.now(),
  }, customFile);
  if (added.length > 0 && onNewMessages) onNewMessages(added);
  return message;
}

export function startApiZaloPolling(
  options: { customFile?: string; intervalMs?: number; onNewMessages?: (messages: ApiZaloIncomingMessage[]) => void } = {},
): () => void {
  const intervalMs = options.intervalMs ?? APIZALO_POLL_INTERVAL_MS;
  let running = false;
  const tick = async () => {
    if (running) return;
    const store = readStore(options.customFile);
    if (!store.apiKey?.trim() || store.pollingEnabled === false) return;
    running = true;
    try {
      await pollApiZaloMessages(options.customFile, options.onNewMessages);
    } finally {
      running = false;
    }
  };
  const timer = setInterval(() => void tick(), intervalMs);
  timer.unref?.();
  return () => clearInterval(timer);
}

export function apiZaloPromptPart(customFile?: string): PromptPart {
  const store = readStore(customFile);
  if (!store.apiKey?.trim()) {
    return { id: "apizalo", label: "ApiZalo", text: "" };
  }
  const baseUrl = normalizeBaseUrl(store.baseUrl) ?? DEFAULT_APIZALO_BASE_URL;
  const filePath = storagePath(customFile).replace(/\\/g, "/");
  const accountLines = Array.isArray(store.accounts) && store.accounts.length > 0
    ? store.accounts.map((acc) => `  - \`${acc.id}\` · **${acc.name}** (${acc.phone || "không rõ SĐT"}) — ${acc.isOnline ? "online" : "offline"}`).join("\n")
    : "  - (Chưa tải danh sách tài khoản; gọi `GET /api/v1/zalo/accounts` để kiểm tra.)";

  return {
    id: "apizalo",
    label: "ApiZalo",
    text: [
      "\n\n## Kết nối ApiZalo (REST API)",
      `- Người dùng ĐÃ KẾT NỐI **ApiZalo** tại \`${baseUrl}\`.`,
      `- **TUYỆT ĐỐI KHÔNG** mở trình duyệt \`chat.zalo.me\` để chụp ảnh đọc tin khi người dùng yêu cầu gửi tin, đọc tin, tra cứu SĐT, kết bạn hoặc lấy danh sách bạn bè Zalo.`,
      `- API Key được lưu sẵn tại \`${filePath}\` (trường \`apiKey\`). Khi cần gọi API, hãy đọc \`apiKey\` từ tệp đó và truyền header \`x-api-key: <apiKey>\` (hoặc \`Authorization: Bearer <apiKey>\`).`,
      "- Tài khoản Zalo hiện có:",
      accountLines,
      "- Các endpoint chính:",
      `  - Danh sách tài khoản: \`GET ${baseUrl}/api/v1/zalo/accounts\``,
      `  - Gửi tin nhắn: \`POST ${baseUrl}/api/v1/messages/send\` body JSON \`{ "zalo_account_id", "phone", "message", "images": [], "action": "make_friend" }\``,
      `  - Đọc tin nhắn đến/đi: \`GET ${baseUrl}/api/v1/messages?direction=incoming&limit=50&since=<ISO_OR_MS>\``,
      `  - Tìm Zalo theo SĐT: \`POST ${baseUrl}/api/v1/users/lookup\` body JSON \`{ "phone", "zalo_account_id" }\``,
      `  - Gửi lời mời kết bạn: \`POST ${baseUrl}/api/v1/friends/add\` body JSON \`{ "phone", "zalo_account_id", "message" }\``,
      `  - Danh sách bạn bè: \`GET ${baseUrl}/api/v1/friends/list?zalo_account_id=<ID>\``,
      `  - Cấu hình Webhook: \`POST ${baseUrl}/api/v1/user/webhook\` body JSON \`{ "webhook_url" }\``,
      "- Trên máy local, server đã bật polling kiểm tra tin nhắn mới mỗi 60 giây và lưu tin gần nhất trong trường `recentMessages` của tệp cấu hình trên.",
    ].join("\n"),
  };
}
