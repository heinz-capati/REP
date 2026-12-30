import { ChevronRight } from 'lucide-react';
import type { InsightMessage } from '../types/rep';

interface DailyInsightBubbleProps {
  label: string;
  insight: InsightMessage;
  isLoading?: boolean;
  onClick: () => void;
}

export function DailyInsightBubble({
  label,
  insight,
  isLoading = false,
  onClick,
}: DailyInsightBubbleProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${label}: ${insight.text}. Tap to ask REP.`}
      className="w-full bg-[#141416] border border-[#262629] hover:border-[#3A3A40] hover:bg-[#1C1C1F]/70 rounded-2xl rounded-tl-[6px] px-3.5 py-2.5 text-left transition-colors cursor-pointer"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-medium tracking-widest uppercase text-[#8E8E93]">
          <span
            aria-hidden="true"
            className={`w-1.5 h-1.5 rounded-full bg-[#FF5A1F] ${
              isLoading ? 'animate-pulse' : ''
            }`}
          />
          <span>{label}</span>
        </span>
        <span className="inline-flex items-center gap-0.5 font-mono text-[10px] text-[#8E8E93]">
          <span>Ask REP</span>
          <ChevronRight className="w-3 h-3" />
        </span>
      </div>
      <p
        className={`mt-1.5 text-[12.5px] leading-[1.45] text-[#F5F5F7]/90 transition-opacity ${
          isLoading ? 'opacity-60' : 'opacity-100'
        }`}
      >
        {insight.text}
      </p>
    </button>
  );
}
