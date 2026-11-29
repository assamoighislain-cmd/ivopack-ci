import { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Session, User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';

export type UserRole = 'admin' | 'commercial' | 'stock' | 'viewer' | 'technicien' | 'agent_production' | 'maintenancier' | 'livreur' | 'assistante_direction';

export interface UserProfile {
  id: string;
  email: string;
  full_name: string | null;
  role: UserRole;
  created_at: string;
}

interface AuthContextType {
  user: User | null;
  session: Session | null;
  profile: UserProfile | null;
  role: UserRole | null;
  myCommercialId: string | null;
  myLivreurId: string | null;
  loading: boolean;
  signUp: (email: string, password: string) => Promise<{ error: string | null }>;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [myCommercialId, setMyCommercialId] = useState<string | null>(null);
  const [myLivreurId, setMyLivreurId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchProfile = async (userId: string, retries = 3): Promise<void> => {
    const [{ data: profileData, error: profileError }, { data: commercialData }, { data: livreurData }] = await Promise.all([
      supabase.from('user_profiles').select('*').eq('id', userId).maybeSingle(),
      supabase.from('commercials').select('id').eq('auth_user_id', userId).maybeSingle(),
      supabase.from('livreurs').select('id').eq('auth_user_id', userId).maybeSingle(),
    ]);
    if (profileError) {
      if (retries > 0) {
        await new Promise(r => setTimeout(r, 600));
        return fetchProfile(userId, retries - 1);
      }
      // Keep any existing profile rather than nulling it on transient errors
      return;
    }
    if (!profileData && retries > 0) {
      // Trigger may not have fired yet — retry after a short delay
      await new Promise(r => setTimeout(r, 600));
      return fetchProfile(userId, retries - 1);
    }
    setProfile(profileData ?? null);
    setMyCommercialId(commercialData?.id ?? null);
    setMyLivreurId(livreurData?.id ?? null);
  };

  const refreshProfile = async () => {
    if (user) await fetchProfile(user.id);
  };

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      if (session?.user) {
        fetchProfile(session.user.id).finally(() => setLoading(false));
      } else {
        setLoading(false);
      }
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      setSession(session);
      setUser(session?.user ?? null);
      if (session?.user) {
        (async () => { fetchProfile(session.user.id); })();
      } else if (event === 'SIGNED_OUT') {
        setProfile(null);
        setMyCommercialId(null);
        setMyLivreurId(null);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const signUp = async (email: string, password: string) => {
    const { error } = await supabase.auth.signUp({ email, password });
    return { error: error?.message ?? null };
  };

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return { error: error?.message ?? null };
  };

  const signOut = async () => {
    await supabase.auth.signOut();
  };

  return (
    <AuthContext.Provider value={{ user, session, profile, role: profile?.role ?? null, myCommercialId, myLivreurId, loading, signUp, signIn, signOut, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
