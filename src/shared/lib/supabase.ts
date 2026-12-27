import { createClient } from "@supabase/supabase-js";
import type { SupabasePublicConfig } from "@/shared/config/supabase";
import type { Database } from "@/shared/types/database";

declare const __SUPABASE_PUBLIC_CONFIG__: SupabasePublicConfig | null;

const config = __SUPABASE_PUBLIC_CONFIG__;

export const supabase = config && createClient<Database>(config.url, config.publishableKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
});
