import { useEffect, useMemo, useState } from 'react';
import { Plus, Search, X } from 'lucide-react';
import { EXERCISE_LIBRARY, MUSCLE_GROUPS } from '../data/exerciseLibrary';
import type { EquipmentType, ExerciseTemplate } from '../types/rep';

interface AddExerciseSheetProps {
  isOpen: boolean;
  existingExerciseIds: string[];
  onClose: () => void;
  onSelectExercise: (template: ExerciseTemplate) => void;
}

const EQUIPMENT_OPTIONS: EquipmentType[] = [
  'barbell',
  'dumbbell',
  'cable',
  'machine',
  'bodyweight',
];

export function AddExerciseSheet({
  isOpen,
  existingExerciseIds,
  onClose,
  onSelectExercise,
}: AddExerciseSheetProps) {
  const [query, setQuery] = useState('');
  const [selectedMuscle, setSelectedMuscle] = useState<string>('All');
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customMuscle, setCustomMuscle] = useState<string>('Chest');
  const [customEquipment, setCustomEquipment] = useState<EquipmentType>('dumbbell');

  useEffect(() => {
    if (!isOpen) return;
    setQuery('');
    setSelectedMuscle('All');
    setShowCustomForm(false);
    setCustomName('');
    setCustomMuscle('Chest');
    setCustomEquipment('dumbbell');
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = EXERCISE_LIBRARY.filter((ex) => {
      const matchesMuscle = selectedMuscle === 'All' || ex.muscle === selectedMuscle;
      const matchesQuery =
        !q ||
        ex.name.toLowerCase().includes(q) ||
        ex.muscle.toLowerCase().includes(q) ||
        ex.equipment.toLowerCase().includes(q);
      return matchesMuscle && matchesQuery;
    });

    const map = new Map<string, ExerciseTemplate[]>();
    for (const ex of filtered) {
      const list = map.get(ex.muscle) ?? [];
      list.push(ex);
      map.set(ex.muscle, list);
    }
    return Array.from(map.entries());
  }, [query, selectedMuscle]);

  if (!isOpen) return null;

  const existingSet = new Set(existingExerciseIds);

  const handleOpenCustomForm = () => {
    if (!showCustomForm && query.trim() && !customName.trim()) {
      setCustomName(query.trim());
    }
    if (selectedMuscle !== 'All') {
      setCustomMuscle(selectedMuscle);
    }
    setShowCustomForm((prev) => !prev);
  };

  const handleCreateCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = customName.trim();
    if (!cleanName) return;

    const slug = cleanName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 28);

    const template: ExerciseTemplate = {
      id: `custom-${slug || 'exercise'}-${Date.now()}`,
      name: cleanName,
      muscle: customMuscle,
      equipment: customEquipment,
      targetSets: 3,
      repRange: [8, 12],
      defaultRestSec: customEquipment === 'barbell' ? 120 : 90,
    };

    onSelectExercise(template);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/75 backdrop-blur-[2px] animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-exercise-title"
    >
      <div
        className="w-full max-w-[430px] max-h-[88dvh] bg-[#141416] border-t sm:border-x border-[#262629] rounded-t-2xl flex flex-col overflow-hidden animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Sticky top header + search + muscle filter pills */}
        <div className="px-4 pt-3 pb-3 border-b border-[#262629] space-y-3 shrink-0">
          <div className="w-10 h-1 rounded-full bg-[#262629] mx-auto" aria-hidden="true" />

          <div className="flex items-center justify-between">
            <div>
              <h2
                id="add-exercise-title"
                className="font-display text-[18px] font-bold tracking-tight text-[#F5F5F7]"
              >
                Add Exercise
              </h2>
              <p className="font-mono text-[10px] uppercase tracking-wider text-[#8E8E93]">
                Adds to this session only
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close add exercise sheet"
              className="w-8 h-8 rounded-full bg-[#1C1C1F] border border-[#262629] flex items-center justify-center text-[#8E8E93] hover:text-[#F5F5F7] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Search input */}
          <div className="h-10 px-3 rounded-xl bg-[#0A0A0B] border border-[#262629] focus-within:border-[#FF5A1F] flex items-center gap-2">
            <Search className="w-4 h-4 text-[#8E8E93] shrink-0" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search exercises..."
              aria-label="Search exercises"
              className="flex-1 min-w-0 bg-transparent text-[13.5px] text-[#F5F5F7] placeholder:text-[#8E8E93]/55 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="text-[#8E8E93] hover:text-[#F5F5F7] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Muscle filter pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 -mx-1 px-1">
            {['All', ...MUSCLE_GROUPS].map((muscle) => {
              const active = selectedMuscle === muscle;
              return (
                <button
                  key={muscle}
                  type="button"
                  onClick={() => setSelectedMuscle(muscle)}
                  aria-pressed={active}
                  className={`px-2.5 py-1 rounded-full border font-mono text-[10px] tracking-wider uppercase whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#FF5A1F]/15 border-[#FF5A1F]/60 text-[#FF5A1F] font-semibold'
                      : 'bg-[#0A0A0B] border-[#262629] text-[#8E8E93] hover:text-[#F5F5F7]'
                  }`}
                >
                  {muscle}
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-3 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-4">
          {/* Quick Custom Exercise toggle / form */}
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={handleOpenCustomForm}
              className={`w-full h-10 px-3 rounded-xl border flex items-center justify-center gap-1.5 text-[12.5px] font-medium transition-colors cursor-pointer ${
                showCustomForm
                  ? 'bg-[#1C1C1F] border-[#FF5A1F]/60 text-[#F5F5F7]'
                  : 'bg-[#0A0A0B] border-dashed border-[#262629] text-[#8E8E93] hover:text-[#F5F5F7] hover:border-[#8E8E93]/60'
              }`}
            >
              <Plus className="w-3.5 h-3.5 text-[#FF5A1F]" />
              <span>
                {query.trim() && !showCustomForm
                  ? `Create Custom "${query.trim()}"`
                  : 'Custom Exercise'}
              </span>
            </button>

            {showCustomForm && (
              <form
                onSubmit={handleCreateCustom}
                className="bg-[#0A0A0B] border border-[#262629] rounded-xl p-3 space-y-3"
              >
                <label className="block">
                  <span className="block font-mono text-[10px] tracking-wider uppercase text-[#8E8E93] mb-1">
                    Exercise Name
                  </span>
                  <input
                    type="text"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder="e.g., Decline Machine Press"
                    className="w-full h-9 px-3 rounded-lg bg-[#141416] border border-[#262629] focus:border-[#FF5A1F] text-[13px] text-[#F5F5F7] placeholder:text-[#8E8E93]/50 focus:outline-none"
                  />
                </label>

                <div>
                  <span className="block font-mono text-[10px] tracking-wider uppercase text-[#8E8E93] mb-1">
                    Muscle Group
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {MUSCLE_GROUPS.map((m) => {
                      const active = customMuscle === m;
                      return (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setCustomMuscle(m)}
                          className={`px-2 py-1 rounded-md border text-[10.5px] font-medium transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#1C1C1F] border-[#F5F5F7]/35 text-[#F5F5F7]'
                              : 'bg-[#141416] border-[#262629] text-[#8E8E93]'
                          }`}
                        >
                          {m}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <span className="block font-mono text-[10px] tracking-wider uppercase text-[#8E8E93] mb-1">
                    Equipment
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {EQUIPMENT_OPTIONS.map((eq) => {
                      const active = customEquipment === eq;
                      return (
                        <button
                          key={eq}
                          type="button"
                          onClick={() => setCustomEquipment(eq)}
                          className={`px-2 py-1 rounded-md border font-mono text-[10px] uppercase tracking-wider transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#FF5A1F]/15 border-[#FF5A1F]/60 text-[#FF5A1F] font-semibold'
                              : 'bg-[#141416] border-[#262629] text-[#8E8E93]'
                          }`}
                        >
                          {eq}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={!customName.trim()}
                  className="w-full h-9 rounded-lg bg-[#FF5A1F] hover:bg-[#ff6d38] disabled:bg-[#262629] disabled:text-[#8E8E93] text-[#0A0A0B] font-semibold text-[12.5px] transition-colors cursor-pointer disabled:cursor-not-allowed"
                >
                  Add Custom Exercise
                </button>
              </form>
            )}
          </div>

          {/* Categorized Exercise Library */}
          {grouped.length === 0 ? (
            <p className="text-center text-[13px] text-[#8E8E93] py-6">
              No matches found. Tap Custom Exercise above to add it.
            </p>
          ) : (
            grouped.map(([muscle, exercises]) => (
              <div key={muscle} className="space-y-1.5">
                <h3 className="font-mono text-[10px] font-semibold tracking-widest uppercase text-[#8E8E93] px-0.5">
                  {muscle}
                </h3>
                <div className="space-y-1.5">
                  {exercises.map((ex) => {
                    const alreadyAdded = existingSet.has(ex.id);
                    return (
                      <button
                        key={ex.id}
                        type="button"
                        onClick={() => {
                          onSelectExercise(ex);
                          onClose();
                        }}
                        className="w-full bg-[#0A0A0B] border border-[#262629] hover:border-[#FF5A1F]/50 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
                      >
                        <div className="min-w-0">
                          <p className="text-[13.5px] font-medium text-[#F5F5F7] truncate">
                            {ex.name}
                          </p>
                          <p className="font-mono text-[10px] uppercase tracking-wider text-[#8E8E93] mt-0.5">
                            {ex.equipment} · {ex.repRange[0]}–{ex.repRange[1]} reps
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {alreadyAdded && (
                            <span className="px-1.5 py-0.5 rounded bg-[#1C1C1F] border border-[#262629] font-mono text-[9px] uppercase tracking-wider text-[#8E8E93]">
                              In session
                            </span>
                          )}
                          <Plus className="w-4 h-4 text-[#FF5A1F]" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
