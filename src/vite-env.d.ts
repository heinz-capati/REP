/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
  readonly VITE_STK_CREATINE_TABLE?: string;
  readonly VITE_STK_CREATINE_DATE_COL?: string;
  readonly VITE_STK_CREATINE_HABIT_COL?: string;
  readonly VITE_STK_CREATINE_HABIT_VALUE?: string;
  readonly VITE_STK_CREATINE_DONE_COL?: string;
  readonly VITE_VLT_URL?: string;
  readonly VITE_STK_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
