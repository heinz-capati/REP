import type {
  CalendarDotKind,
  CustomActivityCategory,
  ProgramDaySlot,
  ProgramLiftDay,
  ProgramScheduledActivity,
  ScheduledWorkout,
  TrainingProgram,
  WeeklyBlueprint,
} from '../types/rep';

/**
 * Seamlessly migrates legacy single-slot schedules to multi-activity arrays.
 */
export function normalizeWeeklyBlueprint(raw: unknown): WeeklyBlueprint {
  const result: WeeklyBlueprint = { 0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] };
  if (!raw || typeof raw !== 'object') return result;

  const record = raw as Record<string, unknown>;
  for (let d = 0; d < 7; d++) {
    const val = record[String(d)];
    if (Array.isArray(val)) {
      result[d] = val.filter(
        (item): item is ProgramScheduledActivity =>
          Boolean(item) && typeof item === 'object' && (item as { type?: string }).type !== 'rest'
      );
    } else if (val && typeof val === 'object') {
      const slot = val as ProgramDaySlot;
      result[d] = slot.type === 'rest' ? [] : [slot];
    }
  }
  return result;
}

export function getProgramDayActivities(
  program: TrainingProgram | null,
  weekday: number
): ProgramScheduledActivity[] {
  if (!program) return [];
  const raw = program.schedule[weekday];
  if (!raw) return [];
  return Array.isArray(raw) ? raw : [];
}

export function categoryToDotKind(category?: CustomActivityCategory): CalendarDotKind {
  switch (category) {
    case 'strength':
      return 'lift';
    case 'conditioning':
      return 'conditioning';
    case 'recovery':
      return 'recovery';
    case 'cardio':
    default:
      return 'cardio';
  }
}

export function getProgramDayDots(activities: ProgramScheduledActivity[]): CalendarDotKind[] {
  const set = new Set<CalendarDotKind>();
  for (const act of activities) {
    if (act.type === 'lift') set.add('lift');
    else if (act.type === 'boxing') set.add('conditioning');
    else if (act.type === 'custom') set.add(categoryToDotKind(act.category));
    else set.add('cardio');
  }
  const ordered: CalendarDotKind[] = [];
  if (set.has('lift')) ordered.push('lift');
  if (set.has('conditioning')) ordered.push('conditioning');
  if (set.has('cardio')) ordered.push('cardio');
  if (set.has('recovery')) ordered.push('recovery');
  return ordered;
}

const CUSTOM_SHORT_ALIASES: Record<string, string> = {
  mobility: 'Mob',
  'jump rope': 'Rope',
  calisthenics: 'Cali',
  cycling: 'Cycle',
  swim: 'Swim',
  swimming: 'Swim',
  sprints: 'Run',
  pickleball: 'Ball',
};

export function getCompactProgramDayLabel(activities: ProgramScheduledActivity[]): string {
  if (activities.length === 0) return 'Rest';
  const primary = activities.find((a) => a.type === 'lift') ?? activities[0];
  if (primary.type === 'lift') {
    const firstWord = primary.shortLabel.trim().split(/\s+/)[0] ?? 'Lift';
    return firstWord.length <= 5 ? firstWord : firstWord.slice(0, 5);
  }
  if (primary.type === 'boxing') return 'Box';
  if (primary.type === 'run') return 'Run';
  if (primary.type === 'basketball') return 'Ball';
  const cleaned = primary.label.trim();
  const alias = CUSTOM_SHORT_ALIASES[cleaned.toLowerCase()];
  if (alias) return alias;
  const firstWord = cleaned.split(/\s+/)[0] ?? '';
  if (firstWord && firstWord.length <= 5) return firstWord;
  return 'Custom';
}

export function programLiftToWorkout(
  slot: ProgramLiftDay,
  weekday: number
): ScheduledWorkout {
  const muscleGroups =
    slot.muscleGroups.length > 0
      ? slot.muscleGroups
      : Array.from(new Set(slot.exercises.map((e) => e.muscle))).slice(0, 3);
  return {
    id: slot.workoutId,
    weekday,
    title: slot.title,
    muscleGroups,
    exerciseCount: slot.exercises.length,
    estimatedMinutes: slot.estimatedMinutes,
    exercises: slot.exercises,
  };
}

export function getDayPrimaryAndSecondary(
  activities: ProgramScheduledActivity[],
  weekday: number
): {
  primarySlot: ProgramDaySlot;
  scheduledWorkout: ScheduledWorkout | undefined;
  secondarySlots: ProgramScheduledActivity[];
} {
  if (activities.length === 0) {
    return {
      primarySlot: { type: 'rest' },
      scheduledWorkout: undefined,
      secondarySlots: [],
    };
  }

  const liftIdx = activities.findIndex((a) => a.type === 'lift');
  const primaryIdx = liftIdx >= 0 ? liftIdx : 0;
  const primary = activities[primaryIdx];
  const secondarySlots = activities.filter((_, i) => i !== primaryIdx);

  return {
    primarySlot: primary,
    scheduledWorkout: primary.type === 'lift' ? programLiftToWorkout(primary, weekday) : undefined,
    secondarySlots,
  };
}

export function getProgramLiftWorkouts(program: TrainingProgram | null): ScheduledWorkout[] {
  if (!program) return [];
  const orderedWeekdays = [1, 2, 3, 4, 5, 6, 0];
  const seen = new Set<string>();
  const workouts: ScheduledWorkout[] = [];

  for (const weekday of orderedWeekdays) {
    const acts = getProgramDayActivities(program, weekday);
    for (const slot of acts) {
      if (slot.type !== 'lift') continue;
      const workout = programLiftToWorkout(slot, weekday);
      if (!seen.has(workout.id)) {
        seen.add(workout.id);
        workouts.push(workout);
      }
    }
  }
  return workouts;
}

export function summarizeProgramFrequency(program: TrainingProgram): string {
  let lifts = 0;
  let boxing = 0;
  let runs = 0;
  let bball = 0;
  let custom = 0;
  let rest = 0;

  for (let d = 0; d < 7; d++) {
    const acts = getProgramDayActivities(program, d);
    if (acts.length === 0) {
      rest += 1;
      continue;
    }
    for (const slot of acts) {
      if (slot.type === 'lift') lifts += 1;
      else if (slot.type === 'boxing') boxing += 1;
      else if (slot.type === 'run') runs += 1;
      else if (slot.type === 'basketball') bball += 1;
      else if (slot.type === 'custom') custom += 1;
    }
  }

  const parts: string[] = [];
  if (lifts > 0) parts.push(`${lifts} ${lifts === 1 ? 'Lift' : 'Lifts'}`);
  if (boxing > 0) parts.push(`${boxing} Boxing`);
  if (runs > 0) parts.push(`${runs} ${runs === 1 ? 'Run' : 'Runs'}`);
  if (bball > 0) parts.push(`${bball} Basketball`);
  if (custom > 0) parts.push(`${custom} Custom`);
  if (rest > 0) parts.push(`${rest} Rest`);
  return parts.length > 0 ? parts.join(' · ') : 'All Rest Days';
}

export function summarizeCompactSplit(program: TrainingProgram): string {
  let lifts = 0;
  let boxing = 0;
  let other = 0;

  for (let d = 0; d < 7; d++) {
    const acts = getProgramDayActivities(program, d);
    for (const slot of acts) {
      if (slot.type === 'lift') lifts += 1;
      else if (slot.type === 'boxing') boxing += 1;
      else other += 1;
    }
  }

  const parts: string[] = [];
  if (lifts > 0) parts.push(`${lifts}L`);
  if (boxing > 0) parts.push(`${boxing}B`);
  if (other > 0) parts.push(`${other}C`);
  return parts.length > 0 ? parts.join(' · ') : 'Rest';
}

export function countPlannedSessionsPerWeek(program: TrainingProgram): number {
  let count = 0;
  for (let d = 0; d < 7; d++) {
    count += getProgramDayActivities(program, d).length;
  }
  return count;
}
