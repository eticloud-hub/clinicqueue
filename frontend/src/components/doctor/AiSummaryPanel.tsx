import { ChevronDown, ChevronUp, ShieldAlert, Sparkles } from 'lucide-react';
import { useState } from 'react';
import type { Appointment } from '../../types/contract';

export interface AiSummaryPanelProps {
  appointment: Appointment;
}

export function AiSummaryPanel({ appointment }: AiSummaryPanelProps) {
  const [showRawReason, setShowRawReason] = useState(false);

  const summary = appointment.aiSummary;
  const isReady = summary?.status === 'READY';
  const statusLabel =
    summary?.status === 'UNAVAILABLE'
      ? 'Summary unavailable'
      : 'Summary pending';

  return (
    <div className="rounded-2xl bg-surface border border-slate-200/80 p-4 space-y-3">
      {/* Header + mandatory advisory badge */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 text-xs font-bold text-primary">
          <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Pre-Visit Intake Summary</span>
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
          {summary.chiefComplaint && (
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                Chief Complaint
              </p>
              <p className="text-sm font-semibold text-ink break-words">
                {summary.chiefComplaint}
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

          {summary.suggestedPrep && (
            <div className="rounded-xl bg-soft-blue/70 px-3 py-2.5 space-y-0.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-primary">
                Suggested Prep
              </p>
              <p className="text-xs leading-relaxed text-ink break-words">
                {summary.suggestedPrep}
              </p>
            </div>
          )}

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
        </div>
      ) : (
        <div className="space-y-2.5">
          <span className="inline-flex items-center rounded-full bg-slate-200/80 px-2.5 py-0.5 text-[11px] font-semibold text-muted">
            {statusLabel}
          </span>
          <div className="rounded-xl bg-white border border-slate-200/80 p-3 space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
              Patient Reason for Visit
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
