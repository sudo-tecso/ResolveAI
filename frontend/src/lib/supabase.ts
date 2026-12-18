import { createClient, SupabaseClient } from "@supabase/supabase-js";

const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim();
const supabasePublishableKey = (
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
  ""
).trim();

const hasValidUrl =
  supabaseUrl.startsWith("https://") || supabaseUrl.startsWith("http://localhost");

export const isSupabaseConfigured = Boolean(hasValidUrl && supabasePublishableKey);

let client: SupabaseClient | null = null;

/**
 * Singleton browser Supabase client using ONLY the Project URL and Publishable (anon) key.
 * All data access is protected by Supabase Row Level Security (RLS) and FastAPI RBAC.
 */
export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  if (!client) {
    client = createClient(supabaseUrl, supabasePublishableKey);
  }
  return client;
}
