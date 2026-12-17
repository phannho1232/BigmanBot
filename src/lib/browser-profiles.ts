import { t } from "./i18n";
import { randomUuid } from "./random-uuid";

interface BrowserProfileUser {
  name: string;
  browserProfile?: string | null;
  busy?: boolean;
}

interface BrowserProfileRecord {
  id: string;
  name: string;
  browser?: "chrome" | "mausbot";
  partitionId?: string;
}

type BrowserProfilePatchItem = { id: string; name: string; browser?: "chrome" | "mausbot"; proxy?: string };

/** Partition routing and secrets stay out of generic patches; untouched profiles omit `proxy` so saved values remain. */
export function browserProfilesForPatch(profiles: BrowserProfileRecord[]): Array<{ id: string; name: string; browser?: "chrome" | "mausbot" }> {
  return profiles.map(({ id, name, browser }) => ({ id, name, ...(browser ? { browser } : {}) }));
}

/** Sends the list the person edited, so another window's changes cannot silently disappear. */
export function browserProfilesMutation(current: BrowserProfileRecord[], next: BrowserProfileRecord[]) {
  return {
    browserProfiles: browserProfilesForPatch(next),
    expectedBrowserProfiles: browserProfilesForPatch(current),
  };
}

/** Sends a proxy update for a single profile (`""` clears it) while keeping every other profile's saved proxy untouched. */
export function browserProfileProxyMutation(current: BrowserProfileRecord[], profileId: string, proxy: string) {
  const next: BrowserProfilePatchItem[] = current.map(({ id, name, browser }) => ({
    id,
    name,
    ...(browser ? { browser } : {}),
    ...(id === profileId ? { proxy } : {}),
  }));
  return {
    browserProfiles: next,
    expectedBrowserProfiles: browserProfilesForPatch(current),
  };
}

export function newBrowserProfileId(): string {
  return `profile-${randomUuid().replaceAll("-", "")}`;
}

/** A live turn may still be acting on this partition: refuse deletion rather than race the wipe. */
export function browserProfileDeletionBlockReason(
  bots: BrowserProfileUser[],
  profileId: string,
): string | null {
  const running = bots.filter((bot) => bot.browserProfile === profileId && bot.busy);
  if (!running.length) return null;
  const names = running.map((bot) => bot.name).join(", ");
  return running.length === 1
    ? t("settings.profiles.busyOne", { names })
    : t("settings.profiles.busyMany", { names });
}
