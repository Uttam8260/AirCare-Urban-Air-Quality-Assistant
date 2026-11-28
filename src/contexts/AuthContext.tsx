import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import type { Profile } from '../types';
import { profileFromRow, supabase } from '../lib/supabase';

type ProfileUpdate = Partial<Omit<Profile, 'id' | 'email' | 'createdAt' | 'updatedAt'>> & { preferredTheme?: 'light' | 'dark' };
type AuthContextValue = {
  configured: boolean;
  loading: boolean;
  recoveryPending: boolean;
  user: User | null;
  profile: Profile | null;
  error: string;
  clearError: () => void;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (fullName: string, email: string, password: string) => Promise<{ needsEmailConfirmation: boolean }>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  changePassword: (password: string) => Promise<void>;
  updateProfile: (changes: ProfileUpdate) => Promise<void>;
  refreshProfile: () => Promise<void>;
  deleteAccount: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(Boolean(supabase));
  const [recoveryPending, setRecoveryPending] = useState(false);
  const [error, setError] = useState('');

  const loadProfile = useCallback(async (userId: string) => {
    if (!supabase) return;
    const { data, error: profileError } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
    if (profileError) throw profileError;
    if (!data) throw new Error('Your account profile is not available. Apply the latest Supabase database migration.');
    setProfile(profileFromRow(data));
  }, []);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    let active = true;
    const applySession = async (nextSession: Session | null) => {
      setSession(nextSession);
      if (!nextSession) {
        setProfile(null);
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        await loadProfile(nextSession.user.id);
        if (active) setError('');
      } catch (profileError) {
        if (active) setError(messageFor(profileError));
      } finally {
        if (active) setLoading(false);
      }
    };
    void supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (sessionError) setError(messageFor(sessionError));
      return applySession(data.session);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (event === 'PASSWORD_RECOVERY') setRecoveryPending(true);
      void applySession(nextSession);
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [loadProfile]);

  const requireClient = () => {
    if (!supabase) throw new Error('Authentication is not configured. Add the Supabase URL and public anon key to your environment.');
    return supabase;
  };

  const runAuth = async (action: () => Promise<{ error: Error | null }>) => {
    setError('');
    const result = await action();
    if (result.error) {
      const message = messageFor(result.error);
      setError(message);
      throw new Error(message);
    }
  };

  const value = useMemo<AuthContextValue>(() => ({
    configured: Boolean(supabase),
    loading,
    recoveryPending,
    user: session?.user ?? null,
    profile,
    error,
    clearError: () => setError(''),
    signIn: async (email, password) => {
      const client = requireClient();
      await runAuth(() => client.auth.signInWithPassword({ email, password }));
    },
    signUp: async (fullName, email, password) => {
      const client = requireClient();
      setError('');
      const { data, error: signUpError } = await client.auth.signUp({
        email,
        password,
        options: { data: { full_name: fullName.trim() } },
      });
      if (signUpError) {
        const message = messageFor(signUpError);
        setError(message);
        throw new Error(message);
      }
      return { needsEmailConfirmation: !data.session };
    },
    signOut: async () => {
      const client = requireClient();
      await runAuth(() => client.auth.signOut());
    },
    resetPassword: async (email) => {
      const client = requireClient();
      await runAuth(() => client.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/` }));
    },
    changePassword: async (password) => {
      const client = requireClient();
      const { error: updateError } = await client.auth.updateUser({ password });
      if (updateError) {
        const message = messageFor(updateError);
        setError(message);
        throw new Error(message);
      }
      setRecoveryPending(false);
    },
    updateProfile: async (changes) => {
      const client = requireClient();
      if (!session?.user) throw new Error('Sign in to save profile changes.');
      setError('');
      const row = toProfileRow(changes);
      const { data, error: updateError } = await client.from('profiles')
        .update({ ...row, updated_at: new Date().toISOString() })
        .eq('id', session.user.id)
        .select('*')
        .single();
      if (updateError) {
        const message = messageFor(updateError);
        setError(message);
        throw new Error(message);
      }
      setProfile(profileFromRow(data));
    },
    refreshProfile: async () => {
      if (session?.user) await loadProfile(session.user.id);
    },
    deleteAccount: async () => {
      const client = requireClient();
      const { data } = await client.auth.getSession();
      const accessToken = data.session?.access_token;
      if (!accessToken) throw new Error('Your session expired. Sign in again before deleting your account.');
      const response = await fetch('/api/delete-account', {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({})) as { error?: string };
        throw new Error(body.error ?? 'Account deletion failed. Please try again.');
      }
      await client.auth.signOut();
    },
  }), [loading, recoveryPending, session, profile, error, loadProfile]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}

function toProfileRow(changes: ProfileUpdate): Record<string, unknown> {
  const row: Record<string, unknown> = {};
  const mapping: Array<[keyof ProfileUpdate, string]> = [
    ['fullName', 'full_name'], ['phoneNumber', 'phone_number'], ['city', 'city'],
    ['state', 'state'], ['country', 'country'], ['postalCode', 'postal_code'],
    ['avatarUrl', 'avatar_url'], ['preferredLanguage', 'preferred_language'],
    ['preferredAqiStandard', 'preferred_aqi_standard'], ['preferredCity', 'preferred_city'],
    ['preferredCityCountry', 'preferred_city_country'], ['preferredCityLatitude', 'preferred_city_latitude'],
    ['preferredCityLongitude', 'preferred_city_longitude'], ['preferredActivity', 'preferred_activity'],
    ['preferredActivityHour', 'preferred_activity_hour'], ['sensitivities', 'sensitivities'],
    ['preferredTheme', 'preferred_theme'],
  ];
  for (const [source, target] of mapping) {
    const entry = changes[source];
    if (entry !== undefined) row[target] = entry;
  }
  return row;
}

function messageFor(error: unknown): string {
  if (!(error instanceof Error)) return 'Something went wrong. Please try again.';
  if (/invalid login credentials/i.test(error.message)) return 'Email or password is incorrect.';
  if (/user already registered/i.test(error.message)) return 'An account with this email already exists. Try signing in.';
  if (/email not confirmed/i.test(error.message)) return 'Please verify your email before signing in.';
  if (/password should be at least/i.test(error.message)) return 'Choose a stronger password with at least 8 characters.';
  if (/fetch/i.test(error.message)) return 'Could not reach Supabase. Check your connection and project settings.';
  return error.message;
}
