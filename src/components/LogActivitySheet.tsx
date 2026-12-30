import { useEffect, useState } from 'react';
import { ArrowUpRight, Plus, Timer, X } from 'lucide-react';
import type {
  ActivityType,
  BoxingTag,
  CalendarDotKind,
  CustomActivityCategory,
  CustomMuscleTag,
  DateKey,
  EffortLevel,
  NewActivityInput,
  RunTag,
} from '../types/rep';
import { categoryToDotKind } from '../data/programs';
import { formatShortDateLabel } from '../utils/dates';

interface LogActivitySheetProps {
  isOpen: boolean;
  selectedDate: DateKey;
  onClose: () => void;
  onSave: (input: NewActivityInput) => void;
  onOpenBoxingTimer: () => void;
}

const ACTIVITY_TYPES: { id: ActivityType; label: string; dotColor: string }[] = [
  { id: 'boxing', label: 'Boxing', dotColor: 'bg-[#B8F300]' },
  { id: 'run', label: 'Run', dotColor: 'bg-[#F5F5F7]' },
  { id: 'basketball', label: 'Basketball', dotColor: 'bg-[#F5F5F7]' },
  { id: 'extra_lift', label: 'Extra Lift', dotColor: 'bg-[#FF5A1F]' },
];

const BOXING_TAGS: BoxingTag[] = ['Bag Work', 'Mitts', 'Sparring', 'Conditioning'];
const RUN_TAGS: RunTag[] = ['Zone 2', 'Intervals', 'Roadwork'];
const EFFORT_LEVELS: EffortLevel[] = ['Easy', 'Moderate', 'Hard'];

const CUSTOM_CATEGORY_OPTIONS: {
  id: CustomActivityCategory;
  label: string;
  dotColor: CalendarDotKind;
  dotClass: string;
}[] = [
  { id: 'strength', label: 'Strength / Calisthenics', dotColor: 'lift', dotClass: 'bg-[#FF5A1F]' },
  { id: 'conditioning', label: 'Conditioning', dotColor: 'conditioning', dotClass: 'bg-[#B8F300]' },
  { id: 'cardio', label: 'Cardio', dotColor: 'cardio', dotClass: 'bg-[#F5F5F7]' },
  { id: 'recovery', label: 'Recovery', dotColor: 'recovery', dotClass: 'bg-[#8E8E93]' },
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
  durationMin: string;
  muscleTags?: CustomMuscleTag[];
}[] = [
  { label: 'Jump Rope', category: 'conditioning', durationMin: '20', muscleTags: ['Legs', 'Core'] },
  { label: 'Swim', category: 'cardio', durationMin: '30' },
  { label: 'Calisthenics', category: 'strength', durationMin: '35', muscleTags: ['Chest', 'Back', 'Core'] },
  { label: 'Cycling', category: 'cardio', durationMin: '45' },
  { label: 'Mobility', category: 'recovery', durationMin: '20' },
];

export function LogActivitySheet({
  isOpen,
  selectedDate,
  onClose,
  onSave,
  onOpenBoxingTimer,
}: LogActivitySheetProps) {
  const [type, setType] = useState<ActivityType>('boxing');

  // Boxing state
  const [boxingTags, setBoxingTags] = useState<BoxingTag[]>(['Bag Work']);
  const [boxingDuration, setBoxingDuration] = useState('45');
  const [boxingRounds, setBoxingRounds] = useState('');
  const [boxingEffort, setBoxingEffort] = useState<EffortLevel>('Moderate');

  // Run state
  const [runDistance, setRunDistance] = useState('');
  const [runDuration, setRunDuration] = useState('');
  const [runAvgHr, setRunAvgHr] = useState('');
  const [runTag, setRunTag] = useState<RunTag>('Zone 2');

  // Basketball state
  const [bballDuration, setBballDuration] = useState('60');
  const [bballEffort, setBballEffort] = useState<EffortLevel>('Hard');

  // Extra lift state
  const [liftTitle, setLiftTitle] = useState('');
  const [liftDuration, setLiftDuration] = useState('35');

  // Custom activity state
  const [customTitle, setCustomTitle] = useState('');
  const [customDuration, setCustomDuration] = useState('45');
  const [customEffort, setCustomEffort] = useState<EffortLevel>('Moderate');
  const [customCategory, setCustomCategory] = useState<CustomActivityCategory>('cardio');
  const [customMuscleTags, setCustomMuscleTags] = useState<CustomMuscleTag[]>([]);

  // Shared note
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setType('boxing');
    setBoxingTags(['Bag Work']);
    setBoxingDuration('45');
    setBoxingRounds('');
    setBoxingEffort('Moderate');
    setRunDistance('');
    setRunDuration('');
    setRunAvgHr('');
    setRunTag('Zone 2');
    setBballDuration('60');
    setBballEffort('Hard');
    setLiftTitle('');
    setLiftDuration('35');
    setCustomTitle('');
    setCustomDuration('45');
    setCustomEffort('Moderate');
    setCustomCategory('cardio');
    setCustomMuscleTags([]);
    setNote('');
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const toggleBoxingTag = (tag: BoxingTag) => {
    setBoxingTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const canSubmit = (): boolean => {
    switch (type) {
      case 'boxing':
        return (
          boxingTags.length > 0 ||
          Number(boxingDuration) > 0 ||
          Number(boxingRounds) > 0
        );
      case 'run':
        return Number(runDistance) > 0 && Number(runDuration) > 0;
      case 'basketball':
        return Number(bballDuration) > 0;
      case 'extra_lift':
        return liftTitle.trim().length > 0 && Number(liftDuration) > 0;
      case 'custom':
        return customTitle.trim().length > 0 && Number(customDuration) > 0;
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit()) return;
    const cleanNote = note.trim() || undefined;

    if (type === 'boxing') {
      onSave({
        type: 'boxing',
        date: selectedDate,
        tags: boxingTags,
        durationMin: Number(boxingDuration) > 0 ? Math.round(Number(boxingDuration)) : undefined,
        rounds: Number(boxingRounds) > 0 ? Math.round(Number(boxingRounds)) : undefined,
        effort: boxingEffort,
        note: cleanNote,
      });
    } else if (type === 'run') {
      onSave({
        type: 'run',
        date: selectedDate,
        tag: runTag,
        distanceKm: Math.round(Number(runDistance) * 100) / 100,
        durationMin: Math.round(Number(runDuration)),
        avgHr: Number(runAvgHr) > 0 ? Math.round(Number(runAvgHr)) : undefined,
        note: cleanNote,
      });
    } else if (type === 'basketball') {
      onSave({
        type: 'basketball',
        date: selectedDate,
        durationMin: Math.round(Number(bballDuration)),
        effort: bballEffort,
        note: cleanNote,
      });
    } else if (type === 'extra_lift') {
      onSave({
        type: 'extra_lift',
        date: selectedDate,
        title: liftTitle.trim(),
        durationMin: Math.round(Number(liftDuration)),
        note: cleanNote,
      });
    } else {
      const supportsMuscles =
        customCategory === 'strength' || customCategory === 'conditioning';
      onSave({
        type: 'custom',
        date: selectedDate,
        title: customTitle.trim(),
        durationMin: Math.round(Number(customDuration)),
        effort: customEffort,
        dotColor: categoryToDotKind(customCategory),
        category: customCategory,
        muscleTags:
          supportsMuscles && customMuscleTags.length > 0
            ? customMuscleTags
            : undefined,
        note: cleanNote,
      });
    }

    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-[2px] animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="log-activity-title"
    >
      <div
        className="w-full max-w-[430px] max-h-[90dvh] overflow-y-auto bg-[#141416] border-t sm:border-x border-[#262629] rounded-t-2xl p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag handle */}
        <div className="w-10 h-1 rounded-full bg-[#262629] mx-auto mb-4" aria-hidden="true" />

        {/* Header */}
        <div className="flex items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2.5">
            <h2
              id="log-activity-title"
              className="font-display text-[18px] font-bold tracking-tight text-[#F5F5F7]"
            >
              Log Activity
            </h2>
            <span className="px-2 py-0.5 rounded-md bg-[#1C1C1F] border border-[#262629] font-mono text-[10px] tracking-wider text-[#8E8E93]">
              {formatShortDateLabel(selectedDate)}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close log activity sheet"
            className="w-8 h-8 rounded-full bg-[#1C1C1F] border border-[#262629] flex items-center justify-center text-[#8E8E93] hover:text-[#F5F5F7] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* 4-way type selector + compact 5th Custom Activity option */}
          <div className="space-y-2" role="radiogroup" aria-label="Activity type">
            <div className="grid grid-cols-2 gap-2">
              {ACTIVITY_TYPES.map((item) => {
                const active = type === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setType(item.id)}
                    aria-pressed={active}
                    className={`h-10 px-3 rounded-xl border flex items-center gap-2 text-[13px] font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#1C1C1F] border-[#F5F5F7]/35 text-[#F5F5F7]'
                        : 'bg-[#0A0A0B] border-[#262629] text-[#8E8E93] hover:text-[#F5F5F7]'
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${item.dotColor} ${
                        active ? 'opacity-100' : 'opacity-45'
                      }`}
                    />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setType('custom')}
              aria-pressed={type === 'custom'}
              className={`w-full h-9 px-3 rounded-xl border flex items-center justify-center gap-1.5 text-[12.5px] font-medium transition-colors cursor-pointer ${
                type === 'custom'
                  ? 'bg-[#1C1C1F] border-[#F5F5F7]/35 text-[#F5F5F7]'
                  : 'bg-[#0A0A0B] border-dashed border-[#262629] text-[#8E8E93] hover:text-[#F5F5F7] hover:border-[#8E8E93]/60'
              }`}
            >
              {type === 'custom' ? (
                <span
                  className={`w-2 h-2 rounded-full ${
                    CUSTOM_CATEGORY_OPTIONS.find((d) => d.id === customCategory)?.dotClass ??
                    'bg-[#F5F5F7]'
                  }`}
                />
              ) : (
                <Plus className="w-3.5 h-3.5" />
              )}
              <span>Custom Activity</span>
            </button>
          </div>

          {/* Boxing fields */}
          {type === 'boxing' && (
            <div className="space-y-3.5">
              <button
                type="button"
                onClick={onOpenBoxingTimer}
                className="w-full h-10 px-3 rounded-xl bg-[#0A0A0B] border border-[#262629] hover:border-[#B8F300]/50 flex items-center justify-between gap-2 transition-colors cursor-pointer"
              >
                <span className="inline-flex items-center gap-2 text-[12.5px] font-medium text-[#F5F5F7]">
                  <Timer className="w-3.5 h-3.5 text-[#B8F300]" />
                  <span>Open Boxing Timer</span>
                </span>
                <span className="inline-flex items-center gap-1 font-mono text-[10px] tracking-wider text-[#B8F300]/85">
                  <span>TIMER</span>
                  <ArrowUpRight className="w-3 h-3" />
                </span>
              </button>

              <div>
                <span className="block font-mono text-[10px] tracking-wider uppercase text-[#8E8E93] mb-2">
                  Session Focus
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {BOXING_TAGS.map((tag) => {
                    const active = boxingTags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => toggleBoxingTag(tag)}
                        aria-pressed={active}
                        className={`px-3 py-1.5 rounded-lg border text-[12px] font-medium transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#B8F300]/12 border-[#B8F300]/60 text-[#B8F300]'
                            : 'bg-[#0A0A0B] border-[#262629] text-[#8E8E93] hover:text-[#F5F5F7]'
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="block">
                  <span className="block font-mono text-[10px] tracking-wider uppercase text-[#8E8E93] mb-1.5">
                    Duration (min)
                  </span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min="0"
                    placeholder="45"
                    value={boxingDuration}
                    onChange={(e) => setBoxingDuration(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-[#0A0A0B] border border-[#262629] focus:border-[#FF5A1F] tabular-mono text-[14px] text-[#F5F5F7] placeholder:text-[#8E8E93]/50 focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="block font-mono text-[10px] tracking-wider uppercase text-[#8E8E93] mb-1.5">
                    Rounds (opt)
                  </span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min="0"
                    placeholder="8"
                    value={boxingRounds}
                    onChange={(e) => setBoxingRounds(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-[#0A0A0B] border border-[#262629] focus:border-[#FF5A1F] tabular-mono text-[14px] text-[#F5F5F7] placeholder:text-[#8E8E93]/50 focus:outline-none"
                  />
                </label>
              </div>

              <div>
                <span className="block font-mono text-[10px] tracking-wider uppercase text-[#8E8E93] mb-1.5">
                  Effort
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {EFFORT_LEVELS.map((level) => {
                    const active = boxingEffort === level;
                    return (
                      <button
                        key={level}
                        type="button"
                        onClick={() => setBoxingEffort(level)}
                        className={`h-9 rounded-lg border text-[12px] font-medium transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#1C1C1F] border-[#F5F5F7]/35 text-[#F5F5F7]'
                            : 'bg-[#0A0A0B] border-[#262629] text-[#8E8E93] hover:text-[#F5F5F7]'
                        }`}
                      >
                        {level}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Run fields */}
          {type === 'run' && (
            <div className="space-y-3.5">
              <div className="grid grid-cols-3 gap-2">
                <label className="block">
                  <span className="block font-mono text-[10px] tracking-wider uppercase text-[#8E8E93] mb-1.5">
                    Dist (km)
                  </span>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.1"
                    min="0"
                    placeholder="5.0"
                    value={runDistance}
                    onChange={(e) => setRunDistance(e.target.value)}
                    className="w-full h-10 px-2.5 rounded-xl bg-[#0A0A0B] border border-[#262629] focus:border-[#FF5A1F] tabular-mono text-[14px] text-[#F5F5F7] placeholder:text-[#8E8E93]/50 focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="block font-mono text-[10px] tracking-wider uppercase text-[#8E8E93] mb-1.5">
                    Time (min)
                  </span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min="0"
                    placeholder="30"
                    value={runDuration}
                    onChange={(e) => setRunDuration(e.target.value)}
                    className="w-full h-10 px-2.5 rounded-xl bg-[#0A0A0B] border border-[#262629] focus:border-[#FF5A1F] tabular-mono text-[14px] text-[#F5F5F7] placeholder:text-[#8E8E93]/50 focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="block font-mono text-[10px] tracking-wider uppercase text-[#8E8E93] mb-1.5">
                    Avg HR
                  </span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min="0"
                    placeholder="148"
                    value={runAvgHr}
                    onChange={(e) => setRunAvgHr(e.target.value)}
                    className="w-full h-10 px-2.5 rounded-xl bg-[#0A0A0B] border border-[#262629] focus:border-[#FF5A1F] tabular-mono text-[14px] text-[#F5F5F7] placeholder:text-[#8E8E93]/50 focus:outline-none"
                  />
                </label>
              </div>

              <div>
                <span className="block font-mono text-[10px] tracking-wider uppercase text-[#8E8E93] mb-1.5">
                  Run Type
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {RUN_TAGS.map((tag) => {
                    const active = runTag === tag;
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => setRunTag(tag)}
                        className={`h-9 rounded-lg border text-[12px] font-medium transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#1C1C1F] border-[#F5F5F7]/35 text-[#F5F5F7]'
                            : 'bg-[#0A0A0B] border-[#262629] text-[#8E8E93] hover:text-[#F5F5F7]'
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Basketball fields */}
          {type === 'basketball' && (
            <div className="space-y-3.5">
              <label className="block">
                <span className="block font-mono text-[10px] tracking-wider uppercase text-[#8E8E93] mb-1.5">
                  Duration (min)
                </span>
                <input
                  type="number"
                  inputMode="numeric"
                  min="0"
                  placeholder="60"
                  value={bballDuration}
                  onChange={(e) => setBballDuration(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-[#0A0A0B] border border-[#262629] focus:border-[#FF5A1F] tabular-mono text-[14px] text-[#F5F5F7] placeholder:text-[#8E8E93]/50 focus:outline-none"
                />
              </label>

              <div>
                <span className="block font-mono text-[10px] tracking-wider uppercase text-[#8E8E93] mb-1.5">
                  Effort
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {EFFORT_LEVELS.map((level) => {
                    const active = bballEffort === level;
                    return (
                      <button
                        key={level}
                        type="button"
                        onClick={() => setBballEffort(level)}
                        className={`h-9 rounded-lg border text-[12px] font-medium transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#1C1C1F] border-[#F5F5F7]/35 text-[#F5F5F7]'
                            : 'bg-[#0A0A0B] border-[#262629] text-[#8E8E93] hover:text-[#F5F5F7]'
                        }`}
                      >
                        {level}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Extra Lift / Custom fields */}
          {type === 'extra_lift' && (
            <div className="space-y-3.5">
              <label className="block">
                <span className="block font-mono text-[10px] tracking-wider uppercase text-[#8E8E93] mb-1.5">
                  Title
                </span>
                <input
                  type="text"
                  placeholder="Arms & Core Finisher"
                  value={liftTitle}
                  onChange={(e) => setLiftTitle(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-[#0A0A0B] border border-[#262629] focus:border-[#FF5A1F] text-[14px] text-[#F5F5F7] placeholder:text-[#8E8E93]/50 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="block font-mono text-[10px] tracking-wider uppercase text-[#8E8E93] mb-1.5">
                  Duration (min)
                </span>
                <input
                  type="number"
                  inputMode="numeric"
                  min="0"
                  placeholder="35"
                  value={liftDuration}
                  onChange={(e) => setLiftDuration(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-[#0A0A0B] border border-[#262629] focus:border-[#FF5A1F] tabular-mono text-[14px] text-[#F5F5F7] placeholder:text-[#8E8E93]/50 focus:outline-none"
                />
              </label>
            </div>
          )}

          {/* Custom Activity fields */}
          {type === 'custom' && (
            <div className="space-y-3.5">
              {/* One-tap quick presets */}
              <div>
                <span className="block font-mono text-[10px] tracking-wider uppercase text-[#8E8E93] mb-1.5">
                  Quick Presets
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {CUSTOM_QUICK_PRESETS.map((preset) => {
                    const active =
                      customTitle.trim().toLowerCase() === preset.label.toLowerCase();
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => {
                          setCustomTitle(preset.label);
                          setCustomDuration(preset.durationMin);
                          setCustomCategory(preset.category);
                          setCustomMuscleTags(preset.muscleTags ? [...preset.muscleTags] : []);
                        }}
                        className={`px-2.5 py-1 rounded-lg border text-[11.5px] font-medium transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#1C1C1F] border-[#F5F5F7]/35 text-[#F5F5F7]'
                            : 'bg-[#0A0A0B] border-[#262629] text-[#8E8E93] hover:text-[#F5F5F7]'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-[1fr_92px] gap-2.5">
                <label className="block">
                  <span className="block font-mono text-[10px] tracking-wider uppercase text-[#8E8E93] mb-1.5">
                    Activity Name
                  </span>
                  <input
                    type="text"
                    placeholder="Pickleball, Mobility..."
                    value={customTitle}
                    onChange={(e) => setCustomTitle(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-[#0A0A0B] border border-[#262629] focus:border-[#FF5A1F] text-[14px] text-[#F5F5F7] placeholder:text-[#8E8E93]/50 focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="block font-mono text-[10px] tracking-wider uppercase text-[#8E8E93] mb-1.5">
                    Time (min)
                  </span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min="0"
                    placeholder="45"
                    value={customDuration}
                    onChange={(e) => setCustomDuration(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-[#0A0A0B] border border-[#262629] focus:border-[#FF5A1F] tabular-mono text-[14px] text-[#F5F5F7] placeholder:text-[#8E8E93]/50 focus:outline-none"
                  />
                </label>
              </div>

              <div>
                <span className="block font-mono text-[10px] tracking-wider uppercase text-[#8E8E93] mb-1.5">
                  Category
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {CUSTOM_CATEGORY_OPTIONS.map((opt) => {
                    const active = customCategory === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setCustomCategory(opt.id);
                          if (opt.id !== 'strength' && opt.id !== 'conditioning') {
                            setCustomMuscleTags([]);
                          }
                        }}
                        aria-pressed={active}
                        className={`h-9 px-2.5 rounded-lg border flex items-center gap-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#1C1C1F] border-[#F5F5F7]/35 text-[#F5F5F7]'
                            : 'bg-[#0A0A0B] border-[#262629] text-[#8E8E93] hover:text-[#F5F5F7]'
                        }`}
                      >
                        <span className={`w-2 h-2 rounded-full ${opt.dotClass} shrink-0`} />
                        <span className="truncate">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {(customCategory === 'strength' || customCategory === 'conditioning') && (
                <div>
                  <span className="block font-mono text-[10px] tracking-wider uppercase text-[#8E8E93] mb-1.5">
                    Muscle Tags (opt · feeds Stats)
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {CUSTOM_MUSCLE_TAGS.map((tag) => {
                      const active = customMuscleTags.includes(tag);
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() =>
                            setCustomMuscleTags((prev) =>
                              prev.includes(tag)
                                ? prev.filter((t) => t !== tag)
                                : [...prev, tag]
                            )
                          }
                          aria-pressed={active}
                          className={`px-2.5 py-1 rounded-lg border text-[11.5px] font-medium transition-colors cursor-pointer ${
                            active
                              ? customCategory === 'strength'
                                ? 'bg-[#FF5A1F]/15 border-[#FF5A1F]/60 text-[#FF5A1F]'
                                : 'bg-[#B8F300]/12 border-[#B8F300]/60 text-[#B8F300]'
                              : 'bg-[#0A0A0B] border-[#262629] text-[#8E8E93] hover:text-[#F5F5F7]'
                          }`}
                        >
                          {tag}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div>
                <span className="block font-mono text-[10px] tracking-wider uppercase text-[#8E8E93] mb-1.5">
                  Effort
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {EFFORT_LEVELS.map((level) => {
                    const active = customEffort === level;
                    return (
                      <button
                        key={level}
                        type="button"
                        onClick={() => setCustomEffort(level)}
                        className={`h-9 rounded-lg border text-[12px] font-medium transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#1C1C1F] border-[#F5F5F7]/35 text-[#F5F5F7]'
                            : 'bg-[#0A0A0B] border-[#262629] text-[#8E8E93] hover:text-[#F5F5F7]'
                        }`}
                      >
                        {level}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Shared optional note */}
          <label className="block">
            <span className="block font-mono text-[10px] tracking-wider uppercase text-[#8E8E93] mb-1.5">
              Note (opt)
            </span>
            <input
              type="text"
              placeholder={
                type === 'basketball'
                  ? 'Pickup 5v5'
                  : type === 'boxing'
                    ? 'Crisp jab + footwork'
                    : 'Short session note'
              }
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full h-10 px-3 rounded-xl bg-[#0A0A0B] border border-[#262629] focus:border-[#FF5A1F] text-[13.5px] text-[#F5F5F7] placeholder:text-[#8E8E93]/50 focus:outline-none"
            />
          </label>

          {/* Save CTA */}
          <button
            type="submit"
            disabled={!canSubmit()}
            className="w-full h-12 rounded-xl bg-[#FF5A1F] hover:bg-[#ff6d38] disabled:bg-[#262629] disabled:text-[#8E8E93] disabled:cursor-not-allowed text-[#0A0A0B] font-semibold text-[14px] tracking-tight transition-colors cursor-pointer"
          >
            Save Activity
          </button>
        </form>
      </div>
    </div>
  );
}
