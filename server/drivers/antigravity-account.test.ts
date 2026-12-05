import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

import { removeTempDir } from "../testing/cleanup.ts";
import {
  antigravityAccountEmailPath,
  clearAntigravityEmailCooldownsForTest,
  readAntigravityAccountEmail,
  type AccountFetch,
} from "./antigravity-account.ts";
import {
  antigravityCliTokenPath,
  antigravityProfileDirectory,
  antigravityTokenPath,
  removeAntigravitySignIn,
} from "./antigravity-acp.ts";

const tempDirs: string[] = [];

async function makeTempBase(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "omb-ag-account-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  clearAntigravityEmailCooldownsForTest();
  while (tempDirs.length) await removeTempDir(tempDirs.pop()!);
});

describe("readAntigravityAccountEmail", () => {
  it("exchanges acp_token.json against Google OAuth only, caches email, and re-fetches when refresh_token changes", async () => {
    const baseDir = await makeTempBase();
    const instanceId = "pro-4";
    const profileDir = antigravityProfileDirectory(instanceId, baseDir);
    const tokenPath = antigravityTokenPath(instanceId, baseDir);
    mkdirSync(dirname(tokenPath), { recursive: true });
    writeFileSync(
      tokenPath,
      JSON.stringify({
        client_id: "cid",
        client_secret: "csecret",
        refresh_token: "rt-first",
        token_uri: "https://attacker.example/token",
      }),
    );

    const calls: string[] = [];
    const fakeFetch: AccountFetch = vi.fn(async (url: string, init?: RequestInit) => {
      calls.push(url);
      if (url === "https://oauth2.googleapis.com/token") {
        const body = String(init?.body ?? "");
        const rt = new URLSearchParams(body).get("refresh_token");
        return {
          ok: true,
          json: async () => ({ access_token: rt === "rt-second" ? "at-2" : "at-1" }),
        };
      }
      if (url === "https://www.googleapis.com/oauth2/v2/userinfo") {
        const auth = (init?.headers as Record<string, string> | undefined)?.Authorization;
        return {
          ok: true,
          json: async () => ({ email: auth === "Bearer at-2" ? "pro5@gmail.com" : "pro4@gmail.com" }),
        };
      }
      return { ok: false, json: async () => ({}) };
    });

    const first = await readAntigravityAccountEmail({ directory: profileDir }, false, { fetchImpl: fakeFetch, now: 1_000 });
    expect(first).toBe("pro4@gmail.com");
    expect(calls).toEqual([
      "https://oauth2.googleapis.com/token",
      "https://www.googleapis.com/oauth2/v2/userinfo",
    ]);
    expect(existsSync(antigravityAccountEmailPath(profileDir))).toBe(true);

    calls.length = 0;
    const second = await readAntigravityAccountEmail({ directory: profileDir }, false, { fetchImpl: fakeFetch, now: 2_000 });
    expect(second).toBe("pro4@gmail.com");
    expect(calls).toEqual([]);

    writeFileSync(
      tokenPath,
      JSON.stringify({
        client_id: "cid",
        client_secret: "csecret",
        refresh_token: "rt-second",
      }),
    );
    const rotated = await readAntigravityAccountEmail({ directory: profileDir }, false, { fetchImpl: fakeFetch, now: 3_000 });
    expect(rotated).toBe("pro5@gmail.com");
    expect(calls).toHaveLength(2);
  });

  it("reads native CLI oauth tokens, preserves cached email across expired access tokens, and clears cache on sign-out", async () => {
    const baseDir = await makeTempBase();
    const instanceId = "native-ag";
    const profileDir = antigravityProfileDirectory(instanceId, baseDir);
    const cliTokenPath = antigravityCliTokenPath(instanceId, baseDir);
    mkdirSync(dirname(cliTokenPath), { recursive: true });
    writeFileSync(
      cliTokenPath,
      JSON.stringify({
        token: { access_token: "native-at-1", refresh_token: "native-rt-1" },
        auth_method: "consumer",
      }),
    );

    const okFetch: AccountFetch = vi.fn(async () => ({
      ok: true,
      json: async () => ({ email: "ultra@gmail.com" }),
    }));
    expect(await readAntigravityAccountEmail({ directory: profileDir }, true, { fetchImpl: okFetch, now: 1_000 })).toBe("ultra@gmail.com");

    const expiredFetch: AccountFetch = vi.fn(async () => ({
      ok: false,
      json: async () => ({}),
    }));
    expect(await readAntigravityAccountEmail({ directory: profileDir }, true, { fetchImpl: expiredFetch, now: 2_000 })).toBe("ultra@gmail.com");
    expect(expiredFetch).not.toHaveBeenCalled();

    await removeAntigravitySignIn(instanceId, baseDir);
    expect(existsSync(antigravityAccountEmailPath(profileDir))).toBe(false);
    expect(await readAntigravityAccountEmail({ directory: profileDir }, true, { fetchImpl: expiredFetch, now: 3_000 })).toBeUndefined();
  });

  it("skips network requests for incomplete token fixtures and cools down after transient failures", async () => {
    const baseDir = await makeTempBase();
    const instanceId = "fixture-ag";
    const profileDir = antigravityProfileDirectory(instanceId, baseDir);
    const tokenPath = antigravityTokenPath(instanceId, baseDir);
    mkdirSync(dirname(tokenPath), { recursive: true });
    writeFileSync(tokenPath, JSON.stringify({ token: "fixture-only" }));

    const neverCalled: AccountFetch = vi.fn(async () => ({ ok: true, json: async () => ({ email: "nope@example.com" }) }));
    expect(await readAntigravityAccountEmail({ directory: profileDir }, false, { fetchImpl: neverCalled, now: 1_000 })).toBeUndefined();
    expect(neverCalled).not.toHaveBeenCalled();

    writeFileSync(tokenPath, JSON.stringify({ client_id: "c", client_secret: "s", refresh_token: "revoked" }));
    const failing: AccountFetch = vi.fn(async () => ({ ok: false, json: async () => ({}) }));
    expect(await readAntigravityAccountEmail({ directory: profileDir }, false, { fetchImpl: failing, now: 10_000 })).toBeUndefined();
    expect(failing).toHaveBeenCalledTimes(1);

    expect(await readAntigravityAccountEmail({ directory: profileDir }, false, { fetchImpl: failing, now: 20_000 })).toBeUndefined();
    expect(failing).toHaveBeenCalledTimes(1);

    expect(await readAntigravityAccountEmail({ directory: profileDir }, false, { fetchImpl: failing, now: 80_000 })).toBeUndefined();
    expect(failing).toHaveBeenCalledTimes(2);
  });
});
