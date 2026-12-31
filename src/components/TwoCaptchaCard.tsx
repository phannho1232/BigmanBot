import { useEffect, useRef, useState } from "react";
import { ExternalLink, RefreshCw, ShieldCheck } from "lucide-react";
import type { TwoCaptchaProblem, TwoCaptchaStatus } from "../../shared/two-captcha";
import { openExternalLink } from "@/lib/app-links";
import { intlLocale, t } from "@/lib/i18n";
import { api, type Bot, type InstanceInfo } from "@/state/store";
import { Switch } from "./SettingsPrimitives";

const route = "/api/two-captcha";
const pill = "inline-flex min-h-8 touch:min-h-10 items-center justify-center gap-2 rounded-full bg-control/80 px-3 text-[13px] font-medium text-ink enabled:hover:bg-raised-hover enabled:active:bg-control disabled:opacity-50";
const primary = "min-h-8 touch:min-h-10 rounded-full bg-accent px-3 text-[13px] font-medium text-accent-ink enabled:hover:brightness-105 enabled:active:brightness-95 disabled:opacity-50";
const problems: TwoCaptchaProblem[] = ["invalid", "timeout", "unavailable", "storage", "network", "denied", "changed"];

export function TwoCaptchaCard({ bots, instances, refreshKey, onConnection }: {
  bots: Bot[];
  instances: InstanceInfo[];
  refreshKey: number;
  onConnection: (connected: boolean | null) => void;
}) {
  const [status, setStatus] = useState<TwoCaptchaStatus | null>(null);
  const [hidden, setHidden] = useState(false);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [key, setKey] = useState("");
  const [error, setError] = useState<TwoCaptchaProblem | null>(null);
  const request = useRef(0);
  const saving = useRef(false);
  const connected = status?.connected;
  const field = useRef<HTMLInputElement>(null);

  async function send(method = "GET", action = "", payload: Record<string, unknown> = {}) {
    if (saving.current) return;
    const id = ++request.current;
    saving.current = method !== "GET";
    setBusy(true);
    setError(null);
    try {
      const result = await api<TwoCaptchaStatus>(route + action, {
        method, timeoutMs: 16_000,
        ...(method === "GET" ? {} : { body: JSON.stringify({ ...payload, revision: status?.revision }) }),
      });
      if (id !== request.current) return;
      if (typeof result.connected !== "boolean" || !Array.isArray(result.allowedBots)) throw new Error();
      setStatus(result);
      setHidden(false);
      if (action === "/connect" || method === "DELETE") {
        setKey("");
        setEditing(false);
        setConfirm(false);
        setOpen(result.connected);
      }
    } catch (cause) {
      if (id !== request.current) return;
      const failure = cause as { status?: number; body?: { problem?: TwoCaptchaProblem } };
      const problem = failure.body?.problem;
      if (failure.status === 403 && !problem) {
        setHidden(true);
        setKey("");
        setStatus(null);
      } else {
        if (problem === "changed") {
          setOpen(false);
          setKey("");
          setConfirm(false);
          setEditing(false);
          setStatus(null);
        }
        setError(problem && problems.includes(problem) ? problem : "network");
      }
    } finally {
      if (id === request.current) {
        setBusy(false);
        saving.current = false;
      }
    }
  }

  useEffect(() => {
    void send();
  }, [refreshKey]);
  useEffect(() => () => { request.current++; saving.current = false; }, []);
  useEffect(() => { onConnection(hidden ? false : connected ?? null); }, [hidden, connected, onConnection]);
  useEffect(() => { if (editing) field.current?.focus(); }, [editing]);

  if (hidden) return null;
  const roster = (bots ?? []).filter(bot => !bot.hidden && !bot.movedTo);
  const amount = status?.balance == null ? "" : new Intl.NumberFormat(intlLocale(), {
    style: "currency", currency: "USD", maximumFractionDigits: 8,
  }).format(status.balance);
  const description = !connected ? t("twoCaptcha.description")
    : status.enabled ? t("twoCaptcha.balance") + " · " + amount : t("twoCaptcha.paused");
  const close = () => { setOpen(false); setKey(""); setEditing(false); setConfirm(false); setError(null); };

  return (
    <div data-app-tile="two-captcha" aria-busy={busy} className="flex min-w-0 flex-col gap-2 rounded-xl p-2 text-[13px] text-ink transition-colors hover:bg-raised/40">
      <div className="flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-accent/10 text-accent-text"><ShieldCheck size={22} aria-hidden /></span>
        <div className="min-w-0 flex-1">
          <div className="text-[14px] font-semibold leading-5">2Captcha</div>
          <p className="truncate text-ink-secondary" title={description}>{description}</p>
        </div>
        {status ? (
          <button type="button" className={pill} aria-expanded={open} disabled={busy}
            onClick={() => { if (open) close(); else { setOpen(true); setEditing(!connected); } }}>
            {open ? t("common.close") : connected ? t("twoCaptcha.manage") : t("connectors.action.connect")}
          </button>
        ) : <button type="button" className={pill} disabled={busy} onClick={() => void send()}>{busy ? t("common.checking") : t("connectors.action.retry")}</button>}
      </div>
      {status && open && (
        <div className="flex min-w-0 flex-col gap-3 rounded-lg bg-inset p-3">
          {editing ? (
            <form className="flex flex-col gap-2" onSubmit={e => {
              e.preventDefault();
              if (key.trim() && !busy) void send("POST", "/connect", { apiKey: key.trim() });
            }}>
              <label className="flex flex-col gap-1 font-medium">
                {t("model.simple.apiKey")}
                <input ref={field} type="password" autoComplete="off" spellCheck={false} maxLength={512}
                  className="h-9 min-w-0 rounded-lg bg-raised px-3 font-normal focus-visible:ring-2 focus-visible:ring-accent"
                  value={key} disabled={busy} onChange={e => setKey(e.target.value)} />
              </label>
              {connected && <p className="text-ink-secondary">{t("twoCaptcha.reset")}</p>}
              <div className="flex flex-wrap items-center gap-2">
                <button className={primary} disabled={!key.trim() || busy} type="submit">
                  {busy ? t("common.checking") : connected ? t("common.save") : t("twoCaptcha.connect")}
                </button>
                {connected && <button type="button" className={pill} disabled={busy} onClick={() => { setEditing(false); setKey(""); setError(null); }}>{t("common.cancel")}</button>}
                <button type="button" className="inline-flex min-h-8 items-center gap-1 text-accent-text hover:underline" onClick={() => void openExternalLink("https://2captcha.com/")}>
                  {t("twoCaptcha.open")}<ExternalLink size={14} aria-hidden />
                </button>
              </div>
            </form>
          ) : connected && (
            <>
              <div className="flex items-center justify-between gap-3">
                <span className="font-medium">{t("twoCaptcha.enabled")}</span>
                <Switch small checked={status.enabled} disabled={busy} aria-label={t("twoCaptcha.enabled")}
                  onClick={() => void send("PATCH", "", { enabled: !status.enabled })} />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-semibold tabular-nums">{amount}</div>
                  {status.checkedAt && <p className="text-[12px] text-ink-secondary">{t("twoCaptcha.updated", { time: new Date(status.checkedAt).toLocaleString(intlLocale()) })}</p>}
                </div>
                <button type="button" className={pill} disabled={busy || !status.enabled} onClick={() => void send("POST", "/refresh")}>
                  <RefreshCw size={14} aria-hidden />{t("twoCaptcha.refresh")}
                </button>
              </div>
              {status.balance === 0 && <p role="status">{t("twoCaptcha.zero")}</p>}
              <fieldset className="min-w-0">
                <legend className="font-medium">{t("twoCaptcha.bots")}</legend>
                <p className="mb-1 text-ink-secondary">{t("twoCaptcha.manual")}</p>
                <div className="max-h-52 overflow-y-auto">
                  {!roster.length && <p className="text-ink-secondary">{t("twoCaptcha.empty")}</p>}
                  {roster.map(bot => {
                    const allowed = status.allowedBots.includes(bot.id);
                    const supported = (instances ?? []).find(item => item.instanceId === bot.modelSelection?.instanceId)?.capabilities?.agentsMcp !== false;
                    return (
                      <div key={bot.id} className="flex min-h-10 items-center justify-between gap-3 pe-2">
                        <div className="min-w-0">
                          <span className="block truncate" title={bot.name}>{bot.name}</span>
                          {!supported && <p className="text-[12px] text-ink-secondary">{t("twoCaptcha.unsupported")}</p>}
                        </div>
                        <Switch small checked={allowed} disabled={busy || (!allowed && !supported)} aria-label={t("twoCaptcha.access", { name: bot.name })}
                          onClick={() => void send("PATCH", "", { botId: bot.id, allowed: !allowed })} />
                      </div>
                    );
                  })}
                </div>
              </fieldset>
              <div className="flex flex-wrap items-center gap-2">
                {confirm ? (
                  <>
                    <p className="w-full">{t("twoCaptcha.remove")}</p>
                    <button type="button" className={pill + " text-danger"} disabled={busy} onClick={() => void send("DELETE")}>{t("connectors.disconnect")}</button>
                    <button type="button" className={pill} disabled={busy} onClick={() => setConfirm(false)}>{t("common.cancel")}</button>
                  </>
                ) : (
                  <>
                    <span className="me-auto font-mono text-ink-secondary" dir="ltr">••••{status.keySuffix}</span>
                    <button type="button" className={pill} disabled={busy} onClick={() => setEditing(true)}>{t("twoCaptcha.changeKey")}</button>
                    <button type="button" className={pill} disabled={busy} onClick={() => setConfirm(true)}>{t("connectors.disconnect")}</button>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      )}
      {error && <p role="alert" className="text-danger">{t(`twoCaptcha.${error}`)}</p>}
    </div>
  );
}
