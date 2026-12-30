import { useMemo, useState } from 'react';
import Model, { type IMuscleStats, type Muscle } from 'react-body-highlighter';
import { Check, ChevronLeft, ChevronRight, Flame, Search, X } from 'lucide-react';
import { EXERCISE_LIBRARY, MUSCLE_GROUPS } from '../data/exerciseLibrary';
import type { DateKey, RepStore } from '../types/rep';
import { addDays, fromDateKey, getMondayOfWeek, toDateKey } from '../utils/dates';
import { formatCompactNumber } from '../utils/gymMath';
import {
  MUSCLE_DISPLAY_NAME,
  computeBodyweightRollingStats,
  computeConsistencyMetrics,
  computeExerciseAnalytics,
  computeMuscleDetailComparison,
  computeMuscleEngagement,
  computeWeeklyVolumeSeries,
} from '../utils/statsMath';
import { ExerciseDetailModal } from './ExerciseDetailModal';

interface StatsScreenProps {
  store: RepStore;
  hasMinimizedSession: boolean;
}

type StatsSubTab = 'overview' | 'exercises';
type MuscleTimeframe = '1w' | '4w';
type VolumeBarMetric = 'sets' | 'volume';

const MONTHS_FULL = [
  'JANUARY',
  'FEBRUARY',
  'MARCH',
  'APRIL',
  'MAY',
  'JUNE',
  'JULY',
  'AUGUST',
  'SEPTEMBER',
  'OCTOBER',
  'NOVEMBER',
  'DECEMBER',
];

const MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const DAY_HEADERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as const;

export function StatsScreen({ store, hasMinimizedSession }: StatsScreenProps) {
  const today = useMemo(() => new Date(), []);
  const todayKey = useMemo(() => toDateKey(today), [today]);

  const [subTab, setSubTab] = useState<StatsSubTab>('overview');

  // Monthly calendar heatmap state
  const [monthCursor, setMonthCursor] = useState(
    () => new Date(today.getFullYear(), today.getMonth(), 1, 12, 0, 0)
  );
  const [selectedDayKey, setSelectedDayKey] = useState<DateKey>(todayKey);

  // Muscle engagement tracker state
  const [muscleTimeframe, setMuscleTimeframe] = useState<MuscleTimeframe>('1w');
  const [weekOffset, setWeekOffset] = useState(0); // 0 = current week, -1 = last week, ...
  const [selectedMuscle, setSelectedMuscle] = useState<Muscle | null>(null);

  // Weekly volume chart state
  const [volumeMetric, setVolumeMetric] = useState<VolumeBarMetric>('sets');
  const [selectedWeekIdx, setSelectedWeekIdx] = useState<number>(5);

  // Exercises sub-tab state
  const [exQuery, setExQuery] = useState('');
  const [exMuscleFilter, setExMuscleFilter] = useState<string>('All');

  // Exercise detail modal
  const [detailTarget, setDetailTarget] = useState<{
    id: string;
    name: string;
    muscle?: string;
    equipment?: string;
  } | null>(null);

  // --- Monthly Heatmap Calculation ---
  const monthGrid = useMemo(() => {
    const year = monthCursor.getFullYear();
    const month = monthCursor.getMonth();
    const firstOfMonth = new Date(year, month, 1, 12, 0, 0);
    const daysInMonth = new Date(year, month + 1, 0, 12, 0, 0).getDate();
    const leadingBlanks = (firstOfMonth.getDay() + 6) % 7; // Monday = 0
    const cells: (DateKey | null)[] = Array.from({ length: leadingBlanks }, () => null);
    for (let day = 1; day <= daysInMonth; day++) {
      cells.push(toDateKey(new Date(year, month, day, 12, 0, 0)));
    }
    return {
      label: `${MONTHS_FULL[month]} ${year}`,
      cells,
    };
  }, [monthCursor]);

  const selectedDayLifts = store.getCompletedLiftsForDate(selectedDayKey);
  const selectedDayActs = store.getActivitiesForDate(selectedDayKey);
  const selectedDayWeightKg = store.weightsKgByDate[selectedDayKey];
  const selectedDayCreatine = Boolean(store.creatineByDate[selectedDayKey]);
  const selectedDaySteps = store.stepsByDate[selectedDayKey] ?? 0;

  // --- Muscle Engagement Calculation ---
  const muscleRange = useMemo(() => {
    const thisMon = getMondayOfWeek(today);
    const endMon = addDays(thisMon, weekOffset * 7);
    const endDate = addDays(endMon, 6);
    const startDate =
      muscleTimeframe === '4w' ? addDays(endMon, -21) : endMon;
    return {
      startKey: toDateKey(startDate),
      endKey: toDateKey(endDate),
      label:
        muscleTimeframe === '4w'
          ? `${MONTHS_SHORT[startDate.getMonth()]} ${startDate.getDate()} – ${
              MONTHS_SHORT[endDate.getMonth()]
            } ${endDate.getDate()}`
          : `${MONTHS_SHORT[startDate.getMonth()]} ${startDate.getDate()} – ${
              MONTHS_SHORT[endDate.getMonth()]
            } ${endDate.getDate()}`,
    };
  }, [today, weekOffset, muscleTimeframe]);

  const engagement = useMemo(
    () =>
      computeMuscleEngagement(
        store.completedLifts,
        store.activities,
        muscleRange.startKey,
        muscleRange.endKey
      ),
    [store.completedLifts, store.activities, muscleRange.startKey, muscleRange.endKey]
  );

  const selectedMuscleEntry = selectedMuscle
    ? engagement.rankedMuscles.find((m) => m.muscle === selectedMuscle) ?? null
    : null;

  const selectedMuscleComparison = useMemo(
    () =>
      selectedMuscle
        ? computeMuscleDetailComparison(
            selectedMuscle,
            store.completedLifts,
            store.activities,
            muscleRange.startKey,
            muscleRange.endKey
          )
        : null,
    [selectedMuscle, store.completedLifts, store.activities, muscleRange.startKey, muscleRange.endKey]
  );

  // --- Consistency & Bodyweight Rolling Avg ---
  const consistency = useMemo(
    () =>
      computeConsistencyMetrics(
        store.completedLifts,
        store.activities,
        today,
        store.activeProgram
      ),
    [store.completedLifts, store.activities, today, store.activeProgram]
  );

  const bwStats = useMemo(
    () => computeBodyweightRollingStats(store.weightsKgByDate, store.unit),
    [store.weightsKgByDate, store.unit]
  );

  // --- 6-Week Volume Bars ---
  const volumeBars = useMemo(
    () => computeWeeklyVolumeSeries(store.completedLifts, store.unit, 6),
    [store.completedLifts, store.unit]
  );
  const maxBarValue = Math.max(
    1,
    ...volumeBars.map((b) => (volumeMetric === 'sets' ? b.workingSets : b.volumeDisplay))
  );
  const activeBar = volumeBars[Math.min(selectedWeekIdx, volumeBars.length - 1)] ?? null;
  const prevBar =
    selectedWeekIdx > 0 && selectedWeekIdx < volumeBars.length
      ? volumeBars[selectedWeekIdx - 1]
      : null;
  const activeBarDeltaPct = useMemo(() => {
    if (!activeBar || !prevBar) return null;
    const cur = volumeMetric === 'sets' ? activeBar.workingSets : activeBar.volumeDisplay;
    const prev = volumeMetric === 'sets' ? prevBar.workingSets : prevBar.volumeDisplay;
    if (prev <= 0) return null;
    return Math.round(((cur - prev) / prev) * 100);
  }, [activeBar, prevBar, volumeMetric]);

  // --- Exercises Library List ---
  const filteredExercises = useMemo(() => {
    const q = exQuery.trim().toLowerCase();
    // Combine library with any custom exercises found in completedLifts
    const byId = new Map<string, { id: string; name: string; muscle: string; equipment: string }>();
    for (const ex of EXERCISE_LIBRARY) {
      byId.set(ex.id, {
        id: ex.id,
        name: ex.name,
        muscle: ex.muscle,
        equipment: ex.equipment,
      });
    }
    for (const lift of store.completedLifts) {
      for (const ex of lift.exercises ?? []) {
        if (!byId.has(ex.exerciseId)) {
          byId.set(ex.exerciseId, {
            id: ex.exerciseId,
            name: ex.name,
            muscle: 'Custom',
            equipment: ex.equipment,
          });
        }
      }
    }

    return Array.from(byId.values()).filter((ex) => {
      const matchesMuscle = exMuscleFilter === 'All' || ex.muscle === exMuscleFilter;
      const matchesQ =
        !q ||
        ex.name.toLowerCase().includes(q) ||
        ex.muscle.toLowerCase().includes(q) ||
        ex.equipment.toLowerCase().includes(q);
      return matchesMuscle && matchesQ;
    });
  }, [exQuery, exMuscleFilter, store.completedLifts]);

  const handleMuscleSvgClick = (stats: IMuscleStats) => {
    setSelectedMuscle((prev) => (prev === stats.muscle ? null : stats.muscle));
  };

  // Spotlight dimming on SVG when a muscle is selected
  const displayedModelData = useMemo(() => {
    if (!selectedMuscle) return engagement.modelData;
    const match = engagement.rankedMuscles.find((m) => m.muscle === selectedMuscle);
    return [
      {
        name: MUSCLE_DISPLAY_NAME[selectedMuscle] ?? selectedMuscle,
        muscles: [selectedMuscle],
        frequency: match ? match.frequency : 3,
      },
    ];
  }, [selectedMuscle, engagement.modelData, engagement.rankedMuscles]);

  // Sparkline coordinates for taller 7D AVG WT card
  const sparklineData = useMemo(() => {
    const pts = bwStats.series;
    if (pts.length < 2) return null;
    const minV = Math.min(...pts.map((p) => p.value));
    const maxV = Math.max(...pts.map((p) => p.value));
    const rng = Math.max(0.2, maxV - minV);
    const coords = pts.map((p, idx) => ({
      x: (idx / (pts.length - 1)) * 112 + 4,
      y: 33 - ((p.value - minV) / rng) * 26,
      date: p.date,
    }));
    const polyline = coords.map((c) => `${c.x},${c.y}`).join(' ');
    return { coords, polyline };
  }, [bwStats.series]);

  return (
    <div
      className={`px-4 pt-3.5 space-y-4 ${
        hasMinimizedSession ? 'pb-[136px]' : 'pb-[84px]'
      }`}
    >
      {/* Top Sub-Toggle: OVERVIEW | EXERCISES */}
      <div
        className="grid grid-cols-2 gap-1 bg-[#141416] border border-[#262629] rounded-xl p-1 font-mono text-[11px] font-semibold tracking-wider uppercase"
        role="tablist"
        aria-label="Stats view"
      >
        {(
          [
            { id: 'overview' as const, label: 'Overview' },
            { id: 'exercises' as const, label: 'Exercises' },
          ]
        ).map((opt) => {
          const active = subTab === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSubTab(opt.id)}
              className={`h-8 rounded-lg transition-colors cursor-pointer ${
                active
                  ? 'bg-[#1C1C1F] text-[#F5F5F7]'
                  : 'text-[#8E8E93] hover:text-[#F5F5F7]'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {/* ===== OVERVIEW VIEW ===== */}
      {subTab === 'overview' && (
        <div className="space-y-4">
          {/* 1. Monthly Calendar Heatmap + Day Detail Card */}
          <section className="bg-[#141416] border border-[#262629] rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] font-semibold tracking-widest text-[#F5F5F7]">
                {monthGrid.label}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    setMonthCursor(
                      (prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1, 12, 0, 0)
                    )
                  }
                  aria-label="Previous month"
                  className="w-7 h-7 rounded-lg bg-[#1C1C1F] flex items-center justify-center text-[#8E8E93] hover:text-[#F5F5F7] cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setMonthCursor(
                      (prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1, 12, 0, 0)
                    )
                  }
                  aria-label="Next month"
                  className="w-7 h-7 rounded-lg bg-[#1C1C1F] flex items-center justify-center text-[#8E8E93] hover:text-[#F5F5F7] cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* M T W T F S S header */}
            <div className="grid grid-cols-7 gap-1.5 text-center font-mono text-[9.5px] text-[#8E8E93]">
              {DAY_HEADERS.map((d, i) => (
                <span key={i}>{d}</span>
              ))}
            </div>

            {/* Month cells — muted industrial tinted surfaces */}
            <div className="grid grid-cols-7 gap-1.5">
              {monthGrid.cells.map((key, idx) => {
                if (!key) {
                  return <div key={`blank-${idx}`} className="h-9" />;
                }
                const dots = store.getDotsForDate(key);
                const primary = dots[0];
                const hasMultiple = dots.length > 1;
                const isSelected = key === selectedDayKey;
                const isToday = key === todayKey;
                const dayNum = Number(key.slice(8, 10));

                const cellStyle =
                  primary === 'lift'
                    ? 'bg-[#2B140C] border-[#FF5A1F]/45 text-[#FF5A1F]'
                    : primary === 'conditioning'
                      ? 'bg-[#1F2806] border-[#B8F300]/40 text-[#B8F300]'
                      : primary === 'cardio'
                        ? 'bg-[#1E1E22] border-[#F5F5F7]/30 text-[#F5F5F7]'
                        : primary === 'recovery'
                          ? 'bg-[#18181B] border-[#8E8E93]/35 text-[#8E8E93]'
                          : 'bg-[#141416] border-[#1E1E22] text-[#8E8E93]/75';

                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSelectedDayKey(key)}
                    aria-label={key}
                    className={`relative h-9 rounded-lg border flex items-center justify-center tabular-mono text-[11px] font-semibold transition-all cursor-pointer ${cellStyle} ${
                      isSelected
                        ? 'border-[#F5F5F7] ring-1 ring-[#F5F5F7]'
                        : isToday
                          ? 'ring-1 ring-[#FF5A1F]/70'
                          : 'hover:border-[#3A3A40]'
                    }`}
                  >
                    {dayNum}
                    {hasMultiple && (
                      <span
                        aria-hidden="true"
                        className={`absolute top-1 right-1 w-[5px] h-[5px] rounded-full ${
                          dots[1] === 'conditioning'
                            ? 'bg-[#B8F300]'
                            : dots[1] === 'lift'
                              ? 'bg-[#FF5A1F]'
                              : 'bg-[#F5F5F7]'
                        }`}
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Legend */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[9.5px] text-[#8E8E93] pt-0.5">
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-[2px] bg-[#FF5A1F]/80" /> Lift
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-[2px] bg-[#B8F300]/80" /> Boxing
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-[2px] bg-[#F5F5F7]/80" /> Run / Other
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-[2px] bg-[#1E1E22]" /> Rest
              </span>
            </div>

            {/* Slim Day Detail Card */}
            <div className="bg-[#0A0A0B] rounded-xl px-3.5 py-2.5 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[#F5F5F7]">
                  {MONTHS_SHORT[fromDateKey(selectedDayKey).getMonth()]}{' '}
                  {fromDateKey(selectedDayKey).getDate()}
                  {selectedDayKey === todayKey && (
                    <span className="text-[#FF5A1F] ml-1.5">Today</span>
                  )}
                </span>
                <div className="flex flex-wrap items-center justify-end gap-2 font-mono text-[10px] text-[#8E8E93]">
                  {selectedDaySteps > 0 && (
                    <span
                      className={`tabular-mono ${
                        selectedDaySteps >= store.dailyStepGoal ? 'text-[#B8F300]' : ''
                      }`}
                    >
                      {selectedDaySteps.toLocaleString('en-US')} steps
                    </span>
                  )}
                  {selectedDayWeightKg !== undefined && (
                    <span className="tabular-mono">
                      {formatCompactNumber(
                        store.unit === 'lb'
                          ? Math.round(selectedDayWeightKg * 2.20462 * 10) / 10
                          : selectedDayWeightKg
                      )}{' '}
                      {store.unit}
                    </span>
                  )}
                  {selectedDayCreatine && (
                    <span className="inline-flex items-center gap-0.5 text-[#B8F300]">
                      <Check className="w-3 h-3" strokeWidth={3} /> Creatine
                    </span>
                  )}
                </div>
              </div>

              {selectedDayLifts.length === 0 && selectedDayActs.length === 0 ? (
                <p className="text-[12px] text-[#8E8E93]">Rest day · No sessions logged</p>
              ) : (
                <div className="space-y-1">
                  {selectedDayLifts.map((lift) => (
                    <div
                      key={lift.id}
                      className="flex items-center justify-between gap-2 text-[12px]"
                    >
                      <span className="inline-flex items-center gap-1.5 text-[#F5F5F7] truncate">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#FF5A1F] shrink-0" />
                        <span className="truncate">{lift.title.split(' — ')[0]}</span>
                      </span>
                      <span className="tabular-mono text-[10.5px] text-[#8E8E93] shrink-0">
                        {lift.workingSets ?? 15}s · {lift.durationMin}m
                      </span>
                    </div>
                  ))}
                  {selectedDayActs.map((act) => {
                    const dotClass =
                      act.type === 'boxing'
                        ? 'bg-[#B8F300]'
                        : act.type === 'extra_lift' ||
                            (act.type === 'custom' && act.dotColor === 'lift')
                          ? 'bg-[#FF5A1F]'
                          : act.type === 'custom' && act.dotColor === 'conditioning'
                            ? 'bg-[#B8F300]'
                            : act.type === 'custom' && act.dotColor === 'recovery'
                              ? 'bg-[#8E8E93]'
                              : 'bg-[#F5F5F7]';
                    const name =
                      act.type === 'boxing'
                        ? 'Boxing'
                        : act.type === 'run'
                          ? `Run · ${act.distanceKm} km`
                          : act.type === 'basketball'
                            ? 'Basketball'
                            : act.title;
                    return (
                      <div
                        key={act.id}
                        className="flex items-center justify-between gap-2 text-[12px]"
                      >
                        <span className="inline-flex items-center gap-1.5 text-[#F5F5F7] truncate">
                          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotClass}`} />
                          <span className="truncate">{name}</span>
                        </span>
                        <span className="tabular-mono text-[10.5px] text-[#8E8E93] shrink-0">
                          {act.durationMin ? `${act.durationMin}m` : ''}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* 2. Muscle Engagement Tracker (react-body-highlighter) */}
          <section className="bg-[#141416] border border-[#262629] rounded-2xl p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[10.5px] font-semibold tracking-widest uppercase text-[#F5F5F7]">
                Muscle Engagement
              </span>
              <div className="inline-flex bg-[#0A0A0B] rounded-lg p-0.5 font-mono text-[10px]">
                {(
                  [
                    { id: '1w' as const, label: 'This Week' },
                    { id: '4w' as const, label: '4 Weeks' },
                  ]
                ).map((opt) => {
                  const active = muscleTimeframe === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setMuscleTimeframe(opt.id);
                        setWeekOffset(0);
                      }}
                      className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#1C1C1F] text-[#F5F5F7] font-semibold'
                          : 'text-[#8E8E93] hover:text-[#F5F5F7]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Week range stepper */}
            <div className="flex items-center justify-between text-[11px] font-mono text-[#8E8E93]">
              <button
                type="button"
                onClick={() => setWeekOffset((w) => w - 1)}
                aria-label="Previous period"
                className="w-6 h-6 rounded-md bg-[#1C1C1F] flex items-center justify-center hover:text-[#F5F5F7] cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="tabular-mono">
                {muscleRange.label} · {engagement.totalWorkingSets} sets
              </span>
              <button
                type="button"
                disabled={weekOffset >= 0}
                onClick={() => setWeekOffset((w) => Math.min(0, w + 1))}
                aria-label="Next period"
                className="w-6 h-6 rounded-md bg-[#1C1C1F] flex items-center justify-center hover:text-[#F5F5F7] disabled:opacity-30 cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Side-by-side Front & Back SVG Silhouettes with spotlight dimming */}
            <div className="rep-body-map bg-[#0E0E10] rounded-xl px-2 py-3 grid grid-cols-2 gap-2 items-center">
              <div className="flex flex-col items-center">
                <Model
                  type="anterior"
                  data={displayedModelData}
                  bodyColor={selectedMuscle ? '#1C1C1F' : '#222225'}
                  highlightedColors={['#A8DD00', '#FF5A1F', '#4A4A52']}
                  onClick={handleMuscleSvgClick}
                  style={{ width: '100%', maxWidth: '148px' }}
                  svgStyle={{ width: '100%', height: 'auto', cursor: 'pointer' }}
                />
                <span className="font-mono text-[9px] tracking-widest uppercase text-[#8E8E93] mt-1">
                  Front
                </span>
              </div>

              <div className="flex flex-col items-center">
                <Model
                  type="posterior"
                  data={displayedModelData}
                  bodyColor={selectedMuscle ? '#1C1C1F' : '#222225'}
                  highlightedColors={['#A8DD00', '#FF5A1F', '#4A4A52']}
                  onClick={handleMuscleSvgClick}
                  style={{ width: '100%', maxWidth: '148px' }}
                  svgStyle={{ width: '100%', height: 'auto', cursor: 'pointer' }}
                />
                <span className="font-mono text-[9px] tracking-widest uppercase text-[#8E8E93] mt-1">
                  Back
                </span>
              </div>
            </div>

            {/* Volume Color Legend + helper hint */}
            <div className="space-y-1">
              <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 font-mono text-[9.5px] text-[#8E8E93]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#222225]" /> 0 working sets
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#A8DD00]" /> 1–6 working sets
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#FF5A1F]" /> 7+ working sets
                </span>
              </div>
              {!selectedMuscle && (
                <p className="text-center text-[11px] text-[#8E8E93]/75">
                  {engagement.totalWorkingSets === 0
                    ? 'Log a workout to see muscle engagement'
                    : 'Tap any muscle to inspect sets & exercises'}
                </p>
              )}
            </div>

            {/* Selected Muscle Filter Detail */}
            {selectedMuscle && (
              <div className="bg-[#0E0E10] border border-[#262629] rounded-xl p-3 space-y-2 animate-fade-in">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[#F5F5F7]">
                    {MUSCLE_DISPLAY_NAME[selectedMuscle] ?? selectedMuscle}
                    {selectedMuscleEntry
                      ? ` · ${selectedMuscleEntry.sets} working sets`
                      : ' · 0 working sets'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedMuscle(null)}
                    aria-label="Clear muscle selection"
                    className="text-[#8E8E93] hover:text-[#F5F5F7] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {selectedMuscleComparison && (
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10px] text-[#8E8E93] pb-1 border-b border-[#1C1C1F]">
                    <span>
                      Last trained:{' '}
                      <span className="text-[#F5F5F7]/90">
                        {selectedMuscleComparison.lastTrainedDate
                          ? `${MONTHS_SHORT[fromDateKey(selectedMuscleComparison.lastTrainedDate).getMonth()]} ${fromDateKey(selectedMuscleComparison.lastTrainedDate).getDate()}`
                          : '—'}
                      </span>
                    </span>
                    <span>
                      {muscleTimeframe === '4w' ? '4w vs prev 4w' : 'This week vs last'}:{' '}
                      <span className="tabular-mono text-[#F5F5F7]/90">
                        {selectedMuscleComparison.currentSets} vs {selectedMuscleComparison.prevSets}
                      </span>
                      {selectedMuscleComparison.deltaPct !== null && (
                        <span
                          className={`ml-1 tabular-mono font-semibold ${
                            selectedMuscleComparison.deltaPct > 0
                              ? 'text-[#B8F300]'
                              : 'text-[#8E8E93]'
                          }`}
                        >
                          ({selectedMuscleComparison.deltaPct > 0 ? '+' : ''}
                          {selectedMuscleComparison.deltaPct}%)
                        </span>
                      )}
                    </span>
                  </div>
                )}

                {!selectedMuscleEntry ? (
                  <p className="text-[12px] text-[#8E8E93]">
                    No working sets logged for this muscle in this timeframe.
                  </p>
                ) : (
                  <div className="space-y-1">
                    {selectedMuscleEntry.exercises.map((ex) => (
                      <button
                        key={ex.exerciseId}
                        type="button"
                        onClick={() =>
                          setDetailTarget({ id: ex.exerciseId, name: ex.name })
                        }
                        className="w-full flex items-center justify-between text-[12.5px] py-1.5 px-2 rounded-lg hover:bg-[#1C1C1F] text-left transition-colors cursor-pointer"
                      >
                        <span className="text-[#F5F5F7] truncate">{ex.name}</span>
                        <span className="tabular-mono text-[11px] text-[#8E8E93] shrink-0">
                          {ex.sets} sets
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Ranked Muscle List (synced highlight & dim) */}
            {engagement.rankedMuscles.length > 0 && (
              <div className="grid grid-cols-2 gap-1.5">
                {engagement.rankedMuscles.slice(0, 8).map((entry) => {
                  const active = selectedMuscle === entry.muscle;
                  const dimmed = selectedMuscle !== null && !active;
                  return (
                    <button
                      key={entry.muscle}
                      type="button"
                      onClick={() =>
                        setSelectedMuscle((prev) =>
                          prev === entry.muscle ? null : entry.muscle
                        )
                      }
                      aria-pressed={active}
                      className={`px-2.5 py-2 rounded-lg border flex items-center justify-between gap-2 text-left transition-all cursor-pointer ${
                        active
                          ? entry.frequency === 2
                            ? 'bg-[#1C1C1F] border-[#FF5A1F] text-[#F5F5F7]'
                            : 'bg-[#1C1C1F] border-[#F5F5F7]/75 text-[#F5F5F7]'
                          : dimmed
                            ? 'bg-[#0E0E10] border-transparent text-[#F5F5F7]/50 hover:opacity-100 hover:bg-[#1C1C1F]'
                            : 'bg-[#0E0E10] border-transparent hover:bg-[#1C1C1F] text-[#F5F5F7]/90'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5 text-[11.5px] truncate">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            entry.frequency === 2 ? 'bg-[#FF5A1F]' : 'bg-[#A8DD00]'
                          }`}
                        />
                        <span className="truncate">{entry.label}</span>
                      </span>
                      <span className="tabular-mono text-[10.5px] text-[#8E8E93] shrink-0">
                        {entry.sets}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* 3. Compact Metric Row (Consistency Streak + Bodyweight Rolling Avg) */}
          <section className="grid grid-cols-2 gap-2.5">
            {/* Tile 1: Consistency Streak (keeps Flame icon) */}
            <div className="bg-[#141416] border border-[#262629] rounded-2xl p-3.5 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[9.5px] uppercase tracking-widest text-[#8E8E93]">
                  Streak
                </span>
                <span className="w-7 h-7 rounded-lg bg-[#FF5A1F]/15 flex items-center justify-center shrink-0">
                  <Flame className="w-4 h-4 text-[#FF5A1F]" />
                </span>
              </div>

              <div>
                <p className="tabular-mono text-[22px] font-bold text-[#F5F5F7] leading-none">
                  {consistency.weeklyStreak}
                  <span className="text-[12px] font-normal text-[#8E8E93] ml-0.5">w</span>
                </p>
                <p className="tabular-mono text-[10.5px] text-[#8E8E93] mt-1">
                  {consistency.monthPlanned > 0
                    ? `${consistency.monthLogged}/${consistency.monthPlanned} this month`
                    : `${consistency.monthLogged} logged this month`}
                </p>
                <p className="text-[10px] text-[#8E8E93]/70 mt-0.5 leading-snug">
                  Lifts, boxing &amp; runs count
                </p>
              </div>
            </div>

            {/* Tile 2: Bodyweight 7-Day Rolling Avg + taller dotted Sparkline */}
            <div className="bg-[#141416] border border-[#262629] rounded-2xl p-3.5 flex flex-col justify-between gap-1.5">
              <div className="flex items-center justify-between gap-1">
                <span className="font-mono text-[9.5px] uppercase tracking-widest text-[#8E8E93]">
                  7d Avg Wt
                </span>
                {bwStats.deltaDisplay !== null && (
                  <span
                    className={`tabular-mono text-[10px] font-semibold ${
                      bwStats.deltaDisplay <= 0 ? 'text-[#B8F300]' : 'text-[#FF5A1F]'
                    }`}
                  >
                    {bwStats.deltaDisplay > 0 ? '+' : ''}
                    {bwStats.deltaDisplay.toFixed(1)} {store.unit}
                  </span>
                )}
              </div>

              <p className="tabular-mono text-[22px] font-bold text-[#F5F5F7] leading-none">
                {bwStats.rollingAvgDisplay !== null ? (
                  <>
                    {bwStats.rollingAvgDisplay.toFixed(1)}
                    <span className="text-[11px] font-normal text-[#8E8E93] ml-0.5">
                      {store.unit}
                    </span>
                  </>
                ) : (
                  '—'
                )}
              </p>

              {sparklineData && (
                <svg viewBox="0 0 120 40" className="w-full h-10 overflow-visible mt-0.5">
                  <line
                    x1="2"
                    y1="20"
                    x2="118"
                    y2="20"
                    stroke="#262629"
                    strokeWidth="1"
                    strokeDasharray="3 3"
                  />
                  <polyline
                    fill="none"
                    stroke="#A8DD00"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={sparklineData.polyline}
                  />
                  {sparklineData.coords.map((pt, i) => {
                    const isLast = i === sparklineData.coords.length - 1;
                    return (
                      <circle
                        key={pt.date}
                        cx={pt.x}
                        cy={pt.y}
                        r={isLast ? 2.8 : 1.8}
                        fill="#A8DD00"
                      />
                    );
                  })}
                </svg>
              )}
            </div>
          </section>

          {/* 4. Weekly Volume Summary (6-Week Bar Chart) */}
          <section className="bg-[#141416] border border-[#262629] rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="block font-mono text-[10.5px] font-semibold tracking-widest uppercase text-[#F5F5F7]">
                  6-Week Volume
                </span>
                {activeBar && (
                  <span className="tabular-mono text-[11px] text-[#8E8E93] flex flex-wrap items-center gap-x-1.5">
                    <span>
                      {activeBar.label}:{' '}
                      <span className="text-[#F5F5F7] font-semibold">
                        {volumeMetric === 'sets'
                          ? `${activeBar.workingSets} working sets`
                          : `${formatCompactNumber(activeBar.volumeDisplay)} ${store.unit}`}
                      </span>
                    </span>
                    {activeBarDeltaPct !== null && (
                      <span
                        className={`text-[10.5px] font-semibold ${
                          activeBarDeltaPct > 0 ? 'text-[#B8F300]' : 'text-[#8E8E93]'
                        }`}
                      >
                        · {activeBarDeltaPct > 0 ? '+' : ''}
                        {activeBarDeltaPct}% vs last week
                      </span>
                    )}
                  </span>
                )}
              </div>

              <div className="inline-flex bg-[#0A0A0B] rounded-lg p-0.5 font-mono text-[10px]">
                {(['sets', 'volume'] as const).map((m) => {
                  const active = volumeMetric === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setVolumeMetric(m)}
                      className={`px-2 py-1 rounded-md uppercase transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#1C1C1F] text-[#F5F5F7] font-semibold'
                          : 'text-[#8E8E93] hover:text-[#F5F5F7]'
                      }`}
                    >
                      {m}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="h-[118px] grid grid-cols-6 gap-2 items-end pt-2">
              {volumeBars.map((bar, idx) => {
                const rawVal = volumeMetric === 'sets' ? bar.workingSets : bar.volumeDisplay;
                const heightPct = Math.max(10, Math.round((rawVal / maxBarValue) * 100));
                const isSelected = idx === selectedWeekIdx;
                return (
                  <button
                    key={bar.weekStartKey}
                    type="button"
                    onClick={() => setSelectedWeekIdx(idx)}
                    className="h-full flex flex-col items-center justify-end gap-1.5 cursor-pointer group"
                  >
                    <div className="w-full flex-1 flex items-end">
                      <div
                        className={`w-full rounded-t-md transition-all ${
                          isSelected
                            ? 'bg-[#FF5A1F]'
                            : 'bg-[#2A2A2E] group-hover:bg-[#3A3A40]'
                        }`}
                        style={{ height: `${heightPct}%` }}
                      />
                    </div>
                    <span
                      className={`font-mono text-[9px] whitespace-nowrap leading-none ${
                        isSelected ? 'text-[#F5F5F7] font-semibold' : 'text-[#8E8E93]'
                      }`}
                    >
                      {bar.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* ===== EXERCISES VIEW ===== */}
      {subTab === 'exercises' && (
        <div className="space-y-3">
          {/* Search + Muscle filter pills */}
          <div className="h-10 px-3 rounded-xl bg-[#141416] border border-[#262629] focus-within:border-[#FF5A1F] flex items-center gap-2">
            <Search className="w-4 h-4 text-[#8E8E93] shrink-0" />
            <input
              type="text"
              value={exQuery}
              onChange={(e) => setExQuery(e.target.value)}
              placeholder="Search exercises..."
              aria-label="Search exercises"
              className="flex-1 min-w-0 bg-transparent text-[13.5px] text-[#F5F5F7] placeholder:text-[#8E8E93]/55 focus:outline-none"
            />
            {exQuery && (
              <button
                type="button"
                onClick={() => setExQuery('')}
                aria-label="Clear search"
                className="text-[#8E8E93] hover:text-[#F5F5F7] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {['All', ...MUSCLE_GROUPS].map((m) => {
              const active = exMuscleFilter === m;
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => setExMuscleFilter(m)}
                  className={`px-2.5 py-1 rounded-full font-mono text-[10px] tracking-wider uppercase whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#1C1C1F] text-[#F5F5F7] font-semibold'
                      : 'bg-[#141416] text-[#8E8E93] hover:text-[#F5F5F7]'
                  }`}
                >
                  {m}
                </button>
              );
            })}
          </div>

          <div className="space-y-1.5">
            {filteredExercises.map((ex) => {
              const unit = store.exerciseUnitOverrides[ex.id] ?? store.unit;
              const stats = computeExerciseAnalytics(ex.id, store.completedLifts, unit);
              return (
                <button
                  key={ex.id}
                  type="button"
                  onClick={() => setDetailTarget(ex)}
                  className="w-full bg-[#141416] hover:bg-[#1C1C1F] rounded-xl px-3.5 py-3 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-semibold text-[#F5F5F7] truncate">
                      {ex.name}
                    </p>
                    <p className="font-mono text-[10px] uppercase tracking-wider text-[#8E8E93] mt-0.5">
                      {ex.muscle} · {ex.equipment}
                      {stats.history.length > 0
                        ? ` · ${stats.history.length} sessions`
                        : ''}
                    </p>
                  </div>

                  {stats.bestSet ? (
                    <span className="tabular-mono text-[11.5px] font-semibold text-[#F5F5F7]/85 shrink-0">
                      {formatCompactNumber(stats.bestSet.weight)}×{stats.bestSet.reps}{' '}
                      <span className="text-[#8E8E93] font-normal">{unit}</span>
                    </span>
                  ) : (
                    <span className="font-mono text-[10px] text-[#8E8E93]/60 shrink-0">
                      No logs
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Slide-Up Exercise Detail Modal */}
      <ExerciseDetailModal
        isOpen={detailTarget !== null}
        exerciseId={detailTarget?.id ?? null}
        exerciseName={detailTarget?.name ?? ''}
        muscle={detailTarget?.muscle}
        equipment={detailTarget?.equipment}
        store={store}
        onClose={() => setDetailTarget(null)}
      />
    </div>
  );
}
