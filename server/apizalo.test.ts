import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  apiZaloPromptPart,
  connectApiZalo,
  disconnectApiZalo,
  getApiZaloStatus,
  pollApiZaloMessages,
  recordApiZaloWebhookPayload,
  setApiZaloPolling,
  updateApiZaloWebhook,
  verifyApiZaloWebhookToken,
} from "./apizalo.ts";

const tempDirs: string[] = [];
function tempConfigFile(): string {
  const dir = mkdtempSync(join(tmpdir(), "omb-apizalo-"));
  tempDirs.push(dir);
  return join(dir, "apizalo.json");
}

afterEach(() => {
  vi.unstubAllGlobals();
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

const delivery = {
  zalo_account_id: "A", timestamp: 1780000000000,
  data: { from_uid: "u1", message: "Hello" },
};
const row = {
  id: "provider-1", zalo_account_id: "A", created_at: new Date(delivery.timestamp).toISOString(),
  sender_id: "u1", content: "Hello",
};

async function setup(file: string) {
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ success: true, accounts: [], data: [row] })));
  expect((await connectApiZalo({ apiKey: "fake-account-A" }, file)).ok).toBe(true);
}

describe("apizalo integration", () => {
  it("migrates plaintext once and refuses to overwrite ciphertext if its key is lost", () => {
    const file = tempConfigFile();
    writeFileSync(file, JSON.stringify({ apiKey: "old-private-key", pollingEnabled: false }));
    expect(getApiZaloStatus(file).connected).toBe(true);
    expect(apiZaloPromptPart(file).text).not.toContain("60");
    const sealed = readFileSync(file, "utf8");
    expect(sealed).not.toContain("old-private-key");
    rmSync(file + ".key");
    expect(() => disconnectApiZalo(file)).toThrow();
    expect(apiZaloPromptPart(file).text).toBe("");
    expect(readFileSync(file, "utf8")).toBe(sealed);
  });

  it("discards stale settings, connect and polling responses after disconnect", async () => {
    const file = tempConfigFile();
    await setup(file);
    vi.stubGlobal("fetch", async () => Response.json({ data: [row] }));
    const saves = [
      updateApiZaloWebhook({ webhookUrl: "https://example.invalid", syncRemote: true }, file),
      connectApiZalo({ apiKey: "fake-account-B" }, file),
      pollApiZaloMessages(file),
    ];
    disconnectApiZalo(file);
    for (const result of await Promise.all(saves)) expect(result).toMatchObject({ ok: false, status: 409 });
    expect(getApiZaloStatus(file)).toMatchObject({ connected: false, recentMessages: [], webhookUrl: "" });
  });

  it("rotates the receiver and clears the previous account history and cursor on key changes", async () => {
    const file = tempConfigFile();
    await setup(file);
    await pollApiZaloMessages(file);
    const old = getApiZaloStatus(file);
    expect(old.lastMessageAt).toBeTruthy();
    const webhookUrl = "https://example.invalid" + old.webhookReceiverPath;
    await connectApiZalo({ apiKey: "fake-account-B", webhookUrl }, file);
    const status = getApiZaloStatus(file);
    expect(status.webhookToken).not.toBe(old.webhookToken);
    expect(status.webhookUrl).toBe("https://example.invalid" + status.webhookReceiverPath);
    expect(verifyApiZaloWebhookToken(old.webhookToken, file)).toBe(false);
    expect(status).toMatchObject({ recentMessages: [], lastMessageAt: null, lastPollAt: null });
  });

  it.each([true, false])("deduplicates equivalent webhook and poll events, webhook first=%s", async (first) => {
    const file = tempConfigFile();
    await setup(file);
    const notify = vi.fn();
    if (first) recordApiZaloWebhookPayload(delivery, file, notify);
    await pollApiZaloMessages(file, notify);
    recordApiZaloWebhookPayload(delivery, file, notify);
    await pollApiZaloMessages(file, notify);
    expect(notify).toHaveBeenCalledTimes(1);
    expect(getApiZaloStatus(file).recentMessages).toHaveLength(1);
    recordApiZaloWebhookPayload({ ...delivery, zalo_account_id: "B" }, file, notify);
    expect(getApiZaloStatus(file).recentMessages).toHaveLength(2);
  });

  it("refuses external HTTP and keeps provider errors out of status", async () => {
    const file = tempConfigFile();
    const apiKey = "fake-account-secret";
    const fetch = vi.fn(async () => Response.json({ error: apiKey }, { status: 403 }));
    vi.stubGlobal("fetch", fetch);
    expect((await connectApiZalo({ apiKey, baseUrl: "http://example.invalid" }, file)).ok).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
    expect(JSON.stringify(await connectApiZalo({ apiKey }, file))).not.toContain(apiKey);
  });

  it("starts disconnected with a 60s polling interval and webhook receiver token", () => {
    const file = tempConfigFile();
    const status = getApiZaloStatus(file);
    expect(status.connected).toBe(false);
    expect(status.baseUrl).toBe("https://apizalo.com");
    expect(status.pollingEnabled).toBe(true);
    expect(status.pollIntervalMs).toBe(60_000);
    expect(status.webhookReceiverPath).toContain("/api/apizalo/webhook-receiver?token=");
    expect(apiZaloPromptPart(file).text).toBe("");
  });

  it("connects with an API key, syncs webhook, caches accounts, and exposes prompt instructions", async () => {
    const file = tempConfigFile();
    const calls: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (input: string | URL, init?: RequestInit) => {
      const url = String(input);
      calls.push(`${init?.method ?? "GET"} ${url}`);
      if (url.endsWith("/api/v1/user/settings")) {
        return new Response(JSON.stringify({ success: true, webhook_url: "" }), { status: 200 });
      }
      if (url.endsWith("/api/v1/zalo/accounts")) {
        return new Response(JSON.stringify({
          success: true,
          accounts: [{ id: "acc-1", name: "Shop Bigman", phone: "0901234567", is_online: true, stats: {} }],
        }), { status: 200 });
      }
      if (url.endsWith("/api/v1/user/webhook")) {
        return new Response(JSON.stringify({ success: true }), { status: 200 });
      }
      return new Response("{}", { status: 404 });
    }));

    const result = await connectApiZalo({
      apiKey: "za_1234567890abcdef123456",
      webhookUrl: "https://bot.example.com/hook",
    }, file);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.status.connected).toBe(true);
    expect(result.status.apiKeyMasked).toBe("••••3456");
    expect(result.status.webhookUrl).toBe("https://bot.example.com/hook");
    expect(result.status.accounts).toHaveLength(1);
    expect(result.status.accounts[0]?.isOnline).toBe(true);
    expect(calls).toContain("POST https://apizalo.com/api/v1/user/webhook");

    const prompt = apiZaloPromptPart(file).text;
    expect(prompt).toContain("/api/apizalo/messages/send");
    expect(prompt).not.toContain(file.replaceAll("\\", "/"));
    expect(prompt).not.toContain("apiKey");
    expect(readFileSync(file, "utf8")).not.toContain("za_1234567890abcdef123456");
    expect(prompt).toContain("Shop Bigman");
  });

  it("polls incoming messages and deduplicates duplicates", async () => {
    const file = tempConfigFile();
    vi.stubGlobal("fetch", vi.fn(async (input: string | URL) => {
      const url = String(input);
      if (url.endsWith("/api/v1/user/settings")) return new Response(JSON.stringify({ success: true }), { status: 200 });
      if (url.endsWith("/api/v1/zalo/accounts")) return new Response(JSON.stringify({ success: true, accounts: [] }), { status: 200 });
      if (url.includes("/api/v1/messages?")) {
        return new Response(JSON.stringify({
          success: true,
          data: [
            { id: "m1", zalo_account_id: "acc-1", sender_id: "u1", sender_name: "Lan", content: "Chao shop", created_at: "2026-12-28T04:00:00.000Z" },
          ],
        }), { status: 200 });
      }
      return new Response("{}", { status: 404 });
    }));

    await connectApiZalo({ apiKey: "za_abcdef1234567890" }, file);
    const first = await pollApiZaloMessages(file);
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(first.added).toHaveLength(1);
    expect(first.status.recentMessages[0]?.content).toBe("Chao shop");

    const second = await pollApiZaloMessages(file);
    expect(second.ok).toBe(true);
    if (!second.ok) return;
    expect(second.added).toHaveLength(0);
  });

  it("verifies webhook token, records payload, toggles polling, and disconnects cleanly", async () => {
    const file = tempConfigFile();
    await setup(file);
    const status = getApiZaloStatus(file);
    expect(verifyApiZaloWebhookToken(status.webhookToken, file)).toBe(true);
    expect(verifyApiZaloWebhookToken("wrong-token", file)).toBe(false);

    const saved = recordApiZaloWebhookPayload({
      event: "message.received",
      zalo_account_id: "acc-1",
      timestamp: Date.parse("2026-12-28T04:05:00.000Z"),
      data: { from_uid: "u2", from_name: "Minh", message_type: "text", message: "Bao gia giup em" },
    }, file);
    expect(saved?.senderName).toBe("Minh");
    expect(getApiZaloStatus(file).recentMessages[0]?.source).toBe("webhook");

    expect(setApiZaloPolling(false, file).pollingEnabled).toBe(false);
    const disconnected = disconnectApiZalo(file);
    expect(disconnected.connected).toBe(false);
    expect(disconnected.recentMessages).toHaveLength(0);
    expect(verifyApiZaloWebhookToken(status.webhookToken, file)).toBe(false);
    expect(recordApiZaloWebhookPayload(delivery, file)).toBeNull();
    expect(getApiZaloStatus(file).recentMessages).toEqual([]);
    expect(disconnected.webhookToken).not.toBe(status.webhookToken);
  });
});
