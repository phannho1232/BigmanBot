import {
  apiZaloFetch,
  connectApiZalo,
  disconnectApiZalo,
  getApiZaloStatus,
  pollApiZaloMessages,
  recordApiZaloWebhookPayload,
  setApiZaloPolling,
  updateApiZaloWebhook,
  verifyApiZaloWebhookToken,
  type ApiZaloIncomingMessage,
} from "../apizalo.ts";
import { PASS, type RouteHandler } from "./table.ts";

export async function handleApiZaloWebhookRequest(
  ctx: {
    req: Parameters<RouteHandler>[0]["req"];
    res: Parameters<RouteHandler>[0]["res"];
    url: URL;
    path: string;
    method: string;
    json: Parameters<RouteHandler>[0]["json"];
    readBody: Parameters<RouteHandler>[0]["readBody"];
  },
  options: { customFile?: string; onNewMessages?: (messages: ApiZaloIncomingMessage[]) => void } = {},
): Promise<boolean> {
  if (ctx.path !== "/api/apizalo/webhook-receiver") return false;
  ctx.res.setHeader("Cache-Control", "no-store");
  if (ctx.method !== "POST") {
    ctx.json(ctx.res, 405, { error: "method not allowed" });
    return true;
  }
  const token = ctx.url.searchParams.get("token") ?? undefined;
  if (!verifyApiZaloWebhookToken(token, options.customFile)) {
    ctx.json(ctx.res, 403, { error: "invalid webhook token" });
    return true;
  }
  const body = await ctx.readBody(ctx.req, 128_000);
  if (!verifyApiZaloWebhookToken(token, options.customFile)) {
    ctx.json(ctx.res, 403, { error: "invalid webhook token" });
    return true;
  }
  const recorded = recordApiZaloWebhookPayload(body, options.customFile, options.onNewMessages);
  if (recorded) ctx.json(ctx.res, 200, { success: true, id: recorded.id });
  else ctx.json(ctx.res, 400, { error: "invalid webhook payload" });
  return true;
}

export function createApiZaloRoutes(
  options: { customFile?: string; onNewMessages?: (messages: ApiZaloIncomingMessage[]) => void } = {},
): RouteHandler {
  const { customFile, onNewMessages } = options;
  return async ({ req, res, url, path, method, auth, json, readBody }) => {
    if (path !== "/api/apizalo" && !path.startsWith("/api/apizalo/")) return PASS;
    res.setHeader("Cache-Control", "no-store");

    if (await handleApiZaloWebhookRequest({ req, res, url, path, method, json, readBody }, { customFile, onNewMessages })) {
      return;
    }

    if (!auth.scopes.includes("admin")) {
      return json(res, 403, { error: "Only the owner or an admin can manage ApiZalo." });
    }

    if (path === "/api/apizalo") {
      if (method === "GET") return json(res, 200, getApiZaloStatus(customFile, true));
      if (method === "DELETE") return json(res, 200, disconnectApiZalo(customFile));
      return json(res, 405, { error: "method not allowed" });
    }

    if (path === "/api/apizalo/connect") {
      if (method !== "POST") return json(res, 405, { error: "method not allowed" });
      const body = await readBody(req, 8_192);
      const result = await connectApiZalo({
        baseUrl: typeof body?.baseUrl === "string" ? body.baseUrl : undefined,
        apiKey: typeof body?.apiKey === "string" ? body.apiKey : "",
        webhookUrl: typeof body?.webhookUrl === "string" ? body.webhookUrl : undefined,
        pollingEnabled: typeof body?.pollingEnabled === "boolean" ? body.pollingEnabled : undefined,
      }, customFile);
      return result.ok ? json(res, 200, result.status) : json(res, result.status, { error: result.error });
    }

    if (path === "/api/apizalo/webhook") {
      if (method !== "POST") return json(res, 405, { error: "method not allowed" });
      const body = await readBody(req, 8_192);
      const result = await updateApiZaloWebhook({
        webhookUrl: typeof body?.webhookUrl === "string" ? body.webhookUrl : "",
        syncRemote: body?.syncRemote !== false,
      }, customFile);
      return result.ok ? json(res, 200, result.status) : json(res, result.status, { error: result.error });
    }

    if (path === "/api/apizalo/polling") {
      if (method !== "PATCH") return json(res, 405, { error: "method not allowed" });
      const body = await readBody(req, 1_024);
      return json(res, 200, setApiZaloPolling(Boolean(body?.enabled), customFile));
    }

    if (path === "/api/apizalo/poll") {
      if (method !== "POST") return json(res, 405, { error: "method not allowed" });
      const result = await pollApiZaloMessages(customFile, onNewMessages);
      return result.ok
        ? json(res, 200, { status: result.status, added: result.added })
        : json(res, result.status, { error: result.error });
    }

    if (path === "/api/apizalo/accounts") {
      if (method !== "GET") return json(res, 405, { error: "method not allowed" });
      const result = await apiZaloFetch("/api/v1/zalo/accounts", {}, customFile);
      return result.ok ? json(res, 200, result.data) : json(res, result.status, { error: result.error });
    }

    if (path === "/api/apizalo/messages") {
      if (method !== "GET") return json(res, 405, { error: "method not allowed" });
      const query = url.search || "";
      const result = await apiZaloFetch(`/api/v1/messages${query}`, {}, customFile);
      return result.ok ? json(res, 200, result.data) : json(res, result.status, { error: result.error });
    }

    if (path === "/api/apizalo/messages/send") {
      if (method !== "POST") return json(res, 405, { error: "method not allowed" });
      const body = await readBody(req, 32_768);
      const result = await apiZaloFetch("/api/v1/messages/send", { method: "POST", body }, customFile);
      return result.ok ? json(res, 200, result.data) : json(res, result.status, { error: result.error });
    }

    if (path === "/api/apizalo/users/lookup") {
      if (method !== "POST") return json(res, 405, { error: "method not allowed" });
      const body = await readBody(req, 4_096);
      const result = await apiZaloFetch("/api/v1/users/lookup", { method: "POST", body }, customFile);
      return result.ok ? json(res, 200, result.data) : json(res, result.status, { error: result.error });
    }

    if (path === "/api/apizalo/friends/add") {
      if (method !== "POST") return json(res, 405, { error: "method not allowed" });
      const body = await readBody(req, 4_096);
      const result = await apiZaloFetch("/api/v1/friends/add", { method: "POST", body }, customFile);
      return result.ok ? json(res, 200, result.data) : json(res, result.status, { error: result.error });
    }

    if (path === "/api/apizalo/friends/list") {
      if (method !== "GET") return json(res, 405, { error: "method not allowed" });
      const query = url.search || "";
      const result = await apiZaloFetch(`/api/v1/friends/list${query}`, {}, customFile);
      return result.ok ? json(res, 200, result.data) : json(res, result.status, { error: result.error });
    }

    return json(res, 404, { error: "not found" });
  };
}
