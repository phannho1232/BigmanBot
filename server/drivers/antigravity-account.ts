import { createHash } from "node:crypto";
import { readFile, rm } from "node:fs/promises";
import { join } from "node:path";

import { writeFileAtomic } from "../atomic.ts";
import { ANTIGRAVITY_CLI_TOKEN_FILE } from "./antigravity-cli-install.ts";
import { ANTIGRAVITY_APP_DATA_DIR } from "./antigravity-profile-paths.ts";

// Security: never honour token_uri from disk; refresh tokens may only be sent to Google's OAuth endpoint.
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_USERINFO_URL = "https://www.googleapis.com/oauth2/v2/userinfo";
const REQUEST_TIMEOUT_MS = 4_000;
const FAILURE_COOLDOWN_MS = 60_000;
const ACCOUNT_EMAIL_CACHE_FILE = "account-email.json";

export type AccountFetch = (url: string, init?: RequestInit) => Promise<{ ok: boolean; json(): Promise<unknown> }>;

interface CachedEmail {
  key: string;
  accessKey?: string;
  email: string;
}

const inFlight = new Map<string, Promise<string | undefined>>();
const failedAt = new Map<string, number>();

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const nonEmptyString = (value: unknown): string | undefined => typeof value === "string" && value.trim() ? value.trim() : undefined;
const validEmail = (value: unknown): string | undefined => {
  const text = nonEmptyString(value);
  return text && text.includes("@") && text.length <= 320 ? text : undefined;
};

export function antigravityAccountEmailPath(profileDirectory: string): string {
  return join(profileDirectory, ANTIGRAVITY_APP_DATA_DIR, ACCOUNT_EMAIL_CACHE_FILE);
}

export async function removeAntigravityAccountEmail(profileDirectory: string): Promise<void> {
  await rm(antigravityAccountEmailPath(profileDirectory), { force: true, maxRetries: 4, retryDelay: 250 });
}

async function readJsonFile(path: string): Promise<Record<string, unknown> | null> {
  try {
    const parsed: unknown = JSON.parse(await readFile(path, "utf8"));
    return isRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

async function fetchJson(fetchImpl: AccountFetch, url: string, init: RequestInit): Promise<Record<string, unknown> | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  timer.unref?.();
  try {
    const response = await fetchImpl(url, { ...init, signal: controller.signal });
    if (!response.ok) return null;
    const body = await response.json();
    return isRecord(body) ? body : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchUserInfoEmail(fetchImpl: AccountFetch, accessToken: string): Promise<string | undefined> {
  const info = await fetchJson(fetchImpl, GOOGLE_USERINFO_URL, {
    headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" },
  });
  return validEmail(info?.email);
}

async function resolveClassicEmail(
  profileDirectory: string,
  cache: CachedEmail | null,
  fetchImpl: AccountFetch,
  now: number,
): Promise<{ email?: string; save?: CachedEmail }> {
  const stored = await readJsonFile(join(profileDirectory, ANTIGRAVITY_APP_DATA_DIR, "acp_token.json"));
  if (!stored) return {};
  const direct = validEmail(stored.email);
  const refreshToken = nonEmptyString(stored.refresh_token);
  const clientId = nonEmptyString(stored.client_id);
  const clientSecret = nonEmptyString(stored.client_secret);
  const key = refreshToken ? `rt:${sha256(refreshToken)}` : undefined;
  if (direct) return { email: direct, ...(key ? { save: { key, email: direct } } : {}) };
  if (!key || !refreshToken || !clientId || !clientSecret) return {};
  if (cache?.key === key && validEmail(cache.email)) return { email: cache.email };
  const lastFailed = failedAt.get(`${profileDirectory}\0${key}`);
  if (lastFailed !== undefined && now - lastFailed < FAILURE_COOLDOWN_MS) return {};

  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
    grant_type: "refresh_token",
  }).toString();
  const tokenRes = await fetchJson(fetchImpl, GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body,
  });
  const accessToken = nonEmptyString(tokenRes?.access_token);
  const email = accessToken ? await fetchUserInfoEmail(fetchImpl, accessToken) : undefined;
  if (!email) {
    failedAt.set(`${profileDirectory}\0${key}`, now);
    return {};
  }
  failedAt.delete(`${profileDirectory}\0${key}`);
  return { email, save: { key, email } };
}

// agy 1.5.16 writes {"token":{"access_token","refresh_token","expiry",...},"auth_method":"consumer"} with no OAuth client secret.
async function resolveNativeCliEmail(
  profileDirectory: string,
  cache: CachedEmail | null,
  fetchImpl: AccountFetch,
  now: number,
): Promise<{ email?: string; save?: CachedEmail }> {
  const stored = await readJsonFile(join(profileDirectory, ANTIGRAVITY_APP_DATA_DIR, ANTIGRAVITY_CLI_TOKEN_FILE));
  if (!stored) return {};
  const tokenObj = isRecord(stored.token) ? stored.token : stored;
  const direct = validEmail(stored.email) ?? validEmail(tokenObj.email);
  const refreshToken = nonEmptyString(tokenObj.refresh_token);
  const accessToken = nonEmptyString(tokenObj.access_token);
  const key = refreshToken ? `rt:${sha256(refreshToken)}` : "native";
  const accessKey = accessToken ? `at:${sha256(accessToken)}` : undefined;
  if (direct) return { email: direct, save: { key, ...(accessKey ? { accessKey } : {}), email: direct } };
  if (refreshToken && cache?.key === key && validEmail(cache.email)) return { email: cache.email };
  if (!refreshToken && accessKey && cache?.key === "native" && cache.accessKey === accessKey && validEmail(cache.email)) {
    return { email: cache.email };
  }
  if (!accessToken) {
    return cache?.key === key && validEmail(cache.email) ? { email: cache.email } : {};
  }
  const failKey = `${profileDirectory}\0${accessKey ?? key}`;
  const lastFailed = failedAt.get(failKey);
  if (lastFailed !== undefined && now - lastFailed < FAILURE_COOLDOWN_MS) {
    return cache?.key === key && validEmail(cache.email) ? { email: cache.email } : {};
  }
  const email = await fetchUserInfoEmail(fetchImpl, accessToken);
  if (!email) {
    failedAt.set(failKey, now);
    return cache?.key === key && validEmail(cache.email) ? { email: cache.email } : {};
  }
  failedAt.delete(failKey);
  return { email, save: { key, ...(accessKey ? { accessKey } : {}), email } };
}

/** Resolves and caches the signed-in Google account's email for an Antigravity profile when the stored token permits `userinfo.email`. */
export async function readAntigravityAccountEmail(
  profile: { directory: string },
  nativeCli: boolean,
  options: { fetchImpl?: AccountFetch; now?: number } = {},
): Promise<string | undefined> {
  const existing = inFlight.get(profile.directory);
  if (existing && !options.fetchImpl) return existing;

  const work = (async () => {
    const fetchImpl = options.fetchImpl ?? fetch;
    const now = options.now ?? Date.now();
    const cachePath = antigravityAccountEmailPath(profile.directory);
    const rawCache = await readJsonFile(cachePath);
    const cache: CachedEmail | null =
      rawCache && typeof rawCache.key === "string" && validEmail(rawCache.email)
        ? { key: rawCache.key, email: rawCache.email as string, ...(typeof rawCache.accessKey === "string" ? { accessKey: rawCache.accessKey } : {}) }
        : null;

    const primary = nativeCli
      ? await resolveNativeCliEmail(profile.directory, cache, fetchImpl, now)
      : await resolveClassicEmail(profile.directory, cache, fetchImpl, now);
    const resolved = primary.email ? primary : nativeCli ? await resolveClassicEmail(profile.directory, cache, fetchImpl, now) : primary;

    if (resolved.save) {
      try {
        writeFileAtomic(cachePath, `${JSON.stringify(resolved.save)}\n`, { mode: 0o600 });
      } catch {}
    }
    return resolved.email;
  })();

  if (!options.fetchImpl) {
    inFlight.set(profile.directory, work);
    void work.finally(() => {
      if (inFlight.get(profile.directory) === work) inFlight.delete(profile.directory);
    });
  }
  return work;
}

export function clearAntigravityEmailCooldownsForTest(): void {
  failedAt.clear();
}
