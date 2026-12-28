import { mkdtempSync, rmSync } from "node:fs";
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

describe("apizalo integration", () => {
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
    expect(result.status.apiKeyMasked).toBe("za_123••••3456");
    expect(result.status.webhookUrl).toBe("https://bot.example.com/hook");
    expect(result.status.accounts).toHaveLength(1);
    expect(result.status.accounts[0]?.isOnline).toBe(true);
    expect(calls).toContain("POST https://apizalo.com/api/v1/user/webhook");

    const prompt = apiZaloPromptPart(file).text;
    expect(prompt).toContain("https://apizalo.com/api/v1/messages/send");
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

  it("verifies webhook token, records payload, toggles polling, and disconnects cleanly", () => {
    const file = tempConfigFile();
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
  });
});
