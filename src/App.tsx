import { useCallback, useEffect, useMemo, useState } from 'react';
import { AskRepDrawer } from './components/AskRepDrawer';
import { BottomNav } from './components/BottomNav';
import { GymSettingsModal } from './components/GymSettingsModal';
import { Header } from './components/Header';
import { LogActivitySheet } from './components/LogActivitySheet';
import { StatsScreen } from './components/StatsScreen';
import { ProgramsScreen } from './components/ProgramsScreen';
import { ResumeSessionBar } from './components/ResumeSessionBar';
import { TodayScreen } from './components/TodayScreen';
import { TrainModal } from './components/TrainModal';
import { getDayPrimaryAndSecondary, getProgramDayActivities } from './data/programs';
import { buildLocalInsight, getDailyInsight } from './lib/askRepClient';
import { buildTrainingContext } from './lib/buildTrainingContext';
import { getCurrentUser } from './lib/supabase';
import { useRepStore } from './hooks/useRepStore';
import type {
  ActiveSetRow,
  ActiveTrainSession,
  AppTab,
  DateKey,
  DeletedHistorySnapshot,
  DeletedProgramSnapshot,
  ScheduledWorkout,
  TrainModalState,
} from './types/rep';
import {
  addDays,
  fromDateKey,
  getMondayOfWeek,
  getWeekdayShort,
  getWeekDates,
  toDateKey,
} from './utils/dates';

type UndoToastState =
  | {
      kind: 'program';
      id: number;
      label: string;
      snapshot: DeletedProgramSnapshot;
    }
  | {
      kind: 'history';
      id: number;
      label: string;
      snapshot: DeletedHistorySnapshot;
    };

export default function App() {
  const store = useRepStore();

  const todayKey = useMemo(() => toDateKey(new Date()), []);
  const [activeTab, setActiveTab] = useState<AppTab>('today');
  const [selectedDate, setSelectedDate] = useState<DateKey>(todayKey);
  const [weekStart, setWeekStart] = useState<Date>(() => getMondayOfWeek(new Date()));
  const [isLogSheetOpen, setIsLogSheetOpen] = useState(false);
  const [isAskRepOpen, setIsAskRepOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [trainModal, setTrainModal] = useState<TrainModalState>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [undoToast, setUndoToast] = useState<UndoToastState | null>(null);

  const weekDates = useMemo(() => getWeekDates(weekStart), [weekStart]);

  // Read primary + secondary scheduled sessions dynamically from the Active Program
  const selectedWeekday = fromDateKey(selectedDate).getDay();
  const scheduledDayActivities = getProgramDayActivities(
    store.activeProgram,
    selectedWeekday
  );
  const { primarySlot, scheduledWorkout, secondarySlots } = getDayPrimaryAndSecondary(
    scheduledDayActivities,
    selectedWeekday
  );

  const trainingContext = useMemo(
    () => buildTrainingContext(store, selectedDate, todayKey),
    [
      store,
      selectedDate,
      todayKey,
    ]
  );

  const localInsightText = useMemo(
    () => buildLocalInsight(trainingContext),
    [trainingContext]
  );

  const [insightState, setInsightState] = useState<{
    text: string;
    isLiveAi: boolean;
    loading: boolean;
  }>(() => ({
    text: localInsightText,
    isLiveAi: false,
    loading: false,
  }));

  useEffect(() => {
    // Stay completely quiet/local with zero logs & no active program
    if (
      !store.activeProgram &&
      store.completedLifts.length === 0 &&
      store.activities.length === 0
    ) {
      setInsightState({ text: localInsightText, isLiveAi: false, loading: false });
      return;
    }

    let cancelled = false;
    setInsightState((prev) => ({
      text: prev.isLiveAi ? prev.text : localInsightText,
      isLiveAi: false,
      loading: true,
    }));

    void (async () => {
      const user = await getCurrentUser();
      const res = await getDailyInsight(
        selectedDate,
        'daily',
        trainingContext,
        user?.id ?? null
      );
      if (cancelled) return;
      setInsightState({
        text: res.text || localInsightText,
        isLiveAi: res.isLiveAi,
        loading: false,
      });
    })();

    return () => {
      cancelled = true;
    };
    // Only re-fetch when selected date, user email, or session counts meaningfully shift
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    selectedDate,
    store.syncState.userEmail,
    store.completedLifts.length,
    store.activities.length,
    store.activeProgram?.id,
  ]);

  const insight = { text: insightState.text };
  const insightLabel =
    selectedDate === todayKey
      ? 'REP · TODAY'
      : `REP · ${getWeekdayShort(fromDateKey(selectedDate))}`;

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2400);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // 15-second countdown for deleted program Undo toast
  useEffect(() => {
    if (!undoToast) return;
    const timer = window.setTimeout(() => setUndoToast(null), 15000);
    return () => window.clearTimeout(timer);
  }, [undoToast]);

  const createActiveSessionFromWorkout = useCallback(
    (workout: ScheduledWorkout, date: DateKey): ActiveTrainSession => ({
      id: `session-${Date.now()}`,
      date,
      workoutId: workout.id,
      title: workout.title,
      startedAt: Date.now(),
      exercises: workout.exercises.map((ex) => {
        if (ex.defaultUnit && !store.exerciseUnitOverrides[ex.id]) {
          store.setExerciseUnitOverride(ex.id, ex.defaultUnit);
        }
        const last = store.getLastLoggedExercise(ex.id);
        const workingPrev = last?.sets.filter((s) => s.tag !== 'W') ?? [];
        const sets: ActiveSetRow[] = Array.from({ length: ex.targetSets }, (_, i) => {
          const prev = workingPrev[i] ?? workingPrev[workingPrev.length - 1];
          return {
            id: `${ex.id}-${i}-${Date.now()}`,
            weight: '',
            reps: '',
            tag: 'normal',
            completed: false,
            prevWeight: prev?.weight,
            prevReps: prev?.reps,
            prevUnit: prev?.unit,
          };
        });
        return {
          exerciseId: ex.id,
          name: ex.name,
          muscle: ex.muscle,
          equipment: ex.equipment,
          repRange: ex.repRange,
          defaultRestSec: ex.defaultRestSec,
          progressionMode: ex.progressionMode,
          supersetGroupId: ex.supersetGroupId,
          sets,
        };
      }),
    }),
    [store]
  );

  const handleSelectDate = (date: DateKey) => {
    setSelectedDate(date);
  };

  const handlePrevWeek = () => {
    const nextStart = addDays(weekStart, -7);
    setWeekStart(nextStart);
    setSelectedDate(toDateKey(addDays(fromDateKey(selectedDate), -7)));
  };

  const handleNextWeek = () => {
    const nextStart = addDays(weekStart, 7);
    setWeekStart(nextStart);
    setSelectedDate(toDateKey(addDays(fromDateKey(selectedDate), 7)));
  };

  const handleJumpToToday = () => {
    const now = new Date();
    setWeekStart(getMondayOfWeek(now));
    setSelectedDate(toDateKey(now));
  };

  const handleStartSession = (workout: ScheduledWorkout) => {
    if (!store.activeSession || store.activeSession.workoutId !== workout.id) {
      store.setActiveSession(createActiveSessionFromWorkout(workout, selectedDate));
    }
    setTrainModal({ mode: 'lift' });
  };

  const handleStartWorkoutFromPicker = (workout: ScheduledWorkout) => {
    store.setActiveSession(createActiveSessionFromWorkout(workout, selectedDate));
  };

  const handleOpenBoxingTimer = () => {
    setIsLogSheetOpen(false);
    setTrainModal({ mode: 'boxing' });
  };

  const handleFinishLiftSaved = (title: string, prsCount: number) => {
    store.setActiveSession(null);
    setTrainModal(null);
    setToast(
      prsCount > 0
        ? `Saved ${title.split(' — ')[0]} · ${prsCount} PR${prsCount > 1 ? 's' : ''}!`
        : `Saved ${title.split(' — ')[0]}`
    );
  };

  const handleDiscardLift = () => {
    store.setActiveSession(null);
    setTrainModal(null);
    setToast('Session discarded');
  };

  const handleLogBoxing = (rounds: number, durationMin: number) => {
    const cleanRounds = Math.round(rounds * 2) / 2;
    const isPartial = cleanRounds % 1 !== 0;
    store.addActivity({
      type: 'boxing',
      date: selectedDate,
      tags: ['Bag Work', 'Conditioning'],
      rounds: cleanRounds,
      durationMin,
      effort: isPartial ? 'Moderate' : 'Hard',
      note: isPartial ? 'Partial session from round timer' : 'Logged from round timer',
    });
    setTrainModal(null);
    setToast(`Boxing saved · ${cleanRounds} rds · ${durationMin} min`);
  };

  const handleDeleteProgram = (programId: string) => {
    const snapshot = store.deleteProgram(programId);
    if (!snapshot) return;
    setToast(null);
    setUndoToast({
      kind: 'program',
      id: Date.now(),
      label: snapshot.program.name,
      snapshot,
    });
  };

  const handleDeleteHistory = (historyId: string) => {
    const snapshot = store.deleteBlockHistory(historyId);
    if (!snapshot) return;
    setToast(null);
    setUndoToast({
      kind: 'history',
      id: Date.now(),
      label: snapshot.entry.programName,
      snapshot,
    });
  };

  const handleUndoDelete = () => {
    if (!undoToast) return;
    if (undoToast.kind === 'program') {
      store.restoreDeletedProgram(undoToast.snapshot);
    } else {
      store.restoreBlockHistory(undoToast.snapshot);
    }
    setToast(`Restored '${undoToast.label}'`);
    setUndoToast(null);
  };

  const hasMinimizedSession = trainModal === null && store.activeSession !== null;

  return (
    <div className="min-h-dvh bg-[#050506] flex justify-center">
      <div className="relative w-full max-w-[430px] min-h-dvh bg-[#0A0A0B] sm:border-x sm:border-[#262629] flex flex-col">
        <Header
          unit={store.unit}
          onUnitChange={store.setUnit}
          onOpenSettings={() => setIsSettingsOpen(true)}
        />

        <main className="flex-1 flex flex-col">
          {activeTab === 'today' ? (
            <TodayScreen
              store={store}
              weekDates={weekDates}
              selectedDate={selectedDate}
              todayKey={todayKey}
              daySlot={primarySlot}
              secondarySlots={secondarySlots}
              scheduledWorkout={scheduledWorkout}
              insightLabel={insightLabel}
              insight={insight}
              isInsightLoading={insightState.loading}
              hasMinimizedSession={hasMinimizedSession}
              onSelectDate={handleSelectDate}
              onPrevWeek={handlePrevWeek}
              onNextWeek={handleNextWeek}
              onJumpToToday={handleJumpToToday}
              onOpenAskRep={() => setIsAskRepOpen(true)}
              onOpenLogSheet={() => setIsLogSheetOpen(true)}
              onOpenBoxingTimer={handleOpenBoxingTimer}
              onStartSession={handleStartSession}
              onOpenPrograms={() => setActiveTab('programs')}
            />
          ) : activeTab === 'programs' ? (
            <ProgramsScreen
              store={store}
              hasMinimizedSession={hasMinimizedSession}
              onNotify={(msg) => setToast(msg)}
              onDeleteProgram={handleDeleteProgram}
              onDeleteHistory={handleDeleteHistory}
            />
          ) : (
            <StatsScreen
              store={store}
              hasMinimizedSession={hasMinimizedSession}
            />
          )}
        </main>

        {/* 15-Second Undo Toast for Deleted Programs & Block History */}
        {undoToast && (
          <div
            key={undoToast.id}
            role="status"
            aria-live="polite"
            className={`fixed left-1/2 -translate-x-1/2 z-40 w-[calc(100%-2rem)] max-w-[398px] bg-[#1C1C1F] border border-[#262629] rounded-xl shadow-2xl overflow-hidden animate-fade-in ${
              hasMinimizedSession ? 'bottom-[128px]' : 'bottom-[74px]'
            }`}
          >
            <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
              <span className="text-[12.5px] text-[#F5F5F7] truncate">
                Deleted &lsquo;{undoToast.label}&rsquo;
              </span>
              <button
                type="button"
                onClick={handleUndoDelete}
                className="font-mono text-[11.5px] font-bold tracking-wider uppercase text-[#B8F300] hover:underline shrink-0 cursor-pointer"
              >
                Undo
              </button>
            </div>
            <div className="h-[2px] w-full bg-[#262629]">
              <div className="h-full w-full bg-[#B8F300] animate-shrink-15s" />
            </div>
          </div>
        )}

        {/* Standard transient toast */}
        {toast && !undoToast && (
          <div
            role="status"
            aria-live="polite"
            className={`fixed left-1/2 -translate-x-1/2 z-40 max-w-[min(390px,calc(100vw-2rem))] px-3.5 py-2 rounded-full bg-[#1C1C1F] border border-[#262629] font-mono text-[11px] text-[#F5F5F7] shadow-lg truncate animate-fade-in ${
              hasMinimizedSession ? 'bottom-[128px]' : 'bottom-[74px]'
            }`}
          >
            {toast}
          </div>
        )}

        {/* Minimized active lift session bar */}
        {hasMinimizedSession && store.activeSession && (
          <ResumeSessionBar
            session={store.activeSession}
            onResume={() => setTrainModal({ mode: 'lift' })}
            onDiscard={handleDiscardLift}
          />
        )}

        <BottomNav activeTab={activeTab} onSelectTab={setActiveTab} />

        <LogActivitySheet
          isOpen={isLogSheetOpen}
          selectedDate={selectedDate}
          onClose={() => setIsLogSheetOpen(false)}
          onSave={store.addActivity}
          onOpenBoxingTimer={handleOpenBoxingTimer}
        />

        <AskRepDrawer
          isOpen={isAskRepOpen}
          contextLabel={insightLabel}
          insightText={insight.text}
          isLiveAiInsight={insightState.isLiveAi}
          trainingContext={trainingContext}
          onClose={() => setIsAskRepOpen(false)}
        />

        <GymSettingsModal
          isOpen={isSettingsOpen}
          unit={store.unit}
          gymProfile={store.gymProfile}
          dailyStepGoal={store.dailyStepGoal}
          syncState={store.syncState}
          onClose={() => setIsSettingsOpen(false)}
          onUnitChange={store.setUnit}
          onSaveProfile={store.setGymProfile}
          onChangeDailyStepGoal={store.setDailyStepGoal}
          onSyncNow={store.syncNow}
          onSignIn={store.signIn}
          onSignOut={store.signOut}
        />

        <TrainModal
          isOpen={trainModal !== null}
          mode={trainModal?.mode ?? 'lift'}
          store={store}
          onModeChange={(nextMode) => setTrainModal({ mode: nextMode })}
          onMinimize={() => setTrainModal(null)}
          onStartWorkout={handleStartWorkoutFromPicker}
          onFinishLiftSaved={handleFinishLiftSaved}
          onDiscardLift={handleDiscardLift}
          onLogBoxing={handleLogBoxing}
        />
      </div>
    </div>
  );
}
