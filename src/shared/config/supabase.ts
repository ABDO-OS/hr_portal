const projectUrl = "https://ipstyqyyrujxraoswdxi.supabase.co";

export type SupabasePublicConfig = {
  url: string;
  publishableKey: string;
};

export function readSupabaseConfig(env: Record<string, string | undefined>): SupabasePublicConfig | null {
  const url = env.VITE_SUPABASE_URL?.trim().replace(/\/$/u, "");
  const publishableKey = env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();

  if (url && url !== projectUrl) {
    throw new Error("VITE_SUPABASE_URL must match the Employee Portal project URL.");
  }
  if (publishableKey && !/^sb_publishable_[A-Za-z0-9_-]+$/u.test(publishableKey)) {
    throw new Error("VITE_SUPABASE_PUBLISHABLE_KEY must be a Supabase publishable key.");
  }

  return url && publishableKey ? { url, publishableKey } : null;
}
