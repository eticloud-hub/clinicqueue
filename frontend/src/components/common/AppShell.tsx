import {
  Activity,
  CalendarCheck,
  ClipboardList,
  Home,
  Stethoscope,
} from 'lucide-react';
import type { ReactNode } from 'react';
import {
  Link,
  Outlet,
  useLocation,
  useNavigate,
  useParams,
} from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import {
  useQueueStream,
  type QueueStreamScope,
} from '../../hooks/useQueueStream';
import type { UserRole } from '../../types/contract';

const LAST_BOOKING_TOKEN_KEY = 'clinicqueue_last_token';
const LEGACY_BOOKING_TOKEN_KEY = 'clinicqueue_last_booking_token';
const DEFAULT_DEMO_BOOKING_TOKEN = 'CQ-20261208-004';

const ROLE_OPTIONS: ReadonlyArray<{
  role: UserRole;
  label: string;
  homePath: string;
}> = [
  { role: 'PATIENT', label: 'Patient', homePath: '/' },
  { role: 'DOCTOR', label: 'Doctor', homePath: '/doctor' },
  { role: 'STAFF', label: 'Staff', homePath: '/staff' },
];

function getMyBookingPath(): string {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const saved =
        window.localStorage.getItem(LAST_BOOKING_TOKEN_KEY) ??
        window.localStorage.getItem(LEGACY_BOOKING_TOKEN_KEY);
      if (saved && saved.trim().length > 0) {
        return `/track/${encodeURIComponent(saved.trim())}`;
      }
    }
  } catch {
    // Ignore storage access errors.
  }
  return `/track/${DEFAULT_DEMO_BOOKING_TOKEN}`;
}

export function AppShell({ children }: { children?: ReactNode }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const params = useParams<{ bookingToken?: string; doctorId?: string }>();
  const { role, user, isSwitching, switchRole } = useAuth();

  const isDoctorRoute = pathname.startsWith('/doctor') && !pathname.startsWith('/doctors/');
  const isStaffRoute = pathname.startsWith('/staff');
  const isDashboardRoute = isDoctorRoute || isStaffRoute;

  let streamScope: QueueStreamScope = 'clinic';
  let streamId = 'clinic';

  if (isDoctorRoute) {
    streamScope = 'doctor';
    streamId = user.doctorId ?? 'doc_01';
  } else if (pathname.startsWith('/track/') && params.bookingToken) {
    streamScope = 'booking';
    streamId = params.bookingToken;
  } else if (params.doctorId) {
    streamScope = 'doctor';
    streamId = params.doctorId;
  }

  const { status: streamStatus } = useQueueStream({
    scope: streamScope,
    id: streamId,
  });

  const handleRoleSwitch = async (targetRole: UserRole, homePath: string) => {
    if (isSwitching) return;
    await switchRole(
      targetRole,
      targetRole === 'DOCTOR' ? (user.doctorId ?? 'doc_01') : undefined,
    );
    navigate(homePath);
  };

  const handleBottomDashboardNav = async (
    targetRole: 'DOCTOR' | 'STAFF',
    targetPath: string,
  ) => {
    if (isSwitching) return;
    const hasAccess =
      targetRole === 'STAFF'
        ? role === 'STAFF'
        : role === 'DOCTOR' || role === 'STAFF';

    if (!hasAccess) {
      await switchRole(
        targetRole,
        targetRole === 'DOCTOR' ? 'doc_01' : undefined,
      );
    }
    navigate(targetPath);
  };

  const myBookingPath = getMyBookingPath();
  const isHomeActive = pathname === '/';
  const isBookingActive =
    pathname.startsWith('/track/') || pathname.startsWith('/book/');

  return (
    <div className="min-h-screen bg-surface text-ink flex flex-col">
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200/80">
        <div
          className={`${isDashboardRoute ? 'max-w-5xl' : 'max-w-md'} mx-auto w-full px-3 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Link
              to="/"
              className="flex items-center gap-2 min-h-[44px] pr-1 focus:outline-none"
            >
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-soft-blue text-primary">
                <Activity className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="font-semibold tracking-tight text-ink text-sm sm:text-base truncate">
                ClinicQueue
              </span>
            </Link>

            <span
              className="inline-flex items-center gap-1.5 rounded-full bg-surface px-2 py-0.5 text-[11px] font-medium text-muted border border-slate-200/80 shrink-0"
              title={`Stream status: ${streamStatus}`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  streamStatus === 'connected'
                    ? 'bg-emerald-500'
                    : 'bg-amber-alert animate-pulse'
                }`}
                aria-hidden="true"
              />
              <span>{streamStatus === 'connected' ? 'Live' : 'Syncing'}</span>
            </span>
          </div>

          <div
            role="group"
            aria-label="Demo Role Switcher"
            className="inline-flex items-center rounded-xl bg-surface p-1 border border-slate-200/80 shrink-0"
          >
            {ROLE_OPTIONS.map((option) => {
              const isActive = role === option.role;
              return (
                <button
                  key={option.role}
                  type="button"
                  disabled={isSwitching}
                  onClick={() => void handleRoleSwitch(option.role, option.homePath)}
                  aria-pressed={isActive}
                  className={`min-h-[44px] sm:min-h-[38px] px-2.5 rounded-lg text-xs font-medium transition-colors cursor-pointer disabled:opacity-60 ${
                    isActive
                      ? 'bg-primary text-white shadow-xs'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <main
        className={`flex-1 w-full mx-auto px-4 pt-4 ${
          isDashboardRoute ? 'max-w-5xl pb-8 sm:px-6' : 'max-w-md pb-24'
        }`}
      >
        {children ?? <Outlet />}
      </main>

      {!isDashboardRoute && (
        <nav
          aria-label="Primary Navigation"
          className="fixed bottom-0 inset-x-0 z-30 bg-surface/95 backdrop-blur border-t border-slate-200/80"
        >
          <div className="max-w-md mx-auto grid grid-cols-4 px-2 py-1.5">
            <Link
              to="/"
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[11px] font-medium transition-colors ${
                isHomeActive
                  ? 'text-primary'
                  : 'text-muted hover:text-ink'
              }`}
            >
              <Home className="h-4 w-4" aria-hidden="true" />
              <span>Home</span>
            </Link>

            <Link
              to={myBookingPath}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[11px] font-medium transition-colors ${
                isBookingActive
                  ? 'text-primary'
                  : 'text-muted hover:text-ink'
              }`}
            >
              <CalendarCheck className="h-4 w-4" aria-hidden="true" />
              <span>My Booking</span>
            </Link>

            <button
              type="button"
              disabled={isSwitching}
              onClick={() => void handleBottomDashboardNav('DOCTOR', '/doctor')}
              className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[11px] font-medium text-muted hover:text-ink transition-colors cursor-pointer disabled:opacity-60"
            >
              <Stethoscope className="h-4 w-4" aria-hidden="true" />
              <span>Doctor View</span>
            </button>

            <button
              type="button"
              disabled={isSwitching}
              onClick={() => void handleBottomDashboardNav('STAFF', '/staff')}
              className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[11px] font-medium text-muted hover:text-ink transition-colors cursor-pointer disabled:opacity-60"
            >
              <ClipboardList className="h-4 w-4" aria-hidden="true" />
              <span>Staff View</span>
            </button>
          </div>
        </nav>
      )}
    </div>
  );
}
