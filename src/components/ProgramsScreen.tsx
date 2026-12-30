import { useState } from 'react';
import { Archive, Check, ChevronDown, Edit3, Plus, Trash2, X } from 'lucide-react';
import {
  getCompactProgramDayLabel,
  getProgramDayActivities,
  getProgramDayDots,
  summarizeProgramFrequency,
} from '../data/programs';
import type {
  BlockHistoryEntry,
  CalendarDotKind,
  HeatmapCellState,
  HeatmapDayDetail,
  RepStore,
  TrainingProgram,
} from '../types/rep';
import { addDays, fromDateKey, getMondayOfWeek, toDateKey } from '../utils/dates';
import { ProgramBuilderModal } from './ProgramBuilderModal';

interface ProgramsScreenProps {
  store: RepStore;
  hasMinimizedSession: boolean;
  onNotify: (msg: string) => void;
  onDeleteProgram: (programId: string) => void;
  onDeleteHistory: (historyId: string) => void;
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

const DOT_CLASS: Record<CalendarDotKind, string> = {
  lift: 'bg-[#FF5A1F]',
  conditioning: 'bg-[#B8F300]',
  cardio: 'bg-[#F5F5F7]',
  recovery: 'bg-[#8E8E93]/70',
};

const HEATMAP_COLOR: Record<HeatmapCellState, string> = {
  empty: 'bg-[#1C1C1F]',
  lift: 'bg-[#FF5A1F]',
  boxing: 'bg-[#B8F300]',
  cardio: 'bg-[#F5F5F7]',
};

function formatDateReadable(key: string): string {
  const d = fromDateKey(key);
  return `${MONTHS_SHORT[d.getMonth()]} ${d.getDate()}`;
}

function formatDateRange(startKey: string, endKey: string): string {
  const start = fromDateKey(startKey);
  const end = fromDateKey(endKey);
  if (start.getFullYear() === end.getFullYear()) {
    return `${MONTHS_SHORT[start.getMonth()]} ${start.getDate()} – ${
      MONTHS_SHORT[end.getMonth()]
    } ${end.getDate()}, ${end.getFullYear()}`;
  }
  return `${MONTHS_SHORT[start.getMonth()]} ${start.getDate()}, ${start.getFullYear()} – ${
    MONTHS_SHORT[end.getMonth()]
  } ${end.getDate()}, ${end.getFullYear()}`;
}

export function ProgramsScreen({
  store,
  hasMinimizedSession,
  onNotify,
  onDeleteProgram,
  onDeleteHistory,
}: ProgramsScreenProps) {
  const {
    programs,
    activeBlock,
    activeProgram,
    blockHistory,
    saveProgram,
    activateProgram,
    endActiveBlock,
    updateBlockReflection,
  } = store;

  const [builderOpen, setBuilderOpen] = useState(false);
  const [editingProgram, setEditingProgram] = useState<TrainingProgram | null>(null);
  const [endBlockOpen, setEndBlockOpen] = useState(false);
  const [endBlockNote, setEndBlockNote] = useState('');
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);
  const [selectedHeatmapCell, setSelectedHeatmapCell] = useState<{
    historyId: string;
    detail: HeatmapDayDetail;
  } | null>(null);
  const [editingHistoryId, setEditingHistoryId] = useState<string | null>(null);
  const [historyNoteDraft, setHistoryNoteDraft] = useState('');

  const todayKey = toDateKey(new Date());
  const blockDays = activeBlock
    ? Math.max(
        1,
        Math.round(
          (fromDateKey(todayKey).getTime() - fromDateKey(activeBlock.startedAt).getTime()) /
            86400000
        ) + 1
      )
    : 1;
  const blockWeek = Math.max(1, Math.ceil(blockDays / 7));

  const handleOpenNew = () => {
    setEditingProgram(null);
    setBuilderOpen(true);
  };

  const handleOpenEdit = (program: TrainingProgram) => {
    setEditingProgram(program);
    setBuilderOpen(true);
  };

  const handleSaveProgram = (program: TrainingProgram) => {
    const isUpdate = programs.some((p) => p.id === program.id);
    saveProgram(program);
    onNotify(isUpdate ? `Updated ${program.name}` : `Created ${program.name}`);
  };

  const handleActivate = (program: TrainingProgram) => {
    activateProgram(program.id);
    onNotify(`Activated ${program.name}`);
  };

  const handleConfirmEndBlock = () => {
    const entry = endActiveBlock(endBlockNote);
    setEndBlockNote('');
    setEndBlockOpen(false);
    if (entry) {
      onNotify(`Archived ${entry.weeksCount}w block to history`);
    }
  };

  const startEditHistory = (entry: BlockHistoryEntry) => {
    setEditingHistoryId(entry.id);
    setHistoryNoteDraft(entry.reflection);
  };

  const saveHistoryNote = (historyId: string) => {
    updateBlockReflection(historyId, historyNoteDraft);
    setEditingHistoryId(null);
    onNotify('Reflection saved');
  };

  return (
    <div
      className={`px-4 pt-3.5 space-y-5 ${
        hasMinimizedSession ? 'pb-[136px]' : 'pb-[84px]'
      }`}
    >
      {/* 1. Active Program Hero Card */}
      {activeProgram && activeBlock ? (
        <section
          aria-label="Active program"
          className="bg-[#141416] border border-[#262629] rounded-2xl p-4 space-y-3.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold tracking-widest uppercase text-[#F5F5F7]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#FF5A1F]" />
              <span>Active Block</span>
            </span>
            <span className="tabular-mono text-[11px] text-[#8E8E93]">
              Week {blockWeek} · Started {formatDateReadable(activeBlock.startedAt)}
            </span>
          </div>

          <div>
            <h1 className="font-display text-[20px] font-bold tracking-tight text-[#F5F5F7] leading-snug">
              {activeProgram.name}
            </h1>
            <p className="font-mono text-[11px] text-[#8E8E93] mt-1">
              {summarizeProgramFrequency(activeProgram)}
            </p>
            {activeProgram.notes && (
              <p className="text-[12.5px] text-[#F5F5F7]/70 mt-2 leading-relaxed line-clamp-2">
                {activeProgram.notes}
              </p>
            )}
          </div>

          {/* Flat neutral 7-Day Hybrid Blueprint Strip with up to 3 tiny dots */}
          <div className="grid grid-cols-7 gap-1 pt-0.5">
            {ORDERED_WEEKDAYS.map(({ weekday, label }) => {
              const acts = getProgramDayActivities(activeProgram, weekday);
              const dots = getProgramDayDots(acts);
              const isRest = acts.length === 0;
              return (
                <div
                  key={weekday}
                  className="bg-[#1C1C1F] rounded-xl py-2 px-0.5 flex flex-col items-center gap-1.5"
                >
                  <span className="font-mono text-[8.5px] tracking-wider text-[#8E8E93]">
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
                      isRest ? 'text-[#8E8E93]/70' : 'text-[#F5F5F7]'
                    }`}
                  >
                    {getCompactProgramDayLabel(acts)}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => handleOpenEdit(activeProgram)}
              className="h-9 rounded-xl bg-[#1C1C1F] border border-[#262629] hover:border-[#3A3A40] text-[12.5px] font-medium text-[#F5F5F7] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5 text-[#8E8E93]" />
              <span>Edit Blueprint</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setEndBlockNote('');
                setEndBlockOpen(true);
              }}
              className="h-9 rounded-xl bg-[#0A0A0B] border border-[#262629] hover:bg-[#1C1C1F] text-[12.5px] font-medium text-[#8E8E93] hover:text-[#F5F5F7] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Archive className="w-3.5 h-3.5" />
              <span>End Block</span>
            </button>
          </div>
        </section>
      ) : (
        <section
          aria-label="Active block"
          className="bg-[#141416] border border-[#262629] rounded-2xl p-5 space-y-3"
        >
          <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold tracking-widest uppercase text-[#8E8E93]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#3A3A40]" />
            <span>Active Block</span>
          </span>
          <div>
            <h1 className="font-display text-[19px] font-bold tracking-tight text-[#F5F5F7]">
              No Active Block
            </h1>
            <p className="text-[12.5px] text-[#8E8E93] mt-1 leading-relaxed">
              Activate a saved program below or create a new one.
            </p>
          </div>
          <button
            type="button"
            onClick={handleOpenNew}
            className="h-9 px-3.5 rounded-xl bg-[#1C1C1F] border border-[#262629] hover:border-[#3A3A40] text-[#F5F5F7] font-medium text-[12.5px] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={2.4} />
            <span>New Program</span>
          </button>
        </section>
      )}

      {/* 2. Saved Programs List */}
      <section aria-label="Saved programs" className="space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="font-mono text-[10px] font-medium tracking-widest uppercase text-[#8E8E93]">
            Saved Programs
          </span>
          <button
            type="button"
            onClick={handleOpenNew}
            className="h-7 px-2.5 rounded-lg bg-[#FF5A1F] hover:bg-[#ff6d38] text-[#0A0A0B] font-semibold text-[11px] inline-flex items-center gap-1 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={2.5} />
            <span>New Program</span>
          </button>
        </div>

        {programs.length === 0 ? (
          <div className="bg-[#141416] rounded-2xl p-5 text-center">
            <p className="text-[12.5px] text-[#8E8E93]">
              No Saved Programs yet — tap + New Program to build your weekly blueprint.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {programs.map((program) => {
              const isActive = activeProgram?.id === program.id;
              return (
                <div
                  key={program.id}
                  className="bg-[#141416] border border-[#262629] rounded-2xl p-3.5 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="font-display text-[15.5px] font-bold tracking-tight text-[#F5F5F7] leading-snug">
                        {program.name}
                      </h2>
                      <p className="font-mono text-[10.5px] text-[#8E8E93] mt-0.5">
                        {summarizeProgramFrequency(program)}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {isActive && (
                        <span className="px-2 py-0.5 rounded-full bg-[#1C1C1F] text-[#F5F5F7] font-mono text-[9.5px] font-medium uppercase tracking-wider inline-flex items-center gap-1">
                          <Check className="w-2.5 h-2.5 text-[#B8F300]" strokeWidth={3} />
                          Active
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteProgram(program.id)}
                        aria-label={`Delete ${program.name}`}
                        title="Delete program"
                        className="w-7 h-7 rounded-lg hover:bg-[#1C1C1F] flex items-center justify-center text-[#8E8E93]/75 hover:text-[#FF5A1F] transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {program.focusTags.map((tag) => (
                      <span
                        key={tag}
                        className="px-2 py-0.5 rounded-md bg-[#1C1C1F] text-[10px] font-medium text-[#8E8E93]"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>

                  <div className="flex items-center gap-2 pt-0.5">
                    {!isActive && (
                      <button
                        type="button"
                        onClick={() => handleActivate(program)}
                        className="flex-1 h-8 rounded-lg bg-[#1C1C1F] border border-[#262629] hover:border-[#3A3A40] text-[#F5F5F7] font-medium text-[12px] transition-colors cursor-pointer"
                      >
                        Activate
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleOpenEdit(program)}
                      className={`${
                        isActive ? 'w-full' : 'flex-1'
                      } h-8 rounded-lg bg-[#0A0A0B] border border-[#262629] hover:bg-[#1C1C1F] text-[#8E8E93] hover:text-[#F5F5F7] font-medium text-[12px] transition-colors cursor-pointer`}
                    >
                      View / Edit
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 3. Minimalist Expandable Block History with Mini Calendar Heatmap */}
      <section aria-label="Block history" className="space-y-2.5">
        <span className="block font-mono text-[10px] font-medium tracking-widest uppercase text-[#8E8E93]">
          Block History
        </span>

        {blockHistory.length === 0 ? (
          <div className="bg-[#141416] rounded-2xl p-5 text-center">
            <p className="text-[13px] text-[#8E8E93]">
              End your active block when finished to archive it here for future reference.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {blockHistory.map((entry) => {
              const isExpanded = expandedHistoryId === entry.id;
              const isEditing = editingHistoryId === entry.id;
              const completionPct = Math.min(
                100,
                Math.round(
                  (entry.sessionsCompleted / Math.max(1, entry.sessionsPlanned)) * 100
                )
              );

              // Build week rows for the 7-column M T W T F S S calendar heatmap
              const startMon = getMondayOfWeek(fromDateKey(entry.startedAt));
              const detailList: HeatmapDayDetail[] =
                entry.heatmapDetails && entry.heatmapDetails.length > 0
                  ? entry.heatmapDetails
                  : entry.heatmapDays.map((state, idx) => ({
                      date: toDateKey(addDays(startMon, idx)),
                      state,
                    }));
              const weekRows: { monthLabel: string | null; cells: HeatmapDayDetail[] }[] = [];
              let prevMonth = -1;
              for (let i = 0; i < detailList.length; i += 7) {
                const slice = detailList.slice(i, i + 7);
                const firstDate = fromDateKey(slice[0].date);
                const m = firstDate.getMonth();
                const showMonth = m !== prevMonth;
                prevMonth = m;
                weekRows.push({
                  monthLabel: showMonth ? MONTHS_SHORT[m].toUpperCase() : null,
                  cells: slice,
                });
              }

              const activeTooltip =
                selectedHeatmapCell?.historyId === entry.id
                  ? selectedHeatmapCell.detail
                  : null;

              return (
                <div
                  key={entry.id}
                  className="bg-[#141416] rounded-2xl overflow-hidden transition-colors"
                >
                  {/* Collapsed summary header row — allows 2-line wrap without awkward truncation */}
                  <div className="px-3.5 py-3 flex items-start justify-between gap-2 hover:bg-[#1C1C1F]/60 transition-colors">
                    <button
                      type="button"
                      onClick={() => {
                        setExpandedHistoryId((prev) => (prev === entry.id ? null : entry.id));
                        setSelectedHeatmapCell(null);
                      }}
                      aria-expanded={isExpanded}
                      className="flex-1 min-w-0 flex items-start justify-between gap-3 text-left cursor-pointer"
                    >
                      <div className="min-w-0">
                        <h3 className="font-display text-[13.5px] font-bold text-[#F5F5F7] leading-snug line-clamp-2">
                          {entry.programName}
                        </h3>
                        <p className="tabular-mono text-[10.5px] text-[#8E8E93] mt-0.5">
                          {formatDateRange(entry.startedAt, entry.endedAt)}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
                        <span className="tabular-mono text-[10.5px] font-semibold text-[#F5F5F7]/85 whitespace-nowrap">
                          {entry.weeksCount}w · {entry.sessionsCompleted}/{entry.sessionsPlanned}
                        </span>
                        <ChevronDown
                          className={`w-4 h-4 text-[#8E8E93] transition-transform duration-200 ${
                            isExpanded ? 'rotate-180' : ''
                          }`}
                        />
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteHistory(entry.id);
                      }}
                      aria-label={`Delete ${entry.programName} history`}
                      title="Delete archived block"
                      className="w-7 h-7 -mr-1 -mt-0.5 rounded-lg hover:bg-[#1C1C1F] flex items-center justify-center text-[#8E8E93]/75 hover:text-[#FF5A1F] transition-colors shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Expanded detail panel */}
                  {isExpanded && (
                    <div className="px-3.5 pb-4 pt-2 space-y-3 border-t border-[#1C1C1F] animate-fade-in">
                      {/* 7-column M–S Calendar Heatmap with subtle month labels */}
                      <div className="bg-[#0E0E10] rounded-xl p-3 space-y-2">
                        <div className="grid grid-cols-[30px_repeat(7,1fr)] gap-1.5 text-center font-mono text-[9px] text-[#8E8E93]/80">
                          <span />
                          <span>M</span>
                          <span>T</span>
                          <span>W</span>
                          <span>T</span>
                          <span>F</span>
                          <span>S</span>
                          <span>S</span>
                        </div>

                        <div className="space-y-1.5">
                          {weekRows.map((row, wIdx) => (
                            <div
                              key={wIdx}
                              className="grid grid-cols-[30px_repeat(7,1fr)] gap-1.5 items-center"
                            >
                              <span className="font-mono text-[8.5px] font-semibold tracking-wider text-[#8E8E93]">
                                {row.monthLabel ?? ''}
                              </span>
                              {row.cells.map((cell) => {
                                const isPicked = activeTooltip?.date === cell.date;
                                return (
                                  <button
                                    key={cell.date}
                                    type="button"
                                    onClick={() =>
                                      setSelectedHeatmapCell((prev) =>
                                        prev?.historyId === entry.id &&
                                        prev.detail.date === cell.date
                                          ? null
                                          : { historyId: entry.id, detail: cell }
                                      )
                                    }
                                    aria-label={`${cell.date}: ${cell.label ?? 'Rest'}`}
                                    className={`h-[18px] w-full rounded-[4px] transition-transform cursor-pointer ${
                                      HEATMAP_COLOR[cell.state]
                                    } ${
                                      isPicked
                                        ? 'ring-2 ring-[#F5F5F7] ring-offset-1 ring-offset-[#0E0E10]'
                                        : 'hover:opacity-85'
                                    }`}
                                  />
                                );
                              })}
                            </div>
                          ))}
                        </div>

                        {/* Tapped day 1-line tooltip */}
                        {activeTooltip && (
                          <div className="pt-1.5 text-center font-mono text-[10.5px] text-[#F5F5F7]/90">
                            {formatDateReadable(activeTooltip.date)} ·{' '}
                            {activeTooltip.state === 'empty'
                              ? 'Rest'
                              : `${activeTooltip.label ?? activeTooltip.state}${
                                  activeTooltip.durationMin
                                    ? ` · ${activeTooltip.durationMin} min`
                                    : ''
                                }`}
                          </div>
                        )}

                        {/* Compact legend */}
                        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 pt-1 font-mono text-[9px] text-[#8E8E93]">
                          <span className="inline-flex items-center gap-1">
                            <span className="w-2 h-2 rounded-[2px] bg-[#FF5A1F]" /> Lift
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <span className="w-2 h-2 rounded-[2px] bg-[#B8F300]" /> Boxing
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <span className="w-2 h-2 rounded-[2px] bg-[#F5F5F7]" /> Run / Other
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <span className="w-2 h-2 rounded-[2px] bg-[#1C1C1F]" /> Rest
                          </span>
                        </div>
                      </div>

                      {/* Flattened single horizontal stat strip */}
                      <div className="bg-[#0E0E10] rounded-xl px-2 py-2.5 grid grid-cols-3 divide-x divide-[#262629] text-center">
                        <div>
                          <span className="block font-mono text-[9px] uppercase tracking-wider text-[#8E8E93]">
                            Completion
                          </span>
                          <span className="block tabular-mono text-[14.5px] font-bold text-[#F5F5F7] mt-0.5">
                            {completionPct}%
                          </span>
                        </div>
                        <div>
                          <span className="block font-mono text-[9px] uppercase tracking-wider text-[#8E8E93]">
                            Logged
                          </span>
                          <span className="block tabular-mono text-[14.5px] font-bold text-[#F5F5F7] mt-0.5">
                            {entry.sessionsCompleted}
                          </span>
                        </div>
                        <div>
                          <span className="block font-mono text-[9px] uppercase tracking-wider text-[#8E8E93]">
                            Split
                          </span>
                          <span className="block tabular-mono text-[13.5px] font-bold text-[#F5F5F7] mt-0.5 truncate px-1">
                            {entry.primarySplit}
                          </span>
                        </div>
                      </div>

                      {/* Quiet flat Block Reflection Note */}
                      {isEditing ? (
                        <div className="space-y-2 pt-0.5">
                          <textarea
                            rows={2}
                            value={historyNoteDraft}
                            onChange={(e) => setHistoryNoteDraft(e.target.value)}
                            placeholder="What worked well alongside boxing and runs?"
                            className="w-full px-3 py-2 rounded-xl bg-[#0E0E10] border border-[#FF5A1F]/60 text-[12.5px] text-[#F5F5F7] focus:outline-none resize-none"
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingHistoryId(null)}
                              className="h-7 px-3 rounded-lg bg-[#1C1C1F] text-[11px] font-medium text-[#8E8E93] cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => saveHistoryNote(entry.id)}
                              className="h-7 px-3 rounded-lg bg-[#FF5A1F] text-[#0A0A0B] text-[11px] font-semibold cursor-pointer"
                            >
                              Save Note
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => startEditHistory(entry)}
                          className="w-full text-left bg-[#0E0E10] hover:bg-[#1C1C1F]/60 rounded-xl px-3.5 py-2.5 transition-colors cursor-pointer"
                        >
                          <p className="text-[12px] text-[#F5F5F7]/80 leading-relaxed">
                            {entry.reflection || 'Tap to add a block reflection note...'}
                          </p>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* End Block Archive Sheet */}
      {endBlockOpen && activeProgram && activeBlock && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-[2px] animate-fade-in"
          onClick={() => setEndBlockOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="end-block-title"
        >
          <div
            className="w-full max-w-[430px] bg-[#141416] border-t sm:border-x border-[#262629] rounded-t-2xl p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] animate-sheet-up space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 rounded-full bg-[#262629] mx-auto" aria-hidden="true" />

            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="font-mono text-[10px] tracking-widest uppercase text-[#FF5A1F]">
                  Archive Block
                </span>
                <h2
                  id="end-block-title"
                  className="font-display text-[18px] font-bold tracking-tight text-[#F5F5F7]"
                >
                  End {activeProgram.name}
                </h2>
                <p className="tabular-mono text-[11px] text-[#8E8E93] mt-0.5">
                  {formatDateRange(activeBlock.startedAt, todayKey)} · Week {blockWeek}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEndBlockOpen(false)}
                aria-label="Close"
                className="w-8 h-8 rounded-full bg-[#1C1C1F] flex items-center justify-center text-[#8E8E93] hover:text-[#F5F5F7] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <label className="block">
              <span className="block font-mono text-[10px] tracking-wider uppercase text-[#8E8E93] mb-1.5">
                Block Reflection / Note
              </span>
              <textarea
                rows={3}
                value={endBlockNote}
                onChange={(e) => setEndBlockNote(e.target.value)}
                placeholder="How did recovery, strength, boxing, and runs feel during this block?"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0A0A0B] border border-[#262629] focus:border-[#FF5A1F] text-[13px] text-[#F5F5F7] placeholder:text-[#8E8E93]/45 focus:outline-none resize-none"
              />
            </label>

            <button
              type="button"
              onClick={handleConfirmEndBlock}
              className="w-full h-11 rounded-xl bg-[#FF5A1F] hover:bg-[#ff6d38] text-[#0A0A0B] font-semibold text-[14px] transition-colors cursor-pointer"
            >
              Archive to Block History
            </button>
          </div>
        </div>
      )}

      {/* Full-Screen Program Builder */}
      <ProgramBuilderModal
        isOpen={builderOpen}
        initialProgram={editingProgram}
        canDelete={editingProgram !== null}
        onClose={() => setBuilderOpen(false)}
        onSave={handleSaveProgram}
        onDelete={onDeleteProgram}
      />
    </div>
  );
}
