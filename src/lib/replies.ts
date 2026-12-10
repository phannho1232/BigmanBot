import type { Message } from "@/state/store";
import { t } from "./i18n";
import { peerLine } from "./peer-message";
import { citationPreviewText } from "./citations";

export function replySnippet(text: string, limit = 160): string {
  const clean = citationPreviewText(text)
    .replace(
      /<attached-(image|file)\s+path="[^"]*"(?:\s+name="[^"]*")?\s*\/>/g,
      (_tag, kind: "image" | "file") => (kind === "image" ? t("chat.reply.image") : t("chat.reply.file")),
    )
    .replace(/\[([^\]\n]+)\]\([^)\s]+\)/g, "$1")
    .replace(/(\*\*|__)(?=\S)([^\n]*?\S)\1/g, "$2")
    .replace(/`([^`\n]+)`/g, "$1")
    .replace(/^\s{0,3}(?:#{1,6}|>)\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim();
  if (clean.length <= limit) return clean;
  return `${clean.slice(0, Math.max(0, limit - 1)).trimEnd()}…`;
}

export function replyMessageSnippet(
  message: Pick<Message, "role" | "text" | "attachments">,
  limit = 160,
): string {
  const prose = replySnippet(peerLine(message as Message)?.body ?? message.text ?? "", limit);
  if (prose) return prose;
  const spoken = (message.attachments ?? [])
    .flatMap((attachment) => (attachment.kind === "audio" && attachment.text?.trim() ? [attachment.text.trim()] : []))
    .join(" ");
  if (spoken) return replySnippet(spoken, limit);
  const labels = (message.attachments ?? []).map((attachment) => {
    if (attachment.kind === "image") return t("chat.reply.image");
    if (attachment.kind === "file" && attachment.name?.trim()) return attachment.name.trim();
    return t("chat.reply.file");
  });
  return replySnippet(labels.join(" "), limit);
}

export function replyAuthor(message: Message, fallback?: string): string {
  if (message.role === "user") return peerLine(message)?.name ?? t("chat.you");
  return message.from?.name ?? fallback ?? t("chat.assistant");
}

export function escapeCancelsReply(
  event: { key: string; isComposing?: boolean },
  { replying, recording }: { replying: boolean; recording: boolean },
): boolean {
  return event.key === "Escape" && replying && !recording && !event.isComposing;
}
