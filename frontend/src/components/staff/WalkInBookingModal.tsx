import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { ApiClientError, apiClient } from '../../api/client';
import { CLINIC_DATES, MOCK_CLINIC_DATE } from '../../api/mockData';
import {
  formatShortDate,
  formatTime12h,
  isValidE164Phone,
} from '../../utils/time';

export interface WalkInBookingModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultDoctorId?: string;
  defaultDate?: string;
}

function extractConflictDetails(err: unknown): {
  status?: number;
  error?: string;
  message: string;
} {
  if (err instanceof ApiClientError) {
    return { status: err.status, error: err.error, message: err.message };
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
          : 'Unable to create walk-in booking.',
    };
  }
  return { message: 'Unable to create walk-in booking.' };
}

export function WalkInBookingModal({
  isOpen,
  onClose,
  defaultDoctorId = 'doc_01',
  defaultDate = MOCK_CLINIC_DATE,
}: WalkInBookingModalProps) {
  const queryClient = useQueryClient();

  const [doctorId, setDoctorId] = useState(defaultDoctorId);
  const [slotDate, setSlotDate] = useState(defaultDate);
  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null);
  const [patientName, setPatientName] = useState('');
  const [patientPhone, setPatientPhone] = useState('');
  const [phoneTouched, setPhoneTouched] = useState(false);
  const [reasonText, setReasonText] = useState('');
  const [smsOptIn, setSmsOptIn] = useState(true);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setDoctorId(defaultDoctorId);
      setSlotDate(defaultDate);
      setSelectedSlotId(null);
      setPatientName('');
      setPatientPhone('');
      setPhoneTouched(false);
      setReasonText('');
      setSmsOptIn(true);
      setErrorBanner(null);
    }
  }, [isOpen, defaultDoctorId, defaultDate]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const { data: doctors = [] } = useQuery({
    queryKey: ['doctors'],
    queryFn: () => apiClient.getDoctors(),
    enabled: isOpen,
  });

  const {
    data: slots = [],
    isLoading: isLoadingSlots,
    refetch: refetchSlots,
  } = useQuery({
    queryKey: ['slots', doctorId, slotDate],
    queryFn: () => apiClient.getDoctorSlots(doctorId, slotDate),
    enabled: isOpen && Boolean(doctorId),
  });

  const createMutation = useMutation({
    mutationFn: apiClient.createAppointment,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['slots'] });
      void queryClient.invalidateQueries({ queryKey: ['queue'] });
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
      onClose();
    },
    onError: (err) => {
      const details = extractConflictDetails(err);
      if (details.status === 409 || details.error === 'SLOT_ALREADY_BOOKED') {
        setErrorBanner(
          details.message ||
            'This time slot was just booked. Please select another slot.',
        );
        setSelectedSlotId(null);
        void refetchSlots();
        void queryClient.invalidateQueries({ queryKey: ['slots'] });
      } else {
        setErrorBanner(details.message);
      }
    },
  });

  if (!isOpen) {
    return null;
  }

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

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPhoneTouched(true);
    setErrorBanner(null);

    if (!isFormValid || !selectedSlotId) {
      return;
    }

    createMutation.mutate({
      doctorId,
      slotId: selectedSlotId,
      patientName: trimmedName,
      patientPhone: trimmedPhone,
      reasonText: trimmedReason,
      smsOptIn,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-ink/40 backdrop-blur-xs p-0 sm:p-4"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="walkin-modal-title"
        className="w-full max-w-md max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white p-5 shadow-2xl space-y-4 safe-bottom"
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2
              id="walkin-modal-title"
              className="text-lg font-bold text-ink"
            >
              Walk-In Patient Booking
            </h2>
            <p className="text-xs text-muted">
              Assign an open 20-minute slot for {slotDate}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close walk-in modal"
            className="h-11 w-11 min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-2xl bg-surface text-ink hover:bg-slate-200/70 transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {errorBanner && (
          <div
            role="alert"
            className="rounded-2xl bg-amber-50 border border-amber-alert px-3.5 py-3 flex items-start gap-2.5 text-xs text-ink"
          >
            <AlertTriangle
              className="h-4 w-4 text-amber-alert shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <span className="font-semibold">{errorBanner}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {/* Doctor selector */}
          <div className="space-y-1.5">
            <label
              htmlFor="walkin-doctor"
              className="block text-xs font-semibold text-ink"
            >
              Doctor <span className="text-rose-500">*</span>
            </label>
            <select
              id="walkin-doctor"
              value={doctorId}
              onChange={(event) => {
                setDoctorId(event.target.value);
                setSelectedSlotId(null);
                setErrorBanner(null);
              }}
              className="w-full min-h-[44px] rounded-2xl bg-surface px-3.5 text-sm font-medium text-ink border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary/30"
            >
              {doctors.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.fullName} — {doc.specialty}
                </option>
              ))}
            </select>
          </div>

          {/* Date selector */}
          <div className="space-y-1.5">
            <label
              htmlFor="walkin-date"
              className="block text-xs font-semibold text-ink"
            >
              Clinic Date <span className="text-rose-500">*</span>
            </label>
            <select
              id="walkin-date"
              value={slotDate}
              onChange={(event) => {
                setSlotDate(event.target.value);
                setSelectedSlotId(null);
                setErrorBanner(null);
              }}
              className="w-full min-h-[44px] rounded-2xl bg-surface px-3.5 text-sm font-medium text-ink border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary/30"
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

          {/* Open 20-minute slot picker */}
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-ink">
              Select Open Slot <span className="text-rose-500">*</span>
            </p>

            {isLoadingSlots ? (
              <div className="grid grid-cols-3 gap-2">
                {[1, 2, 3].map((idx) => (
                  <div
                    key={idx}
                    className="h-11 rounded-xl bg-surface animate-pulse"
                  />
                ))}
              </div>
            ) : slots.length === 0 ? (
              <p className="rounded-2xl bg-surface p-3 text-xs text-muted">
                No slots configured for this doctor on {slotDate}.
              </p>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                {slots.map((slot) => {
                  const isSelected = selectedSlotId === slot.id;
                  const label = formatTime12h(slot.slotStartTime);
                  if (!slot.isAvailable) {
                    return (
                      <button
                        key={slot.id}
                        type="button"
                        disabled
                        className="min-h-[44px] rounded-xl bg-slate-100 border border-slate-200/70 px-2 text-xs text-muted line-through cursor-not-allowed"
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
                        setErrorBanner(null);
                      }}
                      aria-pressed={isSelected}
                      className={`min-h-[44px] rounded-xl px-2 text-xs transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-amber-alert border border-amber-alert text-white font-bold'
                          : 'bg-white border border-slate-200 text-ink font-medium hover:border-primary/50'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Patient Name */}
          <div className="space-y-1.5">
            <label
              htmlFor="walkin-patient-name"
              className="block text-xs font-semibold text-ink"
            >
              Patient Full Name <span className="text-rose-500">*</span>
            </label>
            <input
              id="walkin-patient-name"
              type="text"
              required
              value={patientName}
              onChange={(event) => setPatientName(event.target.value)}
              placeholder="e.g. Ritu Sharma"
              className="w-full min-h-[44px] rounded-2xl bg-surface px-3.5 text-sm text-ink placeholder:text-muted border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>

          {/* E.164 Phone */}
          <div className="space-y-1.5">
            <label
              htmlFor="walkin-patient-phone"
              className="block text-xs font-semibold text-ink"
            >
              Phone Number (E.164) <span className="text-rose-500">*</span>
            </label>
            <input
              id="walkin-patient-phone"
              type="tel"
              required
              value={patientPhone}
              onChange={(event) => setPatientPhone(event.target.value)}
              onBlur={() => setPhoneTouched(true)}
              placeholder="+919876543210"
              aria-invalid={showPhoneError}
              className={`w-full min-h-[44px] rounded-2xl bg-surface px-3.5 text-sm text-ink placeholder:text-muted border focus:outline-none focus:ring-2 ${
                showPhoneError
                  ? 'border-rose-400 focus:ring-rose-200'
                  : 'border-slate-200 focus:ring-primary/30'
              }`}
            />
            {showPhoneError && (
              <p className="text-[11px] font-medium text-rose-600">
                Enter a valid E.164 number (e.g. +919876543210).
              </p>
            )}
          </div>

          {/* Reason for Visit */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="walkin-reason"
                className="block text-xs font-semibold text-ink"
              >
                Reason for Visit <span className="text-rose-500">*</span>
              </label>
              <span className="text-[11px] font-medium text-muted">
                {reasonText.length} / 500
              </span>
            </div>
            <textarea
              id="walkin-reason"
              required
              rows={3}
              maxLength={500}
              value={reasonText}
              onChange={(event) => setReasonText(event.target.value)}
              placeholder="Walk-in chief complaint..."
              className="w-full rounded-2xl bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-muted border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary/30 resize-none"
            />
          </div>

          {/* SMS Opt-in */}
          <label
            htmlFor="walkin-sms-optin"
            className="min-h-[44px] flex items-center gap-3 rounded-2xl bg-surface px-3.5 py-2 border border-slate-200/80 cursor-pointer"
          >
            <input
              id="walkin-sms-optin"
              type="checkbox"
              checked={smsOptIn}
              onChange={(event) => setSmsOptIn(event.target.checked)}
              className="h-5 w-5 rounded border-slate-300 text-primary focus:ring-primary shrink-0 cursor-pointer"
            />
            <span className="text-xs font-medium text-ink">
              Send live queue alerts via WhatsApp/SMS
            </span>
          </label>

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-xl bg-surface px-4 text-xs font-semibold text-ink border border-slate-200 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!isFormValid || createMutation.isPending}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-primary hover:bg-primary-hover disabled:bg-slate-300 disabled:cursor-not-allowed px-5 text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>
                {createMutation.isPending ? 'Booking...' : 'Confirm Walk-In'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default WalkInBookingModal;
