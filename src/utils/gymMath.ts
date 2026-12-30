import type {
  EquipmentType,
  GymProfile,
  LoggedSet,
  WeightUnit,
} from '../types/rep';
import { kgToLb, lbToKg } from './dates';

export const DEFAULT_GYM_PROFILE: GymProfile = {
  smallestPlateKg: 2.5,
  smallestPlateLb: 5,
  barWeightKg: 20,
  barWeightLb: 45,
  progressionMode: 'standard_dp',
};

export function getAvailablePlates(unit: WeightUnit, profile: GymProfile): number[] {
  if (unit === 'kg') {
    return profile.smallestPlateKg === 1.25
      ? [20, 15, 10, 5, 2.5, 1.25]
      : [20, 15, 10, 5, 2.5];
  }
  return profile.smallestPlateLb === 2.5
    ? [45, 25, 10, 5, 2.5]
    : [45, 25, 10, 5];
}

export function getBarWeight(unit: WeightUnit, profile: GymProfile): number {
  return unit === 'kg' ? profile.barWeightKg : profile.barWeightLb;
}

export function getWeightStep(
  equipment: EquipmentType,
  unit: WeightUnit,
  profile: GymProfile
): number {
  if (equipment === 'barbell') {
    return 2 * (unit === 'kg' ? profile.smallestPlateKg : profile.smallestPlateLb);
  }
  if (equipment === 'dumbbell') {
    return unit === 'kg' ? 2 : 5;
  }
  if (equipment === 'cable' || equipment === 'machine') {
    return unit === 'kg' ? 5 : 10;
  }
  return unit === 'kg' ? 2.5 : 5;
}

export function convertWeight(value: number, from: WeightUnit, to: WeightUnit): number {
  if (from === to) return value;
  return from === 'kg' ? kgToLb(value) : lbToKg(value);
}

function roundClean(val: number): number {
  return Math.round(val * 100) / 100;
}

/**
 * Snaps a weight strictly to discrete gym-loadable increments (no impossible micro-weights).
 */
export function snapWeight(
  weight: number,
  equipment: EquipmentType,
  unit: WeightUnit,
  profile: GymProfile
): number {
  if (!Number.isFinite(weight) || weight <= 0) return 0;
  const step = getWeightStep(equipment, unit, profile);
  if (equipment === 'barbell') {
    const bar = getBarWeight(unit, profile);
    if (weight <= bar) return roundClean(bar);
    const stepsAbove = Math.round((weight - bar) / step);
    return roundClean(bar + Math.max(0, stepsAbove) * step);
  }
  return roundClean(Math.max(0, Math.round(weight / step) * step));
}

export interface PlateBreakdownItem {
  plate: number;
  count: number;
}

export interface PlateCalculationResult {
  barWeight: number;
  targetWeight: number;
  perSideWeight: number;
  plates: PlateBreakdownItem[];
  achievedWeight: number;
  remainder: number;
  isExact: boolean;
  belowBar: boolean;
  nearestLower: number;
  nearestHigher: number;
}

export function getPlateCalculatorDenominations(
  unit: WeightUnit,
  profile: GymProfile
): number[] {
  if (unit === 'kg') {
    return profile.smallestPlateKg === 1.25
      ? [25, 20, 15, 10, 5, 2.5, 1.25]
      : [25, 20, 15, 10, 5, 2.5];
  }
  return profile.smallestPlateLb === 2.5
    ? [45, 35, 25, 10, 5, 2.5]
    : [45, 35, 25, 10, 5];
}

export function calculatePlatesPerSide(
  targetWeight: number,
  unit: WeightUnit,
  profile: GymProfile,
  enabledPlates?: number[]
): PlateCalculationResult {
  const barWeight = getBarWeight(unit, profile);
  const basePlates =
    enabledPlates !== undefined ? enabledPlates : getAvailablePlates(unit, profile);
  const sortedPlates = [...basePlates]
    .filter((p) => Number.isFinite(p) && p > 0)
    .sort((a, b) => b - a);
  const safeTarget = Number.isFinite(targetWeight) && targetWeight > 0 ? targetWeight : barWeight;

  if (safeTarget < barWeight) {
    return {
      barWeight,
      targetWeight: safeTarget,
      perSideWeight: 0,
      plates: [],
      achievedWeight: barWeight,
      remainder: roundClean(barWeight - safeTarget),
      isExact: false,
      belowBar: true,
      nearestLower: barWeight,
      nearestHigher: barWeight,
    };
  }

  if (sortedPlates.length === 0) {
    return {
      barWeight,
      targetWeight: safeTarget,
      perSideWeight: 0,
      plates: [],
      achievedWeight: barWeight,
      remainder: roundClean(safeTarget - barWeight),
      isExact: Math.abs(safeTarget - barWeight) < 0.01,
      belowBar: false,
      nearestLower: barWeight,
      nearestHigher: barWeight,
    };
  }

  // Integer quarter-units (×4) handle 1.25, 2.5, 5, 10, 15, 20, 25, 35, 45 exactly
  const SCALE = 4;
  const plateInts = sortedPlates.map((p) => Math.round(p * SCALE));
  const desiredPerSideInt = Math.round(((safeTarget - barWeight) / 2) * SCALE);
  const maxPlateInt = plateInts[0];
  const limit = Math.min(2400, Math.max(0, desiredPerSideInt + maxPlateInt));

  const dp = new Int32Array(limit + 1).fill(Infinity);
  const prevSum = new Int32Array(limit + 1).fill(-1);
  const prevPlateIdx = new Int32Array(limit + 1).fill(-1);
  dp[0] = 0;

  for (let idx = 0; idx < plateInts.length; idx++) {
    const p = plateInts[idx];
    if (p <= 0) continue;
    for (let s = p; s <= limit; s++) {
      if (dp[s - p] + 1 < dp[s]) {
        dp[s] = dp[s - p] + 1;
        prevSum[s] = s - p;
        prevPlateIdx[s] = idx;
      }
    }
  }

  // Find closest achievable sum (preferring fewer plates, then lower on exact tie)
  let lowerSum = 0;
  let higherSum = -1;
  const clampedTarget = Math.min(desiredPerSideInt, limit);

  for (let s = clampedTarget; s >= 0; s--) {
    if (dp[s] < Infinity) {
      lowerSum = s;
      break;
    }
  }
  for (let s = clampedTarget; s <= limit; s++) {
    if (dp[s] < Infinity) {
      higherSum = s;
      break;
    }
  }

  let chosenSum = lowerSum;
  if (higherSum !== -1) {
    const diffLower = Math.abs(desiredPerSideInt - lowerSum);
    const diffHigher = Math.abs(higherSum - desiredPerSideInt);
    if (diffHigher < diffLower) {
      chosenSum = higherSum;
    }
  }

  // Reconstruct plate counts
  const counts = new Map<number, number>();
  let cur = chosenSum;
  while (cur > 0 && prevPlateIdx[cur] !== -1) {
    const pVal = sortedPlates[prevPlateIdx[cur]];
    counts.set(pVal, (counts.get(pVal) ?? 0) + 1);
    cur = prevSum[cur];
  }

  const plates: PlateBreakdownItem[] = sortedPlates
    .filter((p) => (counts.get(p) ?? 0) > 0)
    .map((p) => ({ plate: p, count: counts.get(p) ?? 0 }));

  const achievedPerSide = roundClean(chosenSum / SCALE);
  const achievedWeight = roundClean(barWeight + achievedPerSide * 2);
  const remainder = roundClean(Math.abs(safeTarget - achievedWeight));
  const isExact = remainder < 0.01;
  const nearestLower = roundClean(barWeight + (lowerSum / SCALE) * 2);
  const nearestHigher =
    higherSum !== -1 ? roundClean(barWeight + (higherSum / SCALE) * 2) : nearestLower;

  return {
    barWeight,
    targetWeight: safeTarget,
    perSideWeight: achievedPerSide,
    plates,
    achievedWeight,
    remainder,
    isExact,
    belowBar: false,
    nearestLower,
    nearestHigher,
  };
}

export interface ProgressionTarget {
  isBump: boolean;
  label: string;
  suggestedWeight?: number;
}

export function formatCompactNumber(n: number): string {
  if (!Number.isFinite(n)) return '0';
  const rounded = Math.round(n * 100) / 100;
  if (Number.isInteger(rounded)) {
    return rounded.toLocaleString('en-US');
  }
  return rounded.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

export function computeProgressionTarget(
  prevSets: LoggedSet[] | undefined,
  repRange: [number, number],
  equipment: EquipmentType,
  unit: WeightUnit,
  profile: GymProfile
): ProgressionTarget {
  const [minReps, maxReps] = repRange;
  const working = (prevSets ?? []).filter((s) => s.tag !== 'W' && s.reps > 0);

  if (working.length === 0) {
    return {
      isBump: false,
      label: `Target ${minReps}–${maxReps} reps`,
    };
  }

  const step = getWeightStep(equipment, unit, profile);
  const converted = working.map((s) => ({
    weight: snapWeight(convertWeight(s.weight, s.unit, unit), equipment, unit, profile),
    reps: s.reps,
  }));

  const maxPrevWeight = Math.max(...converted.map((s) => s.weight));
  const bumpWeight = snapWeight(maxPrevWeight + step, equipment, unit, profile);

  if (profile.progressionMode === 'standard_dp') {
    const allHitTop = converted.every((s) => s.reps >= maxReps);
    if (allHitTop) {
      return {
        isBump: true,
        suggestedWeight: bumpWeight,
        label: `↑ ${formatCompactNumber(bumpWeight)} ${unit} × ${minReps}–${maxReps}`,
      };
    }
    return {
      isBump: false,
      suggestedWeight: maxPrevWeight,
      label: `Hold ${formatCompactNumber(maxPrevWeight)} ${unit} · Hit ${maxReps}s`,
    };
  }

  // Dynamic Double Progression: bump individual sets that hit top of range
  const readyIndices = converted
    .map((s, idx) => (s.reps >= maxReps ? idx + 1 : -1))
    .filter((i) => i > 0);

  if (readyIndices.length === converted.length) {
    return {
      isBump: true,
      suggestedWeight: bumpWeight,
      label: `↑ All sets → ${formatCompactNumber(bumpWeight)} ${unit}`,
    };
  }

  if (readyIndices.length > 0) {
    return {
      isBump: true,
      suggestedWeight: bumpWeight,
      label: `↑ Set ${readyIndices.join(', ')} → ${formatCompactNumber(bumpWeight)} ${unit} · Hold ${formatCompactNumber(maxPrevWeight)}`,
    };
  }

  return {
    isBump: false,
    suggestedWeight: maxPrevWeight,
    label: `Hold ${formatCompactNumber(maxPrevWeight)} ${unit} · Build to ${maxReps}`,
  };
}

export function estimate1RM(weight: number, reps: number): number {
  if (weight <= 0 || reps <= 0) return 0;
  if (reps === 1) return weight;
  return weight * (1 + reps / 30);
}

// --- Mixed KG + LB Plate Calculator Engine ---

export const LB_TO_KG = 0.45359237;

export type PlateCalcMode = 'kg' | 'lb' | 'mix';

export type BarChoice = '20kg' | '45lb';

export interface PlateSpec {
  id: string;
  value: number;
  unit: WeightUnit;
  weightKg: number;
}

export interface MixedPlateItem {
  plate: PlateSpec;
  count: number;
}

export interface MixedPlateResult {
  barWeightDisplay: number;
  barWeightKg: number;
  targetWeightDisplay: number;
  targetWeightKg: number;
  perSideDisplay: number;
  perSideKg: number;
  achievedTotalDisplay: number;
  achievedTotalKg: number;
  diffDisplay: number;
  isExact: boolean;
  belowBar: boolean;
  plates: MixedPlateItem[];
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

export function getPlatePool(unit: WeightUnit, profile: GymProfile): PlateSpec[] {
  if (unit === 'kg') {
    const denoms =
      profile.smallestPlateKg === 1.25
        ? [25, 20, 15, 10, 5, 2.5, 1.25]
        : [25, 20, 15, 10, 5, 2.5];
    return denoms.map((value) => ({
      id: `kg:${value}`,
      value,
      unit: 'kg',
      weightKg: value,
    }));
  }
  const denoms =
    profile.smallestPlateLb === 2.5 ? [45, 35, 25, 10, 5, 2.5] : [45, 35, 25, 10, 5];
  return denoms.map((value) => ({
    id: `lb:${value}`,
    value,
    unit: 'lb',
    weightKg: value * LB_TO_KG,
  }));
}

export function getBarWeightKg(barChoice: BarChoice): number {
  return barChoice === '20kg' ? 20 : 45 * LB_TO_KG;
}

export function calculateMixedPlatesPerSide(
  targetWeightDisplay: number,
  displayUnit: WeightUnit,
  barChoice: BarChoice,
  enabledPool: PlateSpec[]
): MixedPlateResult {
  const barWeightKg = getBarWeightKg(barChoice);
  const barWeightDisplay =
    barChoice === '20kg' && displayUnit === 'kg'
      ? 20
      : barChoice === '45lb' && displayUnit === 'lb'
        ? 45
        : round1(displayUnit === 'kg' ? barWeightKg : barWeightKg / LB_TO_KG);

  const safeTargetDisplay =
    Number.isFinite(targetWeightDisplay) && targetWeightDisplay > 0
      ? targetWeightDisplay
      : barWeightDisplay;
  const targetWeightKg =
    displayUnit === 'kg' ? safeTargetDisplay : safeTargetDisplay * LB_TO_KG;

  if (targetWeightKg < barWeightKg - 0.01) {
    return {
      barWeightDisplay,
      barWeightKg,
      targetWeightDisplay: safeTargetDisplay,
      targetWeightKg,
      perSideDisplay: 0,
      perSideKg: 0,
      achievedTotalDisplay: barWeightDisplay,
      achievedTotalKg: barWeightKg,
      diffDisplay: round1(barWeightDisplay - safeTargetDisplay),
      isExact: false,
      belowBar: true,
      plates: [],
    };
  }

  const sortedPool = [...enabledPool]
    .filter((p) => p.weightKg > 0)
    .sort((a, b) => b.weightKg - a.weightKg);

  if (sortedPool.length === 0) {
    const diffDisplay = round1(barWeightDisplay - safeTargetDisplay);
    return {
      barWeightDisplay,
      barWeightKg,
      targetWeightDisplay: safeTargetDisplay,
      targetWeightKg,
      perSideDisplay: 0,
      perSideKg: 0,
      achievedTotalDisplay: barWeightDisplay,
      achievedTotalKg: barWeightKg,
      diffDisplay,
      isExact: Math.abs(diffDisplay) < 0.05,
      belowBar: false,
      plates: [],
    };
  }

  const desiredPerSideKg = Math.max(0, (targetWeightKg - barWeightKg) / 2);
  let remainingKg = desiredPerSideKg;
  const counts = new Map<string, number>();

  // Greedy floor pass (heaviest plate first)
  let safetyCounter = 0;
  for (const plate of sortedPool) {
    while (plate.weightKg <= remainingKg + 0.0005 && safetyCounter < 40) {
      counts.set(plate.id, (counts.get(plate.id) ?? 0) + 1);
      remainingKg -= plate.weightKg;
      safetyCounter += 1;
    }
  }

  // Check if adding one more plate gives a strictly closer achievable total
  const floorPerSideKg = desiredPerSideKg - remainingKg;
  let bestExtra: PlateSpec | null = null;
  let bestError = Math.abs(remainingKg);

  for (const plate of sortedPool) {
    const overErr = Math.abs(floorPerSideKg + plate.weightKg - desiredPerSideKg);
    if (overErr < bestError - 0.005) {
      bestError = overErr;
      bestExtra = plate;
    }
  }

  if (bestExtra) {
    counts.set(bestExtra.id, (counts.get(bestExtra.id) ?? 0) + 1);
  }

  const plates: MixedPlateItem[] = sortedPool
    .filter((p) => (counts.get(p.id) ?? 0) > 0)
    .map((p) => ({ plate: p, count: counts.get(p.id) ?? 0 }));

  const perSideKg = plates.reduce((sum, item) => sum + item.plate.weightKg * item.count, 0);
  const achievedTotalKg = barWeightKg + perSideKg * 2;
  const perSideDisplay = round1(displayUnit === 'kg' ? perSideKg : perSideKg / LB_TO_KG);
  const achievedTotalDisplay = round1(
    displayUnit === 'kg' ? achievedTotalKg : achievedTotalKg / LB_TO_KG
  );
  const diffDisplay = round1(achievedTotalDisplay - safeTargetDisplay);
  const isExact = Math.abs(diffDisplay) < 0.05;

  return {
    barWeightDisplay,
    barWeightKg,
    targetWeightDisplay: safeTargetDisplay,
    targetWeightKg,
    perSideDisplay,
    perSideKg,
    achievedTotalDisplay,
    achievedTotalKg,
    diffDisplay,
    isExact,
    belowBar: false,
    plates,
  };
}
