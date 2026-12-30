import { useCallback, useEffect, useRef, useState } from 'react';
import {
  countPlannedSessionsPerWeek,
  normalizeWeeklyBlueprint,
  summarizeCompactSplit,
} from '../data/programs';
import { syncCreatineToggle } from '../lib/creatineSync';
import {
  deleteRemoteActivity,
  deleteRemoteBlockHistory,
  deleteRemoteBodyweight,
  deleteRemoteProgram,
  pullAllFromSupabase,
  pushSnapshotToSupabase,
  syncActivity,
  syncBlockHistory,
  syncBodyweight,
  syncCompletedLift,
  syncDailySteps,
  syncProfile,
  syncProgram,
} from '../lib/repSync';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type {
  ActiveProgramBlock,
  ActiveTrainSession,
  BlockHistoryEntry,
  BodyWeightByDate,
  CalendarDotKind,
  CloudSyncState,
  CompletedLiftLog,
  CreatineByDate,
  DateKey,
  DeletedHistorySnapshot,
  DeletedProgramSnapshot,
  ExercisePRRecord,
  ExerciseUnitOverrides,
  GymProfile,
  HeatmapCellState,
  HeatmapDayDetail,
  LoggedActivity,
  LoggedExercise,
  NewActivityInput,
  RepStore,
  StepsByDate,
  TrainingProgram,
  WeightUnit,
} from '../types/rep';
import {
  addDays,
  fromDateKey,
  getMondayOfWeek,
  lbToKg,
  roundToOneDecimal,
  toDateKey,
} from '../utils/dates';
import { DEFAULT_GYM_PROFILE, convertWeight, estimate1RM } from '../utils/gymMath';

const STORAGE_KEYS = {
  prodCleanV1: 'rep_plus_prod_clean_v1',
  unit: 'rep_plus_unit',
  gymProfile: 'rep_plus_gym_profile_v1',
  exerciseUnits: 'rep_plus_exercise_units_v1',
  activeSession: 'rep_plus_active_session_v1',
  creatine: 'rep_plus_creatine',
  weightsKg: 'rep_plus_weights_kg',
  steps: 'rep_plus_steps_by_date_v1',
  dailyStepGoal: 'rep_plus_daily_step_goal_v1',
  activities: 'rep_plus_activities',
  completedLifts: 'rep_plus_completed_lifts',
  programs: 'rep_plus_programs_v1',
  activeBlock: 'rep_plus_active_block_v1',
  blockHistory: 'rep_plus_block_history_v1',
  lastSyncedAt: 'rep_plus_last_synced_at_v1',
} as const;

const LEGACY_KEYS_TO_CLEAR = [
  'rep_plus_seeded_v1',
  'rep_plus_history_v2',
  'rep_plus_history_v4',
  'rep_plus_unit',
  'rep_plus_gym_profile_v1',
  'rep_plus_exercise_units_v1',
  'rep_plus_active_session_v1',
  'rep_plus_creatine',
  'rep_plus_weights_kg',
  'rep_plus_activities',
  'rep_plus_completed_lifts',
  'rep_plus_programs_v1',
  'rep_plus_active_block_v1',
  'rep_plus_block_history_v1',
  'rep_plus_plate_calc_disabled_v1',
  'rep_plus_ai_insights_v1',
  'rep_plus_last_synced_at_v1',
] as const;

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or privacy-mode errors gracefully
  }
}

function removeKey(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // Ignore
  }
}

function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

interface HydratedState {
  unit: WeightUnit;
  gymProfile: GymProfile;
  exerciseUnitOverrides: ExerciseUnitOverrides;
  activeSession: ActiveTrainSession | null;
  weightsKgByDate: BodyWeightByDate;
  creatineByDate: CreatineByDate;
  stepsByDate: StepsByDate;
  dailyStepGoal: number;
  activities: LoggedActivity[];
  completedLifts: CompletedLiftLog[];
  programs: TrainingProgram[];
  activeBlock: ActiveProgramBlock | null;
  blockHistory: BlockHistoryEntry[];
}

function hydratePrograms(): {
  programs: TrainingProgram[];
  activeBlock: ActiveProgramBlock | null;
  blockHistory: BlockHistoryEntry[];
} {
  const savedPrograms = readJson<TrainingProgram[] | null>(STORAGE_KEYS.programs, null);
  const normalizedPrograms: TrainingProgram[] = Array.isArray(savedPrograms)
    ? savedPrograms.map((p) => ({
        ...p,
        schedule: normalizeWeeklyBlueprint(p.schedule),
      }))
    : [];

  const savedBlock = readJson<ActiveProgramBlock | null>(STORAGE_KEYS.activeBlock, null);
  const validBlock: ActiveProgramBlock | null =
    savedBlock && normalizedPrograms.some((p) => p.id === savedBlock.programId)
      ? savedBlock
      : null;

  const savedHistory = readJson<Partial<BlockHistoryEntry>[]>(STORAGE_KEYS.blockHistory, []);
  const normalizedHistory: BlockHistoryEntry[] = Array.isArray(savedHistory)
    ? savedHistory.map((h) => {
        const weeks = typeof h.weeksCount === 'number' && h.weeksCount > 0 ? h.weeksCount : 1;
        return {
          id: h.id ?? createId('hist'),
          programId: h.programId ?? '',
          programName: h.programName ?? 'Archived Block',
          startedAt: h.startedAt ?? toDateKey(new Date()),
          endedAt: h.endedAt ?? toDateKey(new Date()),
          weeksCount: weeks,
          sessionsCompleted:
            typeof h.sessionsCompleted === 'number' ? h.sessionsCompleted : 0,
          sessionsPlanned:
            typeof h.sessionsPlanned === 'number' && h.sessionsPlanned > 0
              ? h.sessionsPlanned
              : 1,
          primarySplit: h.primarySplit ?? 'Hybrid',
          heatmapDays: Array.isArray(h.heatmapDays) ? h.heatmapDays : [],
          heatmapDetails: Array.isArray(h.heatmapDetails) ? h.heatmapDetails : undefined,
          reflection: h.reflection ?? '',
        };
      })
    : [];

  return {
    programs: normalizedPrograms,
    activeBlock: validBlock,
    blockHistory: normalizedHistory,
  };
}

function hydrateStore(): HydratedState {
  // One-time production clean reset so stale dev/mock data never persists
  const isCleanV1 = (() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.prodCleanV1) === '1';
    } catch {
      return true;
    }
  })();

  if (!isCleanV1) {
    for (const key of LEGACY_KEYS_TO_CLEAR) {
      removeKey(key);
    }
    try {
      localStorage.setItem(STORAGE_KEYS.prodCleanV1, '1');
    } catch {
      // Ignore storage errors
    }
    return {
      unit: 'kg',
      gymProfile: DEFAULT_GYM_PROFILE,
      exerciseUnitOverrides: {},
      activeSession: null,
      weightsKgByDate: {},
      creatineByDate: {},
      stepsByDate: {},
      dailyStepGoal: 10000,
      activities: [],
      completedLifts: [],
      programs: [],
      activeBlock: null,
      blockHistory: [],
    };
  }

  const programState = hydratePrograms();
  const savedUnit = readJson<WeightUnit>(STORAGE_KEYS.unit, 'kg');
  const savedProfile = readJson<Partial<GymProfile>>(STORAGE_KEYS.gymProfile, {});
  const gymProfile: GymProfile = {
    smallestPlateKg: savedProfile.smallestPlateKg === 1.25 ? 1.25 : 2.5,
    smallestPlateLb: savedProfile.smallestPlateLb === 2.5 ? 2.5 : 5,
    barWeightKg:
      typeof savedProfile.barWeightKg === 'number' && savedProfile.barWeightKg > 0
        ? savedProfile.barWeightKg
        : 20,
    barWeightLb:
      typeof savedProfile.barWeightLb === 'number' && savedProfile.barWeightLb > 0
        ? savedProfile.barWeightLb
        : 45,
    progressionMode:
      savedProfile.progressionMode === 'dynamic_dp' ? 'dynamic_dp' : 'standard_dp',
  };

  return {
    unit: savedUnit === 'lb' ? 'lb' : 'kg',
    gymProfile,
    exerciseUnitOverrides: readJson<ExerciseUnitOverrides>(STORAGE_KEYS.exerciseUnits, {}),
    activeSession: readJson<ActiveTrainSession | null>(STORAGE_KEYS.activeSession, null),
    weightsKgByDate: readJson<BodyWeightByDate>(STORAGE_KEYS.weightsKg, {}),
    creatineByDate: readJson<CreatineByDate>(STORAGE_KEYS.creatine, {}),
    stepsByDate: readJson<StepsByDate>(STORAGE_KEYS.steps, {}),
    dailyStepGoal: (() => {
      const saved = readJson<number>(STORAGE_KEYS.dailyStepGoal, 10000);
      return Number.isFinite(saved) && saved > 0 ? Math.round(saved) : 10000;
    })(),
    activities: readJson<LoggedActivity[]>(STORAGE_KEYS.activities, []),
    completedLifts: readJson<CompletedLiftLog[]>(STORAGE_KEYS.completedLifts, []),
    ...programState,
  };
}

export function useRepStore(): RepStore {
  const [initial] = useState<HydratedState>(hydrateStore);
  const [unit, setUnitState] = useState<WeightUnit>(initial.unit);
  const [gymProfile, setGymProfileState] = useState<GymProfile>(initial.gymProfile);
  const [exerciseUnitOverrides, setExerciseUnitOverrides] = useState<ExerciseUnitOverrides>(
    initial.exerciseUnitOverrides
  );
  const [activeSession, setActiveSessionState] = useState<ActiveTrainSession | null>(
    initial.activeSession
  );
  const [weightsKgByDate, setWeightsKgByDate] = useState<BodyWeightByDate>(
    initial.weightsKgByDate
  );
  const [creatineByDate, setCreatineByDate] = useState<CreatineByDate>(initial.creatineByDate);
  const [stepsByDate, setStepsByDate] = useState<StepsByDate>(initial.stepsByDate);
  const [dailyStepGoal, setDailyStepGoalState] = useState<number>(initial.dailyStepGoal);
  const [activities, setActivities] = useState<LoggedActivity[]>(initial.activities);
  const [completedLifts, setCompletedLifts] = useState<CompletedLiftLog[]>(
    initial.completedLifts
  );
  const [programs, setPrograms] = useState<TrainingProgram[]>(initial.programs);
  const [activeBlock, setActiveBlock] = useState<ActiveProgramBlock | null>(
    initial.activeBlock
  );
  const [blockHistory, setBlockHistory] = useState<BlockHistoryEntry[]>(initial.blockHistory);

  // Cloud sync & auth state
  const userIdRef = useRef<string | null>(null);
  const [syncState, setSyncState] = useState<CloudSyncState>(() => ({
    status: isSupabaseConfigured ? 'unauthenticated' : 'local',
    isConfigured: isSupabaseConfigured,
    userEmail: null,
    lastSyncedAt: readJson<string | null>(STORAGE_KEYS.lastSyncedAt, null),
    errorMessage: null,
  }));

  useEffect(() => {
    if (!supabase) return;
    let active = true;

    const applySession = (userId: string | null, email: string | null) => {
      if (!active) return;
      userIdRef.current = userId;
      setSyncState((prev) => ({
        ...prev,
        status: userId ? 'synced' : 'unauthenticated',
        userEmail: email,
        errorMessage: null,
      }));
    };

    void supabase.auth.getSession().then(({ data }) => {
      const user = data.session?.user ?? null;
      applySession(user?.id ?? null, user?.email ?? null);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      const user = session?.user ?? null;
      applySession(user?.id ?? null, user?.email ?? null);
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const markSyncedNow = useCallback(() => {
    const iso = new Date().toISOString();
    writeJson(STORAGE_KEYS.lastSyncedAt, iso);
    setSyncState((prev) => ({
      ...prev,
      status: 'synced',
      lastSyncedAt: iso,
      errorMessage: null,
    }));
  }, []);

  useEffect(() => {
    writeJson(STORAGE_KEYS.unit, unit);
  }, [unit]);

  useEffect(() => {
    writeJson(STORAGE_KEYS.gymProfile, gymProfile);
  }, [gymProfile]);

  useEffect(() => {
    writeJson(STORAGE_KEYS.exerciseUnits, exerciseUnitOverrides);
  }, [exerciseUnitOverrides]);

  useEffect(() => {
    if (activeSession) {
      writeJson(STORAGE_KEYS.activeSession, activeSession);
    } else {
      removeKey(STORAGE_KEYS.activeSession);
    }
  }, [activeSession]);

  useEffect(() => {
    writeJson(STORAGE_KEYS.weightsKg, weightsKgByDate);
  }, [weightsKgByDate]);

  useEffect(() => {
    writeJson(STORAGE_KEYS.creatine, creatineByDate);
  }, [creatineByDate]);

  useEffect(() => {
    writeJson(STORAGE_KEYS.steps, stepsByDate);
  }, [stepsByDate]);

  useEffect(() => {
    writeJson(STORAGE_KEYS.dailyStepGoal, dailyStepGoal);
  }, [dailyStepGoal]);

  useEffect(() => {
    writeJson(STORAGE_KEYS.activities, activities);
  }, [activities]);

  useEffect(() => {
    writeJson(STORAGE_KEYS.completedLifts, completedLifts);
  }, [completedLifts]);

  useEffect(() => {
    writeJson(STORAGE_KEYS.programs, programs);
  }, [programs]);

  useEffect(() => {
    if (activeBlock) {
      writeJson(STORAGE_KEYS.activeBlock, activeBlock);
    } else {
      removeKey(STORAGE_KEYS.activeBlock);
    }
  }, [activeBlock]);

  useEffect(() => {
    writeJson(STORAGE_KEYS.blockHistory, blockHistory);
  }, [blockHistory]);

  const activeProgram: TrainingProgram | null =
    activeBlock && programs.length > 0
      ? programs.find((p) => p.id === activeBlock.programId) ?? null
      : null;

  const setUnit = useCallback(
    (nextUnit: WeightUnit) => {
      setUnitState(nextUnit);
      if (userIdRef.current) {
        void syncProfile(userIdRef.current, nextUnit, gymProfile, exerciseUnitOverrides, dailyStepGoal);
      }
    },
    [gymProfile, exerciseUnitOverrides, dailyStepGoal]
  );

  const setGymProfile = useCallback(
    (profile: GymProfile) => {
      setGymProfileState(profile);
      if (userIdRef.current) {
        void syncProfile(userIdRef.current, unit, profile, exerciseUnitOverrides, dailyStepGoal);
      }
    },
    [unit, exerciseUnitOverrides, dailyStepGoal]
  );

  const setExerciseUnitOverride = useCallback(
    (exerciseId: string, nextUnit: WeightUnit) => {
      setExerciseUnitOverrides((prev) => {
        const next = { ...prev, [exerciseId]: nextUnit };
        if (userIdRef.current) {
          void syncProfile(userIdRef.current, unit, gymProfile, next, dailyStepGoal);
        }
        return next;
      });
    },
    [unit, gymProfile, dailyStepGoal]
  );

  const setDailyStepGoal = useCallback(
    (goal: number) => {
      if (!Number.isFinite(goal) || goal < 500) return;
      const clean = Math.round(goal);
      setDailyStepGoalState(clean);
      if (userIdRef.current) {
        void syncProfile(userIdRef.current, unit, gymProfile, exerciseUnitOverrides, clean);
      }
    },
    [unit, gymProfile, exerciseUnitOverrides]
  );

  const setActiveSession = useCallback((session: ActiveTrainSession | null) => {
    setActiveSessionState(session);
  }, []);

  const setWeightForDate = useCallback(
    (date: DateKey, valueInCurrentUnit: number) => {
      if (!Number.isFinite(valueInCurrentUnit) || valueInCurrentUnit <= 0) return;
      const kg = unit === 'lb' ? lbToKg(valueInCurrentUnit) : valueInCurrentUnit;
      const normalized = roundToOneDecimal(kg);
      setWeightsKgByDate((prev) => ({
        ...prev,
        [date]: normalized,
      }));
      if (userIdRef.current) {
        void syncBodyweight(userIdRef.current, date, normalized);
      }
    },
    [unit]
  );

  const clearWeightForDate = useCallback((date: DateKey) => {
    setWeightsKgByDate((prev) => {
      if (!(date in prev)) return prev;
      const next = { ...prev };
      delete next[date];
      return next;
    });
    if (userIdRef.current) {
      void deleteRemoteBodyweight(userIdRef.current, date);
    }
  }, []);

  const toggleCreatine = useCallback((date: DateKey) => {
    setCreatineByDate((prev) => {
      const nextValue = !prev[date];
      if (userIdRef.current) {
        void syncCreatineToggle(userIdRef.current, date, nextValue);
      }
      return {
        ...prev,
        [date]: nextValue,
      };
    });
  }, []);

  const setStepsForDate = useCallback((date: DateKey, steps: number) => {
    const clean = Math.max(0, Math.round(Number.isFinite(steps) ? steps : 0));
    setStepsByDate((prev) => ({ ...prev, [date]: clean }));
    if (userIdRef.current) {
      void syncDailySteps(userIdRef.current, date, clean);
    }
  }, []);

  const addStepsForDate = useCallback((date: DateKey, delta: number) => {
    setStepsByDate((prev) => {
      const next = Math.max(0, Math.round((prev[date] ?? 0) + delta));
      if (userIdRef.current) {
        void syncDailySteps(userIdRef.current, date, next);
      }
      return { ...prev, [date]: next };
    });
  }, []);

  const addActivity = useCallback((input: NewActivityInput): LoggedActivity => {
    const newEntry = {
      ...input,
      id: createId('act'),
      createdAt: new Date().toISOString(),
    } as LoggedActivity;
    setActivities((prev) => [...prev, newEntry]);
    if (userIdRef.current) {
      void syncActivity(userIdRef.current, newEntry);
    }
    return newEntry;
  }, []);

  const deleteActivity = useCallback((id: string) => {
    setActivities((prev) => prev.filter((item) => item.id !== id));
    if (userIdRef.current) {
      void deleteRemoteActivity(userIdRef.current, id);
    }
  }, []);

  const addCompletedLift = useCallback(
    (log: Omit<CompletedLiftLog, 'id' | 'completedAt'>): CompletedLiftLog => {
      const entry: CompletedLiftLog = {
        ...log,
        id: createId('lift'),
        completedAt: new Date().toISOString(),
      };
      setCompletedLifts((prev) => [...prev, entry]);
      if (userIdRef.current) {
        void syncCompletedLift(userIdRef.current, entry);
      }
      return entry;
    },
    []
  );

  const saveProgram = useCallback(
    (program: TrainingProgram) => {
      const stamped: TrainingProgram = {
        ...program,
        updatedAt: new Date().toISOString(),
      };
      setPrograms((prev) => {
        const exists = prev.some((p) => p.id === stamped.id);
        if (exists) {
          return prev.map((p) => (p.id === stamped.id ? stamped : p));
        }
        return [...prev, stamped];
      });
      if (userIdRef.current) {
        const isActive = activeBlock?.programId === stamped.id;
        void syncProgram(
          userIdRef.current,
          stamped,
          isActive,
          isActive ? activeBlock?.startedAt ?? null : null
        );
      }
    },
    [activeBlock]
  );

  const deleteProgram = useCallback(
    (programId: string): DeletedProgramSnapshot | null => {
      const index = programs.findIndex((p) => p.id === programId);
      if (index === -1) return null;
      const program = programs[index];
      const snapshot: DeletedProgramSnapshot = {
        program,
        index,
        previousActiveBlock: activeBlock,
      };
      const remaining = programs.filter((p) => p.id !== programId);
      setPrograms(remaining);

      if (activeBlock?.programId === programId) {
        const fallback =
          remaining.length > 0
            ? { programId: remaining[0].id, startedAt: toDateKey(new Date()) }
            : null;
        setActiveBlock(fallback);
        if (userIdRef.current && fallback && remaining[0]) {
          void syncProgram(userIdRef.current, remaining[0], true, fallback.startedAt);
        }
      }
      if (userIdRef.current) {
        void deleteRemoteProgram(userIdRef.current, programId);
      }
      return snapshot;
    },
    [programs, activeBlock]
  );

  const restoreDeletedProgram = useCallback((snapshot: DeletedProgramSnapshot) => {
    setPrograms((prev) => {
      if (prev.some((p) => p.id === snapshot.program.id)) return prev;
      const copy = [...prev];
      const insertAt = Math.min(Math.max(0, snapshot.index), copy.length);
      copy.splice(insertAt, 0, snapshot.program);
      return copy;
    });
    setActiveBlock(snapshot.previousActiveBlock);
    if (userIdRef.current) {
      const wasActive = snapshot.previousActiveBlock?.programId === snapshot.program.id;
      void syncProgram(
        userIdRef.current,
        snapshot.program,
        wasActive,
        wasActive ? snapshot.previousActiveBlock?.startedAt ?? null : null
      );
    }
  }, []);

  const activateProgram = useCallback(
    (programId: string) => {
      const startedAt = toDateKey(new Date());
      setActiveBlock({ programId, startedAt });
      if (userIdRef.current) {
        for (const p of programs) {
          void syncProgram(
            userIdRef.current,
            p,
            p.id === programId,
            p.id === programId ? startedAt : null
          );
        }
      }
    },
    [programs]
  );

  const endActiveBlock = useCallback(
    (reflection: string): BlockHistoryEntry | null => {
      if (!activeBlock || !activeProgram) return null;
      const todayKey = toDateKey(new Date());
      const startDate = fromDateKey(activeBlock.startedAt);
      const endDate = fromDateKey(todayKey);
      const daysDiff = Math.max(
        1,
        Math.round((endDate.getTime() - startDate.getTime()) / 86400000) + 1
      );
      const weeksCount = Math.max(1, Math.ceil(daysDiff / 7));
      const plannedPerWeek = countPlannedSessionsPerWeek(activeProgram);
      const sessionsPlanned = Math.max(1, weeksCount * plannedPerWeek);

      const liftsInBlock = completedLifts.filter(
        (l) => l.date >= activeBlock.startedAt && l.date <= todayKey
      );
      const activitiesInBlock = activities.filter(
        (a) => a.date >= activeBlock.startedAt && a.date <= todayKey
      );
      const sessionsCompleted = liftsInBlock.length + activitiesInBlock.length;

      // Build Mon–Sun aligned heatmap cells & tooltips from real logged data
      const heatmapStart = getMondayOfWeek(startDate);
      const heatmapDays: HeatmapCellState[] = [];
      const heatmapDetails: HeatmapDayDetail[] = [];

      for (let i = 0; i < weeksCount * 7; i++) {
        const key = toDateKey(addDays(heatmapStart, i));
        const dayLift = liftsInBlock.find((l) => l.date === key);
        const dayExtraLift = activitiesInBlock.find(
          (a) =>
            a.date === key &&
            (a.type === 'extra_lift' || (a.type === 'custom' && a.dotColor === 'lift'))
        );
        const dayBoxing = activitiesInBlock.find(
          (a) =>
            a.date === key &&
            (a.type === 'boxing' || (a.type === 'custom' && a.dotColor === 'conditioning'))
        );
        const dayCardio = activitiesInBlock.find(
          (a) =>
            a.date === key &&
            (a.type === 'run' ||
              a.type === 'basketball' ||
              (a.type === 'custom' && a.dotColor === 'cardio'))
        );

        if (dayLift) {
          heatmapDays.push('lift');
          heatmapDetails.push({
            date: key,
            state: 'lift',
            label: dayLift.title.split(' — ')[0],
            durationMin: dayLift.durationMin,
          });
        } else if (dayExtraLift) {
          heatmapDays.push('lift');
          heatmapDetails.push({
            date: key,
            state: 'lift',
            label:
              dayExtraLift.type === 'extra_lift' || dayExtraLift.type === 'custom'
                ? dayExtraLift.title
                : 'Lift',
            durationMin: dayExtraLift.durationMin,
          });
        } else if (dayBoxing) {
          heatmapDays.push('boxing');
          heatmapDetails.push({
            date: key,
            state: 'boxing',
            label: dayBoxing.type === 'custom' ? dayBoxing.title : 'Boxing',
            durationMin: dayBoxing.durationMin,
          });
        } else if (dayCardio) {
          heatmapDays.push('cardio');
          heatmapDetails.push({
            date: key,
            state: 'cardio',
            label:
              dayCardio.type === 'run'
                ? `Run · ${dayCardio.distanceKm} km`
                : dayCardio.type === 'basketball'
                  ? 'Basketball'
                  : dayCardio.type === 'custom'
                    ? dayCardio.title
                    : 'Cardio',
            durationMin: dayCardio.durationMin,
          });
        } else {
          heatmapDays.push('empty');
          heatmapDetails.push({ date: key, state: 'empty' });
        }
      }

      const entry: BlockHistoryEntry = {
        id: createId('hist'),
        programId: activeProgram.id,
        programName: activeProgram.name,
        startedAt: activeBlock.startedAt,
        endedAt: todayKey,
        weeksCount,
        sessionsCompleted,
        sessionsPlanned,
        primarySplit: summarizeCompactSplit(activeProgram),
        heatmapDays,
        heatmapDetails,
        reflection: reflection.trim(),
      };

      setBlockHistory((prev) => [entry, ...prev]);
      setActiveBlock(null);
      if (userIdRef.current) {
        void syncBlockHistory(userIdRef.current, entry);
        void syncProgram(userIdRef.current, activeProgram, false, null);
      }
      return entry;
    },
    [activeBlock, activeProgram, completedLifts, activities]
  );

  const updateBlockReflection = useCallback(
    (historyId: string, reflection: string) => {
      const trimmed = reflection.trim();
      setBlockHistory((prev) =>
        prev.map((item) => {
          if (item.id !== historyId) return item;
          const updated = { ...item, reflection: trimmed };
          if (userIdRef.current) {
            void syncBlockHistory(userIdRef.current, updated);
          }
          return updated;
        })
      );
    },
    []
  );

  const deleteBlockHistory = useCallback(
    (historyId: string): DeletedHistorySnapshot | null => {
      const index = blockHistory.findIndex((item) => item.id === historyId);
      if (index === -1) return null;
      const entry = blockHistory[index];
      setBlockHistory((prev) => prev.filter((item) => item.id !== historyId));
      if (userIdRef.current) {
        void deleteRemoteBlockHistory(userIdRef.current, historyId);
      }
      return { entry, index };
    },
    [blockHistory]
  );

  const restoreBlockHistory = useCallback((snapshot: DeletedHistorySnapshot) => {
    setBlockHistory((prev) => {
      if (prev.some((item) => item.id === snapshot.entry.id)) return prev;
      const copy = [...prev];
      const insertAt = Math.min(Math.max(0, snapshot.index), copy.length);
      copy.splice(insertAt, 0, snapshot.entry);
      return copy;
    });
    if (userIdRef.current) {
      void syncBlockHistory(userIdRef.current, snapshot.entry);
    }
  }, []);

  const syncNow = useCallback(async () => {
    if (!supabase || !userIdRef.current) {
      setSyncState((prev) => ({
        ...prev,
        status: isSupabaseConfigured ? 'unauthenticated' : 'local',
      }));
      return;
    }

    const uid = userIdRef.current;
    setSyncState((prev) => ({ ...prev, status: 'syncing', errorMessage: null }));

    const pushRes = await pushSnapshotToSupabase(uid, {
      unit,
      gymProfile,
      exerciseUnitOverrides,
      dailyStepGoal,
      programs,
      activeBlock,
      blockHistory,
      completedLifts,
      activities,
      weightsKgByDate,
      creatineByDate,
      stepsByDate,
    });

    if (!pushRes.ok) {
      setSyncState((prev) => ({
        ...prev,
        status: 'error',
        errorMessage: pushRes.error,
      }));
      return;
    }

    const pullRes = await pullAllFromSupabase(uid);
    if (pullRes.error || !pullRes.data) {
      setSyncState((prev) => ({
        ...prev,
        status: 'error',
        errorMessage: pullRes.error ?? 'Failed to pull updates',
      }));
      return;
    }

    const remote = pullRes.data;
    if (remote.unit) setUnitState(remote.unit);
    if (remote.gymProfile) setGymProfileState(remote.gymProfile);
    if (remote.exerciseUnitOverrides) setExerciseUnitOverrides(remote.exerciseUnitOverrides);
    if (remote.dailyStepGoal) setDailyStepGoalState(remote.dailyStepGoal);
    if (remote.hasRemotePrograms && remote.programs) {
      setPrograms(remote.programs);
      setActiveBlock(remote.activeBlock ?? null);
    }
    if (remote.blockHistory) setBlockHistory(remote.blockHistory);
    if (remote.completedLifts) setCompletedLifts(remote.completedLifts);
    if (remote.activities) setActivities(remote.activities);
    if (remote.weightsKgByDate) {
      setWeightsKgByDate((prev) => ({ ...prev, ...remote.weightsKgByDate }));
    }
    if (remote.creatineByDate) {
      setCreatineByDate((prev) => ({ ...prev, ...remote.creatineByDate }));
    }
    if (remote.stepsByDate) {
      setStepsByDate((prev) => ({ ...prev, ...remote.stepsByDate }));
    }

    markSyncedNow();
  }, [
    unit,
    gymProfile,
    exerciseUnitOverrides,
    dailyStepGoal,
    programs,
    activeBlock,
    blockHistory,
    completedLifts,
    activities,
    weightsKgByDate,
    creatineByDate,
    stepsByDate,
    markSyncedNow,
  ]);

  const signIn = useCallback(
    async (email: string, password: string): Promise<{ error: string | null }> => {
      if (!supabase) return { error: 'Supabase env vars not configured' };
      try {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error || !data.user) {
          return { error: error?.message ?? 'Sign-in failed' };
        }
        userIdRef.current = data.user.id;
        setSyncState((prev) => ({
          ...prev,
          status: 'synced',
          userEmail: data.user.email ?? email.trim(),
          errorMessage: null,
        }));
        return { error: null };
      } catch (err) {
        return { error: err instanceof Error ? err.message : 'Sign-in failed' };
      }
    },
    []
  );

  const signOut = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut().catch(() => {});
    userIdRef.current = null;
    setSyncState((prev) => ({
      ...prev,
      status: 'unauthenticated',
      userEmail: null,
      errorMessage: null,
    }));
  }, []);

  const getActivitiesForDate = useCallback(
    (date: DateKey): LoggedActivity[] => activities.filter((item) => item.date === date),
    [activities]
  );

  const getCompletedLiftsForDate = useCallback(
    (date: DateKey): CompletedLiftLog[] => completedLifts.filter((item) => item.date === date),
    [completedLifts]
  );

  const getDotsForDate = useCallback(
    (date: DateKey): CalendarDotKind[] => {
      const dots = new Set<CalendarDotKind>();

      if (completedLifts.some((lift) => lift.date === date)) {
        dots.add('lift');
      }

      for (const act of activities) {
        if (act.date !== date) continue;
        if (act.type === 'extra_lift') {
          dots.add('lift');
        } else if (act.type === 'boxing') {
          dots.add('conditioning');
        } else if (act.type === 'run' || act.type === 'basketball') {
          dots.add('cardio');
        } else if (act.type === 'custom') {
          dots.add(act.dotColor);
        }
      }

      const ordered: CalendarDotKind[] = [];
      if (dots.has('lift')) ordered.push('lift');
      if (dots.has('conditioning')) ordered.push('conditioning');
      if (dots.has('cardio')) ordered.push('cardio');
      if (dots.has('recovery')) ordered.push('recovery');
      return ordered;
    },
    [activities, completedLifts]
  );

  const getLastLoggedExercise = useCallback(
    (exerciseId: string): LoggedExercise | undefined => {
      const sorted = [...completedLifts].sort((a, b) =>
        b.completedAt.localeCompare(a.completedAt)
      );
      for (const lift of sorted) {
        const match = lift.exercises?.find((ex) => ex.exerciseId === exerciseId);
        if (match && match.sets.length > 0) {
          return match;
        }
      }
      return undefined;
    },
    [completedLifts]
  );

  const getBestExercisePR = useCallback(
    (exerciseId: string): ExercisePRRecord => {
      let bestWeightKg = 0;
      let bestE1rmKg = 0;
      for (const lift of completedLifts) {
        const match = lift.exercises?.find((ex) => ex.exerciseId === exerciseId);
        if (!match) continue;
        for (const s of match.sets) {
          if (s.tag === 'W' || s.weight <= 0 || s.reps <= 0) continue;
          const wKg = convertWeight(s.weight, s.unit, 'kg');
          const e1rm = estimate1RM(wKg, s.reps);
          if (wKg > bestWeightKg) bestWeightKg = wKg;
          if (e1rm > bestE1rmKg) bestE1rmKg = e1rm;
        }
      }
      return { bestWeightKg, bestE1rmKg };
    },
    [completedLifts]
  );

  return {
    unit,
    gymProfile,
    exerciseUnitOverrides,
    activeSession,
    weightsKgByDate,
    creatineByDate,
    stepsByDate,
    dailyStepGoal,
    activities,
    completedLifts,
    programs,
    activeBlock,
    activeProgram,
    blockHistory,
    syncState,
    syncNow,
    signIn,
    signOut,
    setUnit,
    setGymProfile,
    setExerciseUnitOverride,
    setActiveSession,
    setWeightForDate,
    clearWeightForDate,
    toggleCreatine,
    setStepsForDate,
    addStepsForDate,
    setDailyStepGoal,
    addActivity,
    deleteActivity,
    addCompletedLift,
    saveProgram,
    deleteProgram,
    restoreDeletedProgram,
    activateProgram,
    endActiveBlock,
    updateBlockReflection,
    deleteBlockHistory,
    restoreBlockHistory,
    getActivitiesForDate,
    getCompletedLiftsForDate,
    getDotsForDate,
    getLastLoggedExercise,
    getBestExercisePR,
  };
}
