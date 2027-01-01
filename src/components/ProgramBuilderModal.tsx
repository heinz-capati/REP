import { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Link2,
  Minus,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  categoryToDotKind,
  getCompactProgramDayLabel,
  getProgramDayDots,
  normalizeWeeklyBlueprint,
} from '../data/programs';
import type {
  CalendarDotKind,
  CustomActivityCategory,
  CustomMuscleTag,
  ExerciseTemplate,
  ProgramDayType,
  ProgramLiftDay,
  ProgramScheduledActivity,
  TrainingProgram,
  WeeklyBlueprint,
} from '../types/rep';
import { AddExerciseSheet } from './AddExerciseSheet';

interface ProgramBuilderModalProps {
  isOpen: boolean;
  initialProgram: TrainingProgram | null;
  canDelete: boolean;
  onClose: () => void;
  onSave: (program: TrainingProgram) => void;
  onDelete?: (programId: string) => void;
}

const ORDERED_WEEKDAYS = [
  { weekday: 1, label: 'MON' },
  { weekday: 2, label: 'TUE' },
  { weekday: 3, label: 'WED' },
  { weekday: 4, label: 'THU' },
  { weekday: 5, label: 'FRI' },
  { weekday: 6, label: 'SAT' },
  { weekday: 0, label: 'SUN' },
] as const;

const MULTI_DAY_TYPES: { id: Exclude<ProgramDayType, 'rest'>; label: string; dotClass: string }[] = [
  { id: 'lift', label: 'Lift', dotClass: 'bg-[#FF5A1F]' },
  { id: 'boxing', label: 'Boxing', dotClass: 'bg-[#B8F300]' },
  { id: 'run', label: 'Run', dotClass: 'bg-[#F5F5F7]' },
  { id: 'basketball', label: 'Basketball', dotClass: 'bg-[#F5F5F7]' },
  { id: 'custom', label: '+ Custom', dotClass: 'bg-[#F5F5F7]' },
];

const DETAIL_TAG_PRESETS: Record<'boxing' | 'run' | 'basketball', string[]> = {
  boxing: ['Home Timer', 'Gym Mitts/Bag', 'Sparring', 'Conditioning'],
  run: ['Zone 2', 'Intervals', 'Roadwork', 'Recovery Jog'],
  basketball: ['Pickup 5v5', 'Full Court', 'Shootaround', 'Drills'],
};

const DOT_CLASS: Record<CalendarDotKind, string> = {
  lift: 'bg-[#FF5A1F]',
  conditioning: 'bg-[#B8F300]',
  cardio: 'bg-[#F5F5F7]',
  recovery: 'bg-[#8E8E93]/70',
};

const CUSTOM_CATEGORY_OPTIONS: {
  id: CustomActivityCategory;
  label: string;
  dotClass: string;
}[] = [
  { id: 'strength', label: 'Strength / Calisthenics', dotClass: 'bg-[#FF5A1F]' },
  { id: 'conditioning', label: 'Conditioning', dotClass: 'bg-[#B8F300]' },
  { id: 'cardio', label: 'Cardio', dotClass: 'bg-[#F5F5F7]' },
  { id: 'recovery', label: 'Recovery', dotClass: 'bg-[#8E8E93]' },
];

const CUSTOM_MUSCLE_TAGS: CustomMuscleTag[] = [
  'Chest',
  'Back',
  'Shoulders',
  'Arms',
  'Core',
  'Legs',
];

const CUSTOM_QUICK_PRESETS: {
  label: string;
  category: CustomActivityCategory;
  durationMin: number;
  muscleTags?: CustomMuscleTag[];
}[] = [
  { label: 'Jump Rope', category: 'conditioning', durationMin: 20, muscleTags: ['Legs', 'Core'] },
  { label: 'Swim', category: 'cardio', durationMin: 30 },
  { label: 'Calisthenics', category: 'strength', durationMin: 35, muscleTags: ['Chest', 'Back', 'Core'] },
  { label: 'Cycling', category: 'cardio', durationMin: 45 },
  { label: 'Mobility', category: 'recovery', durationMin: 20 },
];

function createEmptySchedule(): WeeklyBlueprint {
  return { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [], 0: [] };
}

export function ProgramBuilderModal({
  isOpen,
  initialProgram,
  canDelete,
  onClose,
  onSave,
  onDelete,
}: ProgramBuilderModalProps) {
  const [name, setName] = useState('');
  const [notes, setNotes] = useState('');
  const [schedule, setSchedule] = useState<WeeklyBlueprint>(createEmptySchedule);
  const [selectedWeekday, setSelectedWeekday] = useState<number>(1);
  const [addExerciseForIdx, setAddExerciseForIdx] = useState<number | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (initialProgram) {
      setName(initialProgram.name);
      setNotes(initialProgram.notes);
      const norm = normalizeWeeklyBlueprint(initialProgram.schedule);
      const cloned: WeeklyBlueprint = {};
      for (let d = 0; d < 7; d++) {
        cloned[d] = (norm[d] ?? []).map((item) =>
          item.type === 'lift'
            ? {
                ...item,
                muscleGroups: [...item.muscleGroups],
                exercises: item.exercises.map((e) => ({ ...e })),
              }
            : { ...item }
        );
      }
      setSchedule(cloned);
    } else {
      setName('');
      setNotes('');
      setSchedule(createEmptySchedule());
    }
    setSelectedWeekday(1);
    setAddExerciseForIdx(null);
  }, [isOpen, initialProgram]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && addExerciseForIdx === null) onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, addExerciseForIdx, onClose]);

  if (!isOpen) return null;

  const dayActivities: ProgramScheduledActivity[] = schedule[selectedWeekday] ?? [];
  const isRestDay = dayActivities.length === 0;

  const updateDayActivities = (next: ProgramScheduledActivity[]) => {
    setSchedule((prev) => ({
      ...prev,
      [selectedWeekday]: next,
    }));
  };

  const handleClearToRest = () => {
    updateDayActivities([]);
  };

  const handleToggleType = (type: Exclude<ProgramDayType, 'rest'>) => {
    // Allow stacking multiple Custom entries freely
    if (type === 'custom') {
      updateDayActivities([
        ...dayActivities,
        { type: 'custom', label: 'Mobility', durationMin: 20, category: 'recovery' },
      ]);
      return;
    }

    const exists = dayActivities.some((a) => a.type === type);
    if (exists) {
      updateDayActivities(dayActivities.filter((a) => a.type !== type));
      return;
    }

    if (type === 'lift') {
      const dayLabel =
        ORDERED_WEEKDAYS.find((d) => d.weekday === selectedWeekday)?.label ?? 'DAY';
      const newLift: ProgramLiftDay = {
        type: 'lift',
        workoutId: `custom-lift-${Date.now()}-${selectedWeekday}`,
        title: `Lift Session — ${dayLabel}`,
        shortLabel: 'Lift',
        muscleGroups: [],
        estimatedMinutes: 50,
        exercises: [],
      };
      // Put Lift first so Hero card prioritizes it cleanly
      updateDayActivities([newLift, ...dayActivities]);
      return;
    }

    const defaults = {
      boxing: { label: 'Boxing', detailTag: 'Home Timer' },
      run: { label: 'Run', detailTag: 'Zone 2' },
      basketball: { label: 'Basketball', detailTag: 'Pickup 5v5' },
    };
    updateDayActivities([
      ...dayActivities,
      { type, label: defaults[type].label, detailTag: defaults[type].detailTag },
    ]);
  };

  const updateActivityAt = (idx: number, next: ProgramScheduledActivity) => {
    updateDayActivities(dayActivities.map((item, i) => (i === idx ? next : item)));
  };

  const removeActivityAt = (idx: number) => {
    updateDayActivities(dayActivities.filter((_, i) => i !== idx));
  };

  const updateLiftAt = (idx: number, updater: (slot: ProgramLiftDay) => ProgramLiftDay) => {
    const item = dayActivities[idx];
    if (!item || item.type !== 'lift') return;
    updateActivityAt(idx, updater(item));
  };

  const handleAddExercise = (template: ExerciseTemplate) => {
    if (addExerciseForIdx === null) return;
    updateLiftAt(addExerciseForIdx, (slot) => {
      const nextExercises = [...slot.exercises, { ...template }];
      const muscles = Array.from(new Set(nextExercises.map((e) => e.muscle))).slice(0, 3);
      return { ...slot, exercises: nextExercises, muscleGroups: muscles };
    });
  };

  const handleUpdateExercise = (
    actIdx: number,
    exIdx: number,
    patch: Partial<ExerciseTemplate>
  ) => {
    updateLiftAt(actIdx, (slot) => ({
      ...slot,
      exercises: slot.exercises.map((ex, i) => (i === exIdx ? { ...ex, ...patch } : ex)),
    }));
  };

  const handleMoveExercise = (actIdx: number, exIdx: number, delta: -1 | 1) => {
    updateLiftAt(actIdx, (slot) => {
      const nextIdx = exIdx + delta;
      if (nextIdx < 0 || nextIdx >= slot.exercises.length) return slot;
      const copy = [...slot.exercises];
      const [moved] = copy.splice(exIdx, 1);
      copy.splice(nextIdx, 0, moved);
      return { ...slot, exercises: copy };
    });
  };

  const handleRemoveExercise = (actIdx: number, exIdx: number) => {
    updateLiftAt(actIdx, (slot) => {
      const nextExercises = slot.exercises.filter((_, i) => i !== exIdx);
      return {
        ...slot,
        exercises: nextExercises,
        muscleGroups: Array.from(new Set(nextExercises.map((e) => e.muscle))).slice(0, 3),
      };
    });
  };

  const handleToggleSupersetWithNext = (actIdx: number, exIdx: number) => {
    updateLiftAt(actIdx, (slot) => {
      const current = slot.exercises[exIdx];
      const next = slot.exercises[exIdx + 1];
      if (!current) return slot;

      // If already linked with next, unlink current (or clear group if <= 2 left)
      if (current.supersetGroupId && next && next.supersetGroupId === current.supersetGroupId) {
        const groupId = current.supersetGroupId;
        const nextList = slot.exercises.map((ex, i) =>
          i === exIdx || i === exIdx + 1 ? { ...ex, supersetGroupId: undefined } : ex
        );
        const remainingInGroup = nextList.filter((e) => e.supersetGroupId === groupId).length;
        return {
          ...slot,
          exercises:
            remainingInGroup === 1
              ? nextList.map((e) =>
                  e.supersetGroupId === groupId ? { ...e, supersetGroupId: undefined } : e
                )
              : nextList,
        };
      }

      // If already in a superset (last in group), unlink it
      if (current.supersetGroupId && !next) {
        const groupId = current.supersetGroupId;
        const nextList = slot.exercises.map((ex, i) =>
          i === exIdx ? { ...ex, supersetGroupId: undefined } : ex
        );
        const remaining = nextList.filter((e) => e.supersetGroupId === groupId).length;
        return {
          ...slot,
          exercises:
            remaining === 1
              ? nextList.map((e) =>
                  e.supersetGroupId === groupId ? { ...e, supersetGroupId: undefined } : e
                )
              : nextList,
        };
      }

      if (!next) return slot;

      // Assign group ID: reuse current's or next's, or pick first unused letter A..F
      const used = new Set(
        slot.exercises.map((e) => e.supersetGroupId).filter((g): g is string => Boolean(g))
      );
      const nextLetter =
        ['A', 'B', 'C', 'D', 'E', 'F'].find((l) => !used.has(l)) ?? 'A';
      const targetGroup = current.supersetGroupId ?? next.supersetGroupId ?? nextLetter;

      return {
        ...slot,
        exercises: slot.exercises.map((ex, i) =>
          i === exIdx || i === exIdx + 1 ? { ...ex, supersetGroupId: targetGroup } : ex
        ),
      };
    });
  };

  const handleSave = () => {
    const cleanName = name.trim();
    if (!cleanName) return;

    const tagsSet = new Set<string>();
    for (let d = 0; d < 7; d++) {
      for (const s of schedule[d] ?? []) {
        if (s.type === 'boxing') tagsSet.add('Boxing');
        if (s.type === 'run') tagsSet.add('Running');
        if (s.type === 'basketball') tagsSet.add('Basketball');
        if (s.type === 'lift') tagsSet.add('Strength');
      }
    }
    const focusTags =
      initialProgram?.focusTags.length && initialProgram.name === cleanName
        ? initialProgram.focusTags
        : Array.from(tagsSet).slice(0, 3);

    const now = new Date().toISOString();
    const program: TrainingProgram = {
      id: initialProgram?.id ?? `prog-${Date.now()}`,
      name: cleanName,
      notes: notes.trim(),
      focusTags: focusTags.length > 0 ? focusTags : ['Hybrid'],
      schedule,
      createdAt: initialProgram?.createdAt ?? now,
      updatedAt: now,
    };

    onSave(program);
    onClose();
  };

  const activeDayMeta = ORDERED_WEEKDAYS.find((d) => d.weekday === selectedWeekday);
  const activeLiftForSheet =
    addExerciseForIdx !== null ? dayActivities[addExerciseForIdx] : undefined;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-center bg-[#050506] overflow-hidden animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label={initialProgram ? 'Edit program' : 'New program'}
    >
      <div className="relative w-full max-w-[430px] h-dvh bg-[#0A0A0B] sm:border-x sm:border-[#262629] flex flex-col overflow-hidden animate-sheet-up">
        {/* Sticky Top Bar */}
        <header className="bg-[#0A0A0B] border-b border-[#1C1C1F] pt-[env(safe-area-inset-top)] shrink-0">
          <div className="h-14 px-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-2 py-1.5 rounded-lg text-[13px] font-medium text-[#8E8E93] hover:text-[#F5F5F7] hover:bg-[#141416] transition-colors cursor-pointer"
          >
            Cancel
          </button>

          <h2 className="font-display text-[15.5px] font-bold tracking-tight text-[#F5F5F7]">
            {initialProgram ? 'Edit Program' : 'New Program'}
          </h2>

          <button
            type="button"
            disabled={!name.trim()}
            onClick={handleSave}
            className="h-8 px-3.5 rounded-lg bg-[#FF5A1F] hover:bg-[#ff6d38] disabled:bg-[#262629] disabled:text-[#8E8E93] text-[#0A0A0B] font-semibold text-[12.5px] transition-colors cursor-pointer disabled:cursor-not-allowed"
          >
            Save
          </button>
          </div>
        </header>

        {/* Scrollable Builder Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-4 pb-24 space-y-5">
          {/* Basics */}
          <section className="space-y-3">
            <label className="block">
              <span className="block font-mono text-[10px] tracking-widest uppercase text-[#8E8E93] mb-1.5">
                Program Name
              </span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Hybrid Upper/Lower (4L + 2B)"
                className="w-full h-11 px-3.5 rounded-xl bg-[#141416] border border-[#262629] focus:border-[#FF5A1F] text-[14px] font-semibold text-[#F5F5F7] placeholder:text-[#8E8E93]/45 focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="block font-mono text-[10px] tracking-widest uppercase text-[#8E8E93] mb-1.5">
                Program Notes &amp; Details
              </span>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Prioritize upper chest + explosive footwork for pickup basketball..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#141416] border border-[#262629] focus:border-[#FF5A1F] text-[13px] leading-relaxed text-[#F5F5F7] placeholder:text-[#8E8E93]/45 focus:outline-none resize-none"
              />
            </label>
          </section>

          {/* Weekly Hybrid Scheduler (Mon–Sun) */}
          <section className="space-y-3">
            <span className="block font-mono text-[10px] tracking-widest uppercase text-[#8E8E93]">
              Weekly Hybrid Blueprint
            </span>

            <div className="grid grid-cols-7 gap-1">
              {ORDERED_WEEKDAYS.map(({ weekday, label }) => {
                const acts = schedule[weekday] ?? [];
                const dots = getProgramDayDots(acts);
                const isSelected = weekday === selectedWeekday;
                const isEmpty = acts.length === 0;
                return (
                  <button
                    key={weekday}
                    type="button"
                    onClick={() => setSelectedWeekday(weekday)}
                    className={`py-2 px-0.5 rounded-xl border flex flex-col items-center gap-1.5 transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#1C1C1F] border-[#FF5A1F]/70'
                        : 'bg-[#141416] border-transparent hover:bg-[#1C1C1F]/70'
                    }`}
                  >
                    <span
                      className={`font-mono text-[9px] font-semibold tracking-wider ${
                        isSelected ? 'text-[#F5F5F7]' : 'text-[#8E8E93]'
                      }`}
                    >
                      {label}
                    </span>
                    <div className="h-[6px] flex items-center justify-center gap-[3px]">
                      {dots.length === 0 ? (
                        <span className="w-[4px] h-[4px] rounded-full bg-[#2E2E33]" />
                      ) : (
                        dots.map((dot) => (
                          <span
                            key={dot}
                            className={`w-[5px] h-[5px] rounded-full ${DOT_CLASS[dot]}`}
                          />
                        ))
                      )}
                    </div>
                    <span
                      className={`text-[9.5px] font-medium leading-none text-center truncate w-full px-0.5 ${
                        isEmpty ? 'text-[#8E8E93]/70' : 'text-[#F5F5F7]'
                      }`}
                    >
                      {getCompactProgramDayLabel(acts)}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Active Day Multi-Select Editor */}
            <div className="bg-[#141416] rounded-2xl p-3.5 space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10.5px] font-semibold tracking-widest uppercase text-[#F5F5F7]">
                  {activeDayMeta?.label} Sessions
                </span>
                <span className="font-mono text-[10px] text-[#8E8E93]">
                  {isRestDay ? 'Rest Day' : `${dayActivities.length} stacked`}
                </span>
              </div>

              {/* Multi-select chips + Rest clear */}
              <div className="flex flex-wrap gap-1.5">
                {MULTI_DAY_TYPES.map((dt) => {
                  const active =
                    dt.id !== 'custom' && dayActivities.some((a) => a.type === dt.id);
                  return (
                    <button
                      key={dt.id}
                      type="button"
                      onClick={() => handleToggleType(dt.id)}
                      aria-pressed={active}
                      className={`h-8 px-2.5 rounded-lg inline-flex items-center gap-1.5 text-[11.5px] font-medium transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#262629] text-[#F5F5F7] ring-1 ring-[#F5F5F7]/25'
                          : 'bg-[#0A0A0B] text-[#8E8E93] hover:text-[#F5F5F7]'
                      }`}
                    >
                      {dt.id !== 'custom' && (
                        <span className={`w-1.5 h-1.5 rounded-full ${dt.dotClass}`} />
                      )}
                      <span>{dt.label}</span>
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={handleClearToRest}
                  aria-pressed={isRestDay}
                  className={`h-8 px-2.5 rounded-lg inline-flex items-center gap-1.5 text-[11.5px] font-medium transition-colors cursor-pointer ${
                    isRestDay
                      ? 'bg-[#262629] text-[#F5F5F7] ring-1 ring-[#F5F5F7]/20'
                      : 'bg-[#0A0A0B] text-[#8E8E93] hover:text-[#F5F5F7]'
                  }`}
                >
                  <span>Rest</span>
                </button>
              </div>

              {/* Empty Rest State */}
              {isRestDay && (
                <p className="text-[12.5px] text-[#8E8E93] py-1">
                  Recovery day. Tap one or more chips above to stack sessions.
                </p>
              )}

              {/* Stacked Editors for Each Scheduled Activity */}
              <div className="space-y-3">
                {dayActivities.map((slot, actIdx) => {
                  if (slot.type === 'boxing' || slot.type === 'run' || slot.type === 'basketball') {
                    return (
                      <div
                        key={`${slot.type}-${actIdx}`}
                        className="bg-[#0A0A0B] rounded-xl p-3 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#F5F5F7]">
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                slot.type === 'boxing' ? 'bg-[#B8F300]' : 'bg-[#F5F5F7]'
                              }`}
                            />
                            <span>{slot.type}</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => removeActivityAt(actIdx)}
                            aria-label={`Remove ${slot.label}`}
                            className="p-1 -m-1 text-[#8E8E93] hover:text-[#FF5A1F] cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <input
                          type="text"
                          value={slot.label}
                          onChange={(e) =>
                            updateActivityAt(actIdx, { ...slot, label: e.target.value })
                          }
                          className="w-full h-9 px-3 rounded-lg bg-[#141416] text-[13px] text-[#F5F5F7] focus:outline-none focus:ring-1 focus:ring-[#FF5A1F]"
                        />

                        <div className="flex flex-wrap gap-1.5">
                          {DETAIL_TAG_PRESETS[slot.type].map((tag) => {
                            const active = slot.detailTag === tag;
                            return (
                              <button
                                key={tag}
                                type="button"
                                onClick={() =>
                                  updateActivityAt(actIdx, { ...slot, detailTag: tag })
                                }
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                                  active
                                    ? slot.type === 'boxing'
                                      ? 'bg-[#B8F300]/15 text-[#B8F300]'
                                      : 'bg-[#F5F5F7]/15 text-[#F5F5F7]'
                                    : 'bg-[#141416] text-[#8E8E93] hover:text-[#F5F5F7]'
                                }`}
                              >
                                {tag}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  }

                  if (slot.type === 'custom') {
                    const slotCat: CustomActivityCategory = slot.category ?? 'cardio';
                    const slotDot = DOT_CLASS[categoryToDotKind(slotCat)];
                    const supportsMuscles =
                      slotCat === 'strength' || slotCat === 'conditioning';
                    const activeMuscles = slot.muscleTags ?? [];

                    return (
                      <div
                        key={`custom-${actIdx}`}
                        className="bg-[#0A0A0B] rounded-xl p-3 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#F5F5F7]">
                            <span className={`w-1.5 h-1.5 rounded-full ${slotDot}`} />
                            <span>Custom Activity</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => removeActivityAt(actIdx)}
                            aria-label={`Remove ${slot.label}`}
                            className="p-1 -m-1 text-[#8E8E93] hover:text-[#FF5A1F] cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {/* One-tap quick presets */}
                        <div className="flex flex-wrap gap-1.5">
                          {CUSTOM_QUICK_PRESETS.map((preset) => {
                            const active =
                              slot.label.trim().toLowerCase() === preset.label.toLowerCase();
                            return (
                              <button
                                key={preset.label}
                                type="button"
                                onClick={() =>
                                  updateActivityAt(actIdx, {
                                    ...slot,
                                    label: preset.label,
                                    durationMin: preset.durationMin,
                                    category: preset.category,
                                    muscleTags: preset.muscleTags ? [...preset.muscleTags] : undefined,
                                  })
                                }
                                className={`px-2 py-1 rounded-lg text-[10.5px] font-medium transition-colors cursor-pointer ${
                                  active
                                    ? 'bg-[#262629] text-[#F5F5F7] ring-1 ring-[#F5F5F7]/25'
                                    : 'bg-[#141416] text-[#8E8E93] hover:text-[#F5F5F7]'
                                }`}
                              >
                                {preset.label}
                              </button>
                            );
                          })}
                        </div>

                        <div className="grid grid-cols-[1fr_84px] gap-2">
                          <input
                            type="text"
                            value={slot.label}
                            onChange={(e) =>
                              updateActivityAt(actIdx, { ...slot, label: e.target.value })
                            }
                            placeholder="Mobility, Pickleball..."
                            className="w-full h-9 px-3 rounded-lg bg-[#141416] text-[13px] text-[#F5F5F7] placeholder:text-[#8E8E93]/45 focus:outline-none focus:ring-1 focus:ring-[#FF5A1F]"
                          />
                          <div className="h-9 px-2 rounded-lg bg-[#141416] flex items-center gap-1">
                            <input
                              type="number"
                              inputMode="numeric"
                              min="0"
                              value={slot.durationMin ?? ''}
                              onChange={(e) =>
                                updateActivityAt(actIdx, {
                                  ...slot,
                                  durationMin: e.target.value
                                    ? Math.max(0, Number(e.target.value))
                                    : undefined,
                                })
                              }
                              placeholder="30"
                              aria-label="Duration in minutes"
                              className="w-full bg-transparent text-center tabular-mono text-[13px] text-[#F5F5F7] focus:outline-none"
                            />
                            <span className="font-mono text-[10px] text-[#8E8E93]">m</span>
                          </div>
                        </div>

                        {/* 4-pill Category selector */}
                        <div className="grid grid-cols-2 gap-1.5">
                          {CUSTOM_CATEGORY_OPTIONS.map((opt) => {
                            const active = slotCat === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() =>
                                  updateActivityAt(actIdx, {
                                    ...slot,
                                    category: opt.id,
                                    muscleTags:
                                      opt.id === 'strength' || opt.id === 'conditioning'
                                        ? slot.muscleTags
                                        : undefined,
                                  })
                                }
                                aria-pressed={active}
                                className={`h-8 px-2 rounded-lg flex items-center gap-1.5 text-[10.5px] font-medium transition-colors cursor-pointer ${
                                  active
                                    ? 'bg-[#262629] text-[#F5F5F7] ring-1 ring-[#F5F5F7]/25'
                                    : 'bg-[#141416] text-[#8E8E93] hover:text-[#F5F5F7]'
                                }`}
                              >
                                <span className={`w-1.5 h-1.5 rounded-full ${opt.dotClass} shrink-0`} />
                                <span className="truncate">{opt.label}</span>
                              </button>
                            );
                          })}
                        </div>

                        {/* Conditional Muscle Tags */}
                        {supportsMuscles && (
                          <div className="flex flex-wrap gap-1.5">
                            {CUSTOM_MUSCLE_TAGS.map((tag) => {
                              const active = activeMuscles.includes(tag);
                              return (
                                <button
                                  key={tag}
                                  type="button"
                                  onClick={() => {
                                    const nextTags = active
                                      ? activeMuscles.filter((t) => t !== tag)
                                      : [...activeMuscles, tag];
                                    updateActivityAt(actIdx, {
                                      ...slot,
                                      muscleTags: nextTags.length > 0 ? nextTags : undefined,
                                    });
                                  }}
                                  aria-pressed={active}
                                  className={`px-2 py-1 rounded-md text-[10.5px] font-medium transition-colors cursor-pointer ${
                                    active
                                      ? slotCat === 'strength'
                                        ? 'bg-[#FF5A1F]/15 text-[#FF5A1F]'
                                        : 'bg-[#B8F300]/15 text-[#B8F300]'
                                      : 'bg-[#141416] text-[#8E8E93] hover:text-[#F5F5F7]'
                                  }`}
                                >
                                  {tag}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  }

                  // Lift Workout Editor
                  if (slot.type !== 'lift') return null;
                  return (
                    <div
                      key={slot.workoutId}
                      className="space-y-3 pt-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#F5F5F7]">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#FF5A1F]" />
                          <span>Lift Workout</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => removeActivityAt(actIdx)}
                          aria-label="Remove lift workout"
                          className="p-1 -m-1 text-[#8E8E93] hover:text-[#FF5A1F] cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="grid grid-cols-[1fr_84px] gap-2">
                        <label className="block">
                          <span className="block font-mono text-[10px] tracking-wider uppercase text-[#8E8E93] mb-1">
                            Workout Title
                          </span>
                          <input
                            type="text"
                            value={slot.title}
                            onChange={(e) =>
                              updateLiftAt(actIdx, (s) => ({ ...s, title: e.target.value }))
                            }
                            className="w-full h-9 px-3 rounded-lg bg-[#0A0A0B] text-[13px] font-medium text-[#F5F5F7] focus:outline-none focus:ring-1 focus:ring-[#FF5A1F]"
                          />
                        </label>
                        <label className="block">
                          <span className="block font-mono text-[10px] tracking-wider uppercase text-[#8E8E93] mb-1">
                            Pill Tag
                          </span>
                          <input
                            type="text"
                            value={slot.shortLabel}
                            onChange={(e) =>
                              updateLiftAt(actIdx, (s) => ({
                                ...s,
                                shortLabel: e.target.value.slice(0, 10),
                              }))
                            }
                            placeholder="Upper"
                            className="w-full h-9 px-2.5 rounded-lg bg-[#0A0A0B] text-[12px] font-mono text-[#F5F5F7] focus:outline-none focus:ring-1 focus:ring-[#FF5A1F]"
                          />
                        </label>
                      </div>

                      <div className="space-y-2.5">
                        <div className="space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="font-mono text-[10px] tracking-wider uppercase text-[#8E8E93]">
                              Exercises ({slot.exercises.length})
                            </span>
                            <span className="font-mono text-[10px] text-[#8E8E93]">
                              ~{slot.estimatedMinutes} min
                            </span>
                          </div>
                          <p className="text-[11px] text-[#8E8E93]/85 leading-snug">
                            Progression: Standard (bump weight when all sets hit max reps) · Dynamic (per-set progression)
                          </p>
                        </div>

                        {slot.exercises.length === 0 ? (
                          <p className="text-[12px] text-[#8E8E93] bg-[#0A0A0B] rounded-xl px-3 py-3 text-center">
                            No exercises yet. Tap + Add Exercise below.
                          </p>
                        ) : (
                          <div className="space-y-2">
                            {slot.exercises.map((ex, exIdx) => {
                              const prevEx = exIdx > 0 ? slot.exercises[exIdx - 1] : undefined;
                              const nextEx = slot.exercises[exIdx + 1];
                              const inSuperset = Boolean(ex.supersetGroupId);
                              const isGroupStart =
                                inSuperset && prevEx?.supersetGroupId !== ex.supersetGroupId;
                              const isLinkedToNext =
                                inSuperset && nextEx?.supersetGroupId === ex.supersetGroupId;

                              return (
                                <div key={`${ex.id}-${exIdx}`} className="space-y-1">
                                  {isGroupStart && (
                                    <span className="inline-block font-mono text-[9.5px] font-bold tracking-widest uppercase text-[#FF5A1F] pl-2 pt-1">
                                      Superset {ex.supersetGroupId}
                                    </span>
                                  )}
                                  <div
                                    className={`bg-[#0A0A0B] rounded-xl p-3 space-y-2.5 ${
                                      inSuperset
                                        ? 'border-l-2 border-l-[#FF5A1F] rounded-l-md'
                                        : ''
                                    }`}
                                  >
                                    <div className="flex items-start justify-between gap-2">
                                      <div className="min-w-0">
                                        <p className="text-[13.5px] font-semibold text-[#F5F5F7] truncate">
                                          {ex.name}
                                        </p>
                                        <p className="font-mono text-[10px] uppercase tracking-wider text-[#8E8E93] mt-0.5">
                                          {ex.muscle} · {ex.equipment}
                                        </p>
                                      </div>

                                      <div className="flex items-center gap-0.5 shrink-0">
                                        {(nextEx || inSuperset) && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              handleToggleSupersetWithNext(actIdx, exIdx)
                                            }
                                            aria-label={
                                              isLinkedToNext
                                                ? `Unlink ${ex.name} superset`
                                                : `Link ${ex.name} as superset with next exercise`
                                            }
                                            title={
                                              isLinkedToNext
                                                ? `Unlink Superset ${ex.supersetGroupId}`
                                                : 'Link Superset with next exercise'
                                            }
                                            className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                                              inSuperset
                                                ? 'bg-[#FF5A1F]/15 text-[#FF5A1F]'
                                                : 'hover:bg-[#1C1C1F] text-[#8E8E93] hover:text-[#F5F5F7]'
                                            }`}
                                          >
                                            <Link2 className="w-3.5 h-3.5" />
                                          </button>
                                        )}
                                        <button
                                          type="button"
                                          disabled={exIdx === 0}
                                          onClick={() => handleMoveExercise(actIdx, exIdx, -1)}
                                          aria-label={`Move ${ex.name} up`}
                                          className="w-7 h-7 rounded-lg hover:bg-[#1C1C1F] disabled:opacity-25 flex items-center justify-center text-[#8E8E93] hover:text-[#F5F5F7] cursor-pointer"
                                        >
                                          <ChevronUp className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          disabled={exIdx === slot.exercises.length - 1}
                                          onClick={() => handleMoveExercise(actIdx, exIdx, 1)}
                                          aria-label={`Move ${ex.name} down`}
                                          className="w-7 h-7 rounded-lg hover:bg-[#1C1C1F] disabled:opacity-25 flex items-center justify-center text-[#8E8E93] hover:text-[#F5F5F7] cursor-pointer"
                                        >
                                          <ChevronDown className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleRemoveExercise(actIdx, exIdx)}
                                          aria-label={`Remove ${ex.name}`}
                                          className="w-7 h-7 rounded-lg hover:bg-[#FF5A1F]/15 flex items-center justify-center text-[#8E8E93] hover:text-[#FF5A1F] cursor-pointer"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                                      <div className="h-8 inline-flex items-center gap-1 bg-[#1C1C1F] rounded-lg px-1.5">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleUpdateExercise(actIdx, exIdx, {
                                              targetSets: Math.max(1, ex.targetSets - 1),
                                            })
                                          }
                                          aria-label="Decrease sets"
                                          className="w-5 h-5 flex items-center justify-center text-[#8E8E93] hover:text-[#F5F5F7] cursor-pointer"
                                        >
                                          <Minus className="w-3 h-3" />
                                        </button>
                                        <span className="tabular-mono font-semibold text-[#F5F5F7] px-1">
                                          {ex.targetSets} sets
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleUpdateExercise(actIdx, exIdx, {
                                              targetSets: Math.min(10, ex.targetSets + 1),
                                            })
                                          }
                                          aria-label="Increase sets"
                                          className="w-5 h-5 flex items-center justify-center text-[#8E8E93] hover:text-[#F5F5F7] cursor-pointer"
                                        >
                                          <Plus className="w-3 h-3" />
                                        </button>
                                      </div>

                                      <div className="h-8 inline-flex items-center gap-1 bg-[#1C1C1F] rounded-lg px-2">
                                        <input
                                          type="number"
                                          inputMode="numeric"
                                          min="1"
                                          value={ex.repRange[0]}
                                          onChange={(e) => {
                                            const min = Math.max(1, Number(e.target.value) || 1);
                                            handleUpdateExercise(actIdx, exIdx, {
                                              repRange: [min, Math.max(min, ex.repRange[1])],
                                            });
                                          }}
                                          aria-label="Minimum reps"
                                          className="w-6 bg-transparent text-center tabular-mono font-semibold text-[#F5F5F7] focus:outline-none"
                                        />
                                        <span className="text-[#8E8E93]">–</span>
                                        <input
                                          type="number"
                                          inputMode="numeric"
                                          min="1"
                                          value={ex.repRange[1]}
                                          onChange={(e) => {
                                            const max = Math.max(
                                              ex.repRange[0],
                                              Number(e.target.value) || ex.repRange[0]
                                            );
                                            handleUpdateExercise(actIdx, exIdx, {
                                              repRange: [ex.repRange[0], max],
                                            });
                                          }}
                                          aria-label="Maximum reps"
                                          className="w-6 bg-transparent text-center tabular-mono font-semibold text-[#F5F5F7] focus:outline-none"
                                        />
                                        <span className="text-[10px] text-[#8E8E93] ml-0.5">
                                          reps
                                        </span>
                                      </div>

                                      <div className="h-8 inline-flex items-center bg-[#1C1C1F] rounded-lg p-0.5">
                                        {(['kg', 'lb'] as const).map((u) => {
                                          const active = (ex.defaultUnit ?? 'kg') === u;
                                          return (
                                            <button
                                              key={u}
                                              type="button"
                                              onClick={() =>
                                                handleUpdateExercise(actIdx, exIdx, {
                                                  defaultUnit: u,
                                                })
                                              }
                                              className={`h-7 px-2 rounded-md uppercase text-[10px] cursor-pointer ${
                                                active
                                                  ? 'bg-[#2E2E33] text-[#F5F5F7] font-bold'
                                                  : 'text-[#8E8E93] hover:text-[#F5F5F7]'
                                              }`}
                                            >
                                              {u}
                                            </button>
                                          );
                                        })}
                                      </div>

                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleUpdateExercise(actIdx, exIdx, {
                                            progressionMode:
                                              (ex.progressionMode ?? 'standard_dp') ===
                                              'standard_dp'
                                                ? 'dynamic_dp'
                                                : 'standard_dp',
                                          })
                                        }
                                        title="Toggle between Standard and Dynamic Double Progression"
                                        className={`h-8 px-2.5 rounded-lg text-[11px] font-medium cursor-pointer transition-colors ${
                                          (ex.progressionMode ?? 'standard_dp') === 'dynamic_dp'
                                            ? 'bg-[#B8F300]/12 text-[#B8F300]'
                                            : 'bg-[#1C1C1F] text-[#F5F5F7] hover:bg-[#262629]'
                                        }`}
                                      >
                                        {(ex.progressionMode ?? 'standard_dp') === 'dynamic_dp'
                                          ? 'Dynamic'
                                          : 'Standard'}
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() => setAddExerciseForIdx(actIdx)}
                          className="w-full h-10 rounded-xl border border-dashed border-[#262629] hover:border-[#8E8E93]/60 text-[12.5px] font-medium text-[#8E8E93] hover:text-[#F5F5F7] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Exercise</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {initialProgram && canDelete && onDelete && (
            <button
              type="button"
              onClick={() => {
                onDelete(initialProgram.id);
                onClose();
              }}
              className="w-full h-10 rounded-xl bg-[#141416] hover:bg-[#FF5A1F]/12 text-[#FF5A1F] text-[13px] font-medium transition-colors cursor-pointer"
            >
              Delete Program
            </button>
          )}
        </div>

        <AddExerciseSheet
          isOpen={addExerciseForIdx !== null}
          existingExerciseIds={
            activeLiftForSheet?.type === 'lift'
              ? activeLiftForSheet.exercises.map((e) => e.id)
              : []
          }
          onClose={() => setAddExerciseForIdx(null)}
          onSelectExercise={handleAddExercise}
        />
      </div>
    </div>
  );
}
