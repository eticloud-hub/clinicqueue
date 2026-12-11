import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  Clock,
  Radio,
  Stethoscope,
  Users,
  XCircle,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { apiClient } from '../api/client';
import { useQueueStream } from '../hooks/useQueueStream';
import type { AppointmentStatus } from '../types/contract';
import { formatTime12h } from '../utils/time';

const STATUS_STYLES: Record<
  AppointmentStatus,
  { label: string; badgeClass: string }
> = {
  BOOKED: {
    label: 'BOOKED',
    badgeClass: 'bg-soft-blue text-primary border border-primary/20',
  },
  CHECKED_IN: {
    label: 'CHECKED_IN',
    badgeClass: 'bg-sky-50 text-sky-700 border border-sky-200',
  },
  IN_PROGRESS: {
    label: 'IN_PROGRESS',
    badgeClass: 'bg-amber-50 text-amber-800 border border-amber-alert',
  },
  COMPLETED: {
    label: 'COMPLETED',
    badgeClass: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  },
  CANCELLED: {
    label: 'CANCELLED',
    badgeClass: 'bg-rose-50 text-rose-700 border border-rose-200',
  },
  NO_SHOW: {
    label: 'NO_SHOW',
    badgeClass: 'bg-slate-100 text-muted border border-slate-200',
  },
};

function formatQueuePositionLabel(
  status: AppointmentStatus,
  queuePosition: number,
): string {
  if (status === 'CANCELLED') return 'Appointment cancelled';
  if (status === 'COMPLETED') return 'Consultation completed';
  if (status === 'NO_SHOW') return 'Marked as no-show';
  if (status === 'IN_PROGRESS') return 'In consultation now';
  if (queuePosition === 0) return 'You are next (0 patients ahead of you)';
  if (queuePosition === 1) return '1 patient ahead of you';
  return `${queuePosition} patients ahead of you`;
}

export function PatientTrackerPage() {
  const { bookingToken = '' } = useParams<{ bookingToken: string }>();
  const normalizedToken = bookingToken.trim();
  const hasValidToken = normalizedToken.length > 0;
  const queryClient = useQueryClient();

  const [isConfirmingCancel, setIsConfirmingCancel] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const { status: streamStatus } = useQueueStream({
    scope: 'booking',
    id: normalizedToken,
    enabled: hasValidToken,
  });

  const {
    data: trackerData,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['tracker', normalizedToken],
    queryFn: () => apiClient.getAppointmentByToken(normalizedToken),
    enabled: hasValidToken,
  });

  const { data: doctors = [] } = useQuery({
    queryKey: ['doctors'],
    queryFn: () => apiClient.getDoctors(),
  });

  const doctor = useMemo(() => {
    const docId = trackerData?.appointment.doctorId;
    if (!docId) return undefined;
    return doctors.find((d) => d.id === docId);
  }, [doctors, trackerData?.appointment.doctorId]);

  const cancelMutation = useMutation({
    mutationFn: ({
      appointmentId,
      token,
    }: {
      appointmentId: string;
      token: string;
    }) => apiClient.cancelAppointment(appointmentId, token),
    onSuccess: () => {
      setIsConfirmingCancel(false);
      setCancelError(null);
      void queryClient.invalidateQueries({ queryKey: ['tracker'] });
      void queryClient.invalidateQueries({ queryKey: ['slots'] });
      void queryClient.invalidateQueries({ queryKey: ['queue'] });
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
    onError: (err) => {
      setCancelError(
        err instanceof Error
          ? err.message
          : 'Unable to cancel appointment. Please try again.',
      );
    },
  });

  const appointment = trackerData?.appointment;
  const queuePosition = trackerData?.queuePosition ?? 0;
  const canCancel =
    appointment?.status === 'BOOKED' || appointment?.status === 'CHECKED_IN';
  const isDelayed = (appointment?.cumulativeDelayMin ?? 0) > 0;

  return (
    <div className="space-y-5">
      {/* Top navigation header */}
      <header className="flex items-center justify-between gap-3">
        <Link
          to="/"
          aria-label="Back to home"
          className="h-11 w-11 min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-2xl bg-white text-ink shadow-card border border-slate-100 hover:bg-slate-50 transition-colors"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
        </Link>
        <div className="text-center min-w-0">
          <h1 className="text-base font-bold text-ink">Queue Tracker</h1>
          {bookingToken && (
            <p className="text-[11px] font-medium text-muted truncate">
              Token: {bookingToken}
            </p>
          )}
        </div>
        <span className="h-11 w-11 shrink-0" aria-hidden="true" />
      </header>

      {/* Live status header */}
      <section className="rounded-3xl bg-white p-4 shadow-card border border-slate-100/80 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
              streamStatus === 'connected'
                ? 'bg-emerald-50 text-emerald-700'
                : 'bg-amber-50 text-amber-800'
            }`}
          >
            <Radio
              className={`h-3.5 w-3.5 ${
                streamStatus === 'reconnecting' ? 'animate-pulse' : ''
              }`}
              aria-hidden="true"
            />
            <span>
              {streamStatus === 'connected'
                ? 'Live Updates Active'
                : 'Reconnecting Live Updates...'}
            </span>
          </span>
        </div>

        {appointment && (
          <span
            className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-bold tracking-wide ${
              STATUS_STYLES[appointment.status].badgeClass
            }`}
          >
            {STATUS_STYLES[appointment.status].label}
          </span>
        )}
      </section>

      {isLoading && (
        <div className="space-y-4" aria-label="Loading appointment status">
          <div className="h-48 rounded-3xl bg-white shadow-card animate-pulse" />
        </div>
      )}

      {!isLoading && (isError || !hasValidToken) && (
        <div className="rounded-3xl bg-white p-6 shadow-card border border-slate-100 text-center space-y-3">
          <p className="text-sm font-semibold text-ink">
            Booking not found
          </p>
          <p className="text-xs text-muted">
            We could not find an appointment for token{' '}
            <span className="font-semibold text-ink">{bookingToken}</span>.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => void refetch()}
              className="min-h-[44px] rounded-xl bg-soft-blue px-4 text-xs font-semibold text-primary cursor-pointer"
            >
              Retry
            </button>
            <Link
              to="/"
              className="min-h-[44px] inline-flex items-center rounded-xl bg-primary hover:bg-primary-hover px-4 text-xs font-semibold text-white transition-colors"
            >
              Return Home
            </Link>
          </div>
        </div>
      )}

      {!isLoading && !isError && appointment && (
        <>
          {/* Delay Alert Banner */}
          {isDelayed && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-3xl bg-amber-alert p-4 text-ink shadow-card flex items-start gap-3"
            >
              <AlertTriangle
                className="h-5 w-5 text-ink shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <p className="text-sm font-semibold leading-snug">
                Doctor is running +{appointment.cumulativeDelayMin} min behind
                schedule. Your expected time has been updated.
              </p>
            </div>
          )}

          {/* Elevated Summary Card */}
          <section className="rounded-3xl bg-white p-5 shadow-card border border-slate-100/80 space-y-5">
            {/* Time comparison */}
            <div className="grid grid-cols-2 gap-3 rounded-2xl bg-surface p-4 border border-slate-100">
              <div className="space-y-1 min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                  Original Scheduled
                </p>
                <p
                  className={`text-base font-semibold ${
                    isDelayed ? 'text-muted line-through' : 'text-ink'
                  }`}
                >
                  {formatTime12h(appointment.scheduledStartTime)}
                </p>
              </div>

              <div className="space-y-1 min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                  Expected Time
                </p>
                <p
                  className={`text-xl font-bold leading-tight ${
                    isDelayed ? 'text-primary' : 'text-ink'
                  }`}
                >
                  {formatTime12h(appointment.expectedStartTime)}
                </p>
              </div>
            </div>

            {/* Queue position */}
            <div className="flex items-center gap-3 rounded-2xl bg-soft-blue/70 px-4 py-3">
              <span className="h-10 w-10 rounded-xl bg-white text-primary flex items-center justify-center shrink-0 shadow-xs">
                <Users className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                  Current Queue Position
                </p>
                <p className="text-sm font-bold text-ink">
                  {formatQueuePositionLabel(appointment.status, queuePosition)}
                </p>
              </div>
            </div>

            {/* Doctor & Visit Details */}
            <div className="space-y-3 pt-1 border-t border-slate-100">
              <div className="flex items-start gap-3">
                <span className="h-10 w-10 rounded-xl bg-soft-blue text-primary flex items-center justify-center shrink-0">
                  <Stethoscope className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-ink truncate">
                    {doctor?.fullName ?? 'Assigned Physician'}
                  </p>
                  <p className="text-xs text-muted truncate">
                    {doctor?.specialty ?? 'Outpatient Clinic'}
                  </p>
                </div>
              </div>

              <div className="rounded-2xl bg-surface p-3.5 space-y-1">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Reason for Visit</span>
                </div>
                <p className="text-xs leading-relaxed text-ink">
                  {appointment.reasonText}
                </p>
              </div>
            </div>

            {/* Cancellation controls */}
            {cancelError && (
              <p
                role="alert"
                className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-medium text-rose-700"
              >
                {cancelError}
              </p>
            )}

            {canCancel && !isConfirmingCancel && (
              <button
                type="button"
                onClick={() => {
                  setCancelError(null);
                  setIsConfirmingCancel(true);
                }}
                className="w-full min-h-[44px] rounded-full border border-rose-300 bg-white hover:bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-600 inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <XCircle className="h-4 w-4" aria-hidden="true" />
                <span>Cancel Appointment</span>
              </button>
            )}

            {canCancel && isConfirmingCancel && (
              <div className="rounded-2xl bg-rose-50/70 border border-rose-200 p-3.5 space-y-3">
                <p className="text-xs font-semibold text-ink">
                  Are you sure you want to cancel this appointment? Your time
                  slot will be released.
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={cancelMutation.isPending}
                    onClick={() => setIsConfirmingCancel(false)}
                    className="min-h-[44px] rounded-xl bg-white border border-slate-200 px-3 text-xs font-semibold text-ink hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-60"
                  >
                    Keep Booking
                  </button>
                  <button
                    type="button"
                    disabled={cancelMutation.isPending}
                    onClick={() =>
                      cancelMutation.mutate({
                        appointmentId: appointment.id,
                        token: appointment.bookingToken,
                      })
                    }
                    className="min-h-[44px] rounded-xl bg-rose-600 hover:bg-rose-700 px-3 text-xs font-semibold text-white transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {cancelMutation.isPending
                      ? 'Cancelling...'
                      : 'Confirm Cancel'}
                  </button>
                </div>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}

export default PatientTrackerPage;
