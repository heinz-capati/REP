import { BarChart3, CalendarDays, Layers } from 'lucide-react';
import type { AppTab } from '../types/rep';

interface BottomNavProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
}

const NAV_ITEMS: { id: AppTab; label: string; icon: typeof CalendarDays }[] = [
  { id: 'today', label: 'TODAY', icon: CalendarDays },
  { id: 'programs', label: 'PROGRAMS', icon: Layers },
  { id: 'stats', label: 'STATS', icon: BarChart3 },
];

export function BottomNav({ activeTab, onSelectTab }: BottomNavProps) {
  return (
    <nav
      aria-label="Primary"
      className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[430px] z-30 bg-[#0A0A0B]/95 backdrop-blur-md border-t border-[#262629] pb-[max(env(safe-area-inset-bottom),10px)]"
    >
      <div className="grid grid-cols-3 h-[60px]">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTab(id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                isActive ? 'text-[#FF5A1F]' : 'text-[#8E8E93] hover:text-[#F5F5F7]'
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 left-1/2 -translate-x-1/2 w-10 h-[2px] bg-[#FF5A1F] rounded-b-full"
                />
              )}
              <Icon className="w-[18px] h-[18px]" strokeWidth={isActive ? 2.2 : 1.75} />
              <span className="font-mono text-[10px] tracking-wider font-medium leading-none">
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
