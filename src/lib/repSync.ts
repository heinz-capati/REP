import { normalizeWeeklyBlueprint } from '../data/programs';
import type {
  ActiveProgramBlock,
  AiInsightScope,
  BlockHistoryEntry,
  BodyWeightByDate,
  BoxingActivity,
  BoxingTag,
  CalendarDotKind,
  CompletedLiftLog,
  CreatineByDate,
  CustomActivity,
  CustomActivityCategory,
  CustomMuscleTag,
  DateKey,
  EffortLevel,
  ExerciseUnitOverrides,
  GymProfile,
  HeatmapCellState,
  HeatmapDayDetail,
  LoggedActivity,
  LoggedExercise,
  PRHit,
  RunTag,
  StepsByDate,
  TrainingProgram,
  WeightUnit,
} from '../types/rep';
import { fetchCreatineMap, pushCreatineMap } from './creatineSync';
import { supabase } from './supabase';

const DISABLED_PLATES_KEY = 'rep_plus_plate_calc_disabled_v1';

function readDisabledPlates(): string[] {
  try {
    const raw = localStorage.getItem(DISABLED_PLATES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === 'string')
      : [];
  } catch {
    return [];
  }
}

function writeDisabledPlates(list: string[]): void {
  try {
    localStorage.setItem(DISABLED_PLATES_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage errors
  }
}

export interface RepSyncSnapshot {
  unit: WeightUnit;
  gymProfile: GymProfile;
  exerciseUnitOverrides: ExerciseUnitOverrides;
  dailyStepGoal: number;
  programs: TrainingProgram[];
  activeBlock: ActiveProgramBlock | null;
  blockHistory: BlockHistoryEntry[];
  completedLifts: CompletedLiftLog[];
  activities: LoggedActivity[];
  weightsKgByDate: BodyWeightByDate;
  creatineByDate: CreatineByDate;
  stepsByDate: StepsByDate;
}

export interface PulledRemoteState {
  unit?: WeightUnit;
  gymProfile?: GymProfile;
  exerciseUnitOverrides?: ExerciseUnitOverrides;
  dailyStepGoal?: number;
  programs?: TrainingProgram[];
  activeBlock?: ActiveProgramBlock | null;
  hasRemotePrograms: boolean;
  blockHistory?: BlockHistoryEntry[];
  completedLifts?: CompletedLiftLog[];
  activities?: LoggedActivity[];
  weightsKgByDate?: BodyWeightByDate;
  creatineByDate?: CreatineByDate;
  stepsByDate?: StepsByDate;
}

// --- Serializers ---

interface WorkoutLogRow {
  id: string;
  user_id: string;
  log_date: string;
  type: 'lift' | 'boxing' | 'run' | 'basketball' | 'custom';
  title: string;
  category: string | null;
  muscle_tags: string[];
  duration_min: number;
  effort: EffortLevel | null;
  notes: string | null;
  exercises: LoggedExercise[];
  meta: Record<string, unknown>;
  created_at: string;
}

function liftToRow(userId: string, lift: CompletedLiftLog): WorkoutLogRow {
  return {
    id: lift.id,
    user_id: userId,
    log_date: lift.date,
    type: 'lift',
    title: lift.title,
    category: 'strength',
    muscle_tags: [],
    duration_min: Math.max(0, Math.round(lift.durationMin)),
    effort: null,
    notes: null,
    exercises: lift.exercises ?? [],
    meta: {
      workoutId: lift.workoutId,
      completedAt: lift.completedAt,
      totalVolumeKg: lift.totalVolumeKg,
      workingSets: lift.workingSets,
      prsHit: lift.prsHit,
    },
    created_at: lift.completedAt,
  };
}

function activityToRow(userId: string, act: LoggedActivity): WorkoutLogRow {
  const base = {
    id: act.id,
    user_id: userId,
    log_date: act.date,
    notes: act.note ?? null,
    exercises: [] as LoggedExercise[],
    created_at: act.createdAt,
  };

  switch (act.type) {
    case 'boxing':
      return {
        ...base,
        type: 'boxing',
        title: act.tags.length > 0 ? `Boxing · ${act.tags.join(', ')}` : 'Boxing',
        category: 'conditioning',
        muscle_tags: [] as string[],
        duration_min: Math.max(0, Math.round(act.durationMin ?? 0)),
        effort: act.effort,
        meta: { tags: act.tags, rounds: act.rounds },
      };
    case 'run':
      return {
        ...base,
        type: 'run',
        title: `Run · ${act.tag}`,
        category: 'cardio',
        muscle_tags: [] as string[],
        duration_min: Math.max(0, Math.round(act.durationMin)),
        effort: null,
        meta: { tag: act.tag, distanceKm: act.distanceKm, avgHr: act.avgHr },
      };
    case 'basketball':
      return {
        ...base,
        type: 'basketball',
        title: 'Basketball',
        category: 'cardio',
        muscle_tags: [] as string[],
        duration_min: Math.max(0, Math.round(act.durationMin)),
        effort: act.effort,
        meta: {},
      };
    case 'extra_lift':
      return {
        ...base,
        type: 'custom',
        title: act.title,
        category: 'strength',
        muscle_tags: [] as string[],
        duration_min: Math.max(0, Math.round(act.durationMin)),
        effort: null,
        meta: { kind: 'extra_lift' },
      };
    case 'custom':
      return {
        ...base,
        type: 'custom',
        title: act.title,
        category: act.category ?? 'cardio',
        muscle_tags: act.muscleTags ?? [],
        duration_min: Math.max(0, Math.round(act.durationMin)),
        effort: act.effort,
        meta: { kind: 'custom', dotColor: act.dotColor },
      };
  }
}

function rowToLiftOrActivity(
  row: Record<string, unknown>
): { kind: 'lift'; value: CompletedLiftLog } | { kind: 'activity'; value: LoggedActivity } | null {
  const id = typeof row.id === 'string' ? row.id : '';
  const date = typeof row.log_date === 'string' ? row.log_date : '';
  if (!id || !date) return null;

  const type = typeof row.type === 'string' ? row.type : '';
  const title = typeof row.title === 'string' ? row.title : '';
  const durationMin = typeof row.duration_min === 'number' ? row.duration_min : 0;
  const effort = (
    row.effort === 'Easy' || row.effort === 'Moderate' || row.effort === 'Hard'
      ? row.effort
      : 'Moderate'
  ) as EffortLevel;
  const note = typeof row.notes === 'string' && row.notes.length > 0 ? row.notes : undefined;
  const createdAt =
    typeof row.created_at === 'string' ? row.created_at : new Date().toISOString();
  const meta = (row.meta && typeof row.meta === 'object' ? row.meta : {}) as Record<
    string,
    unknown
  >;

  if (type === 'lift') {
    const lift: CompletedLiftLog = {
      id,
      date,
      workoutId: typeof meta.workoutId === 'string' ? meta.workoutId : id,
      title: title || 'Lift Session',
      durationMin,
      completedAt: typeof meta.completedAt === 'string' ? meta.completedAt : createdAt,
      exercises: Array.isArray(row.exercises)
        ? (row.exercises as LoggedExercise[])
        : undefined,
      totalVolumeKg: typeof meta.totalVolumeKg === 'number' ? meta.totalVolumeKg : undefined,
      workingSets: typeof meta.workingSets === 'number' ? meta.workingSets : undefined,
      prsHit: Array.isArray(meta.prsHit) ? (meta.prsHit as PRHit[]) : undefined,
    };
    return { kind: 'lift', value: lift };
  }

  if (type === 'boxing') {
    const act: BoxingActivity = {
      id,
      date,
      type: 'boxing',
      tags: Array.isArray(meta.tags) ? (meta.tags as BoxingTag[]) : ['Bag Work'],
      durationMin: durationMin > 0 ? durationMin : undefined,
      rounds: typeof meta.rounds === 'number' ? meta.rounds : undefined,
      effort,
      note,
      createdAt,
    };
    return { kind: 'activity', value: act };
  }

  if (type === 'run') {
    return {
      kind: 'activity',
      value: {
        id,
        date,
        type: 'run',
        tag: (typeof meta.tag === 'string' ? meta.tag : 'Zone 2') as RunTag,
        distanceKm: typeof meta.distanceKm === 'number' ? meta.distanceKm : 0,
        durationMin,
        avgHr: typeof meta.avgHr === 'number' ? meta.avgHr : undefined,
        note,
        createdAt,
      },
    };
  }

  if (type === 'basketball') {
    return {
      kind: 'activity',
      value: {
        id,
        date,
        type: 'basketball',
        durationMin,
        effort,
        note,
        createdAt,
      },
    };
  }

  if (meta.kind === 'extra_lift') {
    return {
      kind: 'activity',
      value: {
        id,
        date,
        type: 'extra_lift',
        title: title || 'Extra Lift',
        durationMin,
        note,
        createdAt,
      },
    };
  }

  const dotColor: CalendarDotKind =
    meta.dotColor === 'lift' ||
    meta.dotColor === 'conditioning' ||
    meta.dotColor === 'cardio' ||
    meta.dotColor === 'recovery'
      ? meta.dotColor
      : row.category === 'strength'
        ? 'lift'
        : row.category === 'conditioning'
          ? 'conditioning'
          : row.category === 'recovery'
            ? 'recovery'
            : 'cardio';

  const custom: CustomActivity = {
    id,
    date,
    type: 'custom',
    title: title || 'Custom Activity',
    durationMin,
    effort,
    dotColor,
    category: (typeof row.category === 'string'
      ? row.category
      : undefined) as CustomActivityCategory | undefined,
    muscleTags: Array.isArray(row.muscle_tags)
      ? (row.muscle_tags as CustomMuscleTag[])
      : undefined,
    note,
    createdAt,
  };
  return { kind: 'activity', value: custom };
}

// --- Single-entity background mutation helpers (never throw) ---

export async function syncProfile(
  userId: string,
  unit: WeightUnit,
  profile: GymProfile,
  exerciseUnitOverrides: ExerciseUnitOverrides,
  dailyStepGoal: number
): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { error } = await supabase.from('rep_profiles').upsert(
      {
        user_id: userId,
        default_unit: unit,
        smallest_plate_kg: profile.smallestPlateKg,
        smallest_plate_lb: profile.smallestPlateLb,
        bar_weight_kg: profile.barWeightKg,
        bar_weight_lb: profile.barWeightLb,
        progression_mode: profile.progressionMode,
        disabled_plates: readDisabledPlates(),
        exercise_unit_overrides: exerciseUnitOverrides,
        daily_step_goal: Math.max(500, Math.round(dailyStepGoal)),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' }
    );
    return !error;
  } catch {
    return false;
  }
}

export async function syncDailySteps(
  userId: string,
  date: DateKey,
  steps: number
): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { error } = await supabase.from('rep_daily_metrics').upsert(
      {
        user_id: userId,
        log_date: date,
        steps: Math.max(0, Math.round(steps)),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,log_date' }
    );
    return !error;
  } catch {
    return false;
  }
}

export async function syncProgram(
  userId: string,
  program: TrainingProgram,
  isActive: boolean,
  startedAt: DateKey | null
): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { error } = await supabase.from('rep_programs').upsert(
      {
        id: program.id,
        user_id: userId,
        name: program.name,
        notes: program.notes,
        focus_tags: program.focusTags,
        days: program.schedule,
        is_active: isActive,
        started_at: isActive ? startedAt : null,
        created_at: program.createdAt,
        updated_at: program.updatedAt,
      },
      { onConflict: 'id' }
    );
    return !error;
  } catch {
    return false;
  }
}

export async function deleteRemoteProgram(userId: string, programId: string): Promise<void> {
  if (!supabase) return;
  try {
    await supabase.from('rep_programs').delete().eq('user_id', userId).eq('id', programId);
  } catch {
    // Offline-first fallback
  }
}

export async function syncBlockHistory(
  userId: string,
  entry: BlockHistoryEntry
): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { error } = await supabase.from('rep_block_history').upsert(
      {
        id: entry.id,
        user_id: userId,
        program_id: entry.programId,
        program_name: entry.programName,
        start_date: entry.startedAt,
        end_date: entry.endedAt,
        weeks_count: entry.weeksCount,
        sessions_logged: entry.sessionsCompleted,
        sessions_planned: entry.sessionsPlanned,
        primary_split: entry.primarySplit,
        reflection_note: entry.reflection,
        daily_logs_snapshot: {
          heatmapDays: entry.heatmapDays,
          heatmapDetails: entry.heatmapDetails ?? [],
        },
      },
      { onConflict: 'id' }
    );
    return !error;
  } catch {
    return false;
  }
}

export async function deleteRemoteBlockHistory(
  userId: string,
  historyId: string
): Promise<void> {
  if (!supabase) return;
  try {
    await supabase
      .from('rep_block_history')
      .delete()
      .eq('user_id', userId)
      .eq('id', historyId);
  } catch {
    // Ignore
  }
}

export async function syncCompletedLift(
  userId: string,
  lift: CompletedLiftLog
): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { error } = await supabase
      .from('rep_workout_logs')
      .upsert(liftToRow(userId, lift), { onConflict: 'id' });
    return !error;
  } catch {
    return false;
  }
}

export async function syncActivity(
  userId: string,
  activity: LoggedActivity
): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { error } = await supabase
      .from('rep_workout_logs')
      .upsert(activityToRow(userId, activity), { onConflict: 'id' });
    return !error;
  } catch {
    return false;
  }
}

export async function deleteRemoteActivity(
  userId: string,
  activityId: string
): Promise<void> {
  if (!supabase) return;
  try {
    await supabase
      .from('rep_workout_logs')
      .delete()
      .eq('user_id', userId)
      .eq('id', activityId);
  } catch {
    // Ignore
  }
}

export async function syncBodyweight(
  userId: string,
  date: DateKey,
  weightKg: number
): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { error } = await supabase.from('rep_bodyweight_logs').upsert(
      {
        user_id: userId,
        log_date: date,
        weight_kg: weightKg,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,log_date' }
    );
    return !error;
  } catch {
    return false;
  }
}

export async function deleteRemoteBodyweight(
  userId: string,
  date: DateKey
): Promise<void> {
  if (!supabase) return;
  try {
    await supabase
      .from('rep_bodyweight_logs')
      .delete()
      .eq('user_id', userId)
      .eq('log_date', date);
  } catch {
    // Ignore
  }
}

export async function fetchCachedInsight(
  userId: string,
  date: DateKey,
  scope: AiInsightScope
): Promise<string | null> {
  if (!supabase) return null;
  try {
    const { data, error } = await supabase
      .from('rep_ai_insights')
      .select('summary_text')
      .eq('user_id', userId)
      .eq('insight_date', date)
      .eq('scope', scope)
      .maybeSingle();
    if (error || !data) return null;
    return typeof data.summary_text === 'string' ? data.summary_text : null;
  } catch {
    return null;
  }
}

export async function upsertCachedInsight(
  userId: string,
  date: DateKey,
  scope: AiInsightScope,
  summaryText: string
): Promise<void> {
  if (!supabase) return;
  try {
    await supabase.from('rep_ai_insights').upsert(
      {
        user_id: userId,
        insight_date: date,
        scope,
        summary_text: summaryText,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,insight_date,scope' }
    );
  } catch {
    // Ignore
  }
}

// --- Full Two-Way Sync ---

export async function pushSnapshotToSupabase(
  userId: string,
  snapshot: RepSyncSnapshot
): Promise<{ ok: boolean; error: string | null }> {
  if (!supabase) return { ok: false, error: 'Supabase not configured' };

  try {
    const profOk = await syncProfile(
      userId,
      snapshot.unit,
      snapshot.gymProfile,
      snapshot.exerciseUnitOverrides,
      snapshot.dailyStepGoal
    );
    if (!profOk) {
      return { ok: false, error: 'Failed to sync rep_profiles (check schema/RLS)' };
    }

    if (snapshot.programs.length > 0) {
      const programRows = snapshot.programs.map((program) => {
        const isActive = snapshot.activeBlock?.programId === program.id;
        return {
          id: program.id,
          user_id: userId,
          name: program.name,
          notes: program.notes,
          focus_tags: program.focusTags,
          days: program.schedule,
          is_active: isActive,
          started_at: isActive ? snapshot.activeBlock?.startedAt ?? null : null,
          created_at: program.createdAt,
          updated_at: program.updatedAt,
        };
      });
      const { error } = await supabase
        .from('rep_programs')
        .upsert(programRows, { onConflict: 'id' });
      if (error) return { ok: false, error: error.message };
    }

    if (snapshot.blockHistory.length > 0) {
      const historyRows = snapshot.blockHistory.map((entry) => ({
        id: entry.id,
        user_id: userId,
        program_id: entry.programId,
        program_name: entry.programName,
        start_date: entry.startedAt,
        end_date: entry.endedAt,
        weeks_count: entry.weeksCount,
        sessions_logged: entry.sessionsCompleted,
        sessions_planned: entry.sessionsPlanned,
        primary_split: entry.primarySplit,
        reflection_note: entry.reflection,
        daily_logs_snapshot: {
          heatmapDays: entry.heatmapDays,
          heatmapDetails: entry.heatmapDetails ?? [],
        },
      }));
      const { error } = await supabase
        .from('rep_block_history')
        .upsert(historyRows, { onConflict: 'id' });
      if (error) return { ok: false, error: error.message };
    }

    const workoutRows = [
      ...snapshot.completedLifts.map((l) => liftToRow(userId, l)),
      ...snapshot.activities.map((a) => activityToRow(userId, a)),
    ];
    if (workoutRows.length > 0) {
      const { error } = await supabase
        .from('rep_workout_logs')
        .upsert(workoutRows, { onConflict: 'id' });
      if (error) return { ok: false, error: error.message };
    }

    const weightEntries = Object.entries(snapshot.weightsKgByDate);
    if (weightEntries.length > 0) {
      const nowIso = new Date().toISOString();
      const weightRows = weightEntries.map(([date, kg]) => ({
        user_id: userId,
        log_date: date,
        weight_kg: kg,
        updated_at: nowIso,
      }));
      const { error } = await supabase
        .from('rep_bodyweight_logs')
        .upsert(weightRows, { onConflict: 'user_id,log_date' });
      if (error) return { ok: false, error: error.message };
    }

    await pushCreatineMap(userId, snapshot.creatineByDate);

    const stepEntries = Object.entries(snapshot.stepsByDate);
    if (stepEntries.length > 0) {
      const nowIso = new Date().toISOString();
      const stepRows = stepEntries.map(([date, steps]) => ({
        user_id: userId,
        log_date: date,
        steps: Math.max(0, Math.round(steps)),
        updated_at: nowIso,
      }));
      await supabase
        .from('rep_daily_metrics')
        .upsert(stepRows, { onConflict: 'user_id,log_date' });
    }

    return { ok: true, error: null };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unexpected sync error',
    };
  }
}

export async function pullAllFromSupabase(
  userId: string
): Promise<{ data: PulledRemoteState | null; error: string | null }> {
  if (!supabase) return { data: null, error: 'Supabase not configured' };

  try {
    const [profRes, progRes, histRes, logsRes, wtRes, creatineMap, stepsRes] = await Promise.all([
      supabase.from('rep_profiles').select('*').eq('user_id', userId).maybeSingle(),
      supabase.from('rep_programs').select('*').eq('user_id', userId),
      supabase
        .from('rep_block_history')
        .select('*')
        .eq('user_id', userId)
        .order('end_date', { ascending: false }),
      supabase
        .from('rep_workout_logs')
        .select('*')
        .eq('user_id', userId)
        .order('log_date', { ascending: false }),
      supabase.from('rep_bodyweight_logs').select('log_date, weight_kg').eq('user_id', userId),
      fetchCreatineMap(userId),
      supabase.from('rep_daily_metrics').select('log_date, steps').eq('user_id', userId),
    ]);

    const firstError =
      profRes.error || progRes.error || histRes.error || logsRes.error || wtRes.error;
    if (firstError) {
      return { data: null, error: firstError.message };
    }

    const result: PulledRemoteState = {
      hasRemotePrograms: Array.isArray(progRes.data) && progRes.data.length > 0,
    };

    if (profRes.data) {
      const p = profRes.data as Record<string, unknown>;
      result.unit = p.default_unit === 'lb' ? 'lb' : 'kg';
      result.gymProfile = {
        smallestPlateKg: Number(p.smallest_plate_kg) === 1.25 ? 1.25 : 2.5,
        smallestPlateLb: Number(p.smallest_plate_lb) === 2.5 ? 2.5 : 5,
        barWeightKg: Number(p.bar_weight_kg) > 0 ? Number(p.bar_weight_kg) : 20,
        barWeightLb: Number(p.bar_weight_lb) > 0 ? Number(p.bar_weight_lb) : 45,
        progressionMode:
          p.progression_mode === 'dynamic_dp' ? 'dynamic_dp' : 'standard_dp',
      };
      if (Array.isArray(p.disabled_plates)) {
        writeDisabledPlates(
          p.disabled_plates.filter((x): x is string => typeof x === 'string')
        );
      }
      if (p.exercise_unit_overrides && typeof p.exercise_unit_overrides === 'object') {
        result.exerciseUnitOverrides = p.exercise_unit_overrides as ExerciseUnitOverrides;
      }
      if (typeof p.daily_step_goal === 'number' && p.daily_step_goal > 0) {
        result.dailyStepGoal = Math.round(p.daily_step_goal);
      }
    }

    if (Array.isArray(progRes.data) && progRes.data.length > 0) {
      let nextActiveBlock: ActiveProgramBlock | null = null;
      result.programs = progRes.data.map((raw) => {
        const r = raw as Record<string, unknown>;
        const id = String(r.id);
        if (r.is_active === true && typeof r.started_at === 'string') {
          nextActiveBlock = { programId: id, startedAt: r.started_at };
        }
        return {
          id,
          name: String(r.name ?? 'Untitled Program'),
          notes: String(r.notes ?? ''),
          focusTags: Array.isArray(r.focus_tags) ? (r.focus_tags as string[]) : [],
          schedule: normalizeWeeklyBlueprint(r.days),
          createdAt: String(r.created_at ?? new Date().toISOString()),
          updatedAt: String(r.updated_at ?? new Date().toISOString()),
        };
      });
      result.activeBlock = nextActiveBlock;
    }

    if (Array.isArray(histRes.data) && histRes.data.length > 0) {
      result.blockHistory = histRes.data.map((raw) => {
        const r = raw as Record<string, unknown>;
        const snap = (
          r.daily_logs_snapshot && typeof r.daily_logs_snapshot === 'object'
            ? r.daily_logs_snapshot
            : {}
        ) as { heatmapDays?: HeatmapCellState[]; heatmapDetails?: HeatmapDayDetail[] };
        return {
          id: String(r.id),
          programId: String(r.program_id ?? ''),
          programName: String(r.program_name ?? 'Archived Block'),
          startedAt: String(r.start_date),
          endedAt: String(r.end_date),
          weeksCount: Number(r.weeks_count) || 1,
          sessionsCompleted: Number(r.sessions_logged) || 0,
          sessionsPlanned: Number(r.sessions_planned) || 1,
          primarySplit: String(r.primary_split ?? 'Hybrid'),
          heatmapDays: Array.isArray(snap.heatmapDays) ? snap.heatmapDays : [],
          heatmapDetails: Array.isArray(snap.heatmapDetails)
            ? snap.heatmapDetails
            : undefined,
          reflection: String(r.reflection_note ?? ''),
        };
      });
    }

    if (Array.isArray(logsRes.data) && logsRes.data.length > 0) {
      const lifts: CompletedLiftLog[] = [];
      const acts: LoggedActivity[] = [];
      for (const raw of logsRes.data as Record<string, unknown>[]) {
        const parsed = rowToLiftOrActivity(raw);
        if (!parsed) continue;
        if (parsed.kind === 'lift') lifts.push(parsed.value);
        else acts.push(parsed.value);
      }
      result.completedLifts = lifts;
      result.activities = acts;
    }

    if (Array.isArray(wtRes.data) && wtRes.data.length > 0) {
      const weights: BodyWeightByDate = {};
      for (const raw of wtRes.data as Record<string, unknown>[]) {
        if (typeof raw.log_date === 'string' && Number(raw.weight_kg) > 0) {
          weights[raw.log_date] = Number(raw.weight_kg);
        }
      }
      result.weightsKgByDate = weights;
    }

    if (creatineMap) {
      result.creatineByDate = creatineMap;
    }

    if (!stepsRes.error && Array.isArray(stepsRes.data) && stepsRes.data.length > 0) {
      const steps: StepsByDate = {};
      for (const raw of stepsRes.data as Record<string, unknown>[]) {
        if (typeof raw.log_date === 'string' && Number(raw.steps) >= 0) {
          steps[raw.log_date] = Math.round(Number(raw.steps));
        }
      }
      result.stepsByDate = steps;
    }

    return { data: result, error: null };
  } catch (err) {
    return {
      data: null,
      error: err instanceof Error ? err.message : 'Failed to pull from Supabase',
    };
  }
}
