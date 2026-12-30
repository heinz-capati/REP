import { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, Minus, Plus, RotateCcw, X } from 'lucide-react';
import type { GymProfile, WeightUnit } from '../types/rep';
import {
  LB_TO_KG,
  calculateMixedPlatesPerSide,
  formatCompactNumber,
  getPlatePool,
  type BarChoice,
  type PlateCalcMode,
  type PlateSpec,
} from '../utils/gymMath';

interface PlateCalculatorModalProps {
  isOpen: boolean;
  exerciseName: string;
  setLabel?: string;
  initialWeight: number;
  unit: WeightUnit;
  gymProfile: GymProfile;
  onClose: () => void;
  onApplyWeight: (weight: number) => void;
}

const DISABLED_PLATES_KEY = 'rep_plus_plate_calc_disabled_v1';

function readDisabledPlates(): string[] {
  try {
    const raw = localStorage.getItem(DISABLED_PLATES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === 'string');
  } catch {
    return [];
  }
}

function writeDisabledPlates(ids: string[]): void {
  try {
    localStorage.setItem(DISABLED_PLATES_KEY, JSON.stringify(ids));
  } catch {
    // Ignore storage quota/privacy errors
  }
}

function getPlateHeightClass(plate: PlateSpec): string {
  const ratio = plate.weightKg / 25;
  if (ratio >= 0.9) return 'h-[92px]';
  if (ratio >= 0.72) return 'h-[82px]';
  if (ratio >= 0.52) return 'h-[72px]';
  if (ratio >= 0.36) return 'h-[60px]';
  if (ratio >= 0.17) return 'h-[50px]';
  return 'h-[40px]';
}

function getPlateWidthClass(plate: PlateSpec): string {
  if (plate.weightKg >= 19) return 'w-[28px]';
  if (plate.weightKg >= 10) return 'w-[25px]';
  return 'w-[23px]';
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function roundHalf(val: number): number {
  return Math.round(val * 2) / 2;
}

export function PlateCalculatorModal({
  isOpen,
  exerciseName,
  setLabel = 'Set',
  initialWeight,
  unit,
  gymProfile,
  onClose,
  onApplyWeight,
}: PlateCalculatorModalProps) {
  const [mode, setMode] = useState<PlateCalcMode>(unit);
  const [mixDisplayUnit, setMixDisplayUnit] = useState<WeightUnit>(unit);
  const [barChoice, setBarChoice] = useState<BarChoice>(unit === 'lb' ? '45lb' : '20kg');
  const [targetInput, setTargetInput] = useState<string>('');
  const [disabledPlates, setDisabledPlates] = useState<string[]>(readDisabledPlates);

  const kgPool = useMemo(() => getPlatePool('kg', gymProfile), [gymProfile]);
  const lbPool = useMemo(() => getPlatePool('lb', gymProfile), [gymProfile]);

  useEffect(() => {
    if (!isOpen) return;
    setMode(unit);
    setMixDisplayUnit(unit);
    setBarChoice(unit === 'lb' ? '45lb' : '20kg');
    const fallbackBar = unit === 'lb' ? 45 : 20;
    const seed = initialWeight > 0 ? initialWeight : fallbackBar;
    setTargetInput(String(round1(seed)));
    setDisabledPlates(readDisabledPlates());
  }, [isOpen, initialWeight, unit]);

  useEffect(() => {
    writeDisabledPlates(disabledPlates);
  }, [disabledPlates]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  // Display unit: KG in kg mode, LB in lb mode, user-toggleable KG/LB in mix mode
  const displayUnit: WeightUnit = mode === 'mix' ? mixDisplayUnit : mode;
  const step = displayUnit === 'kg' ? 5 : 10;

  const activePool: PlateSpec[] =
    mode === 'kg' ? kgPool : mode === 'lb' ? lbPool : [...kgPool, ...lbPool];
  const enabledPool = activePool.filter((p) => !disabledPlates.includes(p.id));

  const parsedTarget = Number.parseFloat(targetInput);
  const effectiveTarget =
    Number.isFinite(parsedTarget) && parsedTarget > 0
      ? parsedTarget
      : displayUnit === 'kg'
        ? 20
        : 45;

  const calc = calculateMixedPlatesPerSide(
    effectiveTarget,
    displayUnit,
    barChoice,
    enabledPool
  );

  // Flatten per-side plates for sleeve diagram (heaviest inside -> lightest outside)
  const sleevePlates: { plate: PlateSpec; key: string }[] = [];
  calc.plates.forEach(({ plate, count }) => {
    for (let i = 0; i < count; i++) {
      sleevePlates.push({ plate, key: `${plate.id}-${i}` });
    }
  });

  const handleModeSwitch = (nextMode: PlateCalcMode) => {
    if (nextMode === mode) return;
    const nextDisplayUnit: WeightUnit = nextMode === 'mix' ? mixDisplayUnit : nextMode;

    if (nextDisplayUnit !== displayUnit && Number.isFinite(parsedTarget) && parsedTarget > 0) {
      const converted =
        nextDisplayUnit === 'kg' ? parsedTarget * LB_TO_KG : parsedTarget / LB_TO_KG;
      setTargetInput(String(roundHalf(converted)));
    }
    if (nextMode === 'kg') {
      setBarChoice('20kg');
    } else if (nextMode === 'lb') {
      setBarChoice('45lb');
    }
    setMode(nextMode);
  };

  const handleToggleMixUnit = () => {
    const nextUnit: WeightUnit = mixDisplayUnit === 'kg' ? 'lb' : 'kg';
    if (Number.isFinite(parsedTarget) && parsedTarget > 0) {
      const converted = nextUnit === 'kg' ? parsedTarget * LB_TO_KG : parsedTarget / LB_TO_KG;
      setTargetInput(String(roundHalf(converted)));
    }
    setMixDisplayUnit(nextUnit);
  };

  const handleTargetInputChange = (raw: string) => {
    const normalized = raw.replace(',', '.');
    if (normalized === '' || /^\d*\.?\d*$/.test(normalized)) {
      setTargetInput(normalized);
    }
  };

  const handleAdjustTarget = (delta: number) => {
    const minVal = displayUnit === 'kg' ? 20 : 45;
    const base = Number.isFinite(parsedTarget) && parsedTarget > 0 ? parsedTarget : minVal;
    const next = Math.max(0, round1(base + delta));
    setTargetInput(String(next));
  };

  const handleTogglePlate = (plateId: string) => {
    setDisabledPlates((prev) =>
      prev.includes(plateId) ? prev.filter((id) => id !== plateId) : [...prev, plateId]
    );
  };

  const handleResetDisabled = () => {
    setDisabledPlates([]);
  };

  const hasDisabledInView = activePool.some((p) => disabledPlates.includes(p.id));

  const handleApply = () => {
    const valueInExerciseUnit =
      displayUnit === unit
        ? calc.achievedTotalDisplay
        : round1(
            unit === 'kg'
              ? calc.achievedTotalKg
              : calc.achievedTotalKg / LB_TO_KG
          );
    onApplyWeight(valueInExerciseUnit);
    onClose();
  };

  const renderChipRow = (plates: PlateSpec[], label?: string, labelColorClass?: string) => (
    <div className="flex items-center gap-1.5">
      {label && (
        <span
          className={`font-mono text-[10px] font-bold tracking-wider uppercase w-6 shrink-0 ${labelColorClass}`}
        >
          {label}
        </span>
      )}
      <div className="flex flex-wrap gap-1.5 flex-1">
        {plates.map((plate) => {
          const isEnabled = !disabledPlates.includes(plate.id);
          return (
            <button
              key={plate.id}
              type="button"
              onClick={() => handleTogglePlate(plate.id)}
              aria-pressed={isEnabled}
              aria-label={`${formatCompactNumber(plate.value)} ${plate.unit} plate ${
                isEnabled ? 'enabled' : 'disabled'
              }`}
              className={`flex-1 min-w-[40px] h-9 px-1.5 rounded-lg border tabular-mono text-[12px] font-bold transition-all cursor-pointer ${
                isEnabled
                  ? 'bg-[#1C1C1F] text-[#F5F5F7] border-[#B8F300]'
                  : 'bg-[#0A0A0B] text-[#8E8E93]/40 border-[#262629] line-through'
              }`}
            >
              {formatCompactNumber(plate.value)}
            </button>
          );
        })}
      </div>
    </div>
  );

  const formattedDiff = `${calc.diffDisplay > 0 ? '+' : ''}${formatCompactNumber(
    calc.diffDisplay
  )} ${displayUnit}`;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/75 backdrop-blur-[2px] animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="plate-calc-title"
    >
      <div
        className="w-full max-w-[430px] max-h-[92dvh] overflow-y-auto overscroll-contain bg-[#141416] border-t sm:border-x border-[#262629] rounded-t-2xl p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full bg-[#262629] mx-auto mb-3.5" aria-hidden="true" />

        {/* Header */}
        <div className="flex items-start justify-between gap-2 mb-3.5">
          <div className="min-w-0">
            <span className="font-mono text-[10px] tracking-widest uppercase text-[#FF5A1F]">
              Plate Calculator
            </span>
            <h2
              id="plate-calc-title"
              className="font-display text-[19px] font-bold tracking-tight text-[#F5F5F7] truncate"
            >
              {exerciseName}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close plate calculator"
            className="w-8 h-8 rounded-full bg-[#1C1C1F] border border-[#262629] flex items-center justify-center text-[#8E8E93] hover:text-[#F5F5F7] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 3-Way KG | LB | MIX Switch */}
        <div
          className="grid grid-cols-3 gap-1 bg-[#0A0A0B] border border-[#262629] rounded-xl p-1 mb-3.5 font-mono text-[11px] font-bold tracking-wider"
          role="tablist"
          aria-label="Plate calculator mode"
        >
          {(
            [
              { id: 'kg' as const, label: 'KG', activeClass: 'bg-[#FF5A1F]/15 text-[#FF5A1F]' },
              { id: 'lb' as const, label: 'LB', activeClass: 'bg-[#B8F300]/15 text-[#B8F300]' },
              { id: 'mix' as const, label: 'MIX', activeClass: 'bg-[#1C1C1F] text-[#F5F5F7]' },
            ]
          ).map((opt) => {
            const active = mode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleModeSwitch(opt.id)}
                className={`h-8 rounded-lg uppercase transition-colors cursor-pointer ${
                  active ? opt.activeClass : 'text-[#8E8E93] hover:text-[#F5F5F7]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {/* Target Weight Row + Tappable Bar Pill */}
        <div className="space-y-2 mb-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleAdjustTarget(-step)}
              aria-label={`Decrease target by ${step} ${displayUnit}`}
              className="h-12 w-12 rounded-xl bg-[#0A0A0B] border border-[#262629] hover:bg-[#1C1C1F] flex items-center justify-center text-[#F5F5F7] transition-colors cursor-pointer shrink-0"
            >
              <Minus className="w-4 h-4" />
            </button>

            <div className="flex-1 h-12 rounded-xl bg-[#0A0A0B] border border-[#262629] focus-within:border-[#FF5A1F] flex items-center px-2.5 gap-1.5 min-w-0">
              <input
                type="text"
                inputMode="decimal"
                value={targetInput}
                onChange={(e) => handleTargetInputChange(e.target.value)}
                placeholder={String(displayUnit === 'kg' ? 20 : 45)}
                aria-label={`Target weight in ${displayUnit}`}
                className="input-hero flex-1 min-w-0 bg-transparent text-center tabular-mono text-[24px] font-bold text-[#F5F5F7] placeholder:text-[#8E8E93]/40 focus:outline-none"
              />
              {mode === 'mix' ? (
                <button
                  type="button"
                  onClick={handleToggleMixUnit}
                  aria-label={`Switch target unit to ${displayUnit === 'kg' ? 'LB' : 'KG'}`}
                  title="Tap to convert target total between KG and LB"
                  className={`h-8 px-2.5 rounded-lg border font-mono text-[11px] font-bold uppercase inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0 ${
                    displayUnit === 'kg'
                      ? 'bg-[#FF5A1F]/15 border-[#FF5A1F]/50 text-[#FF5A1F]'
                      : 'bg-[#B8F300]/15 border-[#B8F300]/50 text-[#B8F300]'
                  }`}
                >
                  <span>{displayUnit}</span>
                  <ArrowLeftRight className="w-3 h-3" />
                </button>
              ) : (
                <span className="font-mono text-[11px] font-bold text-[#8E8E93] uppercase pr-1 shrink-0">
                  {displayUnit}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => handleAdjustTarget(step)}
              aria-label={`Increase target by ${step} ${displayUnit}`}
              className="h-12 w-12 rounded-xl bg-[#0A0A0B] border border-[#262629] hover:bg-[#1C1C1F] flex items-center justify-center text-[#F5F5F7] transition-colors cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          <div className="flex justify-center">
            <button
              type="button"
              onClick={() =>
                setBarChoice((prev) => (prev === '20kg' ? '45lb' : '20kg'))
              }
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#0A0A0B] border border-[#262629] hover:border-[#3A3A40] font-mono text-[10.5px] tracking-wider text-[#8E8E93] hover:text-[#F5F5F7] transition-colors cursor-pointer"
            >
              <span>BAR: {barChoice === '20kg' ? '20 kg' : '45 lb'}</span>
              <ArrowLeftRight className="w-3 h-3 text-[#FF5A1F]" />
            </button>
          </div>
        </div>

        {/* Available Plates */}
        <div className="space-y-2 mb-4">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] tracking-widest uppercase text-[#8E8E93]">
              Available Plates
            </span>
            {hasDisabledInView && (
              <button
                type="button"
                onClick={handleResetDisabled}
                className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#FF5A1F] hover:underline cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>
            )}
          </div>

          {mode === 'kg' && renderChipRow(kgPool)}
          {mode === 'lb' && renderChipRow(lbPool)}
          {mode === 'mix' && (
            <div className="space-y-1.5">
              {renderChipRow(kgPool, 'KG', 'text-[#FF5A1F]')}
              {renderChipRow(lbPool, 'LB', 'text-[#B8F300]')}
            </div>
          )}
        </div>

        {/* Visual Bar Preview (borderless contrast) */}
        <div className="bg-[#0A0A0B] rounded-2xl p-4 mb-3.5">
          <div className="flex items-center justify-between gap-2 tabular-mono text-[10.5px] mb-3">
            <span className="text-[#8E8E93]">
              BAR{' '}
              <span className="text-[#F5F5F7] font-bold">
                {formatCompactNumber(calc.barWeightDisplay)}
              </span>{' '}
              {displayUnit}
            </span>
            <span className="text-[#8E8E93]">
              LOAD / SIDE{' '}
              <span className="text-[#B8F300] font-bold">
                {formatCompactNumber(calc.perSideDisplay)}
              </span>{' '}
              {displayUnit}
            </span>
            <span className="text-[#8E8E93]">
              TOTAL{' '}
              <span className="text-[#FF5A1F] font-bold">
                {formatCompactNumber(calc.achievedTotalDisplay)}
              </span>{' '}
              {displayUnit}
            </span>
          </div>

          <div className="h-[104px] flex items-center justify-center overflow-x-auto">
            <div className="flex items-center min-w-max px-2">
              {/* Bar shaft + collar */}
              <div className="h-3 w-8 bg-[#4A4A52] rounded-l-sm shrink-0" />
              <div className="h-10 w-3 bg-[#71717A] rounded-[2px] shrink-0" />

              {/* Stacked plates per side */}
              <div className="flex items-center gap-[4px] px-1 shrink-0">
                {sleevePlates.length === 0 ? (
                  <span className="px-4 font-mono text-[12px] text-[#8E8E93]">
                    Empty bar
                  </span>
                ) : (
                  sleevePlates.slice(0, 12).map(({ plate, key }) => {
                    const isKg = plate.unit === 'kg';
                    return (
                      <div
                        key={key}
                        className={`rounded-[4px] border flex items-center justify-center shrink-0 ${getPlateHeightClass(
                          plate
                        )} ${getPlateWidthClass(plate)} ${
                          isKg
                            ? 'bg-[#FF5A1F] text-[#0A0A0B] border-[#FF5A1F]'
                            : 'bg-[#B8F300] text-[#0A0A0B] border-[#B8F300]'
                        }`}
                      >
                        <span className="tabular-mono text-[10px] font-bold -rotate-90 whitespace-nowrap leading-none tracking-tight">
                          {formatCompactNumber(plate.value)}
                          {plate.unit}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Sleeve end */}
              <div className="h-4 w-10 bg-[#262629] rounded-r-sm shrink-0" />
            </div>
          </div>
        </div>

        {/* High-Contrast Per-Side Checklist (borderless contrast) */}
        <div className="bg-[#0A0A0B] rounded-2xl px-4 py-3.5 mb-4 space-y-2.5">
          {enabledPool.length === 0 ? (
            <p className="text-[13px] text-[#8E8E93] text-center">
              All plates are turned off. Tap Reset to enable plates.
            </p>
          ) : calc.plates.length === 0 ? (
            <p className="tabular-mono text-[14px] font-semibold text-[#F5F5F7] text-center">
              Empty bar only ({formatCompactNumber(calc.barWeightDisplay)} {displayUnit})
            </p>
          ) : (
            <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-2 tabular-mono text-[16px] font-bold">
              {calc.plates.map(({ plate, count }, idx) => {
                const isKg = plate.unit === 'kg';
                return (
                  <span key={plate.id} className="inline-flex items-center gap-2">
                    {idx > 0 && <span className="text-[#8E8E93] font-normal">+</span>}
                    <span
                      className={`px-2.5 py-1 rounded-lg ${
                        isKg
                          ? 'bg-[#FF5A1F]/15 text-[#FF5A1F]'
                          : 'bg-[#B8F300]/15 text-[#B8F300]'
                      }`}
                    >
                      {count} × {formatCompactNumber(plate.value)} {plate.unit}
                    </span>
                  </span>
                );
              })}
              <span className="font-mono text-[11px] font-normal text-[#8E8E93] ml-0.5">
                per side
              </span>
            </div>
          )}

          {!calc.isExact && (
            <div className="pt-2 border-t border-[#1C1C1F] flex items-center justify-center gap-4 font-mono text-[11.5px]">
              {calc.belowBar ? (
                <span className="text-[#8E8E93]">
                  Below bar weight ({formatCompactNumber(calc.barWeightDisplay)} {displayUnit})
                </span>
              ) : (
                <>
                  <span className="text-[#8E8E93]">
                    Requested:{' '}
                    <span className="text-[#F5F5F7] font-semibold">
                      {formatCompactNumber(effectiveTarget)} {displayUnit}
                    </span>
                  </span>
                  <span className="text-[#8E8E93]">
                    Closest:{' '}
                    <span className="text-[#FF5A1F] font-semibold">
                      {formatCompactNumber(calc.achievedTotalDisplay)} {displayUnit}
                    </span>{' '}
                    ({formattedDiff})
                  </span>
                </>
              )}
            </div>
          )}
        </div>

        {/* Primary Blaze Orange CTA */}
        <button
          type="button"
          onClick={handleApply}
          className="w-full h-12 rounded-xl bg-[#FF5A1F] hover:bg-[#ff6d38] text-[#0A0A0B] font-semibold text-[14px] transition-colors cursor-pointer"
        >
          Apply {formatCompactNumber(calc.achievedTotalDisplay)} {displayUnit} to {setLabel}
        </button>
      </div>
    </div>
  );
}
