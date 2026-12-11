import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, Clock } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { apiClient } from '../../api/client';

export interface DelayControlBarProps {
  doctorId: string;
  doctorName: string;
}

export function DelayControlBar({
  doctorId,
  doctorName,
}: DelayControlBarProps) {
  const queryClient = useQueryClient();
  const [customMinutes, setCustomMinutes] = useState('15');
  const [confirmationText, setConfirmationText] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);

  useEffect(() => {
    if (!confirmationText) return;
    const timer = window.setTimeout(() => {
      setConfirmationText(null);
    }, 6000);
    return () => window.clearTimeout(timer);
  }, [confirmationText]);

  const delayMutation = useMutation({
    mutationFn: (minutes: number) =>
      apiClient.applyDoctorDelay(doctorId, minutes),
    onSuccess: (result, minutes) => {
      setErrorText(null);
      const patientWord = result.affectedCount === 1 ? 'patient' : 'patients';
      setConfirmationText(
        `Applied +${minutes} min delay for ${doctorName}. ${result.affectedCount} ${patientWord} updated.`,
      );
      void queryClient.invalidateQueries({ queryKey: ['queue'] });
      void queryClient.invalidateQueries({ queryKey: ['tracker'] });
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
    onError: (err) => {
      setConfirmationText(null);
      setErrorText(
        err instanceof Error
          ? err.message
          : 'Unable to apply delay. Please try again.',
      );
    },
  });

  const triggerDelay = (minutes: number) => {
    if (delayMutation.isPending) return;
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 120) {
      setErrorText('Enter a whole number of minutes between 1 and 120.');
      setConfirmationText(null);
      return;
    }
    setErrorText(null);
    delayMutation.mutate(minutes);
  };

  const handleCustomSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = Number(customMinutes);
    triggerDelay(parsed);
  };

  const parsedCustom = Number(customMinutes);
  const isCustomValid =
    Number.isInteger(parsedCustom) && parsedCustom >= 1 && parsedCustom <= 120;

  return (
    <section
      aria-label={`Queue delay controls for ${doctorName}`}
      className="rounded-3xl bg-white p-4 sm:p-5 shadow-card border border-slate-100/80 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="h-9 w-9 rounded-xl bg-amber-50 text-amber-alert flex items-center justify-center shrink-0">
            <Clock className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-ink truncate">
              Broadcast Schedule Delay
            </h2>
            <p className="text-xs text-muted truncate">{doctorName}</p>
          </div>
        </div>
      </div>

      <div className="space-y-2.5">
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={delayMutation.isPending}
            onClick={() => triggerDelay(10)}
            className="min-h-[44px] w-full rounded-xl bg-soft-blue hover:bg-indigo-100 px-4 text-xs font-bold text-primary transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            +10 min
          </button>

          <button
            type="button"
            disabled={delayMutation.isPending}
            onClick={() => triggerDelay(20)}
            className="min-h-[44px] w-full rounded-xl bg-soft-blue hover:bg-indigo-100 px-4 text-xs font-bold text-primary transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            +20 min
          </button>
        </div>

        <form
          onSubmit={handleCustomSubmit}
          className="flex items-center gap-2 min-w-0"
        >
          <label className="sr-only" htmlFor={`delay-minutes-${doctorId}`}>
            Custom delay minutes (1 to 120)
          </label>
          <input
            id={`delay-minutes-${doctorId}`}
            type="number"
            min={1}
            max={120}
            step={1}
            disabled={delayMutation.isPending}
            value={customMinutes}
            onChange={(event) => setCustomMinutes(event.target.value)}
            className="flex-1 min-w-0 min-h-[44px] rounded-xl bg-surface px-3 text-base font-semibold text-ink border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary/30 disabled:opacity-50"
          />

          <button
            type="submit"
            disabled={delayMutation.isPending || !isCustomValid}
            className="min-h-[44px] rounded-xl bg-amber-alert hover:opacity-90 disabled:bg-slate-200 disabled:text-muted px-4 text-xs font-bold text-ink transition-opacity cursor-pointer disabled:cursor-not-allowed shrink-0"
          >
            {delayMutation.isPending ? 'Applying...' : 'Apply Delay'}
          </button>
        </form>
      </div>

      {confirmationText && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-2xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 flex items-center gap-2 text-xs font-semibold text-emerald-800"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{confirmationText}</span>
        </div>
      )}

      {errorText && (
        <div
          role="alert"
          className="rounded-2xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 flex items-center gap-2 text-xs font-semibold text-rose-700"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorText}</span>
        </div>
      )}
    </section>
  );
}

export default DelayControlBar;
