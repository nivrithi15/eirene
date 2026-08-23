// Eirene — Shared Supabase Client
// Uses only the public anon/publishable key (safe for browser)
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

const SUPABASE_URL = 'https://lbwcogbzredtnerthfvw.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_4pJS1Tz--8kLaOHdemt6QQ_ZK99VZ7t';

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

/**
 * Get the currently authenticated session and user.
 * Returns { session, user } or { session: null, user: null }.
 */
export async function getSession() {
  const { data: { session } } = await supabase.auth.getSession();
  return { session, user: session?.user ?? null };
}

/**
 * Guard a protected page. If the user is not authenticated, redirect to auth.
 * If `requiresOnboarding` is true and onboarding is complete, redirect to dashboard.
 * @param {object} options
 * @param {boolean} [options.requireOnboarding] - set true on onboarding pages
 */
export async function requireAuth(options = {}) {
  const { session, user } = await getSession();

  if (!session) {
    // Not logged in → go to auth
    const depth = window.location.pathname.split('/').filter(Boolean).length;
    const prefix = depth > 1 ? '../' : '';
    window.location.replace(prefix + 'auth.html');
    return null;
  }

  if (options.requireOnboarding) {
    // On onboarding pages: if already completed, go straight to dashboard
    const complete = await isOnboardingComplete(user.id);
    if (complete) {
      const depth = window.location.pathname.split('/').filter(Boolean).length;
      const prefix = depth > 1 ? '../' : '';
      window.location.replace(prefix + 'dashboard.html');
      return null;
    }
  }

  return { session, user };
}

/**
 * Guard the dashboard. If the user is authenticated but onboarding incomplete,
 * redirect to onboarding. If not authenticated at all, redirect to auth.
 */
export async function requireDashboard() {
  const { session, user } = await getSession();

  if (!session) {
    window.location.replace('auth.html');
    return null;
  }

  const complete = await isOnboardingComplete(user.id);
  if (!complete) {
    window.location.replace('onboarding/onboarding.html');
    return null;
  }

  return { session, user };
}

/**
 * Check if the user has completed onboarding.
 * Falls back to localStorage if Supabase profiles table isn't available.
 */
export async function isOnboardingComplete(userId) {
  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('onboarding_complete')
      .eq('id', userId)
      .single();

    if (error) {
      // Table might not exist — fall back to localStorage
      return localStorage.getItem('eirene_onboarding_complete') === 'true';
    }
    return data?.onboarding_complete === true;
  } catch {
    return localStorage.getItem('eirene_onboarding_complete') === 'true';
  }
}

/**
 * Mark onboarding as complete for the current user.
 */
export async function markOnboardingComplete(userId) {
  localStorage.setItem('eirene_onboarding_complete', 'true');
  try {
    await supabase
      .from('profiles')
      .upsert({ id: userId, onboarding_complete: true }, { onConflict: 'id' });
  } catch {
    // Silently ignore if table doesn't exist; localStorage fallback is set
  }
}

/**
 * Upsert a profile field for the current user.
 * @param {string} userId
 * @param {object} fields - e.g. { name: 'Jane' }
 */
export async function upsertProfile(userId, fields) {
  try {
    return await supabase
      .from('profiles')
      .upsert({ id: userId, ...fields }, { onConflict: 'id' });
  } catch (error) {
    return { data: null, error };
  }
}

/**
 * Load the current user's profile fields.
 */
export async function getProfile(userId) {
  let { data, error } = await supabase
    .from('profiles')
    .select('name, baby_birth_date, preferred_language, avatar_url')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    // Support existing profiles tables before the optional avatar column is added.
    const fallback = await supabase
      .from('profiles')
      .select('name, baby_birth_date, preferred_language')
      .eq('id', userId)
      .maybeSingle();
    data = fallback.data;
    error = fallback.error;
  }
  if (error) console.warn('Unable to load profile:', error.message);
  return { data, error };
}

/**
 * Load the authenticated user's most recent wellbeing check-ins.
 */
export async function getRecentCheckIns(userId, limit = 7) {
  return await supabase
    .from('check_ins')
    .select('id, mood, energy, sleep, irritability, support, notes, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit);
}

/**
 * Load the current user's check-ins for the Trends page.
 * The explicit user filter remains in place alongside RLS for defence in depth.
 */
export async function getTrendCheckIns(userId) {
  return await supabase
    .from('check_ins')
    .select('id, mood, energy, sleep, irritability, support, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: true });
}

/** Load the current user's latest support assessment when that table exists. */
export async function getLatestRiskAssessment(userId) {
  const result = await supabase
    .from('risk_assessments')
    .select('support_need, score, factors, pattern_insight, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!result.error) return result;

  // Older assessments may not have the optional ML insight column yet.
  return await supabase
    .from('risk_assessments')
    .select('support_need, score, factors, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
}

/**
 * Load today's check-in for one authenticated user.
 */
export async function getTodayCheckIn(userId) {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);

  return await supabase
    .from('check_ins')
    .select('id, mood, energy, sleep, irritability, support, notes, created_at')
    .eq('user_id', userId)
    .gte('created_at', start.toISOString())
    .lt('created_at', end.toISOString())
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
}

/**
 * Insert one check-in for the currently authenticated user.
 */
export async function createCheckIn(values) {
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return { data: null, error: authError || new Error('Your session has expired. Please log in again.') };
  }

  return await supabase
    .from('check_ins')
    .insert({ user_id: user.id, ...values })
    .select()
    .single();
}

/** Delete one check-in belonging to the authenticated user. */
export async function deleteCheckIn(userId, checkInId) {
  return await supabase
    .from('check_ins')
    .delete()
    .eq('id', checkInId)
    .eq('user_id', userId);
}

/**
 * Store a profile image URL in the authenticated user's metadata.
 */
export async function updateProfilePicture(url) {
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return { data: null, error: authError || new Error('Your session has expired. Please log in again.') };
  }

  return await supabase
    .from('profiles')
    .update({ avatar_url: url })
    .eq('id', user.id)
    .select('avatar_url')
    .single();
}

/**
 * Sign out the current user and redirect to auth.
 */
export async function signOut() {
  await supabase.auth.signOut();
  localStorage.removeItem('eirene_onboarding_complete');
  window.location.replace('auth.html');
}
