import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { CalendarDotKind, DateKey } from '../types/rep';
import { formatWeekRangeLabel, getWeekdayShort, toDateKey } from '../utils/dates';

interface CalendarStripProps {
  weekDates: Date[];
  selectedDate: DateKey;
  todayKey: DateKey;
  getDotsForDate: (date: DateKey) => CalendarDotKind[];
  onSelectDate: (date: DateKey) => void;
  onPrevWeek: () => void;
  onNextWeek: () => void;
  onJumpToToday: () => void;
}

const DOT_COLOR_CLASS: Record<CalendarDotKind, string> = {
  lift: 'bg-[#FF5A1F]',
  conditioning: 'bg-[#B8F300]',
  cardio: 'bg-[#F5F5F7]',
  recovery: 'bg-[#8E8E93]/70',
};

export function CalendarStrip({
  weekDates,
  selectedDate,
  todayKey,
  getDotsForDate,
  onSelectDate,
  onPrevWeek,
  onNextWeek,
  onJumpToToday,
}: CalendarStripProps) {
  const isShowingToday = selectedDate === todayKey;
  const isViewingFuture = selectedDate > todayKey;

  return (
    <section aria-label="Weekly calendar" className="space-y-2">
      {/* Month / Week controls */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="font-mono text-[11px] font-medium tracking-widest text-[#8E8E93] uppercase">
            {formatWeekRangeLabel(weekDates)}
          </span>
          {!isShowingToday && (
            <button
              type="button"
              onClick={onJumpToToday}
              aria-label={isViewingFuture ? 'Jump back to today' : 'Jump forward to today'}
              className="px-2 py-0.5 rounded-md bg-[#1C1C1F] border border-[#262629] hover:border-[#3A3A40] text-[#8E8E93] hover:text-[#F5F5F7] font-mono text-[10px] tracking-wider transition-colors cursor-pointer"
            >
              {isViewingFuture ? '← Today' : 'Today →'}
            </button>
          )}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onPrevWeek}
            aria-label="Previous week"
            className="w-7 h-7 rounded-lg bg-[#141416] border border-[#262629] hover:bg-[#1C1C1F] flex items-center justify-center text-[#8E8E93] hover:text-[#F5F5F7] transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onNextWeek}
            aria-label="Next week"
            className="w-7 h-7 rounded-lg bg-[#141416] border border-[#262629] hover:bg-[#1C1C1F] flex items-center justify-center text-[#8E8E93] hover:text-[#F5F5F7] transition-colors cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 7-day Mon–Sun horizontal strip */}
      <div className="grid grid-cols-7 gap-1.5">
        {weekDates.map((date) => {
          const key = toDateKey(date);
          const isSelected = key === selectedDate;
          const isToday = key === todayKey;
          const dots = getDotsForDate(key);

          return (
            <button
              key={key}
              type="button"
              onClick={() => onSelectDate(key)}
              aria-pressed={isSelected}
              aria-label={`${getWeekdayShort(date)} ${date.getDate()}${isToday ? ', today' : ''}`}
              className={`flex flex-col items-center justify-between py-2 px-1 rounded-xl border transition-all cursor-pointer ${
                isSelected
                  ? 'bg-[#1C1C1F] border-[#FF5A1F] text-[#F5F5F7]'
                  : isToday
                    ? 'bg-[#141416] border-[#262629] text-[#F5F5F7] hover:bg-[#1C1C1F]'
                    : 'bg-transparent border-transparent text-[#8E8E93] hover:bg-[#141416] hover:border-[#262629]'
              }`}
            >
              <span
                className={`font-mono text-[10px] tracking-wider leading-none ${
                  isSelected
                    ? 'text-[#FF5A1F] font-semibold'
                    : isToday
                      ? 'text-[#FF5A1F]'
                      : 'text-[#8E8E93]'
                }`}
              >
                {getWeekdayShort(date)}
              </span>

              <span
                className={`relative tabular-mono text-[15px] font-semibold mt-1.5 leading-none inline-flex flex-col items-center ${
                  isSelected || isToday ? 'text-[#F5F5F7]' : 'text-[#F5F5F7]/80'
                }`}
              >
                <span>{date.getDate()}</span>
                {isToday && (
                  <span
                    aria-hidden="true"
                    className="mt-1 w-3 h-[2px] rounded-full bg-[#FF5A1F]"
                  />
                )}
              </span>

              <div
                className={`h-2 flex items-center justify-center gap-1 ${
                  isToday ? 'mt-0.5' : 'mt-1.5'
                }`}
                aria-hidden="true"
              >
                {dots.map((dot) => (
                  <span
                    key={dot}
                    className={`w-[5px] h-[5px] rounded-full ${DOT_COLOR_CLASS[dot]}`}
                  />
                ))}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
