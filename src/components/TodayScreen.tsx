import { Plus } from 'lucide-react';
import type {
  DateKey,
  InsightMessage,
  ProgramDaySlot,
  ProgramScheduledActivity,
  RepStore,
  ScheduledWorkout,
} from '../types/rep';
import { BodyFooter } from './BodyFooter';
import { CalendarStrip } from './CalendarStrip';
import { DailyInsightBubble } from './DailyInsightBubble';
import { HeroCard } from './HeroCard';
import { LoggedActivitiesList } from './LoggedActivitiesList';

interface TodayScreenProps {
  store: RepStore;
  weekDates: Date[];
  selectedDate: DateKey;
  todayKey: DateKey;
  daySlot: ProgramDaySlot;
  secondarySlots: ProgramScheduledActivity[];
  scheduledWorkout: ScheduledWorkout | undefined;
  insightLabel: string;
  insight: InsightMessage;
  isInsightLoading?: boolean;
  hasMinimizedSession: boolean;
  onSelectDate: (date: DateKey) => void;
  onPrevWeek: () => void;
  onNextWeek: () => void;
  onJumpToToday: () => void;
  onOpenAskRep: () => void;
  onOpenLogSheet: () => void;
  onOpenBoxingTimer: () => void;
  onStartSession: (workout: ScheduledWorkout) => void;
  onOpenPrograms: () => void;
}

export function TodayScreen({
  store,
  weekDates,
  selectedDate,
  todayKey,
  daySlot,
  secondarySlots,
  scheduledWorkout,
  insightLabel,
  insight,
  isInsightLoading = false,
  hasMinimizedSession,
  onSelectDate,
  onPrevWeek,
  onNextWeek,
  onJumpToToday,
  onOpenAskRep,
  onOpenLogSheet,
  onOpenBoxingTimer,
  onStartSession,
  onOpenPrograms,
}: TodayScreenProps) {
  const dayActivities = store.getActivitiesForDate(selectedDate);
  const dayCompletedLifts = store.getCompletedLiftsForDate(selectedDate);
  const isWorkoutCompleted =
    scheduledWorkout !== undefined &&
    dayCompletedLifts.some((lift) => lift.workoutId === scheduledWorkout.id);

  return (
    <div
      className={`px-4 pt-3.5 space-y-3 ${
        hasMinimizedSession ? 'pb-[132px]' : 'pb-[76px]'
      }`}
    >
      {/* 1. Interactive 7-day horizontal calendar strip */}
      <CalendarStrip
        weekDates={weekDates}
        selectedDate={selectedDate}
        todayKey={todayKey}
        getDotsForDate={store.getDotsForDate}
        onSelectDate={onSelectDate}
        onPrevWeek={onPrevWeek}
        onNextWeek={onNextWeek}
        onJumpToToday={onJumpToToday}
      />

      {/* 2. Daily Insight speech bubble (taps expand into Ask REP) */}
      <DailyInsightBubble
        label={insightLabel}
        insight={insight}
        isLoading={isInsightLoading}
        onClick={onOpenAskRep}
      />

      {/* 3. Hero card + secondary scheduled rows + dashed + Log Activity + logged list */}
      <section aria-label="Daily session" className="space-y-2.5">
        <HeroCard
          hasActiveProgram={store.activeProgram !== null}
          daySlot={daySlot}
          workout={scheduledWorkout}
          isCompleted={isWorkoutCompleted}
          onStartSession={onStartSession}
          onOpenBoxingTimer={onOpenBoxingTimer}
          onOpenLogActivity={onOpenLogSheet}
          onOpenPrograms={onOpenPrograms}
        />

        {/* Secondary scheduled sessions stacked on the same day */}
        {secondarySlots.length > 0 && (
          <div className="space-y-1.5" aria-label="Additional scheduled sessions">
            {secondarySlots.map((slot, idx) => {
              const dotClass =
                slot.type === 'lift'
                  ? 'bg-[#FF5A1F]'
                  : slot.type === 'boxing'
                    ? 'bg-[#B8F300]'
                    : 'bg-[#F5F5F7]';
              const label = slot.type === 'lift' ? slot.title : slot.label;
              const suffix =
                slot.type === 'custom' && slot.durationMin
                  ? ` · ${slot.durationMin} min`
                  : slot.type !== 'lift' && slot.detailTag && slot.detailTag !== label
                    ? ` · ${slot.detailTag}`
                    : '';

              return (
                <div
                  key={`${slot.type}-${idx}`}
                  className="bg-[#141416] border border-[#262629] rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      aria-hidden="true"
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotClass}`}
                    />
                    <span className="text-[12.5px] text-[#F5F5F7]/90 truncate">
                      <span className="text-[#8E8E93] font-mono text-[10px] uppercase tracking-wider mr-1.5">
                        Scheduled
                      </span>
                      {label}
                      <span className="text-[#8E8E93] text-[11.5px]">{suffix}</span>
                    </span>
                  </div>

                  {slot.type === 'boxing' ? (
                    <button
                      type="button"
                      onClick={onOpenBoxingTimer}
                      className="h-7 px-2.5 rounded-lg bg-[#1C1C1F] hover:bg-[#262629] font-mono text-[10.5px] font-semibold text-[#B8F300] shrink-0 cursor-pointer"
                    >
                      Timer
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onOpenLogSheet}
                      className="h-7 px-2.5 rounded-lg bg-[#1C1C1F] hover:bg-[#262629] font-mono text-[10.5px] font-semibold text-[#F5F5F7] shrink-0 cursor-pointer"
                    >
                      Log
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <button
          type="button"
          onClick={onOpenLogSheet}
          className="w-full h-10 rounded-xl border border-dashed border-[#262629] hover:border-[#8E8E93]/60 hover:bg-[#141416] text-[13px] font-medium text-[#8E8E93] hover:text-[#F5F5F7] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Log Activity</span>
        </button>

        <LoggedActivitiesList
          activities={dayActivities}
          onDelete={store.deleteActivity}
        />
      </section>

      {/* 4. Slim Body footer row + Daily Steps card */}
      <BodyFooter
        weightKg={store.weightsKgByDate[selectedDate]}
        creatineChecked={Boolean(store.creatineByDate[selectedDate])}
        steps={store.stepsByDate[selectedDate] ?? 0}
        dailyStepGoal={store.dailyStepGoal}
        unit={store.unit}
        onSaveWeight={(val) => store.setWeightForDate(selectedDate, val)}
        onClearWeight={() => store.clearWeightForDate(selectedDate)}
        onToggleCreatine={() => store.toggleCreatine(selectedDate)}
        onSetSteps={(val) => store.setStepsForDate(selectedDate, val)}
        onAddSteps={(delta) => store.addStepsForDate(selectedDate, delta)}
      />
    </div>
  );
}
