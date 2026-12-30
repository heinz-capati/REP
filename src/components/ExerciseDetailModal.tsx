import { useEffect, useMemo, useState } from 'react';
import { Trophy, X } from 'lucide-react';
import type { RepStore } from '../types/rep';
import { fromDateKey } from '../utils/dates';
import { formatCompactNumber } from '../utils/gymMath';
import { computeExerciseAnalytics } from '../utils/statsMath';

interface ExerciseDetailModalProps {
  isOpen: boolean;
  exerciseId: string | null;
  exerciseName: string;
  muscle?: string;
  equipment?: string;
  store: RepStore;
  onClose: () => void;
}

type DetailTab = 'history' | 'charts' | 'records';
type ChartMetric = 'topWeight' | 'e1rm';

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

function formatDateLong(key: string): string {
  const d = fromDateKey(key);
  return `${MONTHS_SHORT[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

export function ExerciseDetailModal({
  isOpen,
  exerciseId,
  exerciseName,
  muscle,
  equipment,
  store,
  onClose,
}: ExerciseDetailModalProps) {
  const [tab, setTab] = useState<DetailTab>('history');
  const [chartMetric, setChartMetric] = useState<ChartMetric>('topWeight');
  const [selectedPointIdx, setSelectedPointIdx] = useState<number | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setTab('history');
    setChartMetric('topWeight');
    setSelectedPointIdx(null);
  }, [isOpen, exerciseId]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  const displayUnit =
    exerciseId ? (store.exerciseUnitOverrides[exerciseId] ?? store.unit) : store.unit;

  const analytics = useMemo(() => {
    if (!exerciseId) return null;
    return computeExerciseAnalytics(exerciseId, store.completedLifts, displayUnit);
  }, [exerciseId, store.completedLifts, displayUnit]);

  if (!isOpen || !exerciseId || !analytics) return null;

  const chartPoints = analytics.chartPoints;
  const activePoint =
    selectedPointIdx !== null && chartPoints[selectedPointIdx]
      ? chartPoints[selectedPointIdx]
      : chartPoints[chartPoints.length - 1] ?? null;

  // Minimalist SVG line chart coordinates
  const svgWidth = 340;
  const svgHeight = 148;
  const padX = 20;
  const padY = 20;
  const values = chartPoints.map((p) => p[chartMetric]);
  const minVal = values.length > 0 ? Math.min(...values) : 0;
  const maxVal = values.length > 0 ? Math.max(...values) : 1;
  const range = Math.max(1, maxVal - minVal);

  const coords = chartPoints.map((p, idx) => {
    const x =
      chartPoints.length === 1
        ? svgWidth / 2
        : padX + (idx / (chartPoints.length - 1)) * (svgWidth - padX * 2);
    const y =
      svgHeight - padY - ((p[chartMetric] - minVal) / range) * (svgHeight - padY * 2);
    return { x, y, point: p, idx };
  });

  const polyline = coords.map((c) => `${c.x},${c.y}`).join(' ');

  return (
    <div
      className="fixed inset-0 z-[65] flex items-end justify-center bg-black/75 backdrop-blur-[2px] animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="exercise-detail-title"
    >
      <div
        className="w-full max-w-[430px] max-h-[88dvh] bg-[#141416] border-t sm:border-x border-[#262629] rounded-t-2xl flex flex-col overflow-hidden animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 pt-3 pb-3 border-b border-[#262629] space-y-3 shrink-0">
          <div className="w-10 h-1 rounded-full bg-[#262629] mx-auto" aria-hidden="true" />

          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h2
                id="exercise-detail-title"
                className="font-display text-[19px] font-bold tracking-tight text-[#F5F5F7] leading-snug"
              >
                {exerciseName}
              </h2>
              {(muscle || equipment) && (
                <p className="font-mono text-[10px] uppercase tracking-widest text-[#8E8E93] mt-0.5">
                  {[muscle, equipment].filter(Boolean).join(' · ')}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close exercise history"
              className="w-8 h-8 rounded-full bg-[#1C1C1F] flex items-center justify-center text-[#8E8E93] hover:text-[#F5F5F7] cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* 3-Tab Segmented Control */}
          <div
            className="grid grid-cols-3 gap-1 bg-[#0A0A0B] rounded-xl p-1 font-mono text-[11px] font-semibold tracking-wider uppercase"
            role="tablist"
          >
            {(['history', 'charts', 'records'] as const).map((t) => {
              const active = tab === t;
              return (
                <button
                  key={t}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(t)}
                  className={`h-8 rounded-lg transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#1C1C1F] text-[#F5F5F7]'
                      : 'text-[#8E8E93] hover:text-[#F5F5F7]'
                  }`}
                >
                  {t}
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
          {/* History Tab */}
          {tab === 'history' && (
            <div className="space-y-2.5">
              {analytics.history.length === 0 ? (
                <div className="bg-[#0A0A0B] rounded-2xl p-6 text-center">
                  <p className="text-[13px] text-[#8E8E93]">
                    No logged sessions for this exercise yet.
                  </p>
                </div>
              ) : (
                analytics.history.map((item) => (
                  <div
                    key={`${item.date}-${item.workoutTitle}`}
                    className="bg-[#0A0A0B] rounded-2xl p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-semibold text-[#F5F5F7]">
                        {formatDateLong(item.date)}
                      </span>
                      <span className="tabular-mono text-[10.5px] text-[#8E8E93]">
                        e1RM {formatCompactNumber(item.e1rmDisplay)} {displayUnit}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {item.sets.map((s, idx) => (
                        <span
                          key={idx}
                          className={`px-2.5 py-1 rounded-lg tabular-mono text-[12px] font-medium ${
                            s.tag === 'W'
                              ? 'bg-[#141416] text-[#8E8E93]'
                              : s.tag === 'F'
                                ? 'bg-[#B8F300]/12 text-[#B8F300]'
                                : s.tag === 'D'
                                  ? 'bg-[#FF5A1F]/12 text-[#FF5A1F]'
                                  : 'bg-[#1C1C1F] text-[#F5F5F7]'
                          }`}
                        >
                          {s.tag !== 'normal' && (
                            <span className="font-bold mr-1 opacity-80">{s.tag}</span>
                          )}
                          {formatCompactNumber(s.weight)} {s.unit} × {s.reps}
                        </span>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* Charts Tab */}
          {tab === 'charts' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex bg-[#0A0A0B] rounded-lg p-0.5 font-mono text-[10.5px]">
                  {(
                    [
                      { id: 'topWeight' as const, label: 'Top Weight' },
                      { id: 'e1rm' as const, label: 'Est. 1RM' },
                    ]
                  ).map((m) => {
                    const active = chartMetric === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setChartMetric(m.id)}
                        className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#1C1C1F] text-[#F5F5F7] font-semibold'
                            : 'text-[#8E8E93] hover:text-[#F5F5F7]'
                        }`}
                      >
                        {m.label}
                      </button>
                    );
                  })}
                </div>

                {activePoint && (
                  <div className="text-right">
                    <span className="tabular-mono text-[14px] font-bold text-[#FF5A1F]">
                      {formatCompactNumber(activePoint[chartMetric])} {displayUnit}
                    </span>
                    <span className="block font-mono text-[9.5px] text-[#8E8E93]">
                      {activePoint.label}
                    </span>
                  </div>
                )}
              </div>

              {coords.length < 2 ? (
                <div className="bg-[#0A0A0B] rounded-2xl p-6 text-center">
                  <p className="text-[13px] text-[#8E8E93]">
                    Log at least 2 sessions to plot your progression line.
                  </p>
                </div>
              ) : (
                <div className="bg-[#0A0A0B] rounded-2xl p-3">
                  <svg
                    viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                    className="w-full h-[160px] overflow-visible"
                  >
                    <polyline
                      fill="none"
                      stroke="#FF5A1F"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={polyline}
                    />
                    {coords.map((c) => {
                      const isActive = activePoint?.date === c.point.date;
                      return (
                        <g
                          key={c.point.date}
                          onClick={() => setSelectedPointIdx(c.idx)}
                          className="cursor-pointer"
                        >
                          <circle cx={c.x} cy={c.y} r="12" fill="transparent" />
                          <circle
                            cx={c.x}
                            cy={c.y}
                            r={isActive ? 5.5 : 3.5}
                            fill={isActive ? '#B8F300' : '#FF5A1F'}
                            stroke="#0A0A0B"
                            strokeWidth="2"
                          />
                        </g>
                      );
                    })}
                  </svg>

                  <div className="flex items-center justify-between px-2 pt-1 font-mono text-[10px] text-[#8E8E93]">
                    <span>{chartPoints[0].label}</span>
                    <span>
                      Min {formatCompactNumber(minVal)} · Max {formatCompactNumber(maxVal)}{' '}
                      {displayUnit}
                    </span>
                    <span>{chartPoints[chartPoints.length - 1].label}</span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Records Tab */}
          {tab === 'records' && (
            <div className="space-y-2.5">
              {!analytics.bestWeight || !analytics.bestSet || !analytics.bestE1rm ? (
                <div className="bg-[#0A0A0B] rounded-2xl p-6 text-center">
                  <p className="text-[13px] text-[#8E8E93]">
                    No personal records recorded yet.
                  </p>
                </div>
              ) : (
                <>
                  <div className="bg-[#0A0A0B] rounded-2xl p-4 flex items-center justify-between gap-2">
                    <div>
                      <span className="block font-mono text-[10px] uppercase tracking-widest text-[#8E8E93]">
                        All-Time Best Weight
                      </span>
                      <span className="block tabular-mono text-[24px] font-bold text-[#F5F5F7] mt-1">
                        {formatCompactNumber(analytics.bestWeight.value)}{' '}
                        <span className="text-[13px] font-normal text-[#8E8E93]">
                          {displayUnit}
                        </span>
                      </span>
                      <span className="block font-mono text-[10.5px] text-[#8E8E93] mt-0.5">
                        {formatDateLong(analytics.bestWeight.date)}
                      </span>
                    </div>
                    <Trophy className="w-5 h-5 text-[#FF5A1F] shrink-0" />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="bg-[#0A0A0B] rounded-2xl p-4">
                      <span className="block font-mono text-[10px] uppercase tracking-widest text-[#8E8E93]">
                        Best Set
                      </span>
                      <span className="block tabular-mono text-[19px] font-bold text-[#B8F300] mt-1.5">
                        {formatCompactNumber(analytics.bestSet.weight)} ×{' '}
                        {analytics.bestSet.reps}
                      </span>
                      <span className="block font-mono text-[10px] text-[#8E8E93] mt-1">
                        {displayUnit} · {formatDateLong(analytics.bestSet.date)}
                      </span>
                    </div>

                    <div className="bg-[#0A0A0B] rounded-2xl p-4">
                      <span className="block font-mono text-[10px] uppercase tracking-widest text-[#8E8E93]">
                        Est. 1RM
                      </span>
                      <span className="block tabular-mono text-[19px] font-bold text-[#F5F5F7] mt-1.5">
                        {formatCompactNumber(analytics.bestE1rm.value)}{' '}
                        <span className="text-[11px] font-normal text-[#8E8E93]">
                          {displayUnit}
                        </span>
                      </span>
                      <span className="block font-mono text-[10px] text-[#8E8E93] mt-1">
                        {formatDateLong(analytics.bestE1rm.date)}
                      </span>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
