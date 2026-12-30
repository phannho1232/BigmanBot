import { useEffect } from "react";
import { useUpdaterState, type UpdaterState } from "@/lib/updater";
import { useStoreSelector } from "@/state/store-select";
import {
  UpdateCard,
  closeUpdateCard,
  isUpdateVersionDismissed,
  openUpdateCard,
  useUpdateCardHost,
  useUpdateCardState,
} from "./UpdateIndicator";

export function autoPromptableUpdate(state: UpdaterState | null): state is UpdaterState & { version: string } {
  return Boolean(
    state &&
    typeof state.version === "string" &&
    state.version.length > 0 &&
    (state.status === "downloading" || state.status === "preparing" || state.status === "downloaded"),
  );
}

export function UpdatePopup() {
  useUpdateCardHost();
  const state = useUpdaterState();
  const { open, returnFocusRef } = useUpdateCardState();
  const blocked = useStoreSelector(
    (s) => s.welcomeOpen || s.tourOpen || Boolean(s.liveCall && s.liveCall.status !== "ended"),
  );
  const settled = !state || state.status === "idle" || state.status === "checking" || state.status === "handed-off";

  useEffect(() => {
    if (settled) closeUpdateCard();
  }, [settled]);

  useEffect(() => {
    if (blocked || !autoPromptableUpdate(state)) return;
    if (isUpdateVersionDismissed(state.version)) return;
    openUpdateCard();
  }, [blocked, state]);

  if (!open || settled || !state) return null;
  return (
    <UpdateCard
      state={state}
      onClose={() => closeUpdateCard(state.version)}
      returnFocusRef={returnFocusRef}
    />
  );
}
