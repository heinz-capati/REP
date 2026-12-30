import type { AiInsightScope, AskRepChatMessage, DateKey } from '../types/rep';
import type { TrainingContextPayload } from './buildTrainingContext';
import { fetchCachedInsight, upsertCachedInsight } from './repSync';

const INSIGHT_CACHE_KEY = 'rep_plus_ai_insights_v1';

type InsightCacheMap = Record<string, { text: string; isLiveAi: boolean; updatedAt: string }>;

function readInsightCache(): InsightCacheMap {
  try {
    const raw = localStorage.getItem(INSIGHT_CACHE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as InsightCacheMap;
  } catch {
    return {};
  }
}

function writeInsightCache(map: InsightCacheMap): void {
  try {
    localStorage.setItem(INSIGHT_CACHE_KEY, JSON.stringify(map));
  } catch {
    // Ignore quota errors
  }
}

export function buildLocalInsight(context: TrainingContextPayload): string {
  const { todaySchedule, last14Days, weeklyMuscleSets, bodyweight, creatine7d, activeProgram } =
    context;

  const topMuscle = weeklyMuscleSets.thisWeek[0];
  const recentBoxing = last14Days.conditioning.find((c) => c.type === 'boxing');
  const recentRun = last14Days.conditioning.find((c) => c.type === 'run');
  const firstTarget = todaySchedule.progressionTargets[0];

  if (!activeProgram && last14Days.totalSessions === 0) {
    return 'Log your first session or create a program for personalized coaching — tap to Ask REP+.';
  }

  if (!activeProgram) {
    return `No active block selected. You've logged ${last14Days.totalSessions} sessions in the last 14 days — stay loose or activate a program when ready.`;
  }

  if (todaySchedule.primary === 'Rest Day') {
    const crText = `${creatine7d.daysTaken}/7 creatine days`;
    const bwText =
      bodyweight.rollingAvg7d !== null
        ? ` and ${bodyweight.rollingAvg7d.toFixed(1)} ${bodyweight.unit} 7d avg`
        : '';
    return `Recovery day after ${last14Days.totalSessions} sessions in 14 days (${crText}${bwText}). Prioritize sleep and light mobility before the next lift.`;
  }

  if (todaySchedule.isLiftCompleted) {
    const nextHint = topMuscle
      ? ` ${topMuscle.muscle} is leading this week at ${topMuscle.sets} working sets.`
      : '';
    return `${todaySchedule.primary.split(' — ')[0]} is logged.${nextHint} Hit hydration, protein, and keep creatine at ${creatine7d.daysTaken}/7 this week.`;
  }

  if (todaySchedule.primary.toLowerCase().includes('boxing')) {
    const liftCount = last14Days.lifts.length;
    return `${liftCount} lifts logged in the past 14 days. Keep boxing rounds crisp today and manage shoulder fatigue ahead of your next pressing session.`;
  }

  if (firstTarget) {
    const loadNote = recentBoxing
      ? `Boxing logged on ${recentBoxing.date.slice(5)} — watch early fatigue.`
      : recentRun
        ? `Recent run on ${recentRun.date.slice(5)} — keep rest crisp.`
        : `${topMuscle ? `${topMuscle.muscle} sits at ${topMuscle.sets} working sets this week.` : ''}`;
    return `Key target: ${firstTarget.exercise} (${firstTarget.target}). ${loadNote}`.trim();
  }

  return `${todaySchedule.primary} is up next (${last14Days.totalSessions} sessions in 14d, creatine ${creatine7d.daysTaken}/7). Keep execution clean and log sets as you go.`;
}

export function buildLocalChatReply(
  question: string,
  context: TrainingContextPayload
): string {
  const q = question.toLowerCase();
  const {
    activeProgram,
    todaySchedule,
    last14Days,
    weeklyMuscleSets,
    recentPRs,
    bodyweight,
    creatine7d,
  } = context;

  if (q.includes('box') || q.includes('recover') || q.includes('fatigue')) {
    const boxingRecent = last14Days.conditioning.filter((c) => c.type === 'boxing');
    const runsRecent = last14Days.conditioning.filter((c) => c.type === 'run');
    const topTwo = weeklyMuscleSets.thisWeek
      .slice(0, 2)
      .map((m) => `${m.muscle} (${m.sets} sets)`)
      .join(' and ');

    return (
      `Over the last 14 days you've logged ${last14Days.lifts.length} lifts, ${boxingRecent.length} boxing sessions, and ${runsRecent.length} runs.\n\n` +
      `${topTwo ? `Highest weekly load right now is ${topTwo}. ` : ''}` +
      `If shoulders or legs feel heavy, cap boxing at 4–6 clean technical rounds (RPE 6–7) and keep footwork sharp rather than chasing max output.`
    );
  }

  if (q.includes('adjust') || q.includes('lift') || q.includes('today')) {
    if (todaySchedule.progressionTargets.length > 0) {
      const targets = todaySchedule.progressionTargets
        .slice(0, 3)
        .map((t) => `${t.exercise}: ${t.target}`)
        .join(' · ');
      return (
        `Today's focus is ${todaySchedule.primary}${todaySchedule.secondary.length ? ` plus ${todaySchedule.secondary.join(', ')}` : ''}.\n\n` +
        `Double Progression cues: ${targets}. If bar speed drops early from recent conditioning, hold your working weight and aim to match your best rep count cleanly.`
      );
    }
    return `Today is scheduled as ${todaySchedule.primary}. With ${last14Days.totalSessions} sessions across the last 14 days, treat today as crisp quality work without forcing extra junk volume.`;
  }

  if (q.includes('week') || q.includes('summary') || q.includes('summarize')) {
    const totalThis = weeklyMuscleSets.thisWeek.reduce((s, m) => s + m.sets, 0);
    const totalPrev = weeklyMuscleSets.lastWeek.reduce((s, m) => s + m.sets, 0);
    const bwLine =
      bodyweight.rollingAvg7d !== null
        ? `7d bodyweight average is ${bodyweight.rollingAvg7d.toFixed(1)} ${bodyweight.unit}${
            bodyweight.deltaVsPrev7d !== null
              ? ` (${bodyweight.deltaVsPrev7d > 0 ? '+' : ''}${bodyweight.deltaVsPrev7d.toFixed(1)} ${bodyweight.unit} vs prior 7d)`
              : ''
          }.`
        : 'Log morning weights to track your 7d rolling average.';
    const prLine =
      recentPRs.length > 0
        ? `Recent PRs: ${recentPRs.slice(0, 2).map((p) => `${p.exercise} (${p.detail})`).join(', ')}.`
        : 'No new PRs logged in the last 14 days yet.';

    return (
      `${activeProgram ? `${activeProgram.name}${activeProgram.week ? ` (Week ${activeProgram.week})` : ''}: ` : ''}` +
      `${last14Days.totalSessions} sessions in 14d · ${totalThis} working sets logged this week vs ${totalPrev} last week.\n\n` +
      `${bwLine} Creatine adherence is ${creatine7d.daysTaken}/7. ${prLine}`
    );
  }

  return (
    `Snapshot for ${context.date}: ${todaySchedule.primary} (${last14Days.totalSessions} sessions in 14d, creatine ${creatine7d.daysTaken}/7). ` +
    `${
      bodyweight.rollingAvg7d !== null
        ? `7d bodyweight avg is ${bodyweight.rollingAvg7d.toFixed(1)} ${bodyweight.unit}. `
        : ''
    }` +
    `Ask about today's lift adjustments, boxing recovery, or your weekly summary.`
  );
}

export async function getDailyInsight(
  dateKey: DateKey,
  scope: AiInsightScope,
  context: TrainingContextPayload,
  userId: string | null
): Promise<{ text: string; isLiveAi: boolean }> {
  const cacheKey = `${dateKey}:${scope}`;
  const cache = readInsightCache();
  const cached = cache[cacheKey];
  if (cached?.isLiveAi && cached.text) {
    return { text: cached.text, isLiveAi: true };
  }

  // Try remote Supabase cached insight when authenticated
  if (userId) {
    const remoteText = await fetchCachedInsight(userId, dateKey, scope);
    if (remoteText) {
      cache[cacheKey] = {
        text: remoteText,
        isLiveAi: true,
        updatedAt: new Date().toISOString(),
      };
      writeInsightCache(cache);
      return { text: remoteText, isLiveAi: true };
    }
  }

  // Attempt live Gemini endpoint
  try {
    const res = await fetch('/api/ask-rep', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'insight',
        scope,
        trainingContext: context,
      }),
    });

    if (res.ok) {
      const data = (await res.json()) as { text?: string };
      const text = typeof data.text === 'string' ? data.text.trim() : '';
      if (text) {
        cache[cacheKey] = {
          text,
          isLiveAi: true,
          updatedAt: new Date().toISOString(),
        };
        writeInsightCache(cache);
        if (userId) {
          void upsertCachedInsight(userId, dateKey, scope, text);
        }
        return { text, isLiveAi: true };
      }
    }
  } catch {
    // Expected in local Vite dev without Vercel serverless runtime
  }

  return { text: buildLocalInsight(context), isLiveAi: false };
}

export async function checkAskRepStatus(): Promise<{
  reachable: boolean;
  configured: boolean;
  model?: string;
}> {
  try {
    const res = await fetch('/api/ask-rep', { method: 'GET' });
    const contentType = res.headers.get('content-type') ?? '';
    if (!contentType.includes('application/json')) {
      return { reachable: false, configured: false };
    }
    if (!res.ok) {
      return { reachable: true, configured: false };
    }
    const data = (await res.json()) as { configured?: boolean; model?: string };
    return {
      reachable: true,
      configured: Boolean(data.configured),
      model: typeof data.model === 'string' ? data.model : undefined,
    };
  } catch {
    return { reachable: false, configured: false };
  }
}

export async function sendAskRepChat(
  message: string,
  history: AskRepChatMessage[],
  context: TrainingContextPayload
): Promise<{ text: string; isLiveAi: boolean; errorReason?: string }> {
  try {
    const res = await fetch('/api/ask-rep', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'chat',
        message,
        history: history.map((m) => ({ role: m.role, content: m.content })),
        trainingContext: context,
      }),
    });

    const contentType = res.headers.get('content-type') ?? '';
    if (!contentType.includes('application/json')) {
      return {
        text: buildLocalChatReply(message, context),
        isLiveAi: false,
        errorReason: 'Server endpoint unavailable',
      };
    }

    if (res.ok) {
      const data = (await res.json()) as { text?: string };
      const text = typeof data.text === 'string' ? data.text.trim() : '';
      if (text) {
        return { text, isLiveAi: true };
      }
      return {
        text: buildLocalChatReply(message, context),
        isLiveAi: false,
        errorReason: 'Gemini returned an empty reply',
      };
    }

    const errJson = (await res.json().catch(() => ({}))) as {
      error?: string;
      status?: number;
      model?: string;
    };
    const statusCode = errJson.status ?? res.status;
    if (statusCode === 503) {
      return {
        text: buildLocalChatReply(message, context),
        isLiveAi: false,
        errorReason: 'GEMINI_API_KEY not configured',
      };
    }
    const shortMsg = errJson.error ? errJson.error.slice(0, 90) : `HTTP ${statusCode}`;
    return {
      text: buildLocalChatReply(message, context),
      isLiveAi: false,
      errorReason: `Gemini HTTP ${statusCode}: ${shortMsg}`,
    };
  } catch {
    return {
      text: buildLocalChatReply(message, context),
      isLiveAi: false,
      errorReason: 'Network error reaching /api/ask-rep',
    };
  }
}
