import { useEffect, useRef, useState } from 'react';
import { Check, Circle, Footprints } from 'lucide-react';
import type { WeightUnit } from '../types/rep';
import { formatWeight } from '../utils/dates';

interface BodyFooterProps {
  weightKg: number | undefined;
  creatineChecked: boolean;
  steps: number;
  dailyStepGoal: number;
  unit: WeightUnit;
  onSaveWeight: (valueInCurrentUnit: number) => void;
  onClearWeight: () => void;
  onToggleCreatine: () => void;
  onSetSteps: (steps: number) => void;
  onAddSteps: (delta: number) => void;
}

export function BodyFooter({
  weightKg,
  creatineChecked,
  steps,
  dailyStepGoal,
  unit,
  onSaveWeight,
  onClearWeight,
  onToggleCreatine,
  onSetSteps,
  onAddSteps,
}: BodyFooterProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const [stepsDraft, setStepsDraft] = useState('');
  const [isEditingSteps, setIsEditingSteps] = useState(false);

  useEffect(() => {
    setIsEditing(false);
  }, [weightKg, unit]);

  useEffect(() => {
    if (isEditing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [isEditing]);

  useEffect(() => {
    if (!isEditingSteps) {
      setStepsDraft(steps > 0 ? String(steps) : '');
    }
  }, [steps, isEditingSteps]);

  const startEditing = () => {
    setDraft(weightKg !== undefined ? formatWeight(weightKg, unit) : '');
    setIsEditing(true);
  };

  const commitWeight = () => {
    const trimmed = draft.trim();
    if (!trimmed) {
      onClearWeight();
      setIsEditing(false);
      return;
    }
    const parsed = Number.parseFloat(trimmed);
    if (Number.isFinite(parsed) && parsed > 0 && parsed < 1000) {
      onSaveWeight(parsed);
    }
    setIsEditing(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      commitWeight();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setIsEditing(false);
    }
  };

  const commitSteps = () => {
    const trimmed = stepsDraft.trim();
    if (!trimmed) {
      onSetSteps(0);
    } else {
      const parsed = Number.parseInt(trimmed.replace(/,/g, ''), 10);
      if (Number.isFinite(parsed) && parsed >= 0) {
        onSetSteps(parsed);
      }
    }
    setIsEditingSteps(false);
  };

  const handleStepsKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      commitSteps();
      e.currentTarget.blur();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setStepsDraft(steps > 0 ? String(steps) : '');
      setIsEditingSteps(false);
      e.currentTarget.blur();
    }
  };

  const safeGoal = Math.max(500, dailyStepGoal);
  const progressPct = Math.min(100, Math.round((steps / safeGoal) * 100));
  const goalHit = steps >= safeGoal;

  return (
    <section aria-label="Body tracking" className="space-y-2.5 pt-0.5">
      {/* Slim section label */}
      <div className="flex items-center justify-between">
        <span className="font-mono text-[10px] font-medium tracking-widest uppercase text-[#8E8E93]">
          Body
        </span>
        <span className="font-mono text-[10px] uppercase tracking-wider text-[#8E8E93]/70">
          {unit}
        </span>
      </div>

      {/* 2 compact side-by-side tiles */}
      <div className="grid grid-cols-2 gap-2.5">
        {/* Tile 1: Morning Weight */}
        <div className="h-[66px] bg-[#141416] border border-[#262629] rounded-xl px-3 py-2 flex flex-col justify-between transition-colors hover:border-[#3A3A40]">
          <span className="font-mono text-[10px] tracking-wider uppercase text-[#8E8E93]">
            Morning Weight
          </span>

          {isEditing ? (
            <div className="flex items-center gap-1.5">
              <input
                ref={inputRef}
                type="number"
                inputMode="decimal"
                step="0.1"
                min="0"
                placeholder="0.0"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={handleKeyDown}
                aria-label={`Morning weight in ${unit}`}
                className="w-full min-w-0 bg-[#1C1C1F] border border-[#FF5A1F]/70 rounded-md px-2 py-0.5 tabular-mono text-[16px] font-semibold text-[#F5F5F7] focus:outline-none"
              />
              <span className="font-mono text-[11px] text-[#8E8E93] shrink-0">{unit}</span>
              <button
                type="button"
                onClick={commitWeight}
                aria-label="Save weight"
                className="w-6 h-6 rounded-md bg-[#FF5A1F] text-[#0A0A0B] flex items-center justify-center shrink-0 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" strokeWidth={2.8} />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={startEditing}
              className="text-left w-full flex items-baseline gap-1 cursor-pointer"
            >
              {weightKg !== undefined ? (
                <>
                  <span className="tabular-mono text-[19px] font-semibold text-[#F5F5F7] leading-none">
                    {formatWeight(weightKg, unit)}
                  </span>
                  <span className="font-mono text-[11px] text-[#8E8E93]">{unit}</span>
                </>
              ) : (
                <span className="text-[14px] font-medium text-[#8E8E93] hover:text-[#F5F5F7] leading-none">
                  Log Weight
                </span>
              )}
            </button>
          )}
        </div>

        {/* Tile 2: Creatine daily toggle */}
        <button
          type="button"
          onClick={onToggleCreatine}
          aria-pressed={creatineChecked}
          className={`h-[66px] rounded-xl px-3 py-2 border flex flex-col justify-between items-start text-left transition-all cursor-pointer active:scale-[0.99] ${
            creatineChecked
              ? 'bg-[#B8F300]/10 border-[#B8F300]/45'
              : 'bg-[#141416] border-[#262629] hover:border-[#3A3A40]'
          }`}
        >
          <span
            className={`font-mono text-[10px] tracking-wider uppercase ${
              creatineChecked ? 'text-[#B8F300]/80' : 'text-[#8E8E93]'
            }`}
          >
            {creatineChecked ? 'Logged' : 'Daily Habit'}
          </span>

          <span className="flex items-center gap-1.5 leading-none">
            {creatineChecked ? (
              <>
                <Check className="w-4 h-4 text-[#B8F300]" strokeWidth={2.8} />
                <span className="text-[15px] font-semibold text-[#B8F300]">Creatine</span>
              </>
            ) : (
              <>
                <Circle className="w-4 h-4 text-[#8E8E93]" strokeWidth={1.75} />
                <span className="text-[15px] font-medium text-[#F5F5F7]/85">Creatine</span>
              </>
            )}
          </span>
        </button>
      </div>

      {/* Full-width Daily Steps Card */}
      <div
        className={`bg-[#141416] border rounded-xl px-3.5 py-3 space-y-2.5 transition-colors ${
          goalHit ? 'border-[#B8F300]/45' : 'border-[#262629]'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Footprints
              className={`w-3.5 h-3.5 ${goalHit ? 'text-[#B8F300]' : 'text-[#8E8E93]'}`}
            />
            <span className="font-mono text-[10px] font-medium tracking-wider uppercase text-[#8E8E93]">
              Steps
            </span>
            {goalHit && (
              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#B8F300]/12 font-mono text-[9px] font-semibold tracking-wider text-[#B8F300]">
                <Check className="w-2.5 h-2.5" strokeWidth={3} />
                GOAL
              </span>
            )}
          </div>

          <span className="tabular-mono text-[12px] text-[#8E8E93]">
            <span className={goalHit ? 'text-[#B8F300] font-semibold' : 'text-[#F5F5F7] font-semibold'}>
              {steps.toLocaleString('en-US')}
            </span>{' '}
            / {safeGoal.toLocaleString('en-US')}
          </span>
        </div>

        {/* Slim Volt Lime progress bar */}
        <div className="h-[5px] w-full rounded-full bg-[#1C1C1F] overflow-hidden">
          <div
            className={`h-full rounded-full bg-[#B8F300] transition-all duration-300 ${
              goalHit ? 'shadow-[0_0_10px_rgba(184,243,0,0.65)]' : ''
            }`}
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Editable Apple Health input + quick-tap chips */}
        <div className="flex items-center gap-2">
          <input
            type="text"
            inputMode="numeric"
            value={stepsDraft}
            onFocus={() => {
              setIsEditingSteps(true);
              setStepsDraft(steps > 0 ? String(steps) : '');
            }}
            onChange={(e) => {
              const cleaned = e.target.value.replace(/[^\d]/g, '');
              setStepsDraft(cleaned);
            }}
            onBlur={commitSteps}
            onKeyDown={handleStepsKeyDown}
            placeholder="Exact steps"
            aria-label="Log daily steps"
            className="flex-1 min-w-0 h-9 px-3 rounded-lg bg-[#0A0A0B] border border-[#262629] focus:border-[#B8F300]/70 tabular-mono text-[16px] text-[#F5F5F7] placeholder:text-[#8E8E93]/45 focus:outline-none"
          />

          <button
            type="button"
            onClick={() => onAddSteps(500)}
            className="h-9 px-3 rounded-lg bg-[#1C1C1F] hover:bg-[#262629] border border-[#262629] tabular-mono text-[12px] font-semibold text-[#F5F5F7] shrink-0 transition-colors cursor-pointer"
          >
            +500
          </button>
          <button
            type="button"
            onClick={() => onAddSteps(1000)}
            className="h-9 px-3 rounded-lg bg-[#1C1C1F] hover:bg-[#262629] border border-[#262629] tabular-mono text-[12px] font-semibold text-[#B8F300] shrink-0 transition-colors cursor-pointer"
          >
            +1k
          </button>
        </div>
      </div>
    </section>
  );
}
