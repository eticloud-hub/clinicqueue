import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Phone,
  Play,
  Plus,
  Radio,
  RotateCcw,
  Sparkles,
  UserCheck,
  UserX,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { apiClient } from '../api/client';
import { CLINIC_DATES, MOCK_CLINIC_DATE } from '../api/mockData';
import { AiSummaryPanel } from '../components/doctor/AiSummaryPanel';
import { DelayControlBar } from '../components/doctor/DelayControlBar';
import { NotificationLogDrawer } from '../components/staff/NotificationLogDrawer';
import { WalkInBookingModal } from '../components/staff/WalkInBookingModal';
import { useQueueStream } from '../hooks/useQueueStream';
import type { Appointment, AppointmentStatus } from '../types/contract';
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

export function StaffDashboardPage() {
  const queryClient = useQueryClient();

  const [selectedDoctorFilter, setSelectedDoctorFilter] = useState<string>('ALL');
  const [selectedDate, setSelectedDate] = useState<string>(MOCK_CLINIC_DATE);
  const [delayTargetDoctorId, setDelayTargetDoctorId] = useState<string>('doc_01');
  const [isWalkInOpen, setIsWalkInOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [expandedSummaryIds, setExpandedSummaryIds] = useState<
    Record<string, boolean>
  >({});
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const { status: streamStatus } = useQueueStream({
    scope: 'clinic',
    id: 'all',
  });

  const { data: doctors = [] } = useQuery({
    queryKey: ['doctors'],
    queryFn: () => apiClient.getDoctors(),
  });

  const doctorNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const doc of doctors) {
      map.set(doc.id, doc.fullName);
    }
    return map;
  }, [doctors]);

  const effectiveDelayDoctorId =
    selectedDoctorFilter === 'ALL' ? delayTargetDoctorId : selectedDoctorFilter;

  const effectiveDelayDoctorName =
    doctorNameMap.get(effectiveDelayDoctorId) ?? 'Selected Doctor';

  useEffect(() => {
    if (!feedbackBanner) return;
    const timer = window.setTimeout(() => setFeedbackBanner(null), 5000);
    return () => window.clearTimeout(timer);
  }, [feedbackBanner]);

  const {
    data: queue = [],
    isLoading: isLoadingQueue,
    isError: isQueueError,
    refetch: refetchQueue,
  } = useQuery({
    queryKey: ['queue', selectedDoctorFilter, selectedDate],
    queryFn: () =>
      apiClient.getQueue(
        selectedDoctorFilter === 'ALL' ? undefined : selectedDoctorFilter,
        selectedDate,
      ),
  });

  const invalidateAllOperationalQueries = () => {
    void queryClient.invalidateQueries({ queryKey: ['queue'] });
    void queryClient.invalidateQueries({ queryKey: ['slots'] });
    void queryClient.invalidateQueries({ queryKey: ['tracker'] });
    void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    void queryClient.invalidateQueries({ queryKey: ['doctors'] });
  };

  const statusMutation = useMutation({
    mutationFn: ({
      appointmentId,
      status,
    }: {
      appointmentId: string;
      status: AppointmentStatus;
    }) => apiClient.updateAppointmentStatus(appointmentId, status),
    onSuccess: () => {
      setErrorBanner(null);
      invalidateAllOperationalQueries();
    },
    onError: (err) => {
      setErrorBanner(
        err instanceof Error
          ? err.message
          : 'Failed to update appointment status.',
      );
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (appointment: Appointment) =>
      apiClient.cancelAppointment(appointment.id, appointment.bookingToken),
    onSuccess: () => {
      setErrorBanner(null);
      invalidateAllOperationalQueries();
    },
    onError: (err) => {
      setErrorBanner(
        err instanceof Error
          ? err.message
          : 'Failed to cancel appointment.',
      );
    },
  });

  const resetMutation = useMutation({
    mutationFn: () => apiClient.resetDemo(),
    onSuccess: (res) => {
      setErrorBanner(null);
      setFeedbackBanner(
        `Demo data restored (${res.seededCount} seeded appointments).`,
      );
      invalidateAllOperationalQueries();
    },
    onError: (err) => {
      setErrorBanner(
        err instanceof Error ? err.message : 'Unable to reset demo state.',
      );
    },
  });

  const isMutatingRow = statusMutation.isPending || cancelMutation.isPending;

  const toggleSummary = (appointmentId: string) => {
    setExpandedSummaryIds((prev) => ({
      ...prev,
      [appointmentId]: !prev[appointmentId],
    }));
  };

  return (
    <div className="space-y-5">
      {/* Top control bar */}
      <header className="rounded-3xl bg-white p-4 shadow-card border border-slate-100/80 space-y-3.5">
        <div className="flex flex-col gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-bold text-ink">
                Staff Operations Console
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
                  {streamStatus === 'connected' ? 'Clinic Live' : 'Reconnecting'}
                </span>
              </span>
            </div>
            <p className="text-xs text-muted">
              Clinic Queue Overview • {selectedDate}
            </p>
          </div>

          <div className="space-y-2">
            <select
              aria-label="Select clinic date"
              value={selectedDate}
              onChange={(event) => setSelectedDate(event.target.value)}
              className="w-full min-h-[44px] rounded-xl bg-surface px-3 text-base font-semibold text-ink border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary/30 cursor-pointer"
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

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setIsWalkInOpen(true)}
                className="min-h-[44px] inline-flex items-center justify-center gap-1 rounded-xl bg-primary hover:bg-primary-hover px-2 text-xs font-semibold text-white transition-colors cursor-pointer"
              >
                <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Walk-In</span>
              </button>

              <button
                type="button"
                onClick={() => setIsNotificationsOpen(true)}
                className="min-h-[44px] inline-flex items-center justify-center gap-1 rounded-xl bg-soft-blue hover:bg-indigo-100 px-2 text-xs font-semibold text-primary transition-colors cursor-pointer"
              >
                <Bell className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Alerts</span>
              </button>

              <button
                type="button"
                disabled={resetMutation.isPending}
                onClick={() => resetMutation.mutate()}
                className="min-h-[44px] inline-flex items-center justify-center gap-1 rounded-xl bg-ink hover:bg-slate-800 disabled:opacity-60 px-2 text-xs font-semibold text-white transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                <RotateCcw
                  className={`h-3.5 w-3.5 shrink-0 ${
                    resetMutation.isPending ? 'animate-spin' : ''
                  }`}
                  aria-hidden="true"
                />
                <span>{resetMutation.isPending ? 'Reset...' : 'Reset'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Doctor filter bar */}
        <div className="flex flex-col gap-2.5 pt-2 border-t border-slate-100">
          <div
            role="tablist"
            aria-label="Filter queue by doctor"
            className="flex items-center gap-2 overflow-x-auto no-scrollbar scroll-smooth snap-x pb-1 min-w-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={selectedDoctorFilter === 'ALL'}
              onClick={() => setSelectedDoctorFilter('ALL')}
              className={`min-h-[44px] shrink-0 snap-start rounded-xl px-3.5 text-xs font-semibold transition-colors cursor-pointer ${
                selectedDoctorFilter === 'ALL'
                  ? 'bg-primary text-white'
                  : 'bg-surface text-muted hover:text-ink border border-slate-200/80'
              }`}
            >
              All Doctors
            </button>

            {doctors.map((doc) => {
              const isActive = selectedDoctorFilter === doc.id;
              return (
                <button
                  key={doc.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setSelectedDoctorFilter(doc.id)}
                  className={`min-h-[44px] shrink-0 snap-start rounded-xl px-3.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'bg-primary text-white'
                      : 'bg-surface text-muted hover:text-ink border border-slate-200/80'
                  }`}
                >
                  {doc.fullName}
                </button>
              );
            })}
          </div>

          {doctors.length > 0 && (
            <select
              aria-label="Quick select doctor filter"
              value={selectedDoctorFilter}
              onChange={(event) => setSelectedDoctorFilter(event.target.value)}
              className="w-full min-h-[44px] rounded-xl bg-surface px-3 text-base font-semibold text-ink border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary/30 cursor-pointer"
            >
              <option value="ALL">All Doctors ({doctors.length})</option>
              {doctors.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.fullName}
                </option>
              ))}
            </select>
          )}
        </div>
      </header>

      {feedbackBanner && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs font-semibold text-emerald-800"
        >
          {feedbackBanner}
        </div>
      )}

      {errorBanner && (
        <div
          role="alert"
          className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-semibold text-rose-700"
        >
          {errorBanner}
        </div>
      )}

      {/* DelayControlBar (with doctor picker when All Doctors is active) */}
      <div className="space-y-2.5">
        {selectedDoctorFilter === 'ALL' && doctors.length > 0 && (
          <div className="rounded-2xl bg-white px-4 py-3 shadow-card border border-slate-100/80 flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="delay-target-doctor"
              className="text-xs font-semibold text-ink"
            >
              Apply Delay To Doctor:
            </label>
            <select
              id="delay-target-doctor"
              value={delayTargetDoctorId}
              onChange={(event) => setDelayTargetDoctorId(event.target.value)}
              className="min-h-[44px] rounded-xl bg-surface px-3 text-xs font-semibold text-ink border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary/30"
            >
              {doctors.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.fullName} ({doc.specialty})
                </option>
              ))}
            </select>
          </div>
        )}

        <DelayControlBar
          doctorId={effectiveDelayDoctorId}
          doctorName={effectiveDelayDoctorName}
        />
      </div>

      {/* Clinic Queue Cards */}
      <section aria-labelledby="staff-queue-heading" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 id="staff-queue-heading" className="text-base font-bold text-ink">
            Clinic Queue
          </h2>
          <span className="text-xs font-medium text-muted">
            {queue.length} {queue.length === 1 ? 'patient' : 'patients'}
          </span>
        </div>

        {isLoadingQueue && (
          <div className="space-y-3" aria-label="Loading clinic queue">
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="h-36 rounded-3xl bg-white shadow-card animate-pulse"
              />
            ))}
          </div>
        )}

        {isQueueError && (
          <div className="rounded-3xl bg-white p-6 shadow-card border border-slate-100 text-center space-y-3">
            <p className="text-sm text-muted">
              Unable to load the clinic queue.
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
              No appointments found
            </p>
            <p className="mt-1 text-xs text-muted">
              No bookings match the selected doctor filter on {selectedDate}.
            </p>
          </div>
        )}

        {!isLoadingQueue && !isQueueError && queue.length > 0 && (
          <div className="space-y-3">
            {queue.map((appointment, idx) => {
              const isShifted =
                appointment.expectedStartTime !==
                  appointment.scheduledStartTime ||
                appointment.cumulativeDelayMin > 0;
              const isSummaryExpanded = Boolean(
                expandedSummaryIds[appointment.id],
              );

              const canCheckIn = appointment.status === 'BOOKED';
              const canStart =
                appointment.status === 'BOOKED' ||
                appointment.status === 'CHECKED_IN';
              const canComplete = appointment.status === 'IN_PROGRESS';
              const canNoShowOrCancel =
                appointment.status === 'BOOKED' ||
                appointment.status === 'CHECKED_IN';

              return (
                <article
                  key={appointment.id}
                  className="rounded-3xl bg-white p-4 sm:p-5 shadow-card border border-slate-100/80 space-y-3.5"
                >
                  <div className="flex flex-col gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <span className="h-11 w-11 rounded-2xl bg-soft-blue text-primary font-bold text-sm flex items-center justify-center shrink-0">
                        #{idx + 1}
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
                          <span className="text-xs font-semibold text-primary">
                            {doctorNameMap.get(appointment.doctorId) ??
                              appointment.doctorId}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                          <span className="inline-flex items-center gap-1 text-muted">
                            <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>{appointment.patientPhone}</span>
                          </span>

                          <span className="inline-flex items-center gap-1 text-muted">
                            <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>Sched:</span>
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
                            <span className="text-muted">Exp:</span>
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

                    {/* Staff status action buttons */}
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {canCheckIn && (
                        <button
                          type="button"
                          disabled={isMutatingRow}
                          onClick={() =>
                            statusMutation.mutate({
                              appointmentId: appointment.id,
                              status: 'CHECKED_IN',
                            })
                          }
                          className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-calendar-active hover:opacity-90 px-3.5 text-xs font-bold text-ink transition-opacity cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Check In</span>
                        </button>
                      )}

                      {canStart && (
                        <button
                          type="button"
                          disabled={isMutatingRow}
                          onClick={() =>
                            statusMutation.mutate({
                              appointmentId: appointment.id,
                              status: 'IN_PROGRESS',
                            })
                          }
                          className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-primary hover:bg-primary-hover px-3.5 text-xs font-semibold text-white transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          <Play className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Start</span>
                        </button>
                      )}

                      {canComplete && (
                        <button
                          type="button"
                          disabled={isMutatingRow}
                          onClick={() =>
                            statusMutation.mutate({
                              appointmentId: appointment.id,
                              status: 'COMPLETED',
                            })
                          }
                          className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3.5 text-xs font-semibold text-white transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Complete</span>
                        </button>
                      )}

                      {canNoShowOrCancel && (
                        <button
                          type="button"
                          disabled={isMutatingRow}
                          onClick={() =>
                            statusMutation.mutate({
                              appointmentId: appointment.id,
                              status: 'NO_SHOW',
                            })
                          }
                          className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-surface hover:bg-slate-200/70 border border-slate-200 px-3.5 text-xs font-semibold text-ink transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          <UserX className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>No Show</span>
                        </button>
                      )}

                      {canNoShowOrCancel && (
                        <button
                          type="button"
                          disabled={isMutatingRow}
                          onClick={() => cancelMutation.mutate(appointment)}
                          className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 px-3.5 text-xs font-semibold text-rose-700 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Cancel</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Expandable AI Summary Panel */}
                  <div className="pt-1 border-t border-slate-100">
                    <button
                      type="button"
                      aria-expanded={isSummaryExpanded}
                      onClick={() => toggleSummary(appointment.id)}
                      className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold text-primary hover:bg-soft-blue transition-colors cursor-pointer"
                    >
                      <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        {isSummaryExpanded
                          ? 'Hide AI Intake Summary'
                          : 'View AI Intake Summary'}
                      </span>
                      {isSummaryExpanded ? (
                        <ChevronUp className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>

                    {isSummaryExpanded && (
                      <div className="mt-2">
                        <AiSummaryPanel appointment={appointment} />
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <WalkInBookingModal
        isOpen={isWalkInOpen}
        onClose={() => setIsWalkInOpen(false)}
        defaultDoctorId={effectiveDelayDoctorId}
        defaultDate={selectedDate}
      />

      <NotificationLogDrawer
        isOpen={isNotificationsOpen}
        onClose={() => setIsNotificationsOpen(false)}
      />
    </div>
  );
}

export default StaffDashboardPage;
