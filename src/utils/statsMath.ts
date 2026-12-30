import type { IExerciseData, Muscle } from 'react-body-highlighter';
import type {
  BodyWeightByDate,
  CompletedLiftLog,
  CustomMuscleTag,
  DateKey,
  LoggedActivity,
  LoggedSet,
  TrainingProgram,
  WeightUnit,
} from '../types/rep';
import { countPlannedSessionsPerWeek } from '../data/programs';
import { addDays, fromDateKey, getMondayOfWeek, toDateKey } from './dates';
import { convertWeight, estimate1RM } from './gymMath';

export const MUSCLE_DISPLAY_NAME: Record<Muscle, string> = {
  trapezius: 'Traps',
  'upper-back': 'Upper Back',
  'lower-back': 'Lower Back',
  chest: 'Chest',
  biceps: 'Biceps',
  triceps: 'Triceps',
  forearm: 'Forearms',
  'back-deltoids': 'Rear Delts',
  'front-deltoids': 'Front Delts',
  abs: 'Core',
  obliques: 'Obliques',
  adductor: 'Adductors',
  abductors: 'Abductors',
  hamstring: 'Hamstrings',
  quadriceps: 'Quads',
  calves: 'Calves',
  gluteal: 'Glutes',
  head: 'Head',
  neck: 'Neck',
  knees: 'Knees',
  'left-soleus': 'Soleus',
  'right-soleus': 'Soleus',
};

const EXERCISE_MUSCLE_MAP: Record<string, { primary: Muscle[]; secondary: Muscle[] }> = {
  'bb-bench-press': { primary: ['chest'], secondary: ['triceps', 'front-deltoids'] },
  'incline-db-press': { primary: ['chest'], secondary: ['front-deltoids', 'triceps'] },
  'pec-deck-fly': { primary: ['chest'], secondary: [] },
  'cable-chest-fly': { primary: ['chest'], secondary: [] },
  'weighted-dip': { primary: ['chest', 'triceps'], secondary: ['front-deltoids'] },
  'bb-row': { primary: ['upper-back'], secondary: ['biceps', 'lower-back', 'back-deltoids'] },
  'lat-pulldown': { primary: ['upper-back'], secondary: ['biceps'] },
  'seated-cable-row': { primary: ['upper-back'], secondary: ['biceps', 'back-deltoids'] },
  'weighted-pullup': { primary: ['upper-back'], secondary: ['biceps'] },
  'chest-supported-db-row': { primary: ['upper-back'], secondary: ['back-deltoids', 'biceps'] },
  'bb-back-squat': { primary: ['quadriceps'], secondary: ['gluteal', 'lower-back'] },
  'leg-press': { primary: ['quadriceps'], secondary: ['gluteal'] },
  'bulgarian-split-squat': { primary: ['quadriceps', 'gluteal'], secondary: ['hamstring'] },
  'leg-extension': { primary: ['quadriceps'], secondary: [] },
  'bb-rdl': { primary: ['hamstring'], secondary: ['gluteal', 'lower-back'] },
  'leg-curl': { primary: ['hamstring'], secondary: [] },
  'bb-hip-thrust': { primary: ['gluteal'], secondary: ['hamstring'] },
  'bb-ohp': { primary: ['front-deltoids'], secondary: ['triceps'] },
  'db-shoulder-press': { primary: ['front-deltoids'], secondary: ['triceps'] },
  'db-lateral-raise': { primary: ['front-deltoids'], secondary: ['back-deltoids'] },
  'cable-lateral-raise': { primary: ['front-deltoids'], secondary: ['back-deltoids'] },
  'rear-delt-fly': { primary: ['back-deltoids'], secondary: ['upper-back', 'trapezius'] },
  'incline-db-curl': { primary: ['biceps'], secondary: ['forearm'] },
  'hammer-curl': { primary: ['biceps'], secondary: ['forearm'] },
  'preacher-curl': { primary: ['biceps'], secondary: [] },
  'cable-tricep-pushdown': { primary: ['triceps'], secondary: [] },
  'overhead-cable-tricep-ext': { primary: ['triceps'], secondary: [] },
  'calf-raise': { primary: ['calves'], secondary: [] },
  'hanging-leg-raise': { primary: ['abs'], secondary: [] },
  'cable-crunch': { primary: ['abs'], secondary: ['obliques'] },
};

export function getMusclesForExercise(
  exerciseId: string,
  fallbackMuscleLabel?: string
): { primary: Muscle[]; secondary: Muscle[] } {
  const mapped = EXERCISE_MUSCLE_MAP[exerciseId];
  if (mapped) return mapped;

  const lower = (fallbackMuscleLabel ?? '').toLowerCase();
  if (lower.includes('chest')) return { primary: ['chest'], secondary: [] };
  if (lower.includes('back') || lower.includes('lat')) {
    return { primary: ['upper-back'], secondary: ['biceps'] };
  }
  if (lower.includes('quad')) return { primary: ['quadriceps'], secondary: [] };
  if (lower.includes('ham')) return { primary: ['hamstring'], secondary: [] };
  if (lower.includes('glute')) return { primary: ['gluteal'], secondary: [] };
  if (lower.includes('rear delt')) return { primary: ['back-deltoids'], secondary: [] };
  if (lower.includes('shoulder') || lower.includes('delt')) {
    return { primary: ['front-deltoids'], secondary: [] };
  }
  if (lower.includes('bicep') || lower.includes('arm')) return { primary: ['biceps'], secondary: [] };
  if (lower.includes('tricep')) return { primary: ['triceps'], secondary: [] };
  if (lower.includes('cal')) return { primary: ['calves'], secondary: [] };
  if (lower.includes('core') || lower.includes('ab')) return { primary: ['abs'], secondary: [] };
  return { primary: ['upper-back'], secondary: [] };
}

export interface RankedMuscleEntry {
  muscle: Muscle;
  label: string;
  sets: number;
  frequency: 1 | 2;
  exercises: { exerciseId: string; name: string; sets: number }[];
}

export interface MuscleEngagementResult {
  modelData: IExerciseData[];
  rankedMuscles: RankedMuscleEntry[];
  totalWorkingSets: number;
}

const CUSTOM_MUSCLE_TAG_MAP: Record<CustomMuscleTag, Muscle[]> = {
  Chest: ['chest'],
  Back: ['upper-back'],
  Shoulders: ['front-deltoids', 'back-deltoids'],
  Arms: ['biceps', 'triceps'],
  Core: ['abs'],
  Legs: ['quadriceps', 'calves'],
};

export function computeMuscleEngagement(
  completedLifts: CompletedLiftLog[],
  activities: LoggedActivity[],
  startKey: DateKey,
  endKey: DateKey
): MuscleEngagementResult {
  const setsByMuscle = new Map<Muscle, number>();
  const exSetsByMuscle = new Map<Muscle, Map<string, { name: string; sets: number }>>();
  let totalWorkingSets = 0;

  const recordMuscle = (m: Muscle, weight: number, entryId: string, entryName: string) => {
    const current = setsByMuscle.get(m) ?? 0;
    setsByMuscle.set(m, current + weight);
    const exMap = exSetsByMuscle.get(m) ?? new Map<string, { name: string; sets: number }>();
    const prevEx = exMap.get(entryId);
    exMap.set(entryId, {
      name: entryName,
      sets: (prevEx?.sets ?? 0) + weight,
    });
    exSetsByMuscle.set(m, exMap);
  };

  for (const lift of completedLifts) {
    if (lift.date < startKey || lift.date > endKey) continue;
    for (const ex of lift.exercises ?? []) {
      const workingCount = ex.sets.filter((s) => s.tag !== 'W' && s.reps > 0).length;
      if (workingCount === 0) continue;
      totalWorkingSets += workingCount;

      const { primary, secondary } = getMusclesForExercise(ex.exerciseId);
      for (const m of primary) {
        recordMuscle(m, workingCount, ex.exerciseId, ex.name);
      }
      for (const m of secondary) {
        recordMuscle(m, Math.max(1, Math.round(workingCount * 0.5)), ex.exerciseId, ex.name);
      }
    }
  }

  for (const act of activities) {
    if (act.date < startKey || act.date > endKey) continue;
    if (act.type !== 'custom' || !act.muscleTags || act.muscleTags.length === 0) continue;
    const setEquiv = Math.max(2, Math.min(6, Math.round(act.durationMin / 10)));
    const entryId = `custom-${act.title.toLowerCase().replace(/\s+/g, '-')}`;
    for (const tag of act.muscleTags) {
      const mapped = CUSTOM_MUSCLE_TAG_MAP[tag];
      if (!mapped) continue;
      for (const m of mapped) {
        recordMuscle(m, setEquiv, entryId, act.title);
      }
    }
  }

  const rankedMuscles: RankedMuscleEntry[] = Array.from(setsByMuscle.entries())
    .map(([muscle, sets]) => {
      const exMap = exSetsByMuscle.get(muscle) ?? new Map();
      const exercises = Array.from(exMap.entries())
        .map(([exerciseId, info]) => ({ exerciseId, name: info.name, sets: info.sets }))
        .sort((a, b) => b.sets - a.sets);
      return {
        muscle,
        label: MUSCLE_DISPLAY_NAME[muscle] ?? muscle,
        sets,
        frequency: (sets >= 7 ? 2 : 1) as 1 | 2,
        exercises,
      };
    })
    .sort((a, b) => b.sets - a.sets);

  const modelData: IExerciseData[] = rankedMuscles.map((entry) => ({
    name: entry.label,
    muscles: [entry.muscle],
    frequency: entry.frequency,
  }));

  return { modelData, rankedMuscles, totalWorkingSets };
}

export interface MuscleDetailComparison {
  lastTrainedDate: DateKey | null;
  currentSets: number;
  prevSets: number;
  deltaPct: number | null;
}

export function computeMuscleDetailComparison(
  muscle: Muscle,
  completedLifts: CompletedLiftLog[],
  activities: LoggedActivity[],
  currentStartKey: DateKey,
  currentEndKey: DateKey
): MuscleDetailComparison {
  const start = fromDateKey(currentStartKey);
  const end = fromDateKey(currentEndKey);
  const spanDays = Math.max(
    1,
    Math.round((end.getTime() - start.getTime()) / 86400000) + 1
  );
  const prevEnd = addDays(start, -1);
  const prevStart = addDays(prevEnd, -(spanDays - 1));

  const currentEng = computeMuscleEngagement(
    completedLifts,
    activities,
    currentStartKey,
    currentEndKey
  );
  const prevEng = computeMuscleEngagement(
    completedLifts,
    activities,
    toDateKey(prevStart),
    toDateKey(prevEnd)
  );

  const currentSets = currentEng.rankedMuscles.find((m) => m.muscle === muscle)?.sets ?? 0;
  const prevSets = prevEng.rankedMuscles.find((m) => m.muscle === muscle)?.sets ?? 0;
  const deltaPct =
    prevSets > 0 ? Math.round(((currentSets - prevSets) / prevSets) * 100) : null;

  let lastTrainedDate: DateKey | null = null;
  for (const lift of completedLifts) {
    for (const ex of lift.exercises ?? []) {
      const hasWorking = ex.sets.some((s) => s.tag !== 'W' && s.reps > 0);
      if (!hasWorking) continue;
      const { primary, secondary } = getMusclesForExercise(ex.exerciseId);
      if (primary.includes(muscle) || secondary.includes(muscle)) {
        if (!lastTrainedDate || lift.date > lastTrainedDate) {
          lastTrainedDate = lift.date;
        }
      }
    }
  }
  for (const act of activities) {
    if (act.type !== 'custom' || !act.muscleTags?.length) continue;
    for (const tag of act.muscleTags) {
      if (CUSTOM_MUSCLE_TAG_MAP[tag]?.includes(muscle)) {
        if (!lastTrainedDate || act.date > lastTrainedDate) {
          lastTrainedDate = act.date;
        }
      }
    }
  }

  return { lastTrainedDate, currentSets, prevSets, deltaPct };
}

export interface ConsistencyMetrics {
  weeklyStreak: number;
  monthLogged: number;
  monthPlanned: number;
}

export function computeConsistencyMetrics(
  completedLifts: CompletedLiftLog[],
  activities: LoggedActivity[],
  today: Date,
  activeProgram: TrainingProgram | null
): ConsistencyMetrics {
  const sessionDates = new Set<DateKey>();
  const countByDate = new Map<DateKey, number>();

  for (const lift of completedLifts) {
    sessionDates.add(lift.date);
    countByDate.set(lift.date, (countByDate.get(lift.date) ?? 0) + 1);
  }
  for (const act of activities) {
    sessionDates.add(act.date);
    countByDate.set(act.date, (countByDate.get(act.date) ?? 0) + 1);
  }

  // Consecutive Mon–Sun weeks with >= 2 logged sessions (including current week if active)
  let weeklyStreak = 0;
  let weekCursor = getMondayOfWeek(today);

  for (let w = 0; w < 52; w++) {
    let weekSessions = 0;
    for (let d = 0; d < 7; d++) {
      const key = toDateKey(addDays(weekCursor, d));
      weekSessions += countByDate.get(key) ?? 0;
    }
    if (weekSessions >= 2) {
      weeklyStreak += 1;
    } else if (w === 0) {
      // Allow current in-progress week without breaking streak from prior week
    } else {
      break;
    }
    weekCursor = addDays(weekCursor, -7);
  }

  // Current month adherence
  const monthPrefix = toDateKey(today).slice(0, 7);
  let monthLogged = 0;
  for (const [date, count] of countByDate.entries()) {
    if (date.startsWith(monthPrefix)) monthLogged += count;
  }

  const perWeek = activeProgram ? countPlannedSessionsPerWeek(activeProgram) : 0;
  const weeksInMonthSoFar = Math.max(1, Math.ceil(today.getDate() / 7));
  const monthPlanned =
    perWeek > 0 ? Math.max(monthLogged, weeksInMonthSoFar * perWeek) : 0;

  return {
    weeklyStreak,
    monthLogged,
    monthPlanned,
  };
}

export interface BodyweightStats {
  rollingAvgDisplay: number | null;
  deltaDisplay: number | null;
  series: { date: DateKey; value: number }[];
}

export function computeBodyweightRollingStats(
  weightsKgByDate: BodyWeightByDate,
  unit: WeightUnit
): BodyweightStats {
  const sorted = Object.entries(weightsKgByDate)
    .filter(([, v]) => Number.isFinite(v) && v > 0)
    .sort(([a], [b]) => a.localeCompare(b));

  if (sorted.length === 0) {
    return { rollingAvgDisplay: null, deltaDisplay: null, series: [] };
  }

  const recent7 = sorted.slice(-7);
  const avgKg = recent7.reduce((sum, [, kg]) => sum + kg, 0) / recent7.length;
  const prev7 = sorted.slice(-14, -7);
  const deltaKg =
    prev7.length > 0
      ? avgKg - prev7.reduce((sum, [, kg]) => sum + kg, 0) / prev7.length
      : sorted.length >= 2
        ? sorted[sorted.length - 1][1] - sorted[0][1]
        : null;

  const round1 = (n: number) => Math.round(n * 10) / 10;
  const series = sorted.slice(-14).map(([date, kg]) => ({
    date,
    value: round1(convertWeight(kg, 'kg', unit)),
  }));

  return {
    rollingAvgDisplay: round1(convertWeight(avgKg, 'kg', unit)),
    deltaDisplay: deltaKg !== null ? round1(convertWeight(deltaKg, 'kg', unit)) : null,
    series,
  };
}

export interface WeeklyVolumeBar {
  weekStartKey: DateKey;
  label: string;
  workingSets: number;
  volumeDisplay: number;
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function computeWeeklyVolumeSeries(
  completedLifts: CompletedLiftLog[],
  unit: WeightUnit,
  weeks = 6
): WeeklyVolumeBar[] {
  const thisMonday = getMondayOfWeek(new Date());
  const bars: WeeklyVolumeBar[] = [];

  for (let i = weeks - 1; i >= 0; i--) {
    const start = addDays(thisMonday, -i * 7);
    const end = addDays(start, 6);
    const startKey = toDateKey(start);
    const endKey = toDateKey(end);

    let workingSets = 0;
    let volumeKg = 0;

    for (const lift of completedLifts) {
      if (lift.date < startKey || lift.date > endKey) continue;
      if (lift.exercises && lift.exercises.length > 0) {
        for (const ex of lift.exercises) {
          for (const s of ex.sets) {
            if (s.tag === 'W' || s.reps <= 0) continue;
            workingSets += 1;
            volumeKg += convertWeight(s.weight, s.unit, 'kg') * s.reps;
          }
        }
      } else {
        workingSets += lift.workingSets ?? 0;
        volumeKg += lift.totalVolumeKg ?? 0;
      }
    }

    bars.push({
      weekStartKey: startKey,
      label: `${SHORT_MONTHS[start.getMonth()]} ${start.getDate()}`,
      workingSets,
      volumeDisplay: Math.round(convertWeight(volumeKg, 'kg', unit)),
    });
  }

  return bars;
}

export interface ExerciseSessionHistoryItem {
  date: DateKey;
  workoutTitle: string;
  sets: LoggedSet[];
  topWeightDisplay: number;
  e1rmDisplay: number;
}

export interface ExerciseAnalytics {
  history: ExerciseSessionHistoryItem[]; // newest first
  chartPoints: { date: DateKey; label: string; topWeight: number; e1rm: number }[]; // oldest first
  bestWeight: { value: number; date: DateKey } | null;
  bestSet: { weight: number; reps: number; date: DateKey } | null;
  bestE1rm: { value: number; date: DateKey } | null;
}

export function computeExerciseAnalytics(
  exerciseId: string,
  completedLifts: CompletedLiftLog[],
  displayUnit: WeightUnit
): ExerciseAnalytics {
  const round1 = (n: number) => Math.round(n * 10) / 10;

  const matchingAsc = [...completedLifts]
    .filter((lift) => lift.exercises?.some((e) => e.exerciseId === exerciseId))
    .sort((a, b) => a.date.localeCompare(b.date) || a.completedAt.localeCompare(b.completedAt));

  let bestWeight: { value: number; date: DateKey } | null = null;
  let bestSet: { weight: number; reps: number; date: DateKey; score: number } | null = null;
  let bestE1rm: { value: number; date: DateKey } | null = null;

  const ascItems: ExerciseSessionHistoryItem[] = [];
  const chartPoints: ExerciseAnalytics['chartPoints'] = [];

  for (const lift of matchingAsc) {
    const ex = lift.exercises?.find((e) => e.exerciseId === exerciseId);
    if (!ex || ex.sets.length === 0) continue;

    const working = ex.sets.filter((s) => s.tag !== 'W' && s.reps > 0);
    const pool = working.length > 0 ? working : ex.sets;

    let sessionTopWeight = 0;
    let sessionTopE1rm = 0;

    for (const s of pool) {
      const wDisp = round1(convertWeight(s.weight, s.unit, displayUnit));
      const e1rmDisp = round1(estimate1RM(wDisp, s.reps));
      if (wDisp > sessionTopWeight) sessionTopWeight = wDisp;
      if (e1rmDisp > sessionTopE1rm) sessionTopE1rm = e1rmDisp;

      if (!bestWeight || wDisp > bestWeight.value) {
        bestWeight = { value: wDisp, date: lift.date };
      }
      const setScore = wDisp * s.reps;
      if (!bestSet || e1rmDisp > estimate1RM(bestSet.weight, bestSet.reps) || (e1rmDisp === estimate1RM(bestSet.weight, bestSet.reps) && setScore > bestSet.score)) {
        bestSet = { weight: wDisp, reps: s.reps, date: lift.date, score: setScore };
      }
      if (!bestE1rm || e1rmDisp > bestE1rm.value) {
        bestE1rm = { value: e1rmDisp, date: lift.date };
      }
    }

    ascItems.push({
      date: lift.date,
      workoutTitle: lift.title,
      sets: ex.sets.map((s) => ({
        ...s,
        weight: round1(convertWeight(s.weight, s.unit, displayUnit)),
        unit: displayUnit,
      })),
      topWeightDisplay: sessionTopWeight,
      e1rmDisplay: sessionTopE1rm,
    });

    const d = fromDateKey(lift.date);
    chartPoints.push({
      date: lift.date,
      label: `${SHORT_MONTHS[d.getMonth()]} ${d.getDate()}`,
      topWeight: sessionTopWeight,
      e1rm: sessionTopE1rm,
    });
  }

  return {
    history: [...ascItems].reverse(),
    chartPoints,
    bestWeight,
    bestSet: bestSet
      ? { weight: bestSet.weight, reps: bestSet.reps, date: bestSet.date }
      : null,
    bestE1rm,
  };
}
