import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Settings } from 'lucide-react';
import type { WeightUnit } from '../types/rep';

interface HeaderProps {
  unit: WeightUnit;
  onUnitChange: (unit: WeightUnit) => void;
  onOpenSettings: () => void;
}

const VLT_URL = import.meta.env.VITE_VLT_URL?.trim() || 'https://vlt.app';
const STK_URL = import.meta.env.VITE_STK_URL?.trim() || 'https://stk.app';

function RepWordmark() {
  return (
    <svg
      viewBox="0 0 134 34"
      className="h-[20px] w-auto block shrink-0"
      role="img"
      aria-label="REP +"
    >
      <g fill="#F5F5F7">
        {/* R with horizontal stencil cut */}
        <path d="M2 2 H25 C38 2 38 21.2 27.5 22.2 L38 32 H28.5 L19.5 22.8 H8.2 V32 H0 V15.5 H23.5 C28.2 15.5 28.2 9.5 23.5 9.5 H0 Z" />
        {/* E top stencil piece */}
        <path d="M43 2 H79 L73.5 9.2 H51 V11.6 L43 10.2 Z" />
        {/* E middle + bottom stencil piece */}
        <path d="M43 13.8 H76 L70.5 20.8 H51 V24.8 H79 L73.5 32 H43 Z" />
        {/* P with horizontal stencil cut */}
        <path d="M86 2 H108 C121.5 2 121.5 22.8 108 22.8 H92.2 V32 H84 V15.5 H106.5 C111.5 15.5 111.5 9.5 106.5 9.5 H84 Z" />
      </g>
      {/* Blaze Orange + */}
      <g fill="#FF5A1F">
        <rect x="120" y="24.4" width="12" height="3.2" />
        <rect x="124.4" y="20" width="3.2" height="12" />
      </g>
    </svg>
  );
}

export function Header({ unit, onUnitChange, onOpenSettings }: HeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handlePointer = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('mousedown', handlePointer);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('mousedown', handlePointer);
      window.removeEventListener('keydown', handleKey);
    };
  }, [menuOpen]);

  return (
    <header className="sticky top-0 z-30 pt-[max(env(safe-area-inset-top),12px)] pb-3 px-4 bg-[#0A0A0B]/95 backdrop-blur-md border-b border-[#262629] flex items-center justify-between gap-2 shrink-0">
      {/* Left: Clickable geometric stencil REP + wordmark w/ ecosystem dropdown */}
      <div className="relative" ref={menuRef}>
        <button
          type="button"
          onClick={() => setMenuOpen((v) => !v)}
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          aria-label="Switch app (VLT, STK, REP+)"
          className="inline-flex items-center gap-1 py-1 -my-1 pr-1 rounded-lg hover:opacity-90 transition-opacity cursor-pointer"
        >
          <RepWordmark />
          <ChevronDown
            className={`w-3 h-3 text-[#8E8E93] transition-transform duration-150 ${
              menuOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        {menuOpen && (
          <div
            role="menu"
            aria-label="Ecosystem switcher"
            className="absolute left-0 top-[calc(100%+8px)] w-[168px] rounded-xl bg-[#141416] border border-[#262629] shadow-2xl p-1 font-mono text-[11px] tracking-wider z-40 animate-fade-in"
          >
            <a
              role="menuitem"
              href={VLT_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setMenuOpen(false)}
              className="w-full px-2.5 py-2 rounded-lg hover:bg-[#1C1C1F] flex items-center justify-between text-[#8E8E93] hover:text-[#F5F5F7] transition-colors"
            >
              <span>VLT</span>
              <span aria-hidden="true" className="text-[#8E8E93]">
                .
              </span>
            </a>

            <a
              role="menuitem"
              href={STK_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setMenuOpen(false)}
              className="w-full px-2.5 py-2 rounded-lg hover:bg-[#1C1C1F] flex items-center justify-between text-[#8E8E93] hover:text-[#F5F5F7] transition-colors"
            >
              <span>STK</span>
              <span aria-hidden="true" className="text-[#B8F300]">
                ✓
              </span>
            </a>

            <button
              type="button"
              role="menuitem"
              onClick={() => setMenuOpen(false)}
              className="w-full px-2.5 py-2 rounded-lg bg-[#1C1C1F] flex items-center justify-between text-[#F5F5F7] font-semibold cursor-pointer"
            >
              <span>REP</span>
              <span aria-hidden="true" className="text-[#FF5A1F]">
                +
              </span>
            </button>
          </div>
        )}
      </div>

      {/* Right: global unit & gym profile settings pill (KG | LB | ⚙) */}
      <div
        className="flex items-center bg-[#141416] border border-[#262629] rounded-full p-0.5 text-[10.5px] font-mono tracking-wider shrink-0"
        role="group"
        aria-label="Global weight unit and gym settings"
      >
        {(['kg', 'lb'] as const).map((option, idx) => {
          const active = unit === option;
          return (
            <div key={option} className="flex items-center">
              {idx > 0 && (
                <span className="text-[#262629] select-none px-0.5" aria-hidden="true">
                  |
                </span>
              )}
              <button
                type="button"
                onClick={() => onUnitChange(option)}
                aria-pressed={active}
                className={`px-2.5 py-1 rounded-full uppercase transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#FF5A1F]/15 text-[#FF5A1F] font-semibold'
                    : 'text-[#8E8E93] hover:text-[#F5F5F7]'
                }`}
              >
                {option}
              </button>
            </div>
          );
        })}
        <span className="text-[#262629] select-none px-0.5" aria-hidden="true">
          |
        </span>
        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Gym Profile & Settings"
          title="Gym Profile & Settings"
          className="px-2 py-1 rounded-full text-[#8E8E93] hover:text-[#F5F5F7] transition-colors flex items-center justify-center cursor-pointer"
        >
          <Settings className="w-3.5 h-3.5" strokeWidth={2} />
        </button>
      </div>
    </header>
  );
}
