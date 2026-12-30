import type { CreatineByDate, DateKey } from '../types/rep';
import { supabase } from './supabase';

/**
 * Configurable mapping so Creatine can sync straight into STK's existing habit log table
 * without rewriting UI code. Defaults point to `public.rep_creatine_logs`.
 */
export const CREATINE_SYNC_CONFIG = {
  table: import.meta.env.VITE_STK_CREATINE_TABLE?.trim() || 'rep_creatine_logs',
  dateCol: import.meta.env.VITE_STK_CREATINE_DATE_COL?.trim() || 'log_date',
  habitCol: import.meta.env.VITE_STK_CREATINE_HABIT_COL?.trim() || 'habit_key',
  habitValue: import.meta.env.VITE_STK_CREATINE_HABIT_VALUE?.trim() || 'creatine',
  doneCol: import.meta.env.VITE_STK_CREATINE_DONE_COL?.trim() || 'completed',
} as const;

export async function fetchCreatineMap(userId: string): Promise<CreatineByDate | null> {
  if (!supabase) return null;
  try {
    const { table, dateCol, habitCol, habitValue, doneCol } = CREATINE_SYNC_CONFIG;
    const { data, error } = await supabase
      .from(table)
      .select(`${dateCol}, ${doneCol}`)
      .eq('user_id', userId)
      .eq(habitCol, habitValue);

    if (error || !Array.isArray(data)) return null;

    const map: CreatineByDate = {};
    for (const row of data as unknown as Record<string, unknown>[]) {
      const date = row[dateCol];
      const done = row[doneCol];
      if (typeof date === 'string') {
        map[date] = Boolean(done);
      }
    }
    return map;
  } catch {
    return null;
  }
}

export async function syncCreatineToggle(
  userId: string,
  date: DateKey,
  completed: boolean
): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { table, dateCol, habitCol, habitValue, doneCol } = CREATINE_SYNC_CONFIG;
    const payload: Record<string, unknown> = {
      user_id: userId,
      [dateCol]: date,
      [habitCol]: habitValue,
      [doneCol]: completed,
      updated_at: new Date().toISOString(),
    };
    const { error } = await supabase
      .from(table)
      .upsert(payload, { onConflict: `user_id,${dateCol},${habitCol}` });
    return !error;
  } catch {
    return false;
  }
}

export async function pushCreatineMap(
  userId: string,
  creatineByDate: CreatineByDate
): Promise<boolean> {
  if (!supabase) return false;
  const entries = Object.entries(creatineByDate);
  if (entries.length === 0) return true;
  try {
    const { table, dateCol, habitCol, habitValue, doneCol } = CREATINE_SYNC_CONFIG;
    const nowIso = new Date().toISOString();
    const rows = entries.map(([date, completed]) => ({
      user_id: userId,
      [dateCol]: date,
      [habitCol]: habitValue,
      [doneCol]: Boolean(completed),
      updated_at: nowIso,
    }));
    const { error } = await supabase
      .from(table)
      .upsert(rows, { onConflict: `user_id,${dateCol},${habitCol}` });
    return !error;
  } catch {
    return false;
  }
}
