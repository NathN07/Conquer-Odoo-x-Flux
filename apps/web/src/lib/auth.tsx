import { useCallback, useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { AuthContext, type StaffProfileSummary } from './auth-context';
import { isSupabaseConfigured, supabase } from './supabase';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [staffProfile, setStaffProfile] = useState<StaffProfileSummary | null>(null);
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);

  const loadStaffProfile = useCallback(async (userId: string) => {
    if (!supabase) return;
    const { data, error } = await supabase
      .from('staff_profiles')
      .select('id, full_name, phone, role, hourly_pay_paise, is_available')
      .eq('user_id', userId)
      .eq('is_active', true)
      .maybeSingle();

    if (!error && data) {
      setStaffProfile(data as StaffProfileSummary);
    } else {
      setStaffProfile(null);
    }
  }, []);

  useEffect(() => {
    if (!supabase) {
      return;
    }

    let mounted = true;
    void supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      if (data.session?.user) {
        await loadStaffProfile(data.session.user.id);
      }
      if (mounted) setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (nextSession?.user) {
        void loadStaffProfile(nextSession.user.id);
      } else {
        setStaffProfile(null);
      }
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, [loadStaffProfile]);

  const signInWithPassword = async (email: string, password: string) => {
    if (!supabase) {
      return { error: 'Supabase is not configured yet' };
    }
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return { error: error ? error.message : null };
  };

  const signOut = async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setStaffProfile(null);
  };

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        staffProfile,
        loading,
        signInWithPassword,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
