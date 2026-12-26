import { createContext, useContext } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import type { StaffRole } from '@dharti/shared';

export interface StaffProfileSummary {
  id: string;
  full_name: string;
  phone: string;
  role: StaffRole;
  hourly_pay_paise: number;
  is_available: boolean;
  approval_status?: 'pending' | 'approved' | 'rejected';
  is_active?: boolean;
}

export interface AuthContextValue {
  session: Session | null;
  user: User | null;
  staffProfile: StaffProfileSummary | null;
  loading: boolean;
  signInWithPassword: (email: string, password: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
