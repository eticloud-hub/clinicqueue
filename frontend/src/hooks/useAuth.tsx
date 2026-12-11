import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  AUTH_STORAGE_KEY,
  apiClient,
  type DemoLoginResponse,
} from '../api/client';
import type { User, UserRole } from '../types/contract';

export interface AuthSession {
  user: User;
  token: string | null;
}

export interface AuthContextValue {
  user: User;
  token: string | null;
  role: UserRole;
  isSwitching: boolean;
  switchRole: (role: UserRole, doctorId?: string) => Promise<DemoLoginResponse>;
  logout: () => void;
}

const GUEST_PATIENT_SESSION: AuthSession = {
  user: {
    id: 'usr_patient_guest',
    email: 'guest@clinicqueue.demo',
    role: 'PATIENT',
    fullName: 'Guest Patient',
  },
  token: null,
};

const AuthContext = createContext<AuthContextValue | null>(null);

function isValidUser(value: unknown): value is User {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<User>;
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.email === 'string' &&
    typeof candidate.fullName === 'string' &&
    (candidate.role === 'PATIENT' ||
      candidate.role === 'DOCTOR' ||
      candidate.role === 'STAFF')
  );
}

function readStoredSession(): AuthSession {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return GUEST_PATIENT_SESSION;
    }
    const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) {
      return GUEST_PATIENT_SESSION;
    }
    const parsed = JSON.parse(raw) as Partial<AuthSession>;
    if (!isValidUser(parsed.user)) {
      return GUEST_PATIENT_SESSION;
    }
    return {
      user: parsed.user,
      token: typeof parsed.token === 'string' ? parsed.token : null,
    };
  } catch {
    return GUEST_PATIENT_SESSION;
  }
}

function persistSession(session: AuthSession): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore localStorage quota/privacy errors.
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthSession>(() => readStoredSession());
  const [isSwitching, setIsSwitching] = useState(false);

  const switchRole = useCallback(
    async (role: UserRole, doctorId?: string): Promise<DemoLoginResponse> => {
      setIsSwitching(true);
      try {
        const result = await apiClient.demoLogin(role, doctorId);
        const nextSession: AuthSession = {
          user: result.user,
          token: result.token,
        };
        setSession(nextSession);
        persistSession(nextSession);
        return result;
      } finally {
        setIsSwitching(false);
      }
    },
    [],
  );

  const logout = useCallback(() => {
    setSession(GUEST_PATIENT_SESSION);
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem(AUTH_STORAGE_KEY);
      }
    } catch {
      // Ignore storage access errors.
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user: session.user,
      token: session.token,
      role: session.user.role,
      isSwitching,
      switchRole,
      logout,
    }),
    [session, isSwitching, switchRole, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
