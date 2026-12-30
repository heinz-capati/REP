import { useEffect, useRef, useState } from 'react';
import { Check, Circle } from 'lucide-react';
import type { WeightUnit } from '../types/rep';
import { formatWeight } from '../utils/dates';

interface BodyFooterProps {
  weightKg: number | undefined;
  creatineChecked: boolean;
  unit: WeightUnit;
  onSaveWeight: (valueInCurrentUnit: number) => void;
  onClearWeight: () => void;
  onToggleCreatine: () => void;
}

export function BodyFooter({
  weightKg,
  creatineChecked,
  unit,
  onSaveWeight,
  onClearWeight,
  onToggleCreatine,
}: BodyFooterProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setIsEditing(false);
  }, [weightKg, unit]);

  useEffect(() => {
    if (isEditing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [isEditing]);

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

  return (
    <section aria-label="Body tracking" className="space-y-2 pt-0.5">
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
                className="w-full min-w-0 bg-[#1C1C1F] border border-[#FF5A1F]/70 rounded-md px-2 py-0.5 tabular-mono text-[15px] font-semibold text-[#F5F5F7] focus:outline-none"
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
    </section>
  );
}
