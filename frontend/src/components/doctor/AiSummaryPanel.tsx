import {
  ChevronDown,
  ChevronUp,
  Loader2,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { useState } from 'react';
import type { Appointment, TriageUrgency } from '../../types';

export interface AiSummaryPanelProps {
  appointment: Appointment;
  showOriginalAlways?: boolean;
}

const URGENCY_BADGE_MAP: Record<TriageUrgency, string> = {
  URGENT: 'bg-rose-100 text-rose-800 border border-rose-300',
  PRIORITY: 'bg-amber-100 text-amber-900 border border-amber-alert',
  ROUTINE: 'bg-soft-blue text-primary border border-primary/20',
};

function parseDisplaySummary(appointment: Appointment): {
  urgency: TriageUrgency;
  chiefComplaint: string | null;
  doctorPrep: string | null;
} {
  const summary = appointment.aiSummary;
  let urgency: TriageUrgency = summary?.urgency ?? 'ROUTINE';
  let chiefComplaint = summary?.chiefComplaint ?? null;

  if (chiefComplaint) {
    const match = /^\[(ROUTINE|PRIORITY|URGENT)\]\s*(.+)$/i.exec(chiefComplaint);
    if (match && match[1] && match[2]) {
      if (!summary?.urgency) {
        urgency = match[1].toUpperCase() as TriageUrgency;
      }
      chiefComplaint = match[2].trim();
    }
  }

  const doctorPrep = summary?.doctorPrep ?? summary?.suggestedPrep ?? null;
  return { urgency, chiefComplaint, doctorPrep };
}

export function AiSummaryPanel({
  appointment,
  showOriginalAlways = false,
}: AiSummaryPanelProps) {
  const [showRawReason, setShowRawReason] = useState(false);

  const summary = appointment.aiSummary;
  const isReady = summary?.status === 'READY';
  const isUnavailable = summary?.status === 'UNAVAILABLE';
  const isPending = !summary || summary.status === 'PENDING';

  const { urgency, chiefComplaint, doctorPrep } =
    parseDisplaySummary(appointment);

  return (
    <div className="rounded-2xl bg-surface border border-slate-200/80 p-4 space-y-3">
      {/* Header + urgency + mandatory advisory badge */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-primary">
            <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>AI Clinical Intake Summary</span>
          </div>

          {isReady && (
            <span
              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold tracking-wide ${URGENCY_BADGE_MAP[urgency]}`}
            >
              {urgency}
            </span>
          )}
        </div>

        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-alert/70 px-2.5 py-0.5 text-[11px] font-semibold text-ink">
          <ShieldAlert
            className="h-3.5 w-3.5 text-amber-alert shrink-0"
            aria-hidden="true"
          />
          <span>Advisory only: not a medical diagnosis</span>
        </span>
      </div>

      {isReady && summary ? (
        <div className="space-y-3">
          {chiefComplaint && (
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                Chief Complaint
              </p>
              <p className="text-sm font-semibold text-ink break-words">
                {chiefComplaint}
              </p>
            </div>
          )}

          {summary.keySymptoms.length > 0 && (
            <div className="space-y-1">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                Key Symptoms
              </p>
              <ul className="list-disc pl-5 space-y-1 text-xs text-ink">
                {summary.keySymptoms.slice(0, 3).map((symptom, idx) => (
                  <li key={`${appointment.id}-sym-${idx}`} className="break-words">
                    {symptom}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {doctorPrep && (
            <div className="rounded-xl bg-soft-blue/70 px-3 py-2.5 space-y-0.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-primary">
                Doctor Prep
              </p>
              <p className="text-xs leading-relaxed text-ink break-words">
                {doctorPrep}
              </p>
            </div>
          )}

          {showOriginalAlways ? (
            <div className="rounded-xl bg-white border border-slate-200/80 p-3 space-y-1">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                Original Patient Note
              </p>
              <p className="text-xs leading-relaxed text-muted break-words">
                {appointment.reasonText}
              </p>
            </div>
          ) : (
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setShowRawReason((prev) => !prev)}
                aria-expanded={showRawReason}
                className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold text-primary hover:bg-soft-blue transition-colors cursor-pointer"
              >
                {showRawReason ? (
                  <ChevronUp className="h-4 w-4 shrink-0" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
                )}
                <span>
                  {showRawReason
                    ? 'Hide Original Patient Note'
                    : 'View Original Patient Note'}
                </span>
              </button>

              {showRawReason && (
                <div className="mt-2 rounded-xl bg-white border border-slate-200/80 p-3 text-xs leading-relaxed text-muted break-words">
                  {appointment.reasonText}
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
          {isPending && (
            <div
              role="status"
              aria-live="polite"
              className="inline-flex items-center gap-2 rounded-full bg-soft-blue px-3 py-1 text-xs font-semibold text-primary"
            >
              <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" aria-hidden="true" />
              <span>Generating AI summary...</span>
            </div>
          )}

          {isUnavailable && (
            <span className="inline-flex items-center rounded-full bg-slate-200/80 px-2.5 py-0.5 text-[11px] font-semibold text-muted">
              Summary unavailable
            </span>
          )}

          <div className="rounded-xl bg-white border border-slate-200/80 p-3 space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
              Original Patient Note
            </p>
            <p className="text-xs leading-relaxed text-ink break-words">
              {appointment.reasonText}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

export default AiSummaryPanel;
