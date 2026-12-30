import { createClient } from "@supabase/supabase-js";

// URL and publishable key must belong to this deployment's own project.
// No production fallback: missing test configuration fails closed.
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (!supabaseUrl || !supabaseKey) throw new Error("Missing Supabase environment configuration");
export const supabase = createClient(supabaseUrl, supabaseKey);
