import { randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { join } from "node:path";
import { providerJson, readIntegration, writeIntegration } from "./integration-store.ts";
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
  revision: string;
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
  return readIntegration(storagePath(customFile));
}

function writeStore(next: Partial<StoredApiZaloConfig>, customFile?: string): void {
  writeIntegration(storagePath(customFile), next);
}

function ensureWebhookSecret(store: Partial<StoredApiZaloConfig>): string {
  return typeof store.webhookSecret === "string" && store.webhookSecret.length >= 16
    ? store.webhookSecret
    : randomBytes(24).toString("hex");
}

const changed = { ok: false, status: 409, error: "Cấu hình ApiZalo đã thay đổi. Vui lòng tải lại." } as const;

function allowedUrl(parsed: URL): boolean {
  return !parsed.username && !parsed.password && (parsed.protocol === "https:" ||
    (parsed.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname)));
}

function normalizeBaseUrl(raw: string | undefined): string | null {
  const trimmed = (raw ?? "").trim() || DEFAULT_APIZALO_BASE_URL;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (!allowedUrl(parsed)) return null;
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
  if (!allowedUrl(parsed)) return null;
  return parsed.href;
}

function maskApiKey(key: string): string {
  return key.length <= 10 ? "••••" : `••••${key.slice(-4)}`;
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
  const seen = [...existing];
  const added: ApiZaloIncomingMessage[] = [];
  for (const item of incoming) {
    if (!item.id || seen.some(other => other.zaloAccountId === item.zaloAccountId && other.id === item.id)) continue;
    const match = seen.findIndex(other => other.source !== item.source &&
      other.zaloAccountId === item.zaloAccountId && other.senderId === item.senderId &&
      other.content === item.content && other.messageType === item.messageType &&
      Date.parse(other.createdAt) === Date.parse(item.createdAt));
    if (match >= 0) {
      if (item.source === "poll") seen[match] = item;
      continue;
    }
    seen.push(item);
    added.push(item);
  }
  const combined = seen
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
    webhookUrl: includeWebhookToken && typeof store.webhookUrl === "string" ? store.webhookUrl : "",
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
      redirect: "error",
      method: init.method ?? "GET",
      headers: authHeaders(apiKey),
      ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    const data = await providerJson(response, apiKey);
    if (!init.apiKey && readStore(customFile).revision !== store.revision) return changed;
    if (!response.ok || !data || data.success === false) {
      const msg = response.ok ? "Phản hồi ApiZalo không hợp lệ." : `ApiZalo trả về lỗi HTTP ${response.status}.`;
      return { ok: false, status: response.status >= 400 && response.status < 500 ? response.status : 502, error: msg };
    }
    return { ok: true, data };
  } catch {
    return {
      ok: false,
      status: 502,
      error: `Không kết nối được tới ${baseUrl}.`,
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
  if (!baseUrl) return { ok: false, status: 400, error: "Máy chủ ApiZalo cần HTTPS hoặc địa chỉ cục bộ." };
  const initial = readStore(customFile);
  const switching = Boolean(initial.apiKey && (initial.apiKey !== apiKey || initial.baseUrl !== baseUrl));
  const webhookSecret = ensureWebhookSecret(switching ? {} : initial);
  let webhookUrl = normalizeWebhookUrl(input.webhookUrl);
  if (webhookUrl === null) return { ok: false, status: 400, error: "Webhook URL không hợp lệ." };
  if (webhookUrl && switching) {
    const receiver = new URL(webhookUrl);
    if (receiver.pathname === "/api/apizalo/webhook-receiver" && receiver.searchParams.get("token") === initial.webhookSecret) {
      receiver.searchParams.set("token", webhookSecret);
      webhookUrl = receiver.href;
    } else if (webhookUrl === initial.webhookUrl) {
      webhookUrl = "";
    }
  }

  const settingsRes = await apiZaloFetch("/api/v1/user/settings", { apiKey, baseUrl }, customFile);
  if (!settingsRes.ok) {
    const status = settingsRes.status === 401 || settingsRes.status === 403 ? 401 : settingsRes.status;
    return { ok: false, status, error: settingsRes.error };
  }

  const accountsRes = await apiZaloFetch("/api/v1/zalo/accounts", { apiKey, baseUrl }, customFile);
  const accounts = accountsRes.ok && Array.isArray(accountsRes.data?.accounts)
    ? accountsRes.data.accounts.map(normalizeAccount).filter((item: ApiZaloAccountSummary | null): item is ApiZaloAccountSummary => item !== null)
    : [];

  if (readStore(customFile).revision !== initial.revision) return changed;
  const resolvedWebhookUrl = webhookUrl || normalizeWebhookUrl(typeof settingsRes.data?.webhook_url === "string" ? settingsRes.data.webhook_url : "") || "";
  if (webhookUrl) {
    const syncRes = await apiZaloFetch("/api/v1/user/webhook", { method: "POST", body: { webhook_url: webhookUrl }, apiKey, baseUrl }, customFile);
    if (!syncRes.ok) return { ok: false, status: syncRes.status, error: `API Key hợp lệ nhưng không cập nhật được Webhook URL: ${syncRes.error}` };
  }

  const prev = readStore(customFile);
  if (prev.revision !== initial.revision) return changed;
  writeStore({
    ...(!switching && prev.apiKey ? prev : {}),
    revision: randomUUID(),
    baseUrl,
    apiKey,
    webhookUrl: resolvedWebhookUrl,
    webhookSecret,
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
  if (!store.apiKey) return changed;
  if (input.syncRemote) {
    const syncRes = await apiZaloFetch("/api/v1/user/webhook", { method: "POST", body: { webhook_url: webhookUrl } }, customFile);
    if (!syncRes.ok) return { ok: false, status: syncRes.status, error: syncRes.error };
  }
  const latest = readStore(customFile);
  if (latest.revision !== store.revision) return changed;
  writeStore({
    ...latest,
    revision: randomUUID(),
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
    revision: randomUUID(),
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
    revision: randomUUID(),
    webhookSecret: ensureWebhookSecret({}),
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
  if (latest.revision !== store.revision || latest.apiKey !== store.apiKey) return changed;
  if (!res.ok) {
    writeStore({ ...latest, lastPollAt: now, lastError: res.error, updatedAt: now }, customFile);
    return { ok: false, status: res.status, error: res.error };
  }

  const rows: unknown[] = Array.isArray(res.data?.data) ? res.data.data : [];
  const parsed: ApiZaloIncomingMessage[] = [];
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const item = row as Record<string, unknown>;
    const rawTime = item.created_at;
    const date = typeof rawTime === "number" ? new Date(rawTime < 1e11 ? rawTime * 1000 : rawTime)
      : new Date(typeof rawTime === "string" ? rawTime : now);
    if (!Number.isFinite(date.getTime())) continue;
    const createdAt = date.toISOString();
    const senderId = String(item.sender_id ?? "");
    const content = typeof item.content === "string" ? item.content : "";
    const account = String(item.zalo_account_id ?? "");
    if (latest.accounts?.length && !latest.accounts.some(a => a.id === account)) continue;
    const rawId = String(item.message_id ?? item.id ?? JSON.stringify([account, date.getTime(), senderId, content]));
    parsed.push({
      id: rawId,
      zaloAccountId: account,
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
  const newestAt = parsed.reduce<string | undefined>((cursor, item) =>
    !cursor || Date.parse(item.createdAt) > Date.parse(cursor) ? item.createdAt : cursor, latest.lastMessageAt);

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
  if (!store.apiKey?.trim() || typeof store.webhookSecret !== "string" || !store.webhookSecret) return false;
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
  const store = readStore(customFile);
  if (!store.apiKey?.trim() || (root.event && root.event !== "message.received")) return null;
  const account = String(root.zalo_account_id ?? "");
  const senderId = String(data.from_uid ?? "");
  if (!senderId || !account || (store.accounts?.length && !store.accounts.some(a => a.id === account))) return null;
  const timestamp = Number(root.timestamp ?? Date.now());
  const ts = timestamp < 1e11 ? timestamp * 1000 : timestamp;
  if (!Number.isFinite(new Date(ts).getTime())) return null;
  const createdAt = new Date(ts).toISOString();
  const content = typeof data.message === "string" ? data.message : "";
  const providerId = data.message_id ?? data.msg_id ?? root.message_id ?? data.id;
  const message: ApiZaloIncomingMessage = {
    id: String(providerId ?? JSON.stringify([account, ts, senderId, content])),
    zaloAccountId: account,
    senderId,
    senderName: typeof data.from_name === "string" ? data.from_name : senderId,
    content,
    messageType: typeof data.message_type === "string" ? data.message_type : "text",
    createdAt,
    source: "webhook",
  };
  const existing = Array.isArray(store.recentMessages) ? store.recentMessages : [];
  const { messages, added } = mergeRecentMessages(existing, [message]);
  if (!added.length) return message;
  writeStore({
    ...store,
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
    running = true;
    try {
      const store = readStore(options.customFile);
      if (store.apiKey?.trim() && store.pollingEnabled !== false) {
        await pollApiZaloMessages(options.customFile, options.onNewMessages);
      }
    } catch {
      console.warn("ApiZalo polling failed. Check the integration configuration.");
    } finally {
      running = false;
    }
  };
  const timer = setInterval(() => void tick(), intervalMs);
  timer.unref?.();
  return () => clearInterval(timer);
}

export function apiZaloPromptPart(customFile?: string): PromptPart {
  const offline = { id: "apizalo", label: "ApiZalo", text: "" };
  let store: Partial<StoredApiZaloConfig>;
  try { store = readStore(customFile); } catch { return offline; }
  if (!store.apiKey?.trim()) return offline;
  const accountLines = Array.isArray(store.accounts) && store.accounts.length > 0
    ? store.accounts.map((acc) => `  - \`${acc.id}\` · **${acc.name}** (${acc.phone || "không rõ SĐT"}) — ${acc.isOnline ? "online" : "offline"}`).join("\n")
    : "  - (Chưa tải danh sách tài khoản; gọi `GET /api/apizalo/accounts` để kiểm tra.)";

  return {
    id: "apizalo",
    label: "ApiZalo",
    text: [
      "\n\n## Kết nối ApiZalo (REST API)",
      "- Dùng các thao tác máy chủ ApiZalo khi đã được cấp quyền. Không đọc tệp cấu hình, yêu cầu khóa hoặc mở chat.zalo.me. Nếu thiếu quyền, hãy báo cho người dùng.",
      "- Tài khoản Zalo hiện có:",
      accountLines,
      "- GET /api/apizalo/accounts, GET /api/apizalo/messages?direction=incoming&limit=50, GET /api/apizalo/friends/list",
      "- POST /api/apizalo/users/lookup (phone, zalo_account_id)",
      "- Chỉ khi người dùng yêu cầu gửi tin hoặc kết bạn: POST /api/apizalo/messages/send (zalo_account_id, phone, message) hoặc POST /api/apizalo/friends/add (phone, zalo_account_id, message).",
      store.pollingEnabled === false ? "- Đã tắt kiểm tra tin nhắn tự động." : "- Tự động kiểm tra tin nhắn mỗi 60 giây.",
    ].join("\n"),
  };
}
