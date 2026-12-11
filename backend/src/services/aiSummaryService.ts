import { env } from '../config/env.js';
import { pool } from '../config/db.js';
import type { QueueSseEvent, SummaryStatus } from '../types/contract.js';
import { publishEvent } from './eventBus.js';

const GEMINI_ENDPOINT =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent';
const GEMINI_MODEL_NAME = 'gemini-3.8-flash';

export type TriageUrgency = 'ROUTINE' | 'PRIORITY' | 'URGENT';

interface ClinicalSummaryResult {
  chiefComplaint: string;
  urgency: TriageUrgency;
  keySymptoms: string[];
  doctorPrep: string;
  modelName: string;
}

const CLINICAL_TRIAGE_SYSTEM_PROMPT = `You are a strict clinical triage assistant for an outpatient clinic queue.
Convert the patient's raw reasonText into valid JSON with EXACTLY these four fields:
- "chiefComplaint": concise medical phrasing of the main reason for visit (string, max 120 chars).
- "urgency": exactly one of "ROUTINE", "PRIORITY", or "URGENT".
- "keySymptoms": a short comma-separated list of key symptoms (string, max 3 items).
- "doctorPrep": one actionable preparation note for the doctor (string, max 180 chars).

Advisory only: never provide a medical diagnosis. Output ONLY raw valid JSON with no markdown fences or extra commentary.`;

function normalizeUrgency(value: unknown): TriageUrgency {
  if (typeof value !== 'string') return 'ROUTINE';
  const upper = value.trim().toUpperCase();
  if (upper === 'URGENT' || upper === 'PRIORITY' || upper === 'ROUTINE') {
    return upper;
  }
  return 'ROUTINE';
}

function parseKeySymptoms(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .map((item) => (typeof item === 'string' ? item.trim() : ''))
      .filter((item) => item.length > 0)
      .slice(0, 3);
  }
  if (typeof value === 'string') {
    return value
      .split(',')
      .map((item) => item.trim())
      .filter((item) => item.length > 0)
      .slice(0, 3);
  }
  return [];
}

function stripJsonCodeFences(rawText: string): string {
  const trimmed = rawText.trim();
  const fenceMatch = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  return fenceMatch && fenceMatch[1] ? fenceMatch[1].trim() : trimmed;
}

export function buildDeterministicFallbackSummary(
  reasonText: string,
): ClinicalSummaryResult {
  const cleaned = reasonText.trim() || 'Outpatient consultation requested';
  const lower = cleaned.toLowerCase();

  const urgentPatterns: ReadonlyArray<{ label: string; test: RegExp }> = [
    { label: 'Chest pain or tightness', test: /\bchest\b.*\b(pain|tight|pressure|discomfort)\b|\b(pain|tight|pressure)\b.*\bchest\b/i },
    { label: 'Shortness of breath', test: /\b(shortness of breath|short of breath|difficulty breathing|breathless|dyspnea)\b/i },
    { label: 'Palpitations', test: /\bpalpitation/i },
    { label: 'Fainting or syncope', test: /\b(syncope|faint|unconscious)\b/i },
    { label: 'Bleeding or trauma', test: /\b(bleeding|trauma|stroke|numbness)\b/i },
    { label: 'Severe acute symptoms', test: /\bsevere\b/i },
  ];

  const priorityPatterns: ReadonlyArray<{ label: string; test: RegExp }> = [
    { label: 'Migraine / headache with photophobia', test: /\b(migraine|headache|throbbing|light sensitivity|photophobia)\b/i },
    { label: 'Nausea or vomiting', test: /\b(nausea|vomit)\b/i },
    { label: 'Dizziness or lightheadedness', test: /\b(dizz|lightheaded|vertigo)\b/i },
    { label: 'Fever', test: /\bfever\b/i },
    { label: 'Swelling or edema', test: /\b(swell|edema)\b/i },
    { label: 'Elevated blood pressure', test: /\b(hypertension|high blood pressure|bp\b)\b/i },
    { label: 'Acute pain or infection', test: /\b(pain|infection|asthma|wheez)\b/i },
  ];

  const matchedUrgent = urgentPatterns
    .filter((p) => p.test.test(lower))
    .map((p) => p.label);
  const matchedPriority = priorityPatterns
    .filter((p) => p.test.test(lower))
    .map((p) => p.label);

  let urgency: TriageUrgency = 'ROUTINE';
  if (matchedUrgent.length > 0) {
    urgency = 'URGENT';
  } else if (matchedPriority.length > 0) {
    urgency = 'PRIORITY';
  }

  const matchedSymptoms = [...matchedPriority, ...matchedUrgent]
    .filter((label, idx, arr) => arr.indexOf(label) === idx)
    .slice(0, 3);

  const fallbackClauses = cleaned
    .split(/[.;,]+/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
    .slice(0, 3);

  const keySymptoms =
    matchedSymptoms.length > 0
      ? matchedSymptoms
      : fallbackClauses.length > 0
        ? fallbackClauses
        : ['General outpatient complaint'];

  let doctorPrep =
    'Review baseline vital signs, current medications, and patient intake history.';
  if (
    lower.includes('chest') ||
    lower.includes('palpitation') ||
    lower.includes('breath') ||
    lower.includes('blood pressure')
  ) {
    doctorPrep =
      'Obtain resting blood pressure, SpO2, and consider 12-lead ECG before exam.';
  } else if (lower.includes('migraine') || lower.includes('headache') || lower.includes('light sensitivity')) {
    doctorPrep =
      'Dim exam room lighting, check neurological vitals, and prepare acute migraine analgesia/antiemetic plan.';
  } else if (lower.includes('fever') || lower.includes('infection')) {
    doctorPrep =
      'Record temperature and vitals; evaluate infectious focus and hydration status.';
  } else if (
    lower.includes('knee') ||
    lower.includes('joint') ||
    lower.includes('fracture') ||
    lower.includes('back') ||
    lower.includes('shoulder')
  ) {
    doctorPrep =
      'Prepare orthopedic exam and check for recent X-ray or MRI imaging.';
  }

  const chiefComplaint =
    cleaned.length > 100 ? `${cleaned.slice(0, 97)}...` : cleaned;

  return {
    chiefComplaint,
    urgency,
    keySymptoms,
    doctorPrep,
    modelName: 'deterministic-fallback',
  };
}

async function saveSummaryReady(
  appointmentId: string,
  doctorId: string,
  summary: ClinicalSummaryResult,
): Promise<void> {
  const formattedChiefComplaint = `[${summary.urgency}] ${summary.chiefComplaint}`;
  const keySymptomsJson = JSON.stringify(summary.keySymptoms);

  await pool.query(
    `UPDATE ai_summaries
     SET status = 'READY',
         chief_complaint = $1,
         key_symptoms_json = $2::jsonb,
         suggested_prep = $3,
         model_name = $4
     WHERE appointment_id = $5`,
    [
      formattedChiefComplaint,
      keySymptomsJson,
      summary.doctorPrep,
      summary.modelName,
      appointmentId,
    ],
  );

  const event: QueueSseEvent = {
    eventId: crypto.randomUUID(),
    type: 'SUMMARY_READY',
    timestamp: new Date().toISOString(),
    doctorId,
    payload: {
      appointmentId,
      status: 'READY' as SummaryStatus,
    },
  };
  publishEvent(event);
}

/**
 * Generate AI summary for an appointment using Google Gemini REST API.
 * Fire-and-forget: invoked after booking transaction commits.
 * Falls back to deterministic clinical keyword extraction on missing key or API error.
 */
export async function generateSummaryAsync(
  appointmentId: string,
  reasonText: string,
  doctorId = '',
): Promise<void> {
  try {
    await pool.query(
      `INSERT INTO ai_summaries (appointment_id, status, chief_complaint, key_symptoms_json, suggested_prep, model_name)
       VALUES ($1, 'PENDING', NULL, NULL::jsonb, NULL, NULL)
       ON CONFLICT (appointment_id) DO UPDATE SET status = 'PENDING',
         chief_complaint = NULL,
         key_symptoms_json = NULL::jsonb,
         suggested_prep = NULL,
         model_name = NULL,
         created_at = now()`,
      [appointmentId],
    );

    let summaryResult: ClinicalSummaryResult;

    try {
      const geminiApiKey = (
        process.env.GEMINI_API_KEY ??
        env.GEMINI_API_KEY ??
        ''
      ).trim();

      if (!geminiApiKey || geminiApiKey.startsWith('your_')) {
        throw new Error('GEMINI_API_KEY is not configured');
      }

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 8000);

      try {
        const response = await fetch(GEMINI_ENDPOINT, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': geminiApiKey,
          },
          body: JSON.stringify({
            systemInstruction: {
              parts: [{ text: CLINICAL_TRIAGE_SYSTEM_PROMPT }],
            },
            contents: [
              {
                role: 'user',
                parts: [{ text: `Patient reasonText: ${reasonText}` }],
              },
            ],
            generationConfig: {
              temperature: 0.2,
              responseMimeType: 'application/json',
            },
          }),
          signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (!response.ok) {
          const errBody = await response.text().catch(() => '');
          throw new Error(
            `Gemini API responded with HTTP ${response.status}: ${errBody.slice(0, 200)}`,
          );
        }

        const data = (await response.json()) as {
          candidates?: Array<{
            content?: {
              parts?: Array<{ text?: string }>;
            };
          }>;
        };

        const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!rawText) {
          throw new Error('Empty candidate text from Gemini API');
        }

        const parsed = JSON.parse(stripJsonCodeFences(rawText)) as {
          chiefComplaint?: unknown;
          urgency?: unknown;
          keySymptoms?: unknown;
          doctorPrep?: unknown;
        };

        if (
          typeof parsed.chiefComplaint !== 'string' ||
          parsed.chiefComplaint.trim().length === 0 ||
          typeof parsed.doctorPrep !== 'string' ||
          parsed.doctorPrep.trim().length === 0
        ) {
          throw new Error('Incomplete JSON structure from Gemini API');
        }

        const keySymptoms = parseKeySymptoms(parsed.keySymptoms);
        summaryResult = {
          chiefComplaint: parsed.chiefComplaint.trim(),
          urgency: normalizeUrgency(parsed.urgency),
          keySymptoms:
            keySymptoms.length > 0
              ? keySymptoms
              : [parsed.chiefComplaint.trim()],
          doctorPrep: parsed.doctorPrep.trim(),
          modelName: GEMINI_MODEL_NAME,
        };
      } catch (err) {
        clearTimeout(timeoutId);
        throw err;
      }
    } catch (geminiError) {
      const errMsg =
        geminiError instanceof Error
          ? geminiError.message
          : String(geminiError);
      console.warn(
        `[AiSummaryService] Gemini inference fallback for ${appointmentId}: ${errMsg}`,
      );
      summaryResult = buildDeterministicFallbackSummary(reasonText);
    }

    await saveSummaryReady(appointmentId, doctorId, summaryResult);
  } catch (outerError) {
    console.error(
      `[AiSummaryService] Unhandled error for appointment ${appointmentId}:`,
      outerError,
    );
  }
}
