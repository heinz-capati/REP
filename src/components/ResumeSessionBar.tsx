import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { ActiveTrainSession } from '../types/rep';

interface ResumeSessionBarProps {
  session: ActiveTrainSession;
  onResume: () => void;
  onDiscard: () => void;
}

function formatClock(totalSec: number): string {
  const mins = Math.floor(Math.max(0, totalSec) / 60);
  const secs = Math.max(0, totalSec) % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function ResumeSessionBar({ session, onResume, onDiscard }: ResumeSessionBarProps) {
  const [elapsedSec, setElapsedSec] = useState(() =>
    Math.max(0, Math.floor((Date.now() - session.startedAt) / 1000))
  );

  useEffect(() => {
    const id = window.setInterval(() => {
      setElapsedSec(Math.max(0, Math.floor((Date.now() - session.startedAt) / 1000)));
    }, 1000);
    return () => window.clearInterval(id);
  }, [session.startedAt]);

  const completedSets = session.exercises.reduce(
    (sum, ex) => sum + ex.sets.filter((s) => s.completed).length,
    0
  );

  return (
    <div className="fixed bottom-[68px] left-1/2 -translate-x-1/2 w-[calc(100%-2rem)] max-w-[398px] z-30 bg-[#141416]/95 backdrop-blur-md border border-[#FF5A1F]/45 rounded-xl px-3 py-2 flex items-center justify-between gap-2 shadow-xl animate-fade-in">
      <button
        type="button"
        onClick={onResume}
        className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
      >
        <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#FF5A1F] opacity-75" />
          <span className="relative inline-flex rounded-full h-2 w-2 bg-[#FF5A1F]" />
        </span>
        <div className="min-w-0">
          <p className="text-[12.5px] font-semibold text-[#F5F5F7] truncate leading-tight">
            {session.title}
          </p>
          <p className="tabular-mono text-[10.5px] text-[#8E8E93] mt-0.5 leading-none">
            {formatClock(elapsedSec)} · {completedSets} sets done
          </p>
        </div>
      </button>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onResume}
          className="h-7 px-2.5 rounded-lg bg-[#FF5A1F] text-[#0A0A0B] font-semibold text-[11px] cursor-pointer"
        >
          Resume
        </button>
        <button
          type="button"
          onClick={onDiscard}
          aria-label="Discard active session"
          className="w-7 h-7 rounded-lg bg-[#1C1C1F] border border-[#262629] flex items-center justify-center text-[#8E8E93] hover:text-[#F5F5F7] cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
