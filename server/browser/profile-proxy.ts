import type { BrowserProfile } from "../config.ts";
import { parseUpstreamProxy, type UpstreamProxy } from "./egress/policy.ts";

export function mergeSavedBrowserProfile(
  incoming: { id: string; name: string; browser?: "chrome" | "mausbot"; proxy?: string },
  previous: BrowserProfile | undefined,
): BrowserProfile {
  const cdpUrl = incoming.browser === "chrome" ? previous?.cdpUrl : undefined;
  const { proxy: incomingProxy, ...rest } = incoming;
  const resolvedProxy = incomingProxy === undefined ? previous?.proxy : incomingProxy.trim() || undefined;
  return {
    ...rest,
    ...(previous?.partitionId ? { partitionId: previous.partitionId } : {}),
    ...(cdpUrl ? { cdpUrl } : {}),
    ...(resolvedProxy ? { proxy: resolvedProxy } : {}),
  };
}

export function resolveProfileEgressProxy(
  profiles: readonly BrowserProfile[] | undefined,
  sessionOrKey: string,
  audienceVariants: readonly string[],
  partitionIdOf: (profile: BrowserProfile) => string,
  sharedSessionIdOf: (partitionWithSuffix: string) => string,
): UpstreamProxy | undefined {
  if (!profiles?.length) return undefined;
  for (const profile of profiles) {
    const partitionId = partitionIdOf(profile);
    for (const suffix of audienceVariants) {
      if (sessionOrKey === `shared:${partitionId}${suffix}` || sessionOrKey === sharedSessionIdOf(partitionId + suffix)) {
        if (profile.browser === "chrome" || profile.browser === "mausbot") return undefined;
        const raw = profile.proxy?.trim();
        return raw ? parseUpstreamProxy(raw) ?? undefined : undefined;
      }
    }
  }
  return undefined;
}

export function projectBrowserProfilesForStatus(
  profiles: readonly BrowserProfile[] | undefined,
  options: { builtInActive: boolean; hasAttachedChrome: (profileId: string) => boolean },
) {
  return (profiles ?? []).map(({ cdpUrl, proxy, ...profile }) => {
    const proxySaved = typeof proxy === "string" && proxy.trim().length > 0;
    const proxyConfigured = proxySaved && options.builtInActive && profile.browser !== "chrome" && profile.browser !== "mausbot" && parseUpstreamProxy(proxy) !== null;
    return {
      ...profile,
      ...(cdpUrl && options.hasAttachedChrome(profile.id) ? { attachedChrome: true as const } : {}),
      ...(proxySaved ? { proxySaved: true as const } : {}),
      ...(proxyConfigured ? { proxyConfigured: true as const } : {}),
    };
  });
}
