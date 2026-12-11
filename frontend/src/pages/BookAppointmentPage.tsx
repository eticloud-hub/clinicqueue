import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  MapPin,
} from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ApiClientError, apiClient } from '../api/client';
import { CLINIC_DATES, MOCK_CLINIC_DATE } from '../api/mockData';
import {
  formatShortDate,
  formatTime12h,
  isValidE164Phone,
} from '../utils/time';

export const LAST_BOOKING_TOKEN_STORAGE_KEY = 'clinicqueue_last_token';

function extractErrorDetails(err: unknown): {
  status?: number;
  error?: string;
  message: string;
} {
  if (err instanceof ApiClientError) {
    return {
      status: err.status,
      error: err.error,
      message: err.message,
    };
  }
  if (err && typeof err === 'object') {
    const candidate = err as {
      status?: unknown;
      error?: unknown;
      message?: unknown;
    };
    return {
      status: typeof candidate.status === 'number' ? candidate.status : undefined,
      error: typeof candidate.error === 'string' ? candidate.error : undefined,
      message:
        typeof candidate.message === 'string'
          ? candidate.message
          : 'Unable to complete booking. Please try again.',
    };
  }
  return {
    message: 'Unable to complete booking. Please try again.',
  };
}

export function BookAppointmentPage() {
  const { doctorId } = useParams<{ doctorId: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [selectedDate, setSelectedDate] = useState<string>(MOCK_CLINIC_DATE);
  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null);
  const [patientName, setPatientName] = useState('');
  const [patientPhone, setPatientPhone] = useState('');
  const [phoneTouched, setPhoneTouched] = useState(false);
  const [reasonText, setReasonText] = useState('');
  const [smsOptIn, setSmsOptIn] = useState(true);
  const [conflictAlert, setConflictAlert] = useState<string | null>(null);

  const { data: doctors = [], isLoading: isLoadingDoctor } = useQuery({
    queryKey: ['doctors'],
    queryFn: () => apiClient.getDoctors(),
  });

  const doctor = useMemo(
    () => doctors.find((item) => item.id === doctorId),
    [doctors, doctorId],
  );

  const {
    data: slots = [],
    isLoading: isLoadingSlots,
    isError: isSlotsError,
    refetch: refetchSlots,
  } = useQuery({
    queryKey: ['slots', doctorId, selectedDate],
    queryFn: () => apiClient.getDoctorSlots(doctorId!, selectedDate),
    enabled: Boolean(doctorId),
  });

  const createBookingMutation = useMutation({
    mutationFn: apiClient.createAppointment,
    onSuccess: (data) => {
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.setItem(
            LAST_BOOKING_TOKEN_STORAGE_KEY,
            data.bookingToken,
          );
        }
      } catch {
        // Ignore storage write errors and still navigate to tracker.
      }
      void queryClient.invalidateQueries({ queryKey: ['slots'] });
      void queryClient.invalidateQueries({ queryKey: ['queue'] });
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
      navigate(`/track/${encodeURIComponent(data.bookingToken)}`);
    },
    onError: (err) => {
      const details = extractErrorDetails(err);
      if (
        details.status === 409 ||
        details.error === 'SLOT_ALREADY_BOOKED'
      ) {
        setConflictAlert(
          details.message ||
            'This time slot was just booked. Please select another slot.',
        );
        setSelectedSlotId(null);
        void refetchSlots();
        void queryClient.invalidateQueries({ queryKey: ['slots'] });
      } else {
        setConflictAlert(details.message);
      }
    },
  });

  const trimmedName = patientName.trim();
  const trimmedPhone = patientPhone.trim();
  const trimmedReason = reasonText.trim();
  const isPhoneValid = isValidE164Phone(trimmedPhone);
  const showPhoneError = phoneTouched && trimmedPhone.length > 0 && !isPhoneValid;

  const isFormValid =
    Boolean(doctorId) &&
    Boolean(selectedSlotId) &&
    trimmedName.length > 0 &&
    isPhoneValid &&
    trimmedReason.length > 0;

  const handleSelectDate = (dateStr: string) => {
    setSelectedDate(dateStr);
    setSelectedSlotId(null);
    setConflictAlert(null);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPhoneTouched(true);
    setConflictAlert(null);

    if (!isFormValid || !doctorId || !selectedSlotId) {
      return;
    }

    createBookingMutation.mutate({
      doctorId,
      slotId: selectedSlotId,
      patientName: trimmedName,
      patientPhone: trimmedPhone,
      reasonText: trimmedReason,
      smsOptIn,
    });
  };

  if (!isLoadingDoctor && !doctor) {
    return (
      <div className="space-y-4">
        <div className="rounded-3xl bg-white p-6 shadow-card border border-slate-100 text-center space-y-3">
          <h1 className="text-base font-bold text-ink">Doctor Not Found</h1>
          <p className="text-xs text-muted">
            Please choose a doctor from the directory to book an appointment.
          </p>
          <Link
            to="/"
            className="min-h-[44px] inline-flex items-center justify-center rounded-xl bg-primary hover:bg-primary-hover px-4 text-sm font-semibold text-white transition-colors"
          >
            Return Home
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top photo header with overlapping Royal Blue floating banner */}
      <section className="relative">
        <div className="relative overflow-hidden rounded-3xl bg-soft-blue shadow-card">
          <Link
            to={doctorId ? `/doctors/${encodeURIComponent(doctorId)}` : '/'}
            aria-label="Back to doctor profile"
            className="absolute top-3 left-3 z-10 h-11 w-11 min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-2xl bg-white/95 text-ink shadow-card hover:bg-white transition-colors"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </Link>

          {doctor ? (
            <img
              src={doctor.avatarUrl}
              alt={doctor.fullName}
              className="h-44 w-full object-cover"
            />
          ) : (
            <div className="h-44 w-full animate-pulse bg-soft-blue" />
          )}
        </div>

        <div className="relative z-10 -mt-8 mx-2.5 rounded-3xl bg-primary px-5 py-4 text-white shadow-banner space-y-1">
          <h1 className="text-lg font-bold leading-snug truncate">
            {doctor?.fullName ?? 'Loading doctor...'}
          </h1>
          <p className="text-xs font-medium text-white/85 truncate">
            {doctor?.specialty ?? 'Specialist'}
          </p>
          {doctor?.clinicLocation && (
            <div className="flex items-center gap-1.5 pt-1 text-xs text-white/90">
              <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{doctor.clinicLocation}</span>
            </div>
          )}
        </div>
      </section>

      {/* Appointment horizontal 7-day date strip */}
      <section aria-labelledby="appointment-date-heading" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2
            id="appointment-date-heading"
            className="text-base font-bold text-ink"
          >
            Appointment
          </h2>
          <span className="inline-flex items-center gap-1 text-xs font-medium text-muted">
            <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Dec 8 – 14, 2026</span>
          </span>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar scroll-smooth snap-x pb-1">
          {CLINIC_DATES.map((dateStr) => {
            const { dayName, dayNumber } = formatShortDate(dateStr);
            const isSelected = selectedDate === dateStr;
            return (
              <button
                key={dateStr}
                type="button"
                onClick={() => handleSelectDate(dateStr)}
                aria-pressed={isSelected}
                className={`min-h-[64px] min-w-[58px] shrink-0 snap-start rounded-2xl px-2 py-2.5 flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-calendar-active text-white font-bold shadow-card'
                    : 'bg-white text-ink border border-slate-100 shadow-card hover:border-slate-200'
                }`}
              >
                <span
                  className={`text-[11px] uppercase tracking-wide ${
                    isSelected ? 'text-white/95 font-semibold' : 'text-muted'
                  }`}
                >
                  {dayName}
                </span>
                <span
                  className={`text-base leading-none ${
                    isSelected ? 'text-white font-bold' : 'text-ink font-semibold'
                  }`}
                >
                  {dayNumber}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Available Time slot grid */}
      <section aria-labelledby="available-time-heading" className="space-y-3">
        <h2
          id="available-time-heading"
          className="text-base font-bold text-ink"
        >
          Available Time
        </h2>

        {conflictAlert && (
          <div
            role="alert"
            className="rounded-2xl bg-amber-50 border border-amber-alert px-4 py-3 flex items-start gap-2.5 text-ink"
          >
            <AlertTriangle
              className="h-5 w-5 text-amber-alert shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div className="text-xs space-y-0.5">
              <p className="font-bold">Slot Unavailable</p>
              <p className="text-ink/80">{conflictAlert}</p>
            </div>
          </div>
        )}

        {isLoadingSlots && (
          <div className="grid grid-cols-3 gap-2.5" aria-label="Loading slots">
            {[1, 2, 3, 4, 5, 6].map((idx) => (
              <div
                key={idx}
                className="h-11 rounded-2xl bg-white shadow-card animate-pulse"
              />
            ))}
          </div>
        )}

        {isSlotsError && (
          <div className="rounded-3xl bg-white p-4 shadow-card border border-slate-100 text-center space-y-2">
            <p className="text-xs text-muted">
              Unable to load available time slots.
            </p>
            <button
              type="button"
              onClick={() => void refetchSlots()}
              className="min-h-[44px] rounded-xl bg-primary px-4 text-xs font-semibold text-white cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {!isLoadingSlots && !isSlotsError && slots.length === 0 && (
          <div className="rounded-3xl bg-white p-5 shadow-card border border-slate-100 text-center">
            <p className="text-xs text-muted">
              No slots available for {selectedDate}. Please select another date.
            </p>
          </div>
        )}

        {!isLoadingSlots && !isSlotsError && slots.length > 0 && (
          <div className="grid grid-cols-3 gap-2.5">
            {slots.map((slot) => {
              const isSelected = selectedSlotId === slot.id;
              const label = formatTime12h(slot.slotStartTime);

              if (!slot.isAvailable) {
                return (
                  <button
                    key={slot.id}
                    type="button"
                    disabled
                    aria-label={`${label} unavailable`}
                    className="min-h-[44px] rounded-2xl bg-slate-100 border border-slate-200/70 px-2 py-2 text-xs font-medium text-muted line-through cursor-not-allowed"
                  >
                    {label}
                  </button>
                );
              }

              return (
                <button
                  key={slot.id}
                  type="button"
                  onClick={() => {
                    setSelectedSlotId(slot.id);
                    setConflictAlert(null);
                  }}
                  aria-pressed={isSelected}
                  className={`min-h-[44px] rounded-2xl px-2 py-2 text-xs transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-amber-alert border border-amber-alert text-white font-bold shadow-xs'
                      : 'bg-white border border-slate-200 text-ink font-medium hover:border-primary/50'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Patient Booking Form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-3xl bg-white p-5 shadow-card border border-slate-100/80 space-y-4"
        noValidate
      >
        <h2 className="text-base font-bold text-ink">Patient Details</h2>

        <div className="space-y-1.5">
          <label
            htmlFor="patient-full-name"
            className="block text-xs font-semibold text-ink"
          >
            Patient Full Name <span className="text-rose-500">*</span>
          </label>
          <input
            id="patient-full-name"
            type="text"
            required
            value={patientName}
            onChange={(event) => setPatientName(event.target.value)}
            placeholder="e.g. Ananya Rao"
            className="w-full min-h-[44px] rounded-2xl bg-surface px-3.5 py-2.5 text-base text-ink placeholder:text-muted border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="patient-phone"
            className="block text-xs font-semibold text-ink"
          >
            Phone Number (E.164) <span className="text-rose-500">*</span>
          </label>
          <input
            id="patient-phone"
            type="tel"
            required
            value={patientPhone}
            onChange={(event) => setPatientPhone(event.target.value)}
            onBlur={() => setPhoneTouched(true)}
            placeholder="+919876543210"
            aria-invalid={showPhoneError}
            className={`w-full min-h-[44px] rounded-2xl bg-surface px-3.5 py-2.5 text-base text-ink placeholder:text-muted border focus:outline-none focus:ring-2 ${
              showPhoneError
                ? 'border-rose-400 focus:ring-rose-200'
                : 'border-slate-200 focus:ring-primary/30'
            }`}
          />
          {showPhoneError && (
            <p className="text-[11px] font-medium text-rose-600">
              Enter a valid international E.164 number (e.g. +919876543210).
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="visit-reason"
              className="block text-xs font-semibold text-ink"
            >
              Reason for Visit <span className="text-rose-500">*</span>
            </label>
            <span className="text-[11px] font-medium text-muted">
              {reasonText.length} / 500
            </span>
          </div>
          <textarea
            id="visit-reason"
            required
            rows={3}
            maxLength={500}
            value={reasonText}
            onChange={(event) => setReasonText(event.target.value)}
            placeholder="Describe your symptoms or reason for visiting..."
            className="w-full rounded-2xl bg-surface px-3.5 py-2.5 text-base text-ink placeholder:text-muted border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary/30 resize-none"
          />
        </div>

        <label
          htmlFor="sms-opt-in"
          className="min-h-[44px] flex items-center gap-3 rounded-2xl bg-surface px-3.5 py-2.5 border border-slate-200/80 cursor-pointer"
        >
          <input
            id="sms-opt-in"
            type="checkbox"
            checked={smsOptIn}
            onChange={(event) => setSmsOptIn(event.target.checked)}
            className="h-5 w-5 rounded border-slate-300 text-primary focus:ring-primary shrink-0 cursor-pointer"
          />
          <span className="text-xs font-medium text-ink leading-snug">
            Send me live queue delay alerts via WhatsApp/SMS
          </span>
        </label>

        <button
          type="submit"
          disabled={!isFormValid || createBookingMutation.isPending}
          className="w-full h-[52px] min-h-[52px] rounded-full bg-primary hover:bg-primary-hover disabled:bg-slate-300 disabled:shadow-none disabled:cursor-not-allowed text-white text-sm font-semibold shadow-banner flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          <span>
            {createBookingMutation.isPending ? 'Confirming...' : 'Confirm'}
          </span>
        </button>
      </form>
    </div>
  );
}

export default BookAppointmentPage;
