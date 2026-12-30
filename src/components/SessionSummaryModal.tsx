import { Trophy, X } from 'lucide-react';
import type { PRHit, WeightUnit } from '../types/rep';
import { convertWeight, formatCompactNumber } from '../utils/gymMath';

interface SessionSummaryModalProps {
  isOpen: boolean;
  title: string;
  durationMin: number;
  workingSets: number;
  totalVolumeKg: number;
  unit: WeightUnit;
  prsHit: PRHit[];
  onSaveAndFinish: () => void;
  onKeepTraining: () => void;
  onDiscard: () => void;
}

export function SessionSummaryModal({
  isOpen,
  title,
  durationMin,
  workingSets,
  totalVolumeKg,
  unit,
  prsHit,
  onSaveAndFinish,
  onKeepTraining,
  onDiscard,
}: SessionSummaryModalProps) {
  if (!isOpen) return null;

  const displayVolume = Math.round(convertWeight(totalVolumeKg, 'kg', unit));

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/75 backdrop-blur-[2px] animate-fade-in"
      onClick={onKeepTraining}
      role="dialog"
      aria-modal="true"
      aria-labelledby="session-summary-title"
    >
      <div
        className="w-full max-w-[430px] max-h-[90dvh] overflow-y-auto bg-[#141416] border-t sm:border-x border-[#262629] rounded-t-2xl p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full bg-[#262629] mx-auto mb-4" aria-hidden="true" />

        <div className="flex items-start justify-between gap-2 mb-4">
          <div className="min-w-0">
            <span className="font-mono text-[10px] tracking-widest uppercase text-[#B8F300]">
              Session Summary
            </span>
            <h2
              id="session-summary-title"
              className="font-display text-[19px] font-bold tracking-tight text-[#F5F5F7] leading-snug"
            >
              {title}
            </h2>
          </div>

          <button
            type="button"
            onClick={onKeepTraining}
            aria-label="Keep training"
            className="w-8 h-8 rounded-full bg-[#1C1C1F] border border-[#262629] flex items-center justify-center text-[#8E8E93] hover:text-[#F5F5F7] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 3 crisp stats */}
        <div className="grid grid-cols-3 gap-2 mb-4">
          <div className="bg-[#0A0A0B] border border-[#262629] rounded-xl p-3">
            <span className="block font-mono text-[10px] uppercase tracking-wider text-[#8E8E93]">
              Duration
            </span>
            <span className="block tabular-mono text-[18px] font-bold text-[#F5F5F7] mt-1">
              {durationMin}
              <span className="text-[11px] font-normal text-[#8E8E93] ml-0.5">m</span>
            </span>
          </div>

          <div className="bg-[#0A0A0B] border border-[#262629] rounded-xl p-3">
            <span className="block font-mono text-[10px] uppercase tracking-wider text-[#8E8E93]">
              Sets
            </span>
            <span className="block tabular-mono text-[18px] font-bold text-[#F5F5F7] mt-1">
              {workingSets}
            </span>
          </div>

          <div className="bg-[#0A0A0B] border border-[#262629] rounded-xl p-3">
            <span className="block font-mono text-[10px] uppercase tracking-wider text-[#8E8E93]">
              Volume
            </span>
            <span className="block tabular-mono text-[18px] font-bold text-[#F5F5F7] mt-1 truncate">
              {formatCompactNumber(displayVolume)}
              <span className="text-[10px] font-normal text-[#8E8E93] ml-0.5">{unit}</span>
            </span>
          </div>
        </div>

        {/* PRs Hit */}
        {prsHit.length > 0 && (
          <div className="bg-[#B8F300]/10 border border-[#B8F300]/35 rounded-xl p-3.5 mb-4 space-y-2">
            <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold tracking-widest uppercase text-[#B8F300]">
              <Trophy className="w-3.5 h-3.5" />
              <span>
                {prsHit.length} Personal {prsHit.length === 1 ? 'Record' : 'Records'} Hit
              </span>
            </div>
            <div className="space-y-1">
              {prsHit.map((pr, idx) => (
                <div
                  key={`${pr.exerciseId}-${idx}`}
                  className="flex items-center justify-between gap-2 text-[12.5px]"
                >
                  <span className="text-[#F5F5F7] truncate">{pr.exerciseName}</span>
                  <span className="tabular-mono text-[11.5px] font-semibold text-[#B8F300] whitespace-nowrap">
                    {formatCompactNumber(pr.weight)} {pr.unit} × {pr.reps}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {workingSets === 0 && (
          <p className="text-[12.5px] text-[#8E8E93] mb-4 leading-snug">
            Check off at least one working set to record volume, or save as a logged session.
          </p>
        )}

        {/* Actions */}
        <div className="space-y-2">
          <button
            type="button"
            onClick={onSaveAndFinish}
            className="w-full h-11 rounded-xl bg-[#FF5A1F] hover:bg-[#ff6d38] text-[#0A0A0B] font-semibold text-[14px] transition-colors cursor-pointer"
          >
            Save &amp; Finish
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onKeepTraining}
              className="h-10 rounded-xl bg-[#0A0A0B] border border-[#262629] hover:bg-[#1C1C1F] text-[13px] font-medium text-[#F5F5F7] transition-colors cursor-pointer"
            >
              Keep Training
            </button>
            <button
              type="button"
              onClick={onDiscard}
              className="h-10 rounded-xl bg-[#0A0A0B] border border-[#262629] hover:border-[#FF5A1F]/40 text-[13px] font-medium text-[#8E8E93] hover:text-[#FF5A1F] transition-colors cursor-pointer"
            >
              Discard
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
