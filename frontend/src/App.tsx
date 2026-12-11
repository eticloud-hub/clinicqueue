import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import {
  BrowserRouter,
  Link,
  Navigate,
  Route,
  Routes,
} from 'react-router-dom';
import { AppShell } from './components/common/AppShell';
import { AuthProvider, useAuth } from './hooks/useAuth';
import { BookAppointmentPage } from './pages/BookAppointmentPage';
import { DoctorDashboardPage } from './pages/DoctorDashboardPage';
import { DoctorProfilePage } from './pages/DoctorProfilePage';
import { PatientHomePage } from './pages/PatientHomePage';
import { PatientTrackerPage } from './pages/PatientTrackerPage';
import { StaffDashboardPage } from './pages/StaffDashboardPage';
import type { UserRole } from './types/contract';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function RequireRole({
  allowedRoles,
  children,
}: {
  allowedRoles: readonly UserRole[];
  children: ReactNode;
}) {
  const { role, isSwitching, switchRole } = useAuth();

  if (allowedRoles.includes(role)) {
    return <>{children}</>;
  }

  const fallbackRole = allowedRoles[0] ?? 'STAFF';

  return (
    <section className="rounded-2xl bg-white p-6 shadow-card border border-slate-100 space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-ink">Role Access Required</h1>
        <p className="mt-1 text-sm text-muted">
          Your current role ({role}) does not have access to this workspace.
          Allowed roles: {allowedRoles.join(', ')}.
        </p>
      </div>
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          disabled={isSwitching}
          onClick={() =>
            void switchRole(
              fallbackRole,
              fallbackRole === 'DOCTOR' ? 'doc_01' : undefined,
            )
          }
          className="min-h-[44px] rounded-xl bg-primary hover:bg-primary-hover px-4 text-sm font-medium text-white transition-colors cursor-pointer disabled:opacity-60"
        >
          Switch to {fallbackRole === 'DOCTOR' ? 'Doctor' : 'Staff'} Role
        </button>
        <Link
          to="/"
          className="min-h-[44px] inline-flex items-center rounded-xl bg-surface px-4 text-sm font-medium text-ink border border-slate-200 hover:bg-slate-100 transition-colors"
        >
          Return Home
        </Link>
      </div>
    </section>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route element={<AppShell />}>
              <Route path="/" element={<PatientHomePage />} />
              <Route path="/doctors/:doctorId" element={<DoctorProfilePage />} />
              <Route path="/book/:doctorId" element={<BookAppointmentPage />} />
              <Route
                path="/track/:bookingToken"
                element={<PatientTrackerPage />}
              />
              <Route
                path="/doctor"
                element={
                  <RequireRole allowedRoles={['DOCTOR', 'STAFF']}>
                    <DoctorDashboardPage />
                  </RequireRole>
                }
              />
              <Route
                path="/staff"
                element={
                  <RequireRole allowedRoles={['STAFF']}>
                    <StaffDashboardPage />
                  </RequireRole>
                }
              />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
