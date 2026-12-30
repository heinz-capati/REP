import { useEffect, useState } from 'react';
import {
  Calculator,
  Check,
  Dumbbell,
  Link2,
  MoreHorizontal,
  Plus,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { getProgramLiftWorkouts } from '../data/programs';
import type {
  ActiveExerciseState,
  ActiveSetRow,
  ActiveTrainSession,
  ExerciseTemplate,
  RepStore,
  ScheduledWorkout,
  SetTag,
  WeightUnit,
} from '../types/rep';
import { playRestDoneChime, primeAudioContext } from '../utils/audioCues';
import {
  computeProgressionTarget,
  convertWeight,
  estimate1RM,
  formatCompactNumber,
  snapWeight,
} from '../utils/gymMath';
import { AddExerciseSheet } from './AddExerciseSheet';
import { ExerciseDetailModal } from './ExerciseDetailModal';
import { PlateCalculatorModal } from './PlateCalculatorModal';

interface LiftSessionViewProps {
  store: RepStore;
  onStartWorkout: (workout: ScheduledWorkout) => void;
}

const SET_TAG_OPTIONS: { id: SetTag; label: string; activeClass: string }[] = [
  { id: 'normal', label: 'Normal', activeClass: 'bg-[#F5F5F7]/15 text-[#F5F5F7]' },
  { id: 'W', label: 'W', activeClass: 'bg-[#8E8E93]/25 text-[#F5F5F7]' },
  { id: 'D', label: 'D', activeClass: 'bg-[#FF5A1F]/20 text-[#FF5A1F]' },
  { id: 'F', label: 'F', activeClass: 'bg-[#B8F300]/20 text-[#B8F300]' },
];

function formatClock(totalSec: number): string {
  const clamped = Math.max(0, totalSec);
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function getTagBadgeStyle(tag: SetTag): string {
  switch (tag) {
    case 'W':
      return 'bg-[#1C1C1F] text-[#8E8E93]';
    case 'D':
      return 'bg-[#FF5A1F]/18 text-[#FF5A1F]';
    case 'F':
      return 'bg-[#B8F300]/18 text-[#B8F300]';
    default:
      return 'bg-[#1C1C1F] text-[#F5F5F7]/85';
  }
}

interface ExerciseDisplayGroup {
  supersetGroupId?: string;
  items: { ex: ActiveExerciseState; exIdx: number }[];
}

function groupExercisesForDisplay(exercises: ActiveExerciseState[]): ExerciseDisplayGroup[] {
  const groups: ExerciseDisplayGroup[] = [];
  for (let i = 0; i < exercises.length; i++) {
    const ex = exercises[i];
    const prevGroup = groups[groups.length - 1];
    if (
      ex.supersetGroupId &&
      prevGroup &&
      prevGroup.supersetGroupId === ex.supersetGroupId
    ) {
      prevGroup.items.push({ ex, exIdx: i });
    } else {
      groups.push({
        supersetGroupId: ex.supersetGroupId,
        items: [{ ex, exIdx: i }],
      });
    }
  }
  return groups;
}

export function LiftSessionView({ store, onStartWorkout }: LiftSessionViewProps) {
  const {
    activeSession,
    activeProgram,
    unit: globalUnit,
    gymProfile,
    exerciseUnitOverrides,
    setExerciseUnitOverride,
    setActiveSession,
    getLastLoggedExercise,
    getBestExercisePR,
  } = store;

  const [restRemaining, setRestRemaining] = useState<number | null>(null);
  const [restTotal, setRestTotal] = useState<number>(90);
  const [isAddExerciseOpen, setIsAddExerciseOpen] = useState(false);
  const [openExerciseMenuKey, setOpenExerciseMenuKey] = useState<string | null>(null);
  const [openSetMenuKey, setOpenSetMenuKey] = useState<string | null>(null);
  const [inlinePrKeys, setInlinePrKeys] = useState<Record<string, boolean>>({});
  const [detailTarget, setDetailTarget] = useState<{
    id: string;
    name: string;
    muscle: string;
    equipment: string;
  } | null>(null);
  const [plateCalcTarget, setPlateCalcTarget] = useState<{
    exerciseIndex: number;
    exerciseName: string;
    setId: string;
    setLabel: string;
    initialWeight: number;
    unit: WeightUnit;
  } | null>(null);

  useEffect(() => {
    if (restRemaining === null) return;
    if (restRemaining <= 0) {
      playRestDoneChime();
      const clearTimer = window.setTimeout(() => setRestRemaining(null), 1200);
      return () => window.clearTimeout(clearTimer);
    }
    const tick = window.setTimeout(() => {
      setRestRemaining((prev) => (prev !== null ? Math.max(0, prev - 1) : null));
    }, 1000);
    return () => window.clearTimeout(tick);
  }, [restRemaining]);

  if (!activeSession) {
    const programWorkouts = getProgramLiftWorkouts(activeProgram);

    const handleStartBlankLift = () => {
      onStartWorkout({
        id: `open-lift-${Date.now()}`,
        weekday: new Date().getDay(),
        title: 'Open Lift Session',
        muscleGroups: [],
        exerciseCount: 0,
        estimatedMinutes: 45,
        exercises: [],
      });
    };

    return (
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-5 pb-28 space-y-3">
        <div className="mb-1">
          <span className="font-mono text-[10px] tracking-widest uppercase text-[#FF5A1F]">
            {activeProgram?.name ?? 'Open Training'}
          </span>
          <h2 className="font-display text-[20px] font-bold tracking-tight text-[#F5F5F7] mt-0.5">
            Start a Lift
          </h2>
          <p className="text-[12.5px] text-[#8E8E93] mt-0.5">
            {programWorkouts.length > 0
              ? 'Pick a session to start logging with Double Progression.'
              : 'No scheduled lifts yet — start a blank session and add exercises as you go.'}
          </p>
        </div>

        {programWorkouts.length === 0 ? (
          <div className="bg-[#141416] border border-[#262629] rounded-2xl p-5 text-center space-y-3">
            <p className="text-[13px] text-[#8E8E93]">
              Use the built-in Exercise Library to log sets right away, or create a weekly program in PROGRAMS.
            </p>
            <button
              type="button"
              onClick={handleStartBlankLift}
              className="w-full h-11 rounded-xl bg-[#FF5A1F] hover:bg-[#ff6d38] text-[#0A0A0B] font-semibold text-[13.5px] inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" strokeWidth={2.5} />
              <span>Start Blank Lift Session</span>
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            {programWorkouts.map((w) => (
              <button
                key={w.id}
                type="button"
                onClick={() => onStartWorkout(w)}
                className="w-full bg-[#141416] border border-[#262629] hover:border-[#FF5A1F]/60 rounded-2xl p-4 text-left transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[10px] text-[#FF5A1F] uppercase tracking-wider">
                    <Dumbbell className="w-3 h-3" />
                    <span>{w.exerciseCount} exercises</span>
                  </span>
                  <span className="tabular-mono text-[11px] text-[#8E8E93]">
                    ~{w.estimatedMinutes} min
                  </span>
                </div>
                <p className="font-display text-[16px] font-bold text-[#F5F5F7]">{w.title}</p>
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {w.muscleGroups.map((g) => (
                    <span
                      key={g}
                      className="px-2 py-0.5 rounded-md bg-[#1C1C1F] text-[10.5px] text-[#8E8E93]"
                    >
                      {g}
                    </span>
                  ))}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  const updateSession = (updater: (prev: ActiveTrainSession) => ActiveTrainSession) => {
    setActiveSession(updater(activeSession));
  };

  const getExerciseUnit = (exerciseId: string): WeightUnit =>
    exerciseUnitOverrides[exerciseId] ?? globalUnit;

  const handleSetField = (exIdx: number, setId: string, patch: Partial<ActiveSetRow>) => {
    updateSession((prev) => ({
      ...prev,
      exercises: prev.exercises.map((ex, idx) =>
        idx === exIdx
          ? {
              ...ex,
              sets: ex.sets.map((s) => (s.id === setId ? { ...s, ...patch } : s)),
            }
          : ex
      ),
    }));
  };

  const handleDeleteSet = (exIdx: number, setId: string) => {
    updateSession((prev) => ({
      ...prev,
      exercises: prev.exercises.map((ex, idx) =>
        idx === exIdx
          ? {
              ...ex,
              sets: ex.sets.filter((s) => s.id !== setId),
            }
          : ex
      ),
    }));
    setOpenSetMenuKey(null);
  };

  const handleAddExercise = (template: ExerciseTemplate) => {
    const last = getLastLoggedExercise(template.id);
    const workingPrev = last?.sets.filter((s) => s.tag !== 'W') ?? [];
    const now = Date.now();
    const sets: ActiveSetRow[] = Array.from({ length: 3 }, (_, i) => {
      const prev = workingPrev[i] ?? workingPrev[workingPrev.length - 1];
      return {
        id: `${template.id}-${now}-${i}`,
        weight: '',
        reps: '',
        tag: 'normal',
        completed: false,
        prevWeight: prev?.weight,
        prevReps: prev?.reps,
        prevUnit: prev?.unit,
      };
    });

    if (template.defaultUnit && !exerciseUnitOverrides[template.id]) {
      setExerciseUnitOverride(template.id, template.defaultUnit);
    }

    const newExercise: ActiveExerciseState = {
      exerciseId: template.id,
      name: template.name,
      muscle: template.muscle,
      equipment: template.equipment,
      repRange: template.repRange,
      defaultRestSec: template.defaultRestSec,
      progressionMode: template.progressionMode,
      sets,
      isAdHoc: true,
    };

    updateSession((prev) => ({
      ...prev,
      exercises: [...prev.exercises, newExercise],
    }));
  };

  const handleRemoveExercise = (exIdx: number) => {
    updateSession((prev) => ({
      ...prev,
      exercises: prev.exercises.filter((_, idx) => idx !== exIdx),
    }));
    setOpenExerciseMenuKey(null);
    setOpenSetMenuKey(null);
  };

  const handleToggleSuperset = (exIdx: number) => {
    updateSession((prev) => {
      const cur = prev.exercises[exIdx];
      const next = prev.exercises[exIdx + 1];
      if (!cur) return prev;

      if (cur.supersetGroupId) {
        const gid = cur.supersetGroupId;
        const cleared = prev.exercises.map((ex, idx) =>
          idx === exIdx ? { ...ex, supersetGroupId: undefined } : ex
        );
        const remaining = cleared.filter((e) => e.supersetGroupId === gid).length;
        return {
          ...prev,
          exercises:
            remaining === 1
              ? cleared.map((e) =>
                  e.supersetGroupId === gid ? { ...e, supersetGroupId: undefined } : e
                )
              : cleared,
        };
      }

      if (!next) return prev;
      const used = new Set(
        prev.exercises.map((e) => e.supersetGroupId).filter((g): g is string => Boolean(g))
      );
      const gid =
        next.supersetGroupId ??
        (['A', 'B', 'C', 'D', 'E', 'F'].find((l) => !used.has(l)) ?? 'A');

      return {
        ...prev,
        exercises: prev.exercises.map((ex, idx) =>
          idx === exIdx || idx === exIdx + 1 ? { ...ex, supersetGroupId: gid } : ex
        ),
      };
    });
    setOpenExerciseMenuKey(null);
  };

  const handleToggleComplete = (
    exIdx: number,
    ex: ActiveExerciseState,
    exUnit: WeightUnit,
    cardKey: string,
    setRow: ActiveSetRow,
    displayPrevWeight: number | undefined
  ) => {
    primeAudioContext();
    const nextCompleted = !setRow.completed;
    const patch: Partial<ActiveSetRow> = { completed: nextCompleted };

    let resolvedWeightStr = setRow.weight;
    let resolvedRepsStr = setRow.reps;

    if (nextCompleted) {
      if (!resolvedWeightStr.trim() && displayPrevWeight !== undefined) {
        resolvedWeightStr = String(displayPrevWeight);
        patch.weight = resolvedWeightStr;
      }
      if (!resolvedRepsStr.trim() && setRow.prevReps !== undefined) {
        resolvedRepsStr = String(setRow.prevReps);
        patch.reps = resolvedRepsStr;
      }

      // Smart Superset Flow: only trigger rest timer when the round across all exercises in the superset is complete
      let shouldStartRest = true;
      if (ex.supersetGroupId && setRow.tag !== 'W') {
        const currentDoneCount = ex.sets.filter(
          (s) => s.tag !== 'W' && (s.completed || s.id === setRow.id)
        ).length;
        const peers = activeSession.exercises.filter(
          (other, i) => i !== exIdx && other.supersetGroupId === ex.supersetGroupId
        );
        const peerNeedsCatchup = peers.some((peer) => {
          const peerWorking = peer.sets.filter((s) => s.tag !== 'W');
          const peerDone = peerWorking.filter((s) => s.completed).length;
          return peerDone < currentDoneCount && peerDone < peerWorking.length;
        });
        if (peerNeedsCatchup) {
          shouldStartRest = false;
        }
      }

      if (shouldStartRest) {
        setRestTotal(ex.defaultRestSec);
        setRestRemaining(ex.defaultRestSec);
      }

      // Subtle inline NEW PR detection
      if (setRow.tag !== 'W') {
        const w = Number.parseFloat(resolvedWeightStr);
        const r = Number.parseInt(resolvedRepsStr, 10);
        if (Number.isFinite(w) && w > 0 && Number.isFinite(r) && r > 0) {
          const prevBest = getBestExercisePR(ex.exerciseId);
          const wKg = convertWeight(w, exUnit, 'kg');
          const e1rm = estimate1RM(wKg, r);
          const beatWeight = prevBest.bestWeightKg > 0 && wKg > prevBest.bestWeightKg + 0.05;
          const beatE1rm = prevBest.bestE1rmKg > 0 && e1rm > prevBest.bestE1rmKg + 0.1;
          if (beatWeight || beatE1rm) {
            setInlinePrKeys((prev) => ({ ...prev, [cardKey]: true }));
          }
        }
      }
    }

    handleSetField(exIdx, setRow.id, patch);
  };

  const handleAddSet = (exIdx: number) => {
    updateSession((prev) => ({
      ...prev,
      exercises: prev.exercises.map((ex, idx) => {
        if (idx !== exIdx) return ex;
        const last = ex.sets[ex.sets.length - 1];
        const newSet: ActiveSetRow = {
          id: `${ex.exerciseId}-set-${Date.now()}-${ex.sets.length}`,
          weight: last?.weight ?? '',
          reps: last?.reps ?? '',
          tag: 'normal',
          completed: false,
          prevWeight: last?.prevWeight,
          prevReps: last?.prevReps,
          prevUnit: last?.prevUnit,
        };
        return { ...ex, sets: [...ex.sets, newSet] };
      }),
    }));
  };

  const handleSwitchExerciseUnit = (
    exIdx: number,
    exerciseId: string,
    equipment: ActiveTrainSession['exercises'][number]['equipment'],
    fromUnit: WeightUnit,
    toUnit: WeightUnit
  ) => {
    if (fromUnit === toUnit) return;
    setExerciseUnitOverride(exerciseId, toUnit);
    updateSession((prev) => ({
      ...prev,
      exercises: prev.exercises.map((ex, idx) => {
        if (idx !== exIdx) return ex;
        return {
          ...ex,
          sets: ex.sets.map((s) => {
            const parsed = Number.parseFloat(s.weight);
            if (!Number.isFinite(parsed) || parsed <= 0) return s;
            const converted = snapWeight(
              convertWeight(parsed, fromUnit, toUnit),
              equipment,
              toUnit,
              gymProfile
            );
            return { ...s, weight: String(converted) };
          }),
        };
      }),
    }));
  };

  const restPct =
    restRemaining !== null && restTotal > 0
      ? Math.max(0, Math.min(100, (restRemaining / restTotal) * 100))
      : 0;

  // Determine the single global next-up active set (round-robin inside supersets!)
  const groups = groupExercisesForDisplay(activeSession.exercises);
  let activeFocus: { exIdx: number; setId: string } | null = null;
  for (const group of groups) {
    if (group.supersetGroupId && group.items.length > 1) {
      // Find lowest completed working set count across the group
      let bestItem: { exIdx: number; setId: string; doneCount: number } | null = null;
      for (const { ex, exIdx } of group.items) {
        const working = ex.sets.filter((s) => s.tag !== 'W');
        const firstOpen = working.find((s) => !s.completed);
        if (!firstOpen) continue;
        const doneCount = working.filter((s) => s.completed).length;
        if (!bestItem || doneCount < bestItem.doneCount) {
          bestItem = { exIdx, setId: firstOpen.id, doneCount };
        }
      }
      if (bestItem) {
        activeFocus = { exIdx: bestItem.exIdx, setId: bestItem.setId };
        break;
      }
    } else {
      const { ex, exIdx } = group.items[0];
      const firstOpen = ex.sets.find((s) => !s.completed && s.tag !== 'W');
      if (firstOpen) {
        activeFocus = { exIdx, setId: firstOpen.id };
        break;
      }
    }
  }

  const renderExerciseCard = (ex: ActiveExerciseState, exIdx: number, inSuperset: boolean) => {
    const cardKey = `${ex.exerciseId}-${exIdx}`;
    const exUnit = getExerciseUnit(ex.exerciseId);
    const lastLogged = getLastLoggedExercise(ex.exerciseId);
    const effectiveProfile = ex.progressionMode
      ? { ...gymProfile, progressionMode: ex.progressionMode }
      : gymProfile;
    const target = computeProgressionTarget(
      lastLogged?.sets,
      ex.repRange,
      ex.equipment,
      exUnit,
      effectiveProfile
    );
    const isMenuOpen = openExerciseMenuKey === cardKey;
    const hasInlinePr = Boolean(inlinePrKeys[cardKey]);
    const isActiveExercise = activeFocus?.exIdx === exIdx;
    const hasNext = exIdx < activeSession.exercises.length - 1;

    let workingIdx = 0;

    return (
      <article
        key={cardKey}
        className={`bg-[#141416] rounded-2xl p-3.5 space-y-3 border transition-colors ${
          inSuperset
            ? 'border-transparent'
            : isActiveExercise
              ? 'border-[#262629]'
              : 'border-[#1C1C1F]'
        }`}
      >
        {/* Card Header */}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <button
              type="button"
              onClick={() =>
                setDetailTarget({
                  id: ex.exerciseId,
                  name: ex.name,
                  muscle: ex.muscle,
                  equipment: ex.equipment,
                })
              }
              title="Tap to view exercise history & PRs"
              className="text-left font-display text-[15.5px] font-bold tracking-tight text-[#F5F5F7] hover:text-[#FF5A1F] leading-snug transition-colors cursor-pointer"
            >
              {ex.name}
            </button>
            <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
              <span className="font-mono text-[10px] tracking-wider uppercase text-[#8E8E93]">
                {ex.muscle} · {ex.equipment}
              </span>
              <span className="text-[#8E8E93]/40">·</span>
              <span className="tabular-mono text-[10px] text-[#8E8E93]">
                {ex.repRange[0]}–{ex.repRange[1]} reps
              </span>
              {ex.isAdHoc && (
                <span className="px-1.5 py-0.5 rounded bg-[#1C1C1F] font-mono text-[8.5px] uppercase tracking-wider text-[#FF5A1F]">
                  Added
                </span>
              )}
            </div>
          </div>

          <div className="relative flex items-center gap-1 shrink-0">
            <div
              className="flex items-center bg-[#0A0A0B] rounded-full p-0.5 font-mono text-[9.5px]"
              role="group"
              aria-label={`${ex.name} unit`}
            >
              {(['kg', 'lb'] as const).map((option) => {
                const active = exUnit === option;
                return (
                  <button
                    key={option}
                    type="button"
                    onClick={() =>
                      handleSwitchExerciseUnit(
                        exIdx,
                        ex.exerciseId,
                        ex.equipment,
                        exUnit,
                        option
                      )
                    }
                    aria-pressed={active}
                    className={`px-2 py-0.5 rounded-full uppercase transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#1C1C1F] text-[#F5F5F7] font-semibold'
                        : 'text-[#8E8E93] hover:text-[#F5F5F7]'
                    }`}
                  >
                    {option}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() =>
                setOpenExerciseMenuKey((prev) => (prev === cardKey ? null : cardKey))
              }
              aria-label={`Options for ${ex.name}`}
              className="w-7 h-7 rounded-lg hover:bg-[#1C1C1F] flex items-center justify-center text-[#8E8E93] hover:text-[#F5F5F7] transition-colors cursor-pointer"
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>

            {isMenuOpen && (
              <div className="absolute right-0 top-8 z-20 min-w-[190px] bg-[#1C1C1F] border border-[#262629] rounded-xl p-1 shadow-xl animate-fade-in space-y-0.5">
                {(ex.supersetGroupId || hasNext) && (
                  <button
                    type="button"
                    onClick={() => handleToggleSuperset(exIdx)}
                    className="w-full px-2.5 py-2 rounded-lg text-left text-[12px] font-medium text-[#F5F5F7] hover:bg-[#262629] inline-flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <Link2 className="w-3.5 h-3.5 text-[#FF5A1F]" />
                    <span>
                      {ex.supersetGroupId ? 'Unlink Superset' : 'Link Superset with next'}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleRemoveExercise(exIdx)}
                  className="w-full px-2.5 py-2 rounded-lg text-left text-[12px] font-medium text-[#FF5A1F] hover:bg-[#FF5A1F]/10 inline-flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remove from session</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* TARGET Pill + Subtle Inline NEW PR Badge */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-mono ${
              target.isBump
                ? 'bg-[#B8F300]/12 text-[#B8F300]'
                : 'bg-[#1C1C1F] text-[#8E8E93]'
            }`}
          >
            <TrendingUp className="w-3 h-3 shrink-0" />
            <span className="leading-none">
              <span className="opacity-70 mr-1">TARGET</span>
              {target.label}
            </span>
          </div>

          {hasInlinePr && (
            <span className="px-2 py-1 rounded-full bg-[#B8F300] text-[#0A0A0B] font-mono text-[9.5px] font-bold tracking-wider uppercase leading-none animate-fade-in">
              New PR
            </span>
          )}
        </div>

        {/* Set Table (5 columns — no RPE column) */}
        <div className="space-y-1.5">
          <div className="grid grid-cols-[38px_1fr_72px_60px_40px] gap-1.5 px-1 font-mono text-[9.5px] tracking-widest uppercase text-[#8E8E93]/75">
            <span className="text-center">SET</span>
            <span className="text-center">PREV</span>
            <span className="text-center">{exUnit.toUpperCase()}</span>
            <span className="text-center">REPS</span>
            <span className="text-center">✓</span>
          </div>

          {ex.sets.length === 0 ? (
            <p className="text-center font-mono text-[11px] text-[#8E8E93]/70 py-2">
              No sets — tap + Add Set below.
            </p>
          ) : (
            ex.sets.map((s) => {
              const isWarmup = s.tag === 'W';
              if (!isWarmup) workingIdx += 1;
              const setLabel = s.tag === 'normal' ? String(workingIdx) : s.tag;
              const humanSetLabel = isWarmup ? 'Warm-up' : `Set ${workingIdx}`;
              const setMenuKey = `${cardKey}:${s.id}`;
              const isSetMenuOpen = openSetMenuKey === setMenuKey;
              const isNextActiveSet =
                activeFocus?.exIdx === exIdx && activeFocus?.setId === s.id;

              const prevDisplayWeight =
                s.prevWeight !== undefined && s.prevUnit
                  ? snapWeight(
                      convertWeight(s.prevWeight, s.prevUnit, exUnit),
                      ex.equipment,
                      exUnit,
                      gymProfile
                    )
                  : undefined;
              const prevText =
                prevDisplayWeight !== undefined && s.prevReps !== undefined
                  ? `${formatCompactNumber(prevDisplayWeight)}×${s.prevReps}`
                  : '—';

              return (
                <div key={s.id} className="space-y-1.5">
                  <div
                    className={`grid grid-cols-[38px_1fr_72px_60px_40px] gap-1.5 items-center p-1 rounded-xl transition-all ${
                      s.completed
                        ? 'bg-[#B8F300]/[0.07]'
                        : isNextActiveSet
                          ? 'border border-[#FF5A1F]/60 bg-[#FF5A1F]/[0.05]'
                          : 'bg-transparent'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setOpenSetMenuKey((prev) => (prev === setMenuKey ? null : setMenuKey))
                      }
                      aria-expanded={isSetMenuOpen}
                      title="Tap to change set tag or delete set"
                      className={`h-10 rounded-lg tabular-mono text-[12px] font-bold flex items-center justify-center transition-colors cursor-pointer ${
                        isSetMenuOpen
                          ? 'bg-[#FF5A1F]/20 text-[#FF5A1F]'
                          : isNextActiveSet && s.tag === 'normal'
                            ? 'bg-[#FF5A1F]/15 text-[#FF5A1F]'
                            : getTagBadgeStyle(s.tag)
                      }`}
                    >
                      {setLabel}
                    </button>

                    <button
                      type="button"
                      disabled={prevDisplayWeight === undefined}
                      onClick={() => {
                        if (prevDisplayWeight === undefined) return;
                        handleSetField(exIdx, s.id, {
                          weight: String(prevDisplayWeight),
                          reps: s.prevReps !== undefined ? String(s.prevReps) : s.reps,
                        });
                      }}
                      className="h-10 rounded-lg tabular-mono text-[11.5px] text-[#8E8E93]/75 hover:text-[#F5F5F7] hover:bg-[#1C1C1F] disabled:opacity-45 disabled:cursor-default transition-colors cursor-pointer truncate px-1"
                    >
                      {prevText}
                    </button>

                    <input
                      type="number"
                      inputMode="decimal"
                      step="0.5"
                      min="0"
                      placeholder={
                        target.suggestedWeight !== undefined
                          ? String(target.suggestedWeight)
                          : '0'
                      }
                      value={s.weight}
                      onChange={(e) =>
                        handleSetField(exIdx, s.id, { weight: e.target.value })
                      }
                      aria-label={`${humanSetLabel} weight in ${exUnit}`}
                      className={`h-10 w-full rounded-lg border text-center tabular-mono text-[14px] font-semibold focus:outline-none transition-colors ${
                        s.completed
                          ? 'bg-[#0A0A0B]/60 border-transparent text-[#B8F300]'
                          : 'bg-[#1C1C1F] border-[#2E2E33] focus:border-[#FF5A1F] text-[#F5F5F7] placeholder:text-[#8E8E93]/35'
                      }`}
                    />

                    <input
                      type="number"
                      inputMode="numeric"
                      min="0"
                      placeholder={String(ex.repRange[1])}
                      value={s.reps}
                      onChange={(e) =>
                        handleSetField(exIdx, s.id, { reps: e.target.value })
                      }
                      aria-label={`${humanSetLabel} reps`}
                      className={`h-10 w-full rounded-lg border text-center tabular-mono text-[14px] font-semibold focus:outline-none transition-colors ${
                        s.completed
                          ? 'bg-[#0A0A0B]/60 border-transparent text-[#B8F300]'
                          : 'bg-[#1C1C1F] border-[#2E2E33] focus:border-[#FF5A1F] text-[#F5F5F7] placeholder:text-[#8E8E93]/35'
                      }`}
                    />

                    <button
                      type="button"
                      onClick={() =>
                        handleToggleComplete(
                          exIdx,
                          ex,
                          exUnit,
                          cardKey,
                          s,
                          prevDisplayWeight
                        )
                      }
                      aria-pressed={s.completed}
                      aria-label={s.completed ? 'Uncheck set' : 'Complete set'}
                      className={`h-10 w-full rounded-lg flex items-center justify-center transition-all cursor-pointer active:scale-95 ${
                        s.completed
                          ? 'bg-[#B8F300] text-[#0A0A0B]'
                          : isNextActiveSet
                            ? 'bg-[#1C1C1F] border border-[#FF5A1F]/40 text-[#F5F5F7] hover:border-[#FF5A1F]'
                            : 'bg-[#1C1C1F] text-[#8E8E93] hover:text-[#F5F5F7]'
                      }`}
                    >
                      <Check className="w-4 h-4" strokeWidth={s.completed ? 3 : 2} />
                    </button>
                  </div>

                  {isSetMenuOpen && (
                    <div className="bg-[#1C1C1F] rounded-xl px-2 py-1.5 flex items-center justify-between gap-1.5 animate-fade-in">
                      <div className="flex items-center gap-1">
                        {SET_TAG_OPTIONS.map((opt) => {
                          const active = s.tag === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => {
                                handleSetField(exIdx, s.id, { tag: opt.id });
                                setOpenSetMenuKey(null);
                              }}
                              className={`h-7 px-2 rounded-md font-mono text-[10.5px] font-semibold transition-colors cursor-pointer ${
                                active
                                  ? opt.activeClass
                                  : 'bg-[#0A0A0B] text-[#8E8E93] hover:text-[#F5F5F7]'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleDeleteSet(exIdx, s.id)}
                        className="h-7 px-2 rounded-md bg-[#FF5A1F]/12 hover:bg-[#FF5A1F]/22 text-[#FF5A1F] font-mono text-[10.5px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Delete</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Card Footer */}
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <button
            type="button"
            onClick={() => handleAddSet(exIdx)}
            className="h-8 px-3 rounded-lg bg-[#1C1C1F] hover:bg-[#262629] text-[11.5px] font-medium text-[#8E8E93] hover:text-[#F5F5F7] inline-flex items-center gap-1 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Set</span>
          </button>

          {ex.equipment === 'barbell' && (
            <button
              type="button"
              onClick={() => {
                let wIdx = 0;
                const activeRow =
                  ex.sets.find((s) => !s.completed) ?? ex.sets[ex.sets.length - 1];
                if (!activeRow) return;
                let label = 'Set';
                for (const row of ex.sets) {
                  if (row.tag !== 'W') wIdx += 1;
                  if (row.id === activeRow.id) {
                    label = row.tag === 'W' ? 'Warm-up' : `Set ${wIdx}`;
                    break;
                  }
                }
                const parsed = Number.parseFloat(activeRow.weight);
                const initialWeight =
                  Number.isFinite(parsed) && parsed > 0
                    ? parsed
                    : target.suggestedWeight ??
                      (exUnit === 'kg'
                        ? gymProfile.barWeightKg
                        : gymProfile.barWeightLb);
                setPlateCalcTarget({
                  exerciseIndex: exIdx,
                  exerciseName: ex.name,
                  setId: activeRow.id,
                  setLabel: label,
                  initialWeight,
                  unit: exUnit,
                });
              }}
              className="h-8 px-3 rounded-lg bg-[#1C1C1F] hover:bg-[#262629] text-[11.5px] font-medium text-[#F5F5F7]/90 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Calculator className="w-3.5 h-3.5 text-[#FF5A1F]" />
              <span>Plate Calculator</span>
            </button>
          )}
        </div>
      </article>
    );
  };

  return (
    <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden">
      <div
        className={`flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 pt-3 space-y-3 ${
          restRemaining !== null ? 'pb-32' : 'pb-28'
        }`}
      >
        {/* Understated borderless set type legend */}
        <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-[#141416] font-mono text-[10.5px] text-[#8E8E93]">
          <div className="flex items-center gap-2 truncate">
            <span className="inline-flex items-center gap-1">
              <span className="text-[#F5F5F7]/80 font-bold">W</span> Warm-up
            </span>
            <span className="opacity-30">·</span>
            <span className="inline-flex items-center gap-1">
              <span className="text-[#FF5A1F] font-bold">D</span> Drop
            </span>
            <span className="opacity-30">·</span>
            <span className="inline-flex items-center gap-1">
              <span className="text-[#B8F300] font-bold">F</span> Failure
            </span>
          </div>
          <span className="text-[9.5px] uppercase tracking-wider text-[#8E8E93]/70 shrink-0">
            Tap SET
          </span>
        </div>

        {/* Exercise cards & Superset groups */}
        {groups.map((group, gIdx) => {
          if (group.supersetGroupId && group.items.length > 1) {
            return (
              <div
                key={`ss-${group.supersetGroupId}-${gIdx}`}
                className="border-l-2 border-[#FF5A1F] pl-2.5 space-y-2"
              >
                <span className="inline-block px-2 py-0.5 rounded bg-[#FF5A1F]/15 font-mono text-[9.5px] font-bold tracking-widest uppercase text-[#FF5A1F]">
                  SS {group.supersetGroupId}
                </span>
                {group.items.map(({ ex, exIdx }) => renderExerciseCard(ex, exIdx, true))}
              </div>
            );
          }

          const { ex, exIdx } = group.items[0];
          return renderExerciseCard(ex, exIdx, false);
        })}

        {/* Boostcamp-style + Add Exercise dashed trigger */}
        <button
          type="button"
          onClick={() => setIsAddExerciseOpen(true)}
          className="w-full h-11 rounded-xl border border-dashed border-[#262629] hover:border-[#8E8E93]/60 hover:bg-[#141416] text-[13px] font-medium text-[#8E8E93] hover:text-[#F5F5F7] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Add Exercise</span>
        </button>
      </div>

      {/* Floating Rest Timer Bar */}
      {restRemaining !== null && (
        <div
          role="timer"
          aria-live="off"
          className="absolute bottom-3 left-3 right-3 bg-[#1C1C1F]/95 backdrop-blur-md border border-[#262629] rounded-2xl overflow-hidden shadow-2xl animate-sheet-up"
        >
          <div className="h-[2px] w-full bg-[#262629]">
            <div
              className={`h-full transition-all duration-300 ${
                restRemaining === 0 ? 'bg-[#B8F300]' : 'bg-[#FF5A1F]'
              }`}
              style={{ width: `${restPct}%` }}
            />
          </div>
          <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
            <div>
              <span className="block font-mono text-[9.5px] uppercase tracking-widest text-[#8E8E93]">
                {restRemaining === 0 ? 'Rest Complete' : 'Rest Timer'}
              </span>
              <span
                className={`tabular-mono text-[18px] font-bold leading-tight ${
                  restRemaining === 0 ? 'text-[#B8F300]' : 'text-[#F5F5F7]'
                }`}
              >
                {formatClock(restRemaining)}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setRestRemaining((prev) => Math.max(0, (prev ?? 0) - 15))}
                className="h-8 px-2.5 rounded-lg bg-[#0A0A0B] hover:bg-[#141416] font-mono text-[11px] font-semibold text-[#F5F5F7] cursor-pointer"
              >
                -15s
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = (restRemaining ?? 0) + 15;
                  setRestTotal((prev) => Math.max(prev, next));
                  setRestRemaining(next);
                }}
                className="h-8 px-2.5 rounded-lg bg-[#0A0A0B] hover:bg-[#141416] font-mono text-[11px] font-semibold text-[#F5F5F7] cursor-pointer"
              >
                +15s
              </button>
              <button
                type="button"
                onClick={() => setRestRemaining(null)}
                className="h-8 px-3 rounded-lg bg-[#FF5A1F]/18 font-mono text-[11px] font-semibold text-[#FF5A1F] cursor-pointer"
              >
                Skip
              </button>
            </div>
          </div>
        </div>
      )}

      <AddExerciseSheet
        isOpen={isAddExerciseOpen}
        existingExerciseIds={activeSession.exercises.map((e) => e.exerciseId)}
        onClose={() => setIsAddExerciseOpen(false)}
        onSelectExercise={handleAddExercise}
      />

      {plateCalcTarget && (
        <PlateCalculatorModal
          isOpen={true}
          exerciseName={plateCalcTarget.exerciseName}
          setLabel={plateCalcTarget.setLabel}
          initialWeight={plateCalcTarget.initialWeight}
          unit={plateCalcTarget.unit}
          gymProfile={gymProfile}
          onClose={() => setPlateCalcTarget(null)}
          onApplyWeight={(appliedWeight) =>
            handleSetField(plateCalcTarget.exerciseIndex, plateCalcTarget.setId, {
              weight: String(appliedWeight),
            })
          }
        />
      )}

      <ExerciseDetailModal
        isOpen={detailTarget !== null}
        exerciseId={detailTarget?.id ?? null}
        exerciseName={detailTarget?.name ?? ''}
        muscle={detailTarget?.muscle}
        equipment={detailTarget?.equipment}
        store={store}
        onClose={() => setDetailTarget(null)}
      />
    </div>
  );
}
