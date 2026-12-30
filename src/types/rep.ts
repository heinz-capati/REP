export type DateKey = string; // YYYY-MM-DD (local date)

export type WeightUnit = 'kg' | 'lb';

export type AppTab = 'today' | 'programs' | 'stats';

export type EffortLevel = 'Easy' | 'Moderate' | 'Hard';

export type BoxingTag = 'Bag Work' | 'Mitts' | 'Sparring' | 'Conditioning';

export type RunTag = 'Zone 2' | 'Intervals' | 'Roadwork';

export type ActivityType = 'boxing' | 'run' | 'basketball' | 'extra_lift' | 'custom';

export type CalendarDotKind = 'lift' | 'conditioning' | 'cardio' | 'recovery';

export type CustomActivityCategory = 'strength' | 'conditioning' | 'cardio' | 'recovery';

export type CustomMuscleTag = 'Chest' | 'Back' | 'Shoulders' | 'Arms' | 'Core' | 'Legs';

export type ProgressionMode = 'standard_dp' | 'dynamic_dp';

export type EquipmentType = 'barbell' | 'dumbbell' | 'cable' | 'machine' | 'bodyweight';

export type SetTag = 'normal' | 'W' | 'D' | 'F';

export type TrainMode = 'lift' | 'boxing';

export interface BaseActivity {
  id: string;
  date: DateKey;
  type: ActivityType;
  createdAt: string;
  note?: string;
}

export interface BoxingActivity extends BaseActivity {
  type: 'boxing';
  tags: BoxingTag[];
  durationMin?: number;
  rounds?: number;
  effort: EffortLevel;
}

export interface RunActivity extends BaseActivity {
  type: 'run';
  tag: RunTag;
  distanceKm: number;
  durationMin: number;
  avgHr?: number;
}

export interface BasketballActivity extends BaseActivity {
  type: 'basketball';
  durationMin: number;
  effort: EffortLevel;
}

export interface ExtraLiftActivity extends BaseActivity {
  type: 'extra_lift';
  title: string;
  durationMin: number;
}

export interface CustomActivity extends BaseActivity {
  type: 'custom';
  title: string;
  durationMin: number;
  effort: EffortLevel;
  dotColor: CalendarDotKind;
  category?: CustomActivityCategory;
  muscleTags?: CustomMuscleTag[];
}

export type LoggedActivity =
  | BoxingActivity
  | RunActivity
  | BasketballActivity
  | ExtraLiftActivity
  | CustomActivity;

export type NewActivityInput =
  | Omit<BoxingActivity, 'id' | 'createdAt'>
  | Omit<RunActivity, 'id' | 'createdAt'>
  | Omit<BasketballActivity, 'id' | 'createdAt'>
  | Omit<ExtraLiftActivity, 'id' | 'createdAt'>
  | Omit<CustomActivity, 'id' | 'createdAt'>;

export interface GymProfile {
  smallestPlateKg: 2.5 | 1.25;
  smallestPlateLb: 5 | 2.5;
  barWeightKg: number;
  barWeightLb: number;
  progressionMode: ProgressionMode;
}

export interface ExerciseTemplate {
  id: string;
  name: string;
  muscle: string;
  equipment: EquipmentType;
  targetSets: number;
  repRange: [number, number];
  defaultRestSec: number;
  defaultUnit?: WeightUnit;
  progressionMode?: ProgressionMode;
  supersetGroupId?: string;
}

export interface ScheduledWorkout {
  id: string;
  weekday: number; // 0 = Sun, 1 = Mon, ..., 6 = Sat
  title: string;
  muscleGroups: string[];
  exerciseCount: number;
  estimatedMinutes: number;
  exercises: ExerciseTemplate[];
}

export interface LoggedSet {
  weight: number;
  reps: number;
  tag: SetTag;
  unit: WeightUnit;
}

export interface LoggedExercise {
  exerciseId: string;
  name: string;
  equipment: EquipmentType;
  unit: WeightUnit;
  sets: LoggedSet[];
}

export interface PRHit {
  exerciseId: string;
  exerciseName: string;
  weight: number;
  reps: number;
  unit: WeightUnit;
  type: 'weight' | 'e1rm';
}

export interface CompletedLiftLog {
  id: string;
  date: DateKey;
  workoutId: string;
  title: string;
  durationMin: number;
  completedAt: string;
  exercises?: LoggedExercise[];
  totalVolumeKg?: number;
  workingSets?: number;
  prsHit?: PRHit[];
}

export interface ActiveSetRow {
  id: string;
  weight: string;
  reps: string;
  tag: SetTag;
  completed: boolean;
  prevWeight?: number;
  prevReps?: number;
  prevUnit?: WeightUnit;
}

export interface ActiveExerciseState {
  exerciseId: string;
  name: string;
  muscle: string;
  equipment: EquipmentType;
  repRange: [number, number];
  defaultRestSec: number;
  progressionMode?: ProgressionMode;
  supersetGroupId?: string;
  sets: ActiveSetRow[];
  isAdHoc?: boolean;
}

export interface ActiveTrainSession {
  id: string;
  date: DateKey;
  workoutId: string;
  title: string;
  startedAt: number;
  exercises: ActiveExerciseState[];
}

export type ExerciseUnitOverrides = Record<string, WeightUnit>;

export type BodyWeightByDate = Record<DateKey, number>; // Stored canonically in kg

export type StepsByDate = Record<DateKey, number>;

/**
 * Clean YYYY-MM-DD: boolean map designed for direct sync with STK's Supabase table in Phase 5.
 */
export type CreatineByDate = Record<DateKey, boolean>;

export type TrainModalState = { mode: TrainMode } | null;

export interface InsightMessage {
  text: string;
}

export interface ExercisePRRecord {
  bestWeightKg: number;
  bestE1rmKg: number;
}

// --- Phase 3: Programs, Weekly Hybrid Blueprint & Block History ---

export type ProgramDayType = 'lift' | 'boxing' | 'run' | 'basketball' | 'custom' | 'rest';

export interface ProgramLiftDay {
  type: 'lift';
  workoutId: string;
  title: string;
  shortLabel: string;
  muscleGroups: string[];
  estimatedMinutes: number;
  exercises: ExerciseTemplate[];
}

export interface ProgramConditioningDay {
  type: 'boxing' | 'run' | 'basketball';
  label: string;
  detailTag?: string;
}

export interface ProgramCustomDay {
  type: 'custom';
  label: string;
  durationMin?: number;
  detailTag?: string;
  category?: CustomActivityCategory;
  muscleTags?: CustomMuscleTag[];
}

export interface ProgramRestDay {
  type: 'rest';
}

export type ProgramScheduledActivity =
  | ProgramLiftDay
  | ProgramConditioningDay
  | ProgramCustomDay;

export type ProgramDaySlot = ProgramScheduledActivity | ProgramRestDay;

export type WeeklyBlueprint = Record<number, ProgramScheduledActivity[]>; // 0=Sun..6=Sat; [] = Rest

export interface TrainingProgram {
  id: string;
  name: string;
  notes: string;
  focusTags: string[];
  schedule: WeeklyBlueprint;
  createdAt: string;
  updatedAt: string;
}

export interface ActiveProgramBlock {
  programId: string;
  startedAt: DateKey;
}

export type HeatmapCellState = 'empty' | 'lift' | 'boxing' | 'cardio';

export interface HeatmapDayDetail {
  date: DateKey;
  state: HeatmapCellState;
  label?: string;
  durationMin?: number;
}

export interface BlockHistoryEntry {
  id: string;
  programId: string;
  programName: string;
  startedAt: DateKey;
  endedAt: DateKey;
  weeksCount: number;
  sessionsCompleted: number;
  sessionsPlanned: number;
  primarySplit: string;
  heatmapDays: HeatmapCellState[];
  heatmapDetails?: HeatmapDayDetail[];
  reflection: string;
}

export interface DeletedProgramSnapshot {
  program: TrainingProgram;
  index: number;
  previousActiveBlock: ActiveProgramBlock | null;
}

export interface DeletedHistorySnapshot {
  entry: BlockHistoryEntry;
  index: number;
}

// --- Phase 5: Cloud Sync & Ask REP AI ---

export type SyncStatus = 'local' | 'unauthenticated' | 'syncing' | 'synced' | 'error';

export interface CloudSyncState {
  status: SyncStatus;
  isConfigured: boolean;
  userEmail: string | null;
  lastSyncedAt: string | null;
  errorMessage: string | null;
}

export type AiInsightScope = 'daily' | 'weekly' | 'monthly';

export interface AskRepChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  isLiveAi?: boolean;
}

export interface RepStore {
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
  activeProgram: TrainingProgram | null;
  blockHistory: BlockHistoryEntry[];
  syncState: CloudSyncState;
  syncNow: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  setUnit: (unit: WeightUnit) => void;
  setGymProfile: (profile: GymProfile) => void;
  setExerciseUnitOverride: (exerciseId: string, unit: WeightUnit) => void;
  setActiveSession: (session: ActiveTrainSession | null) => void;
  setWeightForDate: (date: DateKey, valueInCurrentUnit: number) => void;
  clearWeightForDate: (date: DateKey) => void;
  toggleCreatine: (date: DateKey) => void;
  setStepsForDate: (date: DateKey, steps: number) => void;
  addStepsForDate: (date: DateKey, delta: number) => void;
  setDailyStepGoal: (goal: number) => void;
  addActivity: (input: NewActivityInput) => LoggedActivity;
  deleteActivity: (id: string) => void;
  addCompletedLift: (log: Omit<CompletedLiftLog, 'id' | 'completedAt'>) => CompletedLiftLog;
  saveProgram: (program: TrainingProgram) => void;
  deleteProgram: (programId: string) => DeletedProgramSnapshot | null;
  restoreDeletedProgram: (snapshot: DeletedProgramSnapshot) => void;
  activateProgram: (programId: string) => void;
  endActiveBlock: (reflection: string) => BlockHistoryEntry | null;
  updateBlockReflection: (historyId: string, reflection: string) => void;
  deleteBlockHistory: (historyId: string) => DeletedHistorySnapshot | null;
  restoreBlockHistory: (snapshot: DeletedHistorySnapshot) => void;
  getActivitiesForDate: (date: DateKey) => LoggedActivity[];
  getCompletedLiftsForDate: (date: DateKey) => CompletedLiftLog[];
  getDotsForDate: (date: DateKey) => CalendarDotKind[];
  getLastLoggedExercise: (exerciseId: string) => LoggedExercise | undefined;
  getBestExercisePR: (exerciseId: string) => ExercisePRRecord;
}
