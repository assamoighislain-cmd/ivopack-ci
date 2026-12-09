import { createClient } from '@supabase/supabase-js';
import defaultSupabaseConfig from './supabase-config.json';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || defaultSupabaseConfig.url || '').trim();
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || defaultSupabaseConfig.anonKey || '').trim();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase = createClient(
  supabaseUrl || 'https://placeholder.supabase.co',
  supabaseAnonKey || 'placeholder-anon-key',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  }
);
