import { useEffect, useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type {
  LoggedExercise,
  PRHit,
  RepStore,
  ScheduledWorkout,
  TrainMode,
} from '../types/rep';
import { convertWeight, estimate1RM } from '../utils/gymMath';
import { BoxingTimerView } from './BoxingTimerView';
import { LiftSessionView } from './LiftSessionView';
import { SessionSummaryModal } from './SessionSummaryModal';

interface TrainModalProps {
  isOpen: boolean;
  mode: TrainMode;
  store: RepStore;
  onModeChange: (mode: TrainMode) => void;
  onMinimize: () => void;
  onStartWorkout: (workout: ScheduledWorkout) => void;
  onFinishLiftSaved: (title: string, prsCount: number) => void;
  onDiscardLift: () => void;
  onLogBoxing: (rounds: number, durationMin: number) => void;
}

export function TrainModal({
  isOpen,
  mode,
  store,
  onModeChange,
  onMinimize,
  onStartWorkout,
  onFinishLiftSaved,
  onDiscardLift,
  onLogBoxing,
}: TrainModalProps) {
  const { activeSession, unit, exerciseUnitOverrides, addCompletedLift, getBestExercisePR } =
    store;

  const [elapsedSec, setElapsedSec] = useState(0);
  const [showSummary, setShowSummary] = useState(false);

  useEffect(() => {
    if (!isOpen || !activeSession) return;
    const sync = () => {
      setElapsedSec(Math.max(0, Math.floor((Date.now() - activeSession.startedAt) / 1000)));
    };
    sync();
    const id = window.setInterval(sync, 1000);
    return () => window.clearInterval(id);
  }, [isOpen, activeSession]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !showSummary) onMinimize();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, showSummary, onMinimize]);

  const summary = useMemo(() => {
    if (!activeSession) {
      return {
        durationMin: 1,
        workingSets: 0,
        totalVolumeKg: 0,
        exercises: [] as LoggedExercise[],
        prsHit: [] as PRHit[],
      };
    }

    const loggedExercises: LoggedExercise[] = [];
    let workingSets = 0;
    let totalVolumeKg = 0;
    const prsHit: PRHit[] = [];

    for (const ex of activeSession.exercises) {
      const exUnit = exerciseUnitOverrides[ex.exerciseId] ?? unit;
      const completedRows = ex.sets.filter((s) => s.completed);
      if (completedRows.length === 0) continue;

      const loggedSets = completedRows
        .map((s) => ({
          weight: Number.parseFloat(s.weight) || 0,
          reps: Number.parseInt(s.reps, 10) || 0,
          tag: s.tag,
          unit: exUnit,
        }))
        .filter((s) => s.reps > 0);

      if (loggedSets.length === 0) continue;

      loggedExercises.push({
        exerciseId: ex.exerciseId,
        name: ex.name,
        equipment: ex.equipment,
        unit: exUnit,
        sets: loggedSets,
      });

      const prevBest = getBestExercisePR(ex.exerciseId);
      let sessionBestWeightKg = prevBest.bestWeightKg;
      let sessionBestE1rmKg = prevBest.bestE1rmKg;
      let exercisePR: PRHit | null = null;

      for (const s of loggedSets) {
        if (s.tag === 'W') continue;
        workingSets += 1;
        const wKg = convertWeight(s.weight, exUnit, 'kg');
        totalVolumeKg += wKg * s.reps;

        const e1rm = estimate1RM(wKg, s.reps);
        if (prevBest.bestWeightKg > 0 && wKg > sessionBestWeightKg + 0.05) {
          sessionBestWeightKg = wKg;
          exercisePR = {
            exerciseId: ex.exerciseId,
            exerciseName: ex.name,
            weight: s.weight,
            reps: s.reps,
            unit: exUnit,
            type: 'weight',
          };
        } else if (prevBest.bestE1rmKg > 0 && e1rm > sessionBestE1rmKg + 0.1) {
          sessionBestE1rmKg = e1rm;
          exercisePR = {
            exerciseId: ex.exerciseId,
            exerciseName: ex.name,
            weight: s.weight,
            reps: s.reps,
            unit: exUnit,
            type: 'e1rm',
          };
        }
      }

      if (exercisePR) {
        prsHit.push(exercisePR);
      }
    }

    const durationMin = Math.max(1, Math.round(elapsedSec / 60));
    return {
      durationMin,
      workingSets,
      totalVolumeKg,
      exercises: loggedExercises,
      prsHit,
    };
  }, [activeSession, elapsedSec, exerciseUnitOverrides, unit, getBestExercisePR]);

  if (!isOpen) return null;

  const handleSaveAndFinish = () => {
    if (!activeSession) return;
    addCompletedLift({
      date: activeSession.date,
      workoutId: activeSession.workoutId,
      title: activeSession.title,
      durationMin: summary.durationMin,
      exercises: summary.exercises,
      totalVolumeKg: Math.round(summary.totalVolumeKg),
      workingSets: summary.workingSets,
      prsHit: summary.prsHit,
    });
    setShowSummary(false);
    onFinishLiftSaved(activeSession.title, summary.prsHit.length);
  };

  const handleDiscard = () => {
    setShowSummary(false);
    onDiscardLift();
  };

  const totalSetsCount = activeSession
    ? activeSession.exercises.reduce((sum, ex) => sum + ex.sets.length, 0)
    : 0;
  const completedSetsCount = activeSession
    ? activeSession.exercises.reduce(
        (sum, ex) => sum + ex.sets.filter((s) => s.completed).length,
        0
      )
    : 0;
  const progressPct =
    totalSetsCount > 0 ? Math.round((completedSetsCount / totalSetsCount) * 100) : 0;

  const formatElapsed = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-center bg-[#050506] overflow-hidden animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Train session window"
    >
      <div className="relative w-full max-w-[430px] h-dvh bg-[#0A0A0B] sm:border-x sm:border-[#262629] flex flex-col overflow-hidden animate-sheet-up">
        {/* Top bar */}
        <header className="bg-[#0A0A0B] border-b border-[#1C1C1F] pt-[env(safe-area-inset-top)] shrink-0">
          <div className="h-14 px-3 flex items-center justify-between gap-2">
          {/* Left: Back / Minimize */}
          <button
            type="button"
            onClick={onMinimize}
            aria-label="Minimize session"
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[12.5px] font-medium text-[#8E8E93] hover:text-[#F5F5F7] hover:bg-[#141416] transition-colors cursor-pointer shrink-0"
          >
            <ChevronDown className="w-4 h-4" />
            <span>Hide</span>
          </button>

          {/* Center: LIFT | BOXING segmented toggle */}
          <div
            className="flex items-center bg-[#141416] border border-[#262629] rounded-full p-0.5 font-mono text-[10.5px] tracking-wider"
            role="tablist"
            aria-label="Train mode"
          >
            {(['lift', 'boxing'] as const).map((m) => {
              const active = mode === m;
              return (
                <button
                  key={m}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onModeChange(m)}
                  className={`px-3 py-1 rounded-full uppercase font-semibold transition-colors cursor-pointer ${
                    active
                      ? m === 'boxing'
                        ? 'bg-[#B8F300]/15 text-[#B8F300]'
                        : 'bg-[#FF5A1F]/15 text-[#FF5A1F]'
                      : 'text-[#8E8E93] hover:text-[#F5F5F7]'
                  }`}
                >
                  {m}
                </button>
              );
            })}
          </div>

          {/* Right: Finish (Blaze Orange) */}
          {mode === 'lift' && activeSession ? (
            <button
              type="button"
              onClick={() => setShowSummary(true)}
              className="h-8 px-3 rounded-lg bg-[#FF5A1F] hover:bg-[#ff6d38] text-[#0A0A0B] font-semibold text-[12px] transition-colors cursor-pointer shrink-0"
            >
              Finish
            </button>
          ) : (
            <button
              type="button"
              onClick={onMinimize}
              className="h-8 px-2.5 rounded-lg text-[12px] font-medium text-[#8E8E93] hover:text-[#F5F5F7] transition-colors cursor-pointer shrink-0"
            >
              Done
            </button>
          )}
          </div>
        </header>

        {/* Sticky workout progress bar (LIFT mode only) */}
        {mode === 'lift' && activeSession && (
          <div className="px-4 py-2 bg-[#0A0A0B] border-b border-[#262629]/80 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-display text-[13.5px] font-bold text-[#F5F5F7] truncate">
                {activeSession.title}
              </span>
              <span className="tabular-mono text-[11px] font-semibold text-[#FF5A1F] shrink-0">
                {formatElapsed(elapsedSec)}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span className="tabular-mono text-[10.5px] text-[#8E8E93] whitespace-nowrap">
                {completedSetsCount}/{totalSetsCount} sets
              </span>
              <div
                className="w-16 h-1.5 rounded-full bg-[#1C1C1F] overflow-hidden"
                role="progressbar"
                aria-valuenow={progressPct}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Workout set completion"
              >
                <div
                  className="h-full rounded-full bg-[#B8F300] transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          </div>
        )}

        {/* Active mode view */}
        {mode === 'lift' ? (
          <LiftSessionView
            store={store}
            onStartWorkout={onStartWorkout}
          />
        ) : (
          <BoxingTimerView onLogSession={onLogBoxing} />
        )}

        {/* Session summary modal */}
        {activeSession && (
          <SessionSummaryModal
            isOpen={showSummary}
            title={activeSession.title}
            durationMin={summary.durationMin}
            workingSets={summary.workingSets}
            totalVolumeKg={summary.totalVolumeKg}
            unit={unit}
            prsHit={summary.prsHit}
            onSaveAndFinish={handleSaveAndFinish}
            onKeepTraining={() => setShowSummary(false)}
            onDiscard={handleDiscard}
          />
        )}
      </div>
    </div>
  );
}
