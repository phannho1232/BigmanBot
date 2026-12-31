import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { TwoCaptchaProblem, TwoCaptchaStatus } from "../shared/two-captcha.ts";
import { readIntegration, writeIntegration } from "./integration-store.ts";

const config = z.object({
  apiKey: z.string().min(5).max(512).optional(),
  enabled: z.boolean().default(false),
  allowedBots: z.array(z.string()).default([]),
  revision: z.string().default(""),
  balance: z.number().finite().nonnegative().optional(),
  checkedAt: z.number().optional(),
});
type Config = z.infer<typeof config>;

export class TwoCaptchaError extends Error {
  readonly problem: TwoCaptchaProblem;
  readonly status: number;
  constructor(problem: TwoCaptchaProblem, status: number) {
    super(problem);
    this.problem = problem;
    this.status = status;
  }
}

async function requestBalance(key: string, send: typeof fetch): Promise<number> {
  const signal = AbortSignal.timeout(12_000);
  try {
    const response = await send("https://api.2captcha.com/getBalance", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clientKey: key }), signal, redirect: "error",
    });
    if (!response.ok) throw new TwoCaptchaError("unavailable", 502);
    const parsed = z.object({ errorId: z.number(), balance: z.number().finite().nonnegative().optional() }).safeParse(await response.json());
    if (!parsed.success) throw new TwoCaptchaError("unavailable", 502);
    const data = parsed.data;
    if (data.errorId === 1) throw new TwoCaptchaError("invalid", 400);
    if (data.errorId === 10) return 0;
    if (data.errorId !== 0 || data.balance === undefined) throw new TwoCaptchaError("unavailable", 502);
    return data.balance;
  } catch (error) {
    if (error instanceof TwoCaptchaError) throw error;
    if (signal.aborted || (error instanceof Error && error.name === "TimeoutError")) throw new TwoCaptchaError("timeout", 504);
    throw new TwoCaptchaError(error instanceof SyntaxError ? "unavailable" : "network", 502);
  }
}

export function createTwoCaptcha(file: string, botExists: (id: string) => boolean, send: typeof fetch = fetch) {
  const pending = new Map<string, Promise<number>>();

  function read() {
    const state = config.parse(readIntegration<Config>(file));
    state.allowedBots = state.allowedBots.filter(botExists);
    return state;
  }

  function status(state = read()): TwoCaptchaStatus {
    return {
      connected: Boolean(state.apiKey),
      enabled: Boolean(state.apiKey && state.enabled),
      keySuffix: state.apiKey?.slice(-4) ?? null,
      balance: state.balance ?? null,
      checkedAt: state.checkedAt ?? null,
      allowedBots: state.allowedBots,
      revision: state.revision,
    };
  }

  function current(revision: string) {
    const state = read();
    if (revision !== state.revision) throw new TwoCaptchaError("changed", 409);
    return state;
  }

  function save(state: Config) {
    const updated = { ...state, revision: randomUUID() };
    writeIntegration(file, updated);
    return status(updated);
  }

  function balance(key: string) {
    const existing = pending.get(key);
    if (existing) return existing;
    const result = requestBalance(key, send).finally(() => pending.delete(key));
    pending.set(key, result);
    return result;
  }

  function authorized(state: Config, botId: string) {
    return Boolean(state.enabled && state.apiKey && state.allowedBots.includes(botId));
  }

  async function refresh(revision: string, botId?: string) {
    const state = current(revision);
    if (!state.apiKey || !state.enabled || (botId !== undefined && !authorized(state, botId))) {
      throw new TwoCaptchaError("denied", 403);
    }
    const amount = await balance(state.apiKey);
    const latest = current(revision);
    if (botId !== undefined && !authorized(latest, botId)) throw new TwoCaptchaError("denied", 403);
    const updated = { ...latest, balance: amount, checkedAt: Date.now() };
    writeIntegration(file, updated);
    return status(updated);
  }

  return {
    status,
    async connect(raw: string, revision: string) {
      const key = raw.trim();
      if (key.length < 5 || key.length > 512 || /\s/.test(key)) throw new TwoCaptchaError("invalid", 400);
      current(revision);
      const amount = await balance(key);
      const prior = current(revision);
      return save({
        apiKey: key, balance: amount, checkedAt: Date.now(), enabled: prior.apiKey ? prior.enabled : true,
        allowedBots: prior.apiKey === key ? prior.allowedBots : [], revision,
      });
    },
    disconnect(revision: string) {
      current(revision);
      return save({ enabled: false, allowedBots: [], revision });
    },
    patch(change: { enabled: boolean } | { botId: string; allowed: boolean }, revision: string) {
      const state = current(revision);
      if (!state.apiKey) throw new TwoCaptchaError("changed", 409);
      if ("enabled" in change) return save({ ...state, enabled: change.enabled });
      if (!botExists(change.botId)) throw new TwoCaptchaError("changed", 409);
      const bots = new Set(state.allowedBots);
      if (change.allowed) bots.add(change.botId);
      else bots.delete(change.botId);
      return save({ ...state, allowedBots: [...bots] });
    },
    refresh: (revision: string) => refresh(revision),
    allows(botId: string) {
      try { return authorized(read(), botId); } catch { return false; }
    },
    async botBalance(botId: string) {
      const state = read();
      if (!authorized(state, botId)) throw new TwoCaptchaError("denied", 403);
      const result = await refresh(state.revision, botId);
      return { balance: result.balance, checkedAt: result.checkedAt };
    },
  };
}

export type TwoCaptcha = ReturnType<typeof createTwoCaptcha>;
