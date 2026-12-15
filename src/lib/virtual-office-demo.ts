import { computerStepLine } from "@/lib/computer-step";
import { activityPreview, botEngine } from "@/lib/failed-turn";
import { t } from "@/lib/i18n";
import type { LiveWorkKind, OfficeConversationInput } from "@/lib/virtual-office";
import type { Bot, InstanceInfo } from "@/state/store";
import { turnLive } from "@/state/turn-status";

const DEMO_WORK_KINDS: readonly LiveWorkKind[] = ["write", "read", "thinking", "command"];

export function inferToolWorkKind(toolName: string | undefined): LiveWorkKind | undefined {
  if (!toolName) return undefined;
  const lower = toolName.toLowerCase();
  if (lower.includes("computer")) return "screen";
  if (lower.includes("bash") || lower.includes("command") || lower.includes("exec") || lower.includes("terminal") || lower.includes("shell")) {
    return "command";
  }
  if (lower.includes("read") || lower.includes("grep") || lower.includes("glob") || lower.includes("search") || lower.includes("web") || lower.includes("fetch") || lower.includes("browse")) {
    return "read";
  }
  if (lower.includes("write") || lower.includes("edit") || lower.includes("patch")) {
    return "write";
  }
  return undefined;
}

export function resolveLiveWorkKind(bot: Bot): LiveWorkKind | undefined {
  if (!bot.busy && bot.activity !== "working") return undefined;
  const candidateThreadIds = [
    bot.threadId,
    ...(bot.tasks?.filter((task) => task.busy).map((task) => task.threadId) ?? []),
  ];
  for (const threadId of candidateThreadIds) {
    const live = turnLive(threadId);
    if (live.status) {
      return live.status.activity === "summarizing" || live.status.activity === "connecting"
        ? "thinking"
        : live.status.activity;
    }
  }
  const lastTool = bot.messages.findLast((msg) => msg.kind === "activity" && msg.tool)?.tool;
  if (lastTool?.step?.activity) return lastTool.step.activity;
  return inferToolWorkKind(lastTool?.name);
}

export function liveBotActivity(bot: Bot, instances: InstanceInfo[]): string | undefined {
  if (!bot.busy) return undefined;
  const open = bot.tasks?.find((task) => task.threadId === bot.threadId);
  const last = !open || open.busy ? bot.messages.findLast((message) => message.kind === "activity" && message.tool) : undefined;
  if (last?.tool) return computerStepLine(last.tool) ?? activityPreview(last.tool, botEngine(bot, instances), last.dataResult);
  return bot.tasks?.find((task) => task.busy && task.threadId !== bot.threadId && task.title.trim())?.title;
}

export interface OfficeDemoOverlay {
  conversations: OfficeConversationInput[];
  workKinds: Record<string, LiveWorkKind>;
  activities: Record<string, string>;
  busyBotIds: Set<string>;
}

export function buildOfficeDemoOverlay(opts: {
  demoActive: boolean;
  bots: readonly Bot[];
  realConversations: readonly OfficeConversationInput[];
  clockNow: number;
  botDisplayNames: Readonly<Record<string, string>>;
}): OfficeDemoOverlay {
  const { demoActive, bots, realConversations, clockNow, botDisplayNames } = opts;
  if (!demoActive || bots.length === 0) {
    return {
      conversations: [],
      workKinds: {},
      activities: {},
      busyBotIds: new Set<string>(),
    };
  }

  const realTalkingIds = new Set(realConversations.flatMap((item) => item.participantBotIds));
  const available = bots.filter(
    (bot) =>
      !bot.busy
      && bot.activity !== "working"
      && bot.activity !== "waiting-on-you"
      && bot.activity !== "dead"
      && bot.activity !== "no-signal"
      && !realTalkingIds.has(bot.id),
  );

  const stage = Math.floor(clockNow / 11_000);
  const subTurn = Math.floor(clockNow / 3_600) % 2;
  const conversations: OfficeConversationInput[] = [];
  const talkingIds = new Set<string>();

  if (available.length >= 3 && stage % 3 === 2) {
    const attendees = available.slice(0, Math.min(4, available.length));
    const speaker = attendees[Math.floor(clockNow / 3_200) % attendees.length]!;
    for (const bot of attendees) talkingIds.add(bot.id);
    conversations.push({
      id: `demo-lounge-${stage}`,
      kind: "lounge-meeting",
      initiatorBotId: attendees[0]!.id,
      participantBotIds: attendees.map((bot) => bot.id),
      speakerBotId: speaker.id,
      topic: t("office3d.demo.groupSync"),
      dialogueByBotId: {
        [speaker.id]: t("office3d.demo.groupSync"),
      },
    });
  } else if (available.length >= 2) {
    const idxA = stage % available.length;
    const idxB = (idxA + 1) % available.length;
    const botA = available[idxA]!;
    const botB = available[idxB]!;
    talkingIds.add(botA.id);
    talkingIds.add(botB.id);
    const nameB = botDisplayNames[botB.id] ?? botB.name;
    conversations.push({
      id: `demo-visit-${botA.id}-${botB.id}`,
      kind: "desk-visit",
      initiatorBotId: botA.id,
      participantBotIds: [botA.id, botB.id],
      speakerBotId: subTurn === 0 ? botA.id : botB.id,
      dialogueByBotId: {
        [botA.id]: t("office3d.demo.talkAsk", { name: nameB }),
        [botB.id]: t("office3d.demo.talkReply"),
      },
    });
  }

  const workKinds: Record<string, LiveWorkKind> = {};
  const activities: Record<string, string> = {};
  const busyBotIds = new Set<string>();

  available.forEach((bot, index) => {
    if (talkingIds.has(bot.id)) return;
    const kind = DEMO_WORK_KINDS[(index + stage) % DEMO_WORK_KINDS.length]!;
    workKinds[bot.id] = kind;
    busyBotIds.add(bot.id);
    activities[bot.id] = kind === "read"
      ? t("office3d.demo.researching")
      : kind === "thinking"
        ? t("office3d.demo.thinking")
        : t("office3d.demo.coding");
  });

  return { conversations, workKinds, activities, busyBotIds };
}
