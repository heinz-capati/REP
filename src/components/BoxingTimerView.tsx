import { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, BellOff, Minus, Pause, Play, Plus, RotateCcw, SkipForward } from 'lucide-react';
import { playBoxingBell, playClapperWarning, primeAudioContext } from '../utils/audioCues';

interface BoxingTimerViewProps {
  onLogSession: (rounds: number, durationMin: number) => void;
}

type TimerPhase = 'work' | 'rest' | 'done';

interface Preset {
  id: string;
  label: string;
  workSec: number;
  restSec: number;
}

const PRESETS: Preset[] = [
  { id: '2-30', label: '2m / 30s', workSec: 120, restSec: 30 },
  { id: '3-60', label: '3m / 1m', workSec: 180, restSec: 60 },
  { id: '5-60', label: '5m / 1m', workSec: 300, restSec: 60 },
];

interface WakeLockSentinelLike {
  release: () => Promise<void>;
}

function formatTime(sec: number): string {
  const clamped = Math.max(0, sec);
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function BoxingTimerView({ onLogSession }: BoxingTimerViewProps) {
  const [preset, setPreset] = useState<Preset>(PRESETS[1]); // default 3m / 1m
  const [totalRounds, setTotalRounds] = useState<number>(6);
  const [currentRound, setCurrentRound] = useState<number>(1);
  const [phase, setPhase] = useState<TimerPhase>('work');
  const [secondsLeft, setSecondsLeft] = useState<number>(PRESETS[1].workSec);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [silentFlash, setSilentFlash] = useState<boolean>(false);
  const [flashActive, setFlashActive] = useState<'work' | 'rest' | 'warn' | null>(null);
  const [elapsedWorkSec, setElapsedWorkSec] = useState<number>(0);
  const [totalElapsedSec, setTotalElapsedSec] = useState<number>(0);

  const wakeLockRef = useRef<WakeLockSentinelLike | null>(null);

  const triggerCue = useCallback(
    (kind: 'start' | 'end' | 'warn' | 'finish') => {
      if (silentFlash) {
        setFlashActive(kind === 'warn' ? 'warn' : kind === 'end' ? 'rest' : 'work');
        window.setTimeout(() => setFlashActive(null), 260);
        return;
      }
      if (kind === 'start') {
        playBoxingBell(1);
      } else if (kind === 'end') {
        playBoxingBell(2);
      } else if (kind === 'finish') {
        playBoxingBell(3);
      } else {
        playClapperWarning();
      }
    },
    [silentFlash]
  );

  // Screen Wake Lock API while running
  useEffect(() => {
    const nav = navigator as unknown as {
      wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
    };

    const release = () => {
      if (wakeLockRef.current) {
        void wakeLockRef.current.release().catch(() => {});
        wakeLockRef.current = null;
      }
    };

    if (isRunning && nav.wakeLock) {
      nav.wakeLock
        .request('screen')
        .then((sentinel) => {
          wakeLockRef.current = sentinel;
        })
        .catch(() => {});
    } else {
      release();
    }

    return release;
  }, [isRunning]);

  // Countdown tick
  useEffect(() => {
    if (!isRunning || phase === 'done') return;

    const timer = window.setInterval(() => {
      setTotalElapsedSec((t) => t + 1);
      if (phase === 'work') {
        setElapsedWorkSec((w) => w + 1);
      }

      setSecondsLeft((prev) => {
        if (prev === 11 && phase === 'work') {
          triggerCue('warn');
          return 10;
        }
        if (prev > 1) {
          return prev - 1;
        }

        if (phase === 'work') {
          if (currentRound >= totalRounds) {
            triggerCue('finish');
            setPhase('done');
            setIsRunning(false);
            return 0;
          }
          triggerCue('end');
          setPhase('rest');
          return preset.restSec;
        }

        triggerCue('start');
        setCurrentRound((r) => r + 1);
        setPhase('work');
        return preset.workSec;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [isRunning, phase, currentRound, totalRounds, preset, triggerCue]);

  const handleSelectPreset = (next: Preset) => {
    setIsRunning(false);
    setPreset(next);
    setCurrentRound(1);
    setPhase('work');
    setSecondsLeft(next.workSec);
    setElapsedWorkSec(0);
    setTotalElapsedSec(0);
  };

  const handleAdjustRounds = (delta: number) => {
    setTotalRounds((prev) => {
      const next = Math.max(1, Math.min(20, prev + delta));
      if (currentRound > next) {
        setCurrentRound(next);
      }
      return next;
    });
  };

  const handleStartPause = () => {
    primeAudioContext();
    if (phase === 'done') {
      setCurrentRound(1);
      setPhase('work');
      setSecondsLeft(preset.workSec);
      setElapsedWorkSec(0);
      setTotalElapsedSec(0);
      setIsRunning(true);
      triggerCue('start');
      return;
    }
    if (!isRunning && totalElapsedSec === 0) {
      triggerCue('start');
    }
    setIsRunning((prev) => !prev);
  };

  const handleSkipPhase = () => {
    if (phase === 'done') return;
    primeAudioContext();
    if (phase === 'work') {
      if (currentRound >= totalRounds) {
        triggerCue('finish');
        setPhase('done');
        setIsRunning(false);
        setSecondsLeft(0);
        return;
      }
      triggerCue('end');
      setPhase('rest');
      setSecondsLeft(preset.restSec);
      return;
    }
    // Rest -> next work round
    triggerCue('start');
    setCurrentRound((r) => r + 1);
    setPhase('work');
    setSecondsLeft(preset.workSec);
  };

  const handleReset = () => {
    setIsRunning(false);
    setCurrentRound(1);
    setPhase('work');
    setSecondsLeft(preset.workSec);
    setElapsedWorkSec(0);
    setTotalElapsedSec(0);
  };

  const phaseDuration =
    phase === 'work' ? preset.workSec : phase === 'rest' ? preset.restSec : 1;
  const progress = phase === 'done' ? 1 : Math.max(0, Math.min(1, secondsLeft / phaseDuration));
  const isWarning = phase === 'work' && isRunning && secondsLeft <= 10 && secondsLeft > 0;

  // Larger across-the-room circular ring
  const radius = 120;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - progress);

  const ringColor =
    phase === 'rest' || phase === 'done'
      ? '#B8F300'
      : isWarning
        ? '#F5F5F7'
        : '#FF5A1F';

  // Live partial round & duration tracking
  const isIdle = totalElapsedSec === 0 && phase !== 'done';
  const isDone = phase === 'done';
  const fullPresetMin = Math.max(
    1,
    Math.round(
      (totalRounds * preset.workSec + Math.max(0, totalRounds - 1) * preset.restSec) / 60
    )
  );
  const partialRounds = Math.min(
    totalRounds,
    Math.max(0.5, Math.round((elapsedWorkSec / preset.workSec) * 2) / 2)
  );
  const elapsedMin = Math.max(1, Math.round(totalElapsedSec / 60));

  const logRounds = isIdle || isDone ? totalRounds : partialRounds;
  const logMinutes = isIdle ? fullPresetMin : elapsedMin;
  const logButtonLabel = isIdle
    ? `Log Full ${totalRounds} rds · ${fullPresetMin} min`
    : isDone
      ? `Log Full ${totalRounds} rds · ${elapsedMin} min`
      : `Save Progress · ${partialRounds} rds · ${elapsedMin} min`;

  const nextLine =
    phase === 'done'
      ? 'SESSION COMPLETE'
      : phase === 'work'
        ? currentRound >= totalRounds
          ? 'NEXT: Final Bell'
          : `NEXT: ${formatTime(preset.restSec)} Rest`
        : `NEXT: Round ${currentRound + 1} · ${formatTime(preset.workSec)} Work`;

  const flashBorderClass =
    flashActive === 'rest'
      ? 'ring-2 ring-inset ring-[#B8F300] bg-[#B8F300]/[0.06]'
      : flashActive === 'warn'
        ? 'ring-2 ring-inset ring-[#F5F5F7] bg-[#F5F5F7]/[0.06]'
        : flashActive === 'work'
          ? 'ring-2 ring-inset ring-[#FF5A1F] bg-[#FF5A1F]/[0.08]'
          : '';

  return (
    <div
      className={`flex-1 min-h-0 overflow-y-auto overscroll-contain flex flex-col justify-between px-4 py-4 transition-colors duration-150 ${flashBorderClass}`}
    >
      {/* Top compact presets + Silent Flash toggle (borderless surface contrast) */}
      <div className="space-y-2.5 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="grid grid-cols-3 gap-1.5 flex-1">
            {PRESETS.map((p) => {
              const active = preset.id === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleSelectPreset(p)}
                  className={`h-8 rounded-lg font-mono text-[11px] font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#1C1C1F] text-[#F5F5F7] font-semibold'
                      : 'bg-[#141416] text-[#8E8E93] hover:text-[#F5F5F7]'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setSilentFlash((prev) => !prev)}
            aria-pressed={silentFlash}
            title={silentFlash ? 'Silent Flash enabled' : 'Audio cues enabled'}
            className={`h-8 px-2.5 rounded-lg inline-flex items-center gap-1.5 font-mono text-[10px] tracking-wider uppercase transition-colors cursor-pointer shrink-0 ${
              silentFlash
                ? 'bg-[#B8F300]/15 text-[#B8F300]'
                : 'bg-[#141416] text-[#8E8E93] hover:text-[#F5F5F7]'
            }`}
          >
            {silentFlash ? <BellOff className="w-3.5 h-3.5" /> : <Bell className="w-3.5 h-3.5" />}
            <span>{silentFlash ? 'Flash' : 'Bell'}</span>
          </button>
        </div>

        {/* Rounds stepper */}
        <div className="flex items-center justify-between bg-[#141416] rounded-xl px-3.5 py-2">
          <span className="font-mono text-[10.5px] tracking-widest uppercase text-[#8E8E93]">
            Rounds
          </span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => handleAdjustRounds(-1)}
              aria-label="Decrease rounds"
              className="w-7 h-7 rounded-lg bg-[#0A0A0B] flex items-center justify-center text-[#F5F5F7] hover:bg-[#1C1C1F] cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="tabular-mono text-[15px] font-bold text-[#F5F5F7] min-w-[36px] text-center">
              {totalRounds}R
            </span>
            <button
              type="button"
              onClick={() => handleAdjustRounds(1)}
              aria-label="Increase rounds"
              className="w-7 h-7 rounded-lg bg-[#0A0A0B] flex items-center justify-center text-[#F5F5F7] hover:bg-[#1C1C1F] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Large center circular countdown ring */}
      <div className="flex flex-col items-center justify-center my-3 shrink-0">
        <div
          className={`relative w-[268px] h-[268px] flex items-center justify-center ${
            isWarning ? 'animate-pulse' : ''
          }`}
        >
          <svg viewBox="0 0 268 268" className="w-full h-full -rotate-90">
            <circle
              cx="134"
              cy="134"
              r={radius}
              fill="none"
              stroke="#1C1C1F"
              strokeWidth="9"
            />
            <circle
              cx="134"
              cy="134"
              r={radius}
              fill="none"
              stroke={ringColor}
              strokeWidth="9"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              className="transition-all duration-300"
            />
          </svg>

          <div className="absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
            <span
              className={`font-mono text-[11px] font-semibold tracking-[0.22em] uppercase ${
                phase === 'rest' || phase === 'done'
                  ? 'text-[#B8F300]'
                  : isWarning
                    ? 'text-[#F5F5F7]'
                    : 'text-[#FF5A1F]'
              }`}
            >
              {phase === 'done'
                ? 'COMPLETE'
                : isWarning
                  ? '10S WARN'
                  : phase === 'work'
                    ? 'WORK'
                    : 'REST'}
            </span>

            <span className="tabular-mono text-[64px] font-bold tracking-tight text-[#F5F5F7] leading-none mt-1.5">
              {formatTime(secondsLeft)}
            </span>

            <span className="tabular-mono text-[12.5px] font-medium text-[#F5F5F7]/85 mt-3">
              ROUND {currentRound} / {totalRounds}
            </span>

            <span className="font-mono text-[10.5px] text-[#8E8E93] mt-1 tracking-wide">
              {nextLine}
            </span>
          </div>
        </div>
      </div>

      {/* Bottom controls (Start/Pause + Skip + Reset) + Log Session */}
      <div className="space-y-2.5 pb-[env(safe-area-inset-bottom)] shrink-0">
        <div className="grid grid-cols-[1fr_52px_52px] gap-2">
          <button
            type="button"
            onClick={handleStartPause}
            className={`h-12 rounded-xl font-semibold text-[14px] flex items-center justify-center gap-2 transition-all active:scale-[0.99] cursor-pointer ${
              isRunning
                ? 'bg-[#1C1C1F] text-[#F5F5F7]'
                : phase === 'rest'
                  ? 'bg-[#B8F300] text-[#0A0A0B]'
                  : 'bg-[#FF5A1F] hover:bg-[#ff6d38] text-[#0A0A0B]'
            }`}
          >
            {isRunning ? (
              <>
                <Pause className="w-4 h-4" fill="currentColor" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="w-4 h-4" fill="currentColor" />
                <span>{phase === 'done' ? 'Restart Rounds' : isIdle ? 'Start' : 'Resume'}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleSkipPhase}
            disabled={phase === 'done'}
            aria-label="Skip phase"
            title="Skip to next phase"
            className="h-12 rounded-xl bg-[#141416] hover:bg-[#1C1C1F] disabled:opacity-35 flex items-center justify-center text-[#8E8E93] hover:text-[#F5F5F7] transition-colors cursor-pointer disabled:cursor-default"
          >
            <SkipForward className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={handleReset}
            aria-label="Reset timer"
            title="Reset timer"
            className="h-12 rounded-xl bg-[#141416] hover:bg-[#1C1C1F] flex items-center justify-center text-[#8E8E93] hover:text-[#F5F5F7] transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            setIsRunning(false);
            onLogSession(logRounds, logMinutes);
          }}
          className="w-full h-11 rounded-xl bg-[#B8F300]/12 border border-[#B8F300]/45 hover:bg-[#B8F300]/20 text-[#B8F300] font-semibold text-[12.5px] font-mono tracking-wide transition-colors cursor-pointer"
        >
          {logButtonLabel}
        </button>
      </div>
    </div>
  );
}
