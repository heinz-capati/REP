import { ArrowRight, ArrowUpRight, Check, Moon, Plus, Timer } from 'lucide-react';
import type { ProgramDaySlot, ScheduledWorkout } from '../types/rep';

interface HeroCardProps {
  hasActiveProgram: boolean;
  daySlot: ProgramDaySlot;
  workout: ScheduledWorkout | undefined;
  isCompleted: boolean;
  onStartSession: (workout: ScheduledWorkout) => void;
  onOpenBoxingTimer: () => void;
  onOpenLogActivity: () => void;
  onOpenPrograms: () => void;
}

export function HeroCard({
  hasActiveProgram,
  daySlot,
  workout,
  isCompleted,
  onStartSession,
  onOpenBoxingTimer,
  onOpenLogActivity,
  onOpenPrograms,
}: HeroCardProps) {
  if (!hasActiveProgram) {
    return (
      <div className="bg-[#141416] border border-[#262629] rounded-2xl p-4">
        <div className="flex items-center gap-2 mb-3">
          <span className="w-7 h-7 rounded-lg bg-[#1C1C1F] flex items-center justify-center text-[#8E8E93]">
            <Moon className="w-3.5 h-3.5" />
          </span>
          <span className="font-mono text-[10px] tracking-widest uppercase text-[#8E8E93]">
            No Active Program
          </span>
        </div>

        <h1 className="font-display text-[20px] font-bold tracking-tight text-[#F5F5F7] leading-tight">
          Rest &amp; Open Training
        </h1>
        <p className="mt-1.5 text-[13px] text-[#8E8E93] leading-relaxed">
          No active program — tap below to pick or create one, or log any activity.
        </p>

        <button
          type="button"
          onClick={onOpenPrograms}
          className="mt-4 h-10 px-3.5 w-full rounded-xl bg-[#1C1C1F] border border-[#262629] hover:border-[#3A3A40] text-[#F5F5F7] font-medium text-[13px] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
        >
          <span>Open Programs</span>
          <ArrowRight className="w-3.5 h-3.5 text-[#8E8E93]" />
        </button>
      </div>
    );
  }
  if (daySlot.type === 'lift' && workout) {
    return (
      <div className="bg-[#141416] border border-[#262629] rounded-2xl p-4">
        {/* Meta header row */}
        <div className="flex items-center justify-between gap-2 mb-2.5">
          {isCompleted ? (
            <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold tracking-widest uppercase text-[#B8F300]">
              <Check className="w-3 h-3" strokeWidth={3} />
              Completed
            </span>
          ) : (
            <span className="font-mono text-[10px] font-medium tracking-widest uppercase text-[#FF5A1F]">
              Scheduled Lift
            </span>
          )}
          <span className="tabular-mono text-[11px] text-[#8E8E93] whitespace-nowrap">
            {workout.exerciseCount} exercises · ~{workout.estimatedMinutes} min
          </span>
        </div>

        {/* Title */}
        <h1 className="font-display text-[20px] font-bold tracking-tight text-[#F5F5F7] leading-snug">
          {workout.title}
        </h1>

        {/* Muscle tags */}
        <div className="flex flex-wrap gap-1.5 mt-2.5">
          {workout.muscleGroups.map((group) => (
            <span
              key={group}
              className="px-2.5 py-0.5 rounded-md bg-[#1C1C1F] text-[11px] font-medium text-[#8E8E93]"
            >
              {group}
            </span>
          ))}
        </div>

        {/* Primary CTA */}
        <button
          type="button"
          onClick={() => onStartSession(workout)}
          className="w-full mt-4 h-11 rounded-xl bg-[#FF5A1F] hover:bg-[#ff6d38] active:scale-[0.99] text-[#0A0A0B] font-semibold text-[14px] tracking-tight flex items-center justify-center gap-1.5 transition-all cursor-pointer"
        >
          <span>{isCompleted ? 'Open Session' : 'Start Session'}</span>
          <ArrowUpRight className="w-4 h-4" strokeWidth={2.4} />
        </button>
      </div>
    );
  }

  if (daySlot.type === 'boxing') {
    return (
      <div className="bg-[#141416] border border-[#B8F300]/35 rounded-2xl p-4">
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <span className="font-mono text-[10px] font-semibold tracking-widest uppercase text-[#B8F300]">
            Scheduled Conditioning
          </span>
          {daySlot.detailTag && (
            <span className="px-2 py-0.5 rounded-md bg-[#1C1C1F] font-mono text-[10px] text-[#8E8E93]">
              {daySlot.detailTag}
            </span>
          )}
        </div>

        <h1 className="font-display text-[20px] font-bold tracking-tight text-[#F5F5F7] leading-snug">
          {daySlot.label}
        </h1>
        <p className="mt-1 text-[12.5px] text-[#8E8E93] leading-relaxed">
          No lift scheduled today. Run rounds on the timer or log your gym session.
        </p>

        <button
          type="button"
          onClick={onOpenBoxingTimer}
          className="w-full mt-4 h-11 rounded-xl bg-[#B8F300] hover:bg-[#c5ff0f] active:scale-[0.99] text-[#0A0A0B] font-semibold text-[14px] tracking-tight flex items-center justify-center gap-1.5 transition-all cursor-pointer"
        >
          <Timer className="w-4 h-4" strokeWidth={2.2} />
          <span>Open Boxing Timer</span>
        </button>
      </div>
    );
  }

  if (daySlot.type === 'run' || daySlot.type === 'basketball' || daySlot.type === 'custom') {
    const eyebrow =
      daySlot.type === 'run'
        ? 'Cardio'
        : daySlot.type === 'basketball'
          ? 'Sport'
          : 'Custom';
    const metaChip =
      daySlot.detailTag ??
      (daySlot.type === 'custom' && daySlot.durationMin
        ? `${daySlot.durationMin} min`
        : undefined);

    return (
      <div className="bg-[#141416] border border-[#262629] rounded-2xl p-4">
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <span className="font-mono text-[10px] font-semibold tracking-widest uppercase text-[#F5F5F7]">
            Scheduled {eyebrow}
          </span>
          {metaChip && (
            <span className="px-2 py-0.5 rounded-md bg-[#1C1C1F] font-mono text-[10px] text-[#8E8E93]">
              {metaChip}
            </span>
          )}
        </div>

        <h1 className="font-display text-[20px] font-bold tracking-tight text-[#F5F5F7] leading-snug">
          {daySlot.label}
        </h1>
        <p className="mt-1 text-[12.5px] text-[#8E8E93] leading-relaxed">
          Active program session. Tap below to log duration and effort.
        </p>

        <button
          type="button"
          onClick={onOpenLogActivity}
          className="w-full mt-4 h-11 rounded-xl bg-[#1C1C1F] hover:bg-[#262629] text-[#F5F5F7] font-semibold text-[13.5px] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Log {daySlot.label}</span>
        </button>
      </div>
    );
  }

  return (
    <div className="bg-[#141416] border border-[#262629] rounded-2xl p-4">
      <div className="flex items-center gap-2 mb-3">
        <span className="w-7 h-7 rounded-lg bg-[#1C1C1F] flex items-center justify-center text-[#8E8E93]">
          <Moon className="w-3.5 h-3.5" />
        </span>
        <span className="font-mono text-[10px] tracking-widest uppercase text-[#8E8E93]">
          Recovery Day
        </span>
      </div>

      <h1 className="font-display text-[20px] font-bold tracking-tight text-[#F5F5F7] leading-tight">
        Rest &amp; Recovery
      </h1>
      <p className="mt-1.5 text-[13px] text-[#8E8E93] leading-relaxed">
        No lift scheduled. Prioritize sleep, hydration, or light conditioning.
      </p>
    </div>
  );
}
