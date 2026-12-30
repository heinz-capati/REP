import { useEffect, useState } from 'react';
import { Check, Cloud, CloudOff, RefreshCw, X } from 'lucide-react';
import type { CloudSyncState, GymProfile, ProgressionMode, WeightUnit } from '../types/rep';
import { getAvailablePlates } from '../utils/gymMath';

interface GymSettingsModalProps {
  isOpen: boolean;
  unit: WeightUnit;
  gymProfile: GymProfile;
  dailyStepGoal: number;
  syncState: CloudSyncState;
  onClose: () => void;
  onUnitChange: (unit: WeightUnit) => void;
  onSaveProfile: (profile: GymProfile) => void;
  onChangeDailyStepGoal: (goal: number) => void;
  onSyncNow: () => Promise<void>;
  onSignIn: (email: string, password: string) => Promise<{ error: string | null }>;
  onSignOut: () => Promise<void>;
}

function formatLastSynced(iso: string | null): string {
  if (!iso) return 'Not synced yet';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Not synced yet';
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export function GymSettingsModal({
  isOpen,
  unit,
  gymProfile,
  dailyStepGoal,
  syncState,
  onClose,
  onUnitChange,
  onSaveProfile,
  onChangeDailyStepGoal,
  onSyncNow,
  onSignIn,
  onSignOut,
}: GymSettingsModalProps) {
  const [barDraft, setBarDraft] = useState('');
  const [stepGoalDraft, setStepGoalDraft] = useState('');
  const [showSignIn, setShowSignIn] = useState(false);
  const [emailDraft, setEmailDraft] = useState('');
  const [passwordDraft, setPasswordDraft] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setBarDraft(String(unit === 'kg' ? gymProfile.barWeightKg : gymProfile.barWeightLb));
    setStepGoalDraft(String(dailyStepGoal));
  }, [isOpen, unit, gymProfile.barWeightKg, gymProfile.barWeightLb, dailyStepGoal]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isKg = unit === 'kg';
  const platesPreview = getAvailablePlates(unit, gymProfile);
  const barPresets = isKg ? [20, 15] : [45, 35];

  const handleBarChange = (raw: string) => {
    setBarDraft(raw);
    const parsed = Number.parseFloat(raw);
    if (Number.isFinite(parsed) && parsed > 0 && parsed < 200) {
      onSaveProfile({
        ...gymProfile,
        ...(isKg ? { barWeightKg: parsed } : { barWeightLb: parsed }),
      });
    }
  };

  const applyBarPreset = (preset: number) => {
    setBarDraft(String(preset));
    onSaveProfile({
      ...gymProfile,
      ...(isKg ? { barWeightKg: preset } : { barWeightLb: preset }),
    });
  };

  const handleProgressionChange = (mode: ProgressionMode) => {
    onSaveProfile({ ...gymProfile, progressionMode: mode });
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailDraft.trim() || !passwordDraft) return;
    setAuthBusy(true);
    setAuthError(null);
    const res = await onSignIn(emailDraft, passwordDraft);
    setAuthBusy(false);
    if (res.error) {
      setAuthError(res.error);
      return;
    }
    setPasswordDraft('');
    setShowSignIn(false);
    void onSyncNow();
  };

  const syncBadgeLabel =
    syncState.status === 'synced'
      ? 'Connected'
      : syncState.status === 'syncing'
        ? 'Syncing...'
        : syncState.status === 'error'
          ? 'Sync Error'
          : syncState.status === 'unauthenticated'
            ? 'Sign In'
            : 'Local Mode';

  const syncBadgeClass =
    syncState.status === 'synced'
      ? 'bg-[#B8F300]/12 text-[#B8F300]'
      : syncState.status === 'syncing'
        ? 'bg-[#FF5A1F]/15 text-[#FF5A1F]'
        : syncState.status === 'error'
          ? 'bg-[#FF5A1F]/15 text-[#FF5A1F]'
          : 'bg-[#1C1C1F] text-[#8E8E93]';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-[2px] animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="gym-settings-title"
    >
      <div
        className="w-full max-w-[430px] max-h-[90dvh] overflow-y-auto bg-[#141416] border-t sm:border-x border-[#262629] rounded-t-2xl p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag handle */}
        <div className="w-10 h-1 rounded-full bg-[#262629] mx-auto mb-4" aria-hidden="true" />

        {/* Header */}
        <div className="flex items-center justify-between mb-5">
          <div>
            <h2
              id="gym-settings-title"
              className="font-display text-[18px] font-bold tracking-tight text-[#F5F5F7]"
            >
              Gym Profile &amp; Settings
            </h2>
            <p className="text-[12px] text-[#8E8E93] mt-0.5">
              Discrete barbell math &amp; progression defaults
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="w-8 h-8 rounded-full bg-[#1C1C1F] border border-[#262629] flex items-center justify-center text-[#8E8E93] hover:text-[#F5F5F7] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-5">
          {/* Default Unit */}
          <div>
            <span className="block font-mono text-[10px] tracking-widest uppercase text-[#8E8E93] mb-2">
              Default Unit
            </span>
            <div className="grid grid-cols-2 gap-2">
              {(['kg', 'lb'] as const).map((option) => {
                const active = unit === option;
                return (
                  <button
                    key={option}
                    type="button"
                    onClick={() => onUnitChange(option)}
                    aria-pressed={active}
                    className={`h-10 rounded-xl border font-mono text-[12px] uppercase tracking-wider font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#FF5A1F]/15 border-[#FF5A1F] text-[#FF5A1F]'
                        : 'bg-[#0A0A0B] border-[#262629] text-[#8E8E93] hover:text-[#F5F5F7]'
                    }`}
                  >
                    {option === 'kg' ? 'Kilograms (KG)' : 'Pounds (LB)'}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Smallest Barbell Plate Available */}
          <div>
            <span className="block font-mono text-[10px] tracking-widest uppercase text-[#8E8E93] mb-2">
              Smallest Barbell Plate ({unit.toUpperCase()})
            </span>
            {isKg ? (
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { value: 2.5 as const, label: '2.5 kg', sub: '5 kg jump · Default' },
                    { value: 1.25 as const, label: '1.25 kg', sub: '2.5 kg total jump' },
                  ]
                ).map((opt) => {
                  const active = gymProfile.smallestPlateKg === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() =>
                        onSaveProfile({ ...gymProfile, smallestPlateKg: opt.value })
                      }
                      aria-pressed={active}
                      className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#1C1C1F] border-[#FF5A1F]'
                          : 'bg-[#0A0A0B] border-[#262629] hover:border-[#3A3A40]'
                      }`}
                    >
                      <span
                        className={`block tabular-mono text-[14px] font-semibold ${
                          active ? 'text-[#F5F5F7]' : 'text-[#8E8E93]'
                        }`}
                      >
                        {opt.label}
                      </span>
                      <span className="block font-mono text-[10px] text-[#8E8E93] mt-0.5">
                        {opt.sub}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { value: 5 as const, label: '5 lb', sub: '10 lb jump · Default' },
                    { value: 2.5 as const, label: '2.5 lb', sub: '5 lb total jump' },
                  ]
                ).map((opt) => {
                  const active = gymProfile.smallestPlateLb === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() =>
                        onSaveProfile({ ...gymProfile, smallestPlateLb: opt.value })
                      }
                      aria-pressed={active}
                      className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#1C1C1F] border-[#FF5A1F]'
                          : 'bg-[#0A0A0B] border-[#262629] hover:border-[#3A3A40]'
                      }`}
                    >
                      <span
                        className={`block tabular-mono text-[14px] font-semibold ${
                          active ? 'text-[#F5F5F7]' : 'text-[#8E8E93]'
                        }`}
                      >
                        {opt.label}
                      </span>
                      <span className="block font-mono text-[10px] text-[#8E8E93] mt-0.5">
                        {opt.sub}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Standard Bar Weight + Plate Stack Preview */}
          <div>
            <span className="block font-mono text-[10px] tracking-widest uppercase text-[#8E8E93] mb-2">
              Standard Bar Weight ({unit.toUpperCase()})
            </span>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.5"
                  min="1"
                  value={barDraft}
                  onChange={(e) => handleBarChange(e.target.value)}
                  aria-label={`Standard bar weight in ${unit}`}
                  className="w-full h-10 px-3 pr-10 rounded-xl bg-[#0A0A0B] border border-[#262629] focus:border-[#FF5A1F] tabular-mono text-[14px] font-semibold text-[#F5F5F7] focus:outline-none"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 font-mono text-[11px] text-[#8E8E93] uppercase">
                  {unit}
                </span>
              </div>

              {barPresets.map((preset) => {
                const current = isKg ? gymProfile.barWeightKg : gymProfile.barWeightLb;
                const active = current === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => applyBarPreset(preset)}
                    className={`h-10 px-3 rounded-xl border tabular-mono text-[12px] font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#1C1C1F] border-[#F5F5F7]/35 text-[#F5F5F7]'
                        : 'bg-[#0A0A0B] border-[#262629] text-[#8E8E93] hover:text-[#F5F5F7]'
                    }`}
                  >
                    {preset}
                  </button>
                );
              })}
            </div>

            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#8E8E93] mr-1">
                Plates:
              </span>
              {platesPreview.map((p) => (
                <span
                  key={p}
                  className="px-2 py-0.5 rounded-md bg-[#0A0A0B] border border-[#262629] tabular-mono text-[10px] text-[#F5F5F7]/85"
                >
                  {p}
                </span>
              ))}
              <span className="font-mono text-[10px] text-[#8E8E93]">{unit}</span>
            </div>
          </div>

          {/* Default Progression Mode */}
          <div>
            <span className="block font-mono text-[10px] tracking-widest uppercase text-[#8E8E93] mb-2">
              Default Progression Mode
            </span>
            <div className="space-y-2">
              {(
                [
                  {
                    id: 'standard_dp' as const,
                    title: 'Standard Double Progression',
                    desc: 'Bump weight when ALL working sets hit the top of the rep range.',
                  },
                  {
                    id: 'dynamic_dp' as const,
                    title: 'Dynamic Double Progression',
                    desc: 'Bump individual sets as soon as each set hits the top of the range.',
                  },
                ]
              ).map((opt) => {
                const active = gymProfile.progressionMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleProgressionChange(opt.id)}
                    aria-pressed={active}
                    className={`w-full p-3 rounded-xl border text-left flex items-start justify-between gap-3 transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#1C1C1F] border-[#B8F300]/50'
                        : 'bg-[#0A0A0B] border-[#262629] hover:border-[#3A3A40]'
                    }`}
                  >
                    <div>
                      <p
                        className={`text-[13px] font-semibold ${
                          active ? 'text-[#F5F5F7]' : 'text-[#F5F5F7]/80'
                        }`}
                      >
                        {opt.title}
                      </p>
                      <p className="text-[11.5px] text-[#8E8E93] mt-0.5 leading-snug">
                        {opt.desc}
                      </p>
                    </div>
                    <span
                      className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                        active
                          ? 'bg-[#B8F300] text-[#0A0A0B]'
                          : 'border border-[#262629]'
                      }`}
                    >
                      {active && <Check className="w-3 h-3" strokeWidth={3} />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Daily Step Goal */}
          <div>
            <span className="block font-mono text-[10px] tracking-widest uppercase text-[#8E8E93] mb-2">
              Daily Step Goal
            </span>
            <div className="flex items-center gap-2">
              <input
                type="text"
                inputMode="numeric"
                value={stepGoalDraft}
                onChange={(e) => {
                  const cleaned = e.target.value.replace(/[^\d]/g, '');
                  setStepGoalDraft(cleaned);
                  const parsed = Number.parseInt(cleaned, 10);
                  if (Number.isFinite(parsed) && parsed >= 500 && parsed <= 100000) {
                    onChangeDailyStepGoal(parsed);
                  }
                }}
                aria-label="Daily step goal"
                className="flex-1 min-w-0 h-10 px-3 rounded-xl bg-[#0A0A0B] border border-[#262629] focus:border-[#B8F300]/70 tabular-mono text-[16px] font-semibold text-[#F5F5F7] focus:outline-none"
              />
              {[8000, 10000, 12000].map((preset) => {
                const active = dailyStepGoal === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setStepGoalDraft(String(preset));
                      onChangeDailyStepGoal(preset);
                    }}
                    className={`h-10 px-2.5 rounded-xl border tabular-mono text-[12px] font-semibold transition-colors cursor-pointer shrink-0 ${
                      active
                        ? 'bg-[#B8F300]/12 border-[#B8F300]/60 text-[#B8F300]'
                        : 'bg-[#0A0A0B] border-[#262629] text-[#8E8E93] hover:text-[#F5F5F7]'
                    }`}
                  >
                    {preset / 1000}k
                  </button>
                );
              })}
            </div>
          </div>

          {/* Cloud Sync (Shared Supabase Backend) */}
          <div>
            <span className="block font-mono text-[10px] tracking-widest uppercase text-[#8E8E93] mb-2">
              Cloud Sync
            </span>
            <div className="p-3 rounded-xl bg-[#0A0A0B] border border-[#262629] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-7 h-7 rounded-lg bg-[#141416] flex items-center justify-center shrink-0">
                    {syncState.isConfigured ? (
                      <Cloud
                        className={`w-3.5 h-3.5 ${
                          syncState.status === 'synced'
                            ? 'text-[#B8F300]'
                            : 'text-[#8E8E93]'
                        }`}
                      />
                    ) : (
                      <CloudOff className="w-3.5 h-3.5 text-[#8E8E93]" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`px-1.5 py-0.5 rounded font-mono text-[9.5px] font-semibold uppercase tracking-wider ${syncBadgeClass}`}
                      >
                        {syncBadgeLabel}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#8E8E93] truncate mt-0.5">
                      {!syncState.isConfigured
                        ? 'Local cache only'
                        : syncState.userEmail
                          ? `${syncState.userEmail} · ${formatLastSynced(syncState.lastSyncedAt)}`
                          : 'Supabase configured · Sign in to sync'}
                    </p>
                  </div>
                </div>

                {syncState.isConfigured && syncState.userEmail ? (
                  <button
                    type="button"
                    disabled={syncState.status === 'syncing'}
                    onClick={() => void onSyncNow()}
                    className="h-8 px-2.5 rounded-lg bg-[#1C1C1F] hover:bg-[#262629] disabled:opacity-50 font-mono text-[10.5px] font-semibold text-[#F5F5F7] inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    <RefreshCw
                      className={`w-3 h-3 ${
                        syncState.status === 'syncing' ? 'animate-spin' : ''
                      }`}
                    />
                    <span>Sync Now</span>
                  </button>
                ) : syncState.isConfigured ? (
                  <button
                    type="button"
                    onClick={() => setShowSignIn((v) => !v)}
                    className="h-8 px-2.5 rounded-lg bg-[#1C1C1F] hover:bg-[#262629] font-mono text-[10.5px] font-semibold text-[#F5F5F7] shrink-0 cursor-pointer"
                  >
                    {showSignIn ? 'Cancel' : 'Sign In'}
                  </button>
                ) : null}
              </div>

              {syncState.errorMessage && (
                <p className="text-[11px] text-[#FF5A1F] leading-snug">
                  {syncState.errorMessage}
                </p>
              )}

              {syncState.isConfigured && syncState.userEmail && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => void onSignOut()}
                    className="font-mono text-[10px] text-[#8E8E93] hover:text-[#F5F5F7] cursor-pointer"
                  >
                    Sign out
                  </button>
                </div>
              )}

              {syncState.isConfigured && !syncState.userEmail && showSignIn && (
                <form onSubmit={(e) => void handleAuthSubmit(e)} className="space-y-2 pt-1">
                  <input
                    type="email"
                    required
                    placeholder="Email (shared VLT / STK account)"
                    value={emailDraft}
                    onChange={(e) => setEmailDraft(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg bg-[#141416] border border-[#262629] focus:border-[#FF5A1F] text-[12.5px] text-[#F5F5F7] placeholder:text-[#8E8E93]/50 focus:outline-none"
                  />
                  <input
                    type="password"
                    required
                    placeholder="Password"
                    value={passwordDraft}
                    onChange={(e) => setPasswordDraft(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg bg-[#141416] border border-[#262629] focus:border-[#FF5A1F] text-[12.5px] text-[#F5F5F7] placeholder:text-[#8E8E93]/50 focus:outline-none"
                  />
                  {authError && (
                    <p className="text-[11px] text-[#FF5A1F]">{authError}</p>
                  )}
                  <button
                    type="submit"
                    disabled={authBusy}
                    className="w-full h-9 rounded-lg bg-[#FF5A1F] hover:bg-[#ff6d38] disabled:opacity-50 text-[#0A0A0B] font-semibold text-[12.5px] cursor-pointer"
                  >
                    {authBusy ? 'Signing in...' : 'Connect Account'}
                  </button>
                </form>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-full h-11 rounded-xl bg-[#FF5A1F] hover:bg-[#ff6d38] text-[#0A0A0B] font-semibold text-[14px] transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
