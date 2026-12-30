import { getDayPrimaryAndSecondary, getProgramDayActivities } from '../data/programs';
import type { DateKey, RepStore, WeightUnit } from '../types/rep';
import { addDays, fromDateKey, getMondayOfWeek, toDateKey } from '../utils/dates';
import {
  computeProgressionTarget,
  convertWeight,
  formatCompactNumber,
} from '../utils/gymMath';
import {
  computeBodyweightRollingStats,
  computeMuscleEngagement,
} from '../utils/statsMath';

export interface TrainingContextPayload {
  date: DateKey;
  today: DateKey;
  unit: WeightUnit;
  activeProgram: {
    name: string;
    week: number | null;
    notes: string;
  } | null;
  todaySchedule: {
    primary: string;
    secondary: string[];
    isLiftCompleted: boolean;
    progressionTargets: { exercise: string; target: string }[];
  };
  last14Days: {
    totalSessions: number;
    lifts: {
      date: DateKey;
      title: string;
      sets: number;
      durationMin: number;
      prs: number;
    }[];
    conditioning: {
      date: DateKey;
      type: string;
      label: string;
      durationMin?: number;
      rounds?: number;
      distanceKm?: number;
      effort?: string;
      muscleTags?: string[];
    }[];
  };
  weeklyMuscleSets: {
    thisWeek: { muscle: string; sets: number }[];
    lastWeek: { muscle: string; sets: number }[];
  };
  recentPRs: { date: DateKey; exercise: string; detail: string }[];
  bodyweight: {
    rollingAvg7d: number | null;
    deltaVsPrev7d: number | null;
    unit: WeightUnit;
  };
  creatine7d: {
    daysTaken: number;
    outOf: 7;
    todayTaken: boolean;
  };
  stepsToday: {
    count: number;
    goal: number;
  };
}

export function buildTrainingContext(
  store: RepStore,
  selectedDate: DateKey,
  todayKey: DateKey
): TrainingContextPayload {
  const selected = fromDateKey(selectedDate);
  const weekday = selected.getDay();
  const today = fromDateKey(todayKey);

  // Active program info
  let weekNum: number | null = null;
  if (store.activeBlock) {
    const diffDays = Math.max(
      1,
      Math.round(
        (today.getTime() - fromDateKey(store.activeBlock.startedAt).getTime()) / 86400000
      ) + 1
    );
    weekNum = Math.max(1, Math.ceil(diffDays / 7));
  }

  const dayActivities = getProgramDayActivities(store.activeProgram, weekday);
  const { primarySlot, scheduledWorkout, secondarySlots } = getDayPrimaryAndSecondary(
    dayActivities,
    weekday
  );

  const dayLifts = store.getCompletedLiftsForDate(selectedDate);
  const isLiftCompleted =
    scheduledWorkout !== undefined &&
    dayLifts.some((l) => l.workoutId === scheduledWorkout.id);

  const progressionTargets = scheduledWorkout
    ? scheduledWorkout.exercises.slice(0, 5).map((ex) => {
        const unit = store.exerciseUnitOverrides[ex.id] ?? store.unit;
        const prev = store.getLastLoggedExercise(ex.id);
        const target = computeProgressionTarget(
          prev?.sets,
          ex.repRange,
          ex.equipment,
          unit,
          { ...store.gymProfile, progressionMode: ex.progressionMode ?? store.gymProfile.progressionMode }
        );
        return { exercise: ex.name, target: target.label };
      })
    : [];

  // Last 14 days workouts
  const start14Key = toDateKey(addDays(selected, -13));
  const recentLifts = store.completedLifts
    .filter((l) => l.date >= start14Key && l.date <= selectedDate)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 10)
    .map((l) => ({
      date: l.date,
      title: l.title.split(' — ')[0],
      sets: l.workingSets ?? (l.exercises?.reduce((s, e) => s + e.sets.filter((x) => x.tag !== 'W').length, 0) ?? 0),
      durationMin: l.durationMin,
      prs: l.prsHit?.length ?? 0,
    }));

  const recentCond = store.activities
    .filter((a) => a.date >= start14Key && a.date <= selectedDate)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 12)
    .map((a) => {
      if (a.type === 'boxing') {
        return {
          date: a.date,
          type: 'boxing',
          label: a.tags.join(', ') || 'Boxing',
          durationMin: a.durationMin,
          rounds: a.rounds,
          effort: a.effort,
        };
      }
      if (a.type === 'run') {
        return {
          date: a.date,
          type: 'run',
          label: a.tag,
          distanceKm: a.distanceKm,
          durationMin: a.durationMin,
        };
      }
      if (a.type === 'basketball') {
        return {
          date: a.date,
          type: 'basketball',
          label: 'Basketball',
          durationMin: a.durationMin,
          effort: a.effort,
        };
      }
      return {
        date: a.date,
        type: a.type,
        label: a.title,
        durationMin: a.durationMin,
        effort: a.type === 'custom' ? a.effort : undefined,
        muscleTags: a.type === 'custom' ? a.muscleTags : undefined,
      };
    });

  // Recent PRs (14d)
  const recentPRs: { date: DateKey; exercise: string; detail: string }[] = [];
  for (const lift of store.completedLifts) {
    if (lift.date < start14Key || lift.date > selectedDate || !lift.prsHit) continue;
    for (const pr of lift.prsHit) {
      const dispW = convertWeight(pr.weight, pr.unit, store.unit);
      recentPRs.push({
        date: lift.date,
        exercise: pr.exerciseName,
        detail: `${formatCompactNumber(dispW)} ${store.unit} × ${pr.reps}`,
      });
    }
  }

  // Weekly working sets per muscle group (this week vs last week)
  const thisMon = getMondayOfWeek(selected);
  const thisEnd = addDays(thisMon, 6);
  const prevMon = addDays(thisMon, -7);
  const prevEnd = addDays(prevMon, 6);

  const thisEng = computeMuscleEngagement(
    store.completedLifts,
    store.activities,
    toDateKey(thisMon),
    toDateKey(thisEnd)
  );
  const prevEng = computeMuscleEngagement(
    store.completedLifts,
    store.activities,
    toDateKey(prevMon),
    toDateKey(prevEnd)
  );

  // Bodyweight 7d rolling average
  const bw = computeBodyweightRollingStats(store.weightsKgByDate, store.unit);

  // Creatine last 7 days
  let creatineDays = 0;
  for (let i = 0; i < 7; i++) {
    const key = toDateKey(addDays(selected, -i));
    if (store.creatineByDate[key]) creatineDays += 1;
  }

  const primaryLabel =
    primarySlot.type === 'lift'
      ? primarySlot.title
      : primarySlot.type === 'rest'
        ? 'Rest Day'
        : primarySlot.label;

  return {
    date: selectedDate,
    today: todayKey,
    unit: store.unit,
    activeProgram: store.activeProgram
      ? {
          name: store.activeProgram.name,
          week: weekNum,
          notes: store.activeProgram.notes.slice(0, 160),
        }
      : null,
    todaySchedule: {
      primary: primaryLabel,
      secondary: secondarySlots.map((s) => (s.type === 'lift' ? s.title : s.label)),
      isLiftCompleted,
      progressionTargets,
    },
    last14Days: {
      totalSessions: recentLifts.length + recentCond.length,
      lifts: recentLifts,
      conditioning: recentCond,
    },
    weeklyMuscleSets: {
      thisWeek: thisEng.rankedMuscles.slice(0, 8).map((m) => ({
        muscle: m.label,
        sets: m.sets,
      })),
      lastWeek: prevEng.rankedMuscles.slice(0, 8).map((m) => ({
        muscle: m.label,
        sets: m.sets,
      })),
    },
    recentPRs: recentPRs.slice(0, 5),
    bodyweight: {
      rollingAvg7d: bw.rollingAvgDisplay,
      deltaVsPrev7d: bw.deltaDisplay,
      unit: store.unit,
    },
    creatine7d: {
      daysTaken: creatineDays,
      outOf: 7,
      todayTaken: Boolean(store.creatineByDate[selectedDate]),
    },
    stepsToday: {
      count: store.stepsByDate[selectedDate] ?? 0,
      goal: store.dailyStepGoal,
    },
  };
}
