import { z } from "zod";
import { TwoCaptchaError, type TwoCaptcha } from "../two-captcha.ts";
import { PASS, type RouteHandler, type RouteContext } from "./pass.ts";

const base = "/api/two-captcha";
const revision = z.string().max(64);
const change = z.union([
  z.object({ revision, enabled: z.boolean() }).strict(),
  z.object({ revision, botId: z.string().min(1).max(128), allowed: z.boolean() }).strict(),
]);

function failure(error: unknown) {
  return error instanceof TwoCaptchaError ? error : new TwoCaptchaError("storage", 500);
}

export function createTwoCaptchaRoutes(service: TwoCaptcha): RouteHandler {
  return async ({ path, method, auth, req, res, json, readBody }) => {
    if (path !== base && !path.startsWith(base + "/")) return PASS;
    if (!auth.scopes.includes("admin")) return json(res, 403, { error: "forbidden: this session lacks the admin scope" });
    const body = method === "GET" ? undefined : await readBody(req, 4096);
    try {
      if (path === base && method === "GET") return json(res, 200, service.status());
      if (path === base + "/connect" && method === "POST") {
        const input = z.object({ apiKey: z.string(), revision }).strict().parse(body);
        return json(res, 200, await service.connect(input.apiKey, input.revision));
      }
      if (path === base && method === "PATCH") {
        const input = change.parse(body);
        return json(res, 200, service.patch(input, input.revision));
      }
      if ((path === base + "/refresh" && method === "POST") || (path === base && method === "DELETE")) {
        const input = z.object({ revision }).strict().parse(body);
        return json(res, 200, method === "DELETE" ? service.disconnect(input.revision) : await service.refresh(input.revision));
      }
      return json(res, 405, { error: "Unsupported operation." });
    } catch (error) {
      const { status, problem } = error instanceof z.ZodError ? new TwoCaptchaError("invalid", 400) : failure(error);
      return json(res, status, { error: "2Captcha request failed.", problem });
    }
  };
}

export async function twoCaptchaForAgent(service: TwoCaptcha, botId: string, requireActive: () => void,
  { json, res }: Pick<RouteContext, "json" | "res">) {
  let result;
  try {
    result = await service.botBalance(botId);
  } catch (error) {
    return json(res, failure(error).status, { error: "2Captcha balance unavailable for this bot." });
  }
  requireActive();
  if (!service.allows(botId)) return json(res, 403, { error: "2Captcha access revoked." });
  return json(res, 200, result);
}
