import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createTwoCaptcha } from "./two-captcha.ts";
import { createTwoCaptchaRoutes, twoCaptchaForAgent } from "./routes/two-captcha.ts";
import type { RouteContext } from "./routes/pass.ts";
import { agentsServerEnv } from "./agents-turn.ts";
import { availableTools, catalogProfileFromEnv } from "./drivers/agents-catalog.ts";
import { callTool } from "./drivers/agents-call.ts";

const key = "fixture-account-1234";
const dirs: string[] = [];
function setup() {
  const dir = mkdtempSync(join(tmpdir(), "omb-two-captcha-"));
  dirs.push(dir);
  const file = join(dir, "two-captcha.json");
  const bots = new Set(["a", "b"]);
  const send = vi.fn<typeof fetch>(async () => Response.json({ errorId: 0, balance: 0.93958 }));
  const start = () => createTwoCaptcha(file, id => bots.has(id), send);
  const service = start();
  const json = vi.fn();
  const ctx = {
    path: "/api/two-captcha", method: "GET", auth: { scopes: ["admin"] },
    json, readBody: vi.fn(), res: {}, req: {},
  } as unknown as RouteContext;
  return { service, start, file, send, bots, ctx, json };
}
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("2Captcha", () => {
  it("checks only the balance, seals the key and persists permissions and the global switch", async () => {
    const { service, file, send, start } = setup();
    const connected = await service.connect(key, "");
    expect(send).toHaveBeenCalledWith("https://api.2captcha.com/getBalance", expect.objectContaining({
      method: "POST", body: JSON.stringify({ clientKey: key }), redirect: "error",
    }));
    expect(connected).toMatchObject({ connected: true, balance: 0.93958, keySuffix: "1234", allowedBots: [] });
    expect(JSON.stringify(connected)).not.toContain(key);
    expect(readFileSync(file, "utf8")).not.toContain(key);
    expect(service.allows("a")).toBe(false);
    const grant = service.patch({ botId: "a", allowed: true }, connected.revision);
    expect(start().allows("a")).toBe(true);
    expect(start().allows("b")).toBe(false);
    expect(() => service.patch({ botId: "unknown", allowed: true }, grant.revision)).toThrow();
    const paused = service.patch({ enabled: false }, grant.revision);
    expect(start().allows("a")).toBe(false);
    await expect(service.refresh(paused.revision)).rejects.toMatchObject({ status: 403 });
    expect(send).toHaveBeenCalledTimes(1);
    const enabled = service.patch({ enabled: true }, paused.revision);
    expect(enabled.allowedBots).toEqual(["a"]);
    const rotated = await service.connect("second-test-key", enabled.revision);
    expect(rotated.allowedBots).toEqual([]);
    service.disconnect(rotated.revision);
    expect(start().status()).toMatchObject({ connected: false, enabled: false, keySuffix: null, balance: null, checkedAt: null, allowedBots: [] });
  });

  it("requires admin scope before reading any key and rejects invalid settings", async () => {
    const { service, ctx, send, json } = setup();
    const routes = createTwoCaptchaRoutes(service);
    for (const method of ["GET", "POST", "DELETE", "PATCH"]) {
      const auth = { ...ctx.auth, scopes: ["client"] } as RouteContext["auth"];
      await routes({ ...ctx, auth, method });
      expect(json).toHaveBeenLastCalledWith(ctx.res, 403, expect.anything());
    }
    expect(ctx.readBody).not.toHaveBeenCalled();
    await routes({ ...ctx, method: "PATCH", readBody: async () => ({ revision: "", allowed: "true", botId: "a" }) });
    expect(json).toHaveBeenLastCalledWith(ctx.res, 400, expect.anything());
    expect(send).not.toHaveBeenCalled();
  });

  it("binds access to the caller, coalesces concurrent reads and blocks deleted bots", async () => {
    const { service, send, ctx, bots, json } = setup();
    const connected = await service.connect(key, "");
    const grant = service.patch({ botId: "a", allowed: true }, connected.revision);
    service.patch({ botId: "b", allowed: true }, grant.revision);
    send.mockClear();
    const guard = vi.fn();
    await Promise.all(["a", "b"].map(id => twoCaptchaForAgent(service, id, guard, ctx)));
    expect(send).toHaveBeenCalledTimes(1);
    expect(guard).toHaveBeenCalledTimes(2);
    expect(json).toHaveBeenCalledWith(ctx.res, 200, { balance: 0.93958, checkedAt: expect.any(Number) });
    bots.delete("a");
    await twoCaptchaForAgent(service, "a", guard, ctx);
    expect(json).toHaveBeenLastCalledWith(ctx.res, 403, expect.anything());
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("does not disclose a result after revocation or resurrect disconnected settings", async () => {
    const { service } = setup();
    const active = await service.connect(key, "");
    const grant = service.patch({ botId: "a", allowed: true }, active.revision);
    const pending = service.botBalance("a");
    const revoked = service.patch({ botId: "a", allowed: false }, grant.revision);
    await expect(pending).rejects.toMatchObject({ status: 409 });
    await expect(service.botBalance("a")).rejects.toMatchObject({ status: 403 });
    const replacement = service.connect("another-test-key", revoked.revision);
    service.disconnect(revoked.revision);
    await expect(replacement).rejects.toMatchObject({ status: 409 });
    expect(service.status().connected).toBe(false);
  });

  it("handles zero balance, provider errors, malformed replies, network loss and timeouts without exposing secrets", async () => {
    const { service, send } = setup();
    send.mockResolvedValueOnce(Response.json({ errorId: 10, errorCode: "ERROR_ZERO_BALANCE" }));
    const state = await service.connect(key, "");
    expect(state.balance).toBe(0);
    send.mockResolvedValueOnce(Response.json({ errorId: 1, errorDescription: key }))
      .mockResolvedValueOnce(Response.json({ errorId: 0, balance: -1 }))
      .mockResolvedValueOnce(new Response("invalid"))
      .mockRejectedValueOnce(new Error(key))
      .mockRejectedValueOnce(Object.assign(new Error(key), { name: "TimeoutError" }));
    for (const problem of ["invalid", "unavailable", "unavailable", "network", "timeout"]) {
      await expect(service.connect("replacement", state.revision)).rejects.toMatchObject({ problem, message: problem });
      expect(service.status()).toEqual(state);
    }
  });

  it("advertises a keyless balance tool only for granted bots", async () => {
    const { service } = setup();
    const state = await service.connect(key, "");
    service.patch({ botId: "a", allowed: true }, state.revision);
    const names = (id: string) => {
      const env = agentsServerEnv({
        threadId: "t", bot: { id }, room: false, teamComputer: false,
        host: { twoCaptcha: service.allows(id), skillAuthoring: false, sharedComputers: false, cloudHome: false,
          team: false, voiceNotes: false, x: false, research: false, imageGeneration: false, localVm: false },
      }, { generation: "turn", skillAuthoring: false, depth: 0 }, () => "token", "http://127.0.0.1");
      expect(JSON.stringify(env)).not.toContain(key);
      return availableTools(catalogProfileFromEnv(env)).map(item => item.name);
    };
    expect(names("a")).toContain("two_captcha_balance");
    expect(names("b")).not.toContain("two_captcha_balance");
    const apiResponse = vi.fn(async () => ({ ok: true, status: 200, body: { balance: 0.25 } }));
    const result = await callTool("two_captcha_balance", {}, {
      botId: "a", threadId: "t", externalRuntime: false, sharedComputers: false, client: { apiResponse, api: vi.fn() },
    });
    expect(apiResponse).toHaveBeenCalledWith("/api/internal/two-captcha/balance");
    expect(result.text).toContain("0.25 USD");
  });
});
