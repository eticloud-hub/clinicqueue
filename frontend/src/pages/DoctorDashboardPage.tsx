import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Play,
  Radio,
  Stethoscope,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { apiClient } from '../api/client';
import { CLINIC_DATES, MOCK_CLINIC_DATE } from '../api/mockData';
import { AiSummaryPanel } from '../components/doctor/AiSummaryPanel';
import { DelayControlBar } from '../components/doctor/DelayControlBar';
import { useAuth } from '../hooks/useAuth';
import { useQueueStream } from '../hooks/useQueueStream';
import type { AppointmentStatus } from '../types';
import { formatShortDate, formatTime12h } from '../utils/time';

const STATUS_BADGE_MAP: Record<AppointmentStatus, string> = {
  COMPLETED: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  IN_PROGRESS: 'bg-primary text-white border border-primary',
  CHECKED_IN:
    'bg-calendar-active text-ink border border-calendar-active font-bold',
  BOOKED: 'bg-slate-100 text-ink border border-slate-200',
  CANCELLED: 'bg-rose-50 text-rose-700 border border-rose-200',
  NO_SHOW: 'bg-rose-50 text-rose-700 border border-rose-200',
};

const ACTIVE_STATUSES = new Set<AppointmentStatus>([
  'BOOKED',
  'CHECKED_IN',
  'IN_PROGRESS',
]);

export function DoctorDashboardPage() {
  const { user, role } = useAuth();
  const queryClient = useQueryClient();

  const [staffSelectedDoctorId, setStaffSelectedDoctorId] = useState<string>(
    user?.doctorId ?? 'doc_01',
  );
  const [selectedDate, setSelectedDate] = useState<string>(MOCK_CLINIC_DATE);
  const [statusError, setStatusError] = useState<string | null>(null);

  const activeDoctorId =
    role === 'STAFF'
      ? staffSelectedDoctorId
      : (user?.doctorId ?? 'doc_01');

  const { status: streamStatus } = useQueueStream({
    scope: 'doctor',
    id: activeDoctorId,
  });

  const { data: doctors = [] } = useQuery({
    queryKey: ['doctors'],
    queryFn: () => apiClient.getDoctors(),
  });

  const activeDoctor = useMemo(
    () => doctors.find((doc) => doc.id === activeDoctorId),
    [doctors, activeDoctorId],
  );

  const {
    data: queue = [],
    isLoading: isLoadingQueue,
    isError: isQueueError,
    refetch: refetchQueue,
  } = useQuery({
    queryKey: ['queue', activeDoctorId, selectedDate],
    queryFn: () => apiClient.getQueue(activeDoctorId, selectedDate),
    refetchInterval: (query) => {
      const items = query.state.data ?? [];
      const hasPendingSummary = items.some(
        (apt) => !apt.aiSummary || apt.aiSummary.status === 'PENDING',
      );
      return hasPendingSummary ? 2000 : false;
    },
  });

  const statusMutation = useMutation({
    mutationFn: ({
      appointmentId,
      status,
    }: {
      appointmentId: string;
      status: AppointmentStatus;
    }) => apiClient.updateAppointmentStatus(appointmentId, status),
    onSuccess: () => {
      setStatusError(null);
      void queryClient.invalidateQueries({ queryKey: ['queue'] });
      void queryClient.invalidateQueries({ queryKey: ['tracker'] });
      void queryClient.invalidateQueries({ queryKey: ['slots'] });
    },
    onError: (err) => {
      setStatusError(
        err instanceof Error
          ? err.message
          : 'Unable to update appointment status.',
      );
    },
  });

  const maxActiveDelay = useMemo(() => {
    let maxDelay = 0;
    for (const apt of queue) {
      if (ACTIVE_STATUSES.has(apt.status) && apt.cumulativeDelayMin > maxDelay) {
        maxDelay = apt.cumulativeDelayMin;
      }
    }
    return maxDelay;
  }, [queue]);

  const doctorDisplayName = activeDoctor?.fullName ?? 'Assigned Physician';

  return (
    <div className="space-y-5">
      {/* Doctor workspace header */}
      <header className="rounded-3xl bg-white p-5 shadow-card border border-slate-100/80 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <span className="h-12 w-12 rounded-2xl bg-soft-blue text-primary flex items-center justify-center shrink-0">
            <Stethoscope className="h-6 w-6" aria-hidden="true" />
          </span>

          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg sm:text-xl font-bold text-ink truncate">
                {doctorDisplayName}
              </h1>

              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  streamStatus === 'connected'
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-amber-50 text-amber-800'
                }`}
              >
                <Radio
                  className={`h-3 w-3 ${
                    streamStatus === 'reconnecting' ? 'animate-pulse' : ''
                  }`}
                  aria-hidden="true"
                />
                <span>
                  {streamStatus === 'connected' ? 'Live Connected' : 'Reconnecting'}
                </span>
              </span>

              {maxActiveDelay > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-alert px-2.5 py-0.5 text-[11px] font-bold text-ink">
                  <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>+{maxActiveDelay} min delay</span>
                </span>
              )}
            </div>

            <p className="text-xs sm:text-sm text-muted truncate">
              {activeDoctor?.specialty ?? 'Outpatient Specialist'} •{' '}
              {selectedDate}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <div className="flex flex-col gap-1">
            <label
              htmlFor="doctor-date-selector"
              className="text-[11px] font-semibold uppercase tracking-wide text-muted"
            >
              Clinic Date
            </label>
            <select
              id="doctor-date-selector"
              value={selectedDate}
              onChange={(event) => setSelectedDate(event.target.value)}
              className="min-h-[44px] rounded-xl bg-surface px-3 text-sm font-semibold text-ink border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary/30 cursor-pointer"
            >
              {CLINIC_DATES.map((dateStr) => {
                const { dayName, dayNumber } = formatShortDate(dateStr);
                return (
                  <option key={dateStr} value={dateStr}>
                    {dayName}, Dec {dayNumber} ({dateStr})
                  </option>
                );
              })}
            </select>
          </div>

          {role === 'STAFF' && doctors.length > 0 && (
            <div className="flex flex-col gap-1 sm:min-w-[220px]">
              <label
                htmlFor="staff-doctor-selector"
                className="text-[11px] font-semibold uppercase tracking-wide text-muted"
              >
                Viewing Doctor Queue
              </label>
              <select
                id="staff-doctor-selector"
                value={activeDoctorId}
                onChange={(event) => setStaffSelectedDoctorId(event.target.value)}
                className="min-h-[44px] rounded-xl bg-surface px-3 text-sm font-semibold text-ink border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary/30 cursor-pointer"
              >
                {doctors.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.fullName} ({doc.specialty})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </header>

      {/* Delay broadcast bar */}
      <DelayControlBar
        doctorId={activeDoctorId}
        doctorName={doctorDisplayName}
      />

      {statusError && (
        <div
          role="alert"
          className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-semibold text-rose-700"
        >
          {statusError}
        </div>
      )}

      {/* Queue list */}
      <section aria-labelledby="doctor-queue-heading" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 id="doctor-queue-heading" className="text-base font-bold text-ink">
            Patient Queue
          </h2>
          <span className="text-xs font-medium text-muted">
            {queue.length} {queue.length === 1 ? 'appointment' : 'appointments'}
          </span>
        </div>

        {isLoadingQueue && (
          <div className="space-y-3" aria-label="Loading doctor queue">
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="h-44 rounded-3xl bg-white shadow-card animate-pulse"
              />
            ))}
          </div>
        )}

        {isQueueError && (
          <div className="rounded-3xl bg-white p-6 shadow-card border border-slate-100 text-center space-y-3">
            <p className="text-sm text-muted">
              Unable to load the queue for {doctorDisplayName}.
            </p>
            <button
              type="button"
              onClick={() => void refetchQueue()}
              className="min-h-[44px] rounded-xl bg-primary px-4 text-xs font-semibold text-white cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {!isLoadingQueue && !isQueueError && queue.length === 0 && (
          <div className="rounded-3xl bg-white p-6 shadow-card border border-slate-100 text-center">
            <p className="text-sm font-semibold text-ink">
              No appointments scheduled
            </p>
            <p className="mt-1 text-xs text-muted">
              Bookings for {doctorDisplayName} on {selectedDate} will appear
              here in real time.
            </p>
          </div>
        )}

        {!isLoadingQueue && !isQueueError && queue.length > 0 && (
          <div className="space-y-4">
            {queue.map((appointment, index) => {
              const isShifted =
                appointment.expectedStartTime !==
                  appointment.scheduledStartTime ||
                appointment.cumulativeDelayMin > 0;
              const canStart =
                appointment.status === 'BOOKED' ||
                appointment.status === 'CHECKED_IN';
              const canComplete = appointment.status === 'IN_PROGRESS';
              const isUpdatingThis =
                statusMutation.isPending &&
                statusMutation.variables?.appointmentId === appointment.id;

              return (
                <article
                  key={appointment.id}
                  className="rounded-3xl bg-white p-4 sm:p-5 shadow-card border border-slate-100/80 space-y-4"
                >
                  {/* Card header: position, patient name, status pill, times, and action button */}
                  <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <span className="h-11 w-11 rounded-2xl bg-soft-blue text-primary font-bold text-sm flex items-center justify-center shrink-0">
                        #{index + 1}
                      </span>

                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-bold text-ink truncate">
                            {appointment.patientName}
                          </h3>
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold tracking-wide ${
                              STATUS_BADGE_MAP[appointment.status]
                            }`}
                          >
                            {appointment.status}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                          <span className="inline-flex items-center gap-1 text-muted">
                            <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>Scheduled:</span>
                            <span
                              className={
                                isShifted
                                  ? 'line-through text-muted'
                                  : 'font-semibold text-ink'
                              }
                            >
                              {formatTime12h(appointment.scheduledStartTime)}
                            </span>
                          </span>

                          <span className="inline-flex items-center gap-1.5">
                            <span className="text-muted">Expected:</span>
                            <span
                              className={`font-bold ${
                                isShifted ? 'text-primary' : 'text-ink'
                              }`}
                            >
                              {formatTime12h(appointment.expectedStartTime)}
                            </span>
                            {isShifted && (
                              <span className="inline-flex items-center rounded-full bg-amber-alert px-2 py-0.5 text-[11px] font-bold text-ink">
                                +{appointment.cumulativeDelayMin} min
                              </span>
                            )}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {canStart && (
                        <button
                          type="button"
                          disabled={statusMutation.isPending}
                          onClick={() =>
                            statusMutation.mutate({
                              appointmentId: appointment.id,
                              status: 'IN_PROGRESS',
                            })
                          }
                          className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-primary hover:bg-primary-hover px-4 text-xs font-semibold text-white transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          <Play className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {isUpdatingThis ? 'Starting...' : 'Start Visit'}
                          </span>
                        </button>
                      )}

                      {canComplete && (
                        <button
                          type="button"
                          disabled={statusMutation.isPending}
                          onClick={() =>
                            statusMutation.mutate({
                              appointmentId: appointment.id,
                              status: 'COMPLETED',
                            })
                          }
                          className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 text-xs font-semibold text-white transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                          <span>
                            {isUpdatingThis ? 'Completing...' : 'Complete Visit'}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Embedded AI Pre-Visit Summary Panel */}
                  <AiSummaryPanel
                    appointment={appointment}
                    showOriginalAlways
                  />
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

export default DoctorDashboardPage;
