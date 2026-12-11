import { env } from '../config/env.js';
import { pool } from '../config/db.js';
import type { QueueSseEvent, SummaryStatus } from '../types/contract.js';
import { publishEvent } from './eventBus.js';

/**
 * Generate AI summary for an appointment.
 * Fire-and-forget: should be invoked after booking transaction commits.
 *
 * Inserts an initial PENDING row into ai_summaries, then calls the LLM,
 * and on completion updates the status and emits a SUMMARY_READY SSE event.
 *
 * @param appointmentId The appointment ID to generate summary for
 * @param reasonText The patient's reason text (will NOT include patient identifiers)
 * @param doctorId Optional doctor ID for SSE scoping
 */
export async function generateSummaryAsync(
  appointmentId: string,
  reasonText: string,
  doctorId = '',
): Promise<void> {
  try {
    // Insert initial PENDING row (id defaults to gen_random_uuid())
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

    // Check for LLM configuration
    const llmBaseUrl = env.LLM_BASE_URL;
    const llmApiKey = env.LLM_API_KEY as string | undefined;

    // If no API key, mark as UNAVAILABLE and return early
    if (!llmApiKey || llmApiKey.startsWith('your_')) {
      console.warn(
        `No LLM API key configured for appointment ${appointmentId}; marking summary as UNAVAILABLE`,
      );
      await pool.query(
        `UPDATE ai_summaries SET status = 'UNAVAILABLE' WHERE appointment_id = $1`,
        [appointmentId],
      );
      const event: QueueSseEvent = {
        eventId: crypto.randomUUID(),
        type: 'SUMMARY_READY',
        timestamp: new Date().toISOString(),
        doctorId,
        payload: {
          appointmentId,
          status: 'UNAVAILABLE' as SummaryStatus,
        },
      };
      publishEvent(event);
      return;
    }

    // Prepare the request to the LLM
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);

    try {
      // Send only the raw reasonText to the LLM - no patient identifiers
      const response = await fetch(`${llmBaseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${llmApiKey}`,
        },
        body: JSON.stringify({
          model: 'clinicqueue-summarizer',
          messages: [
            {
              role: 'system',
              content:
                'You are a medical assistant that generates concise clinical summaries. Return STRICT JSON with exactly these keys: chiefComplaint (1 sentence describing the main reason for visit), keySymptoms (array of up to 3 short symptom strings), suggestedPrep (1 sentence with preparation instructions). Explicitly prohibit any medical diagnosis. Output ONLY the JSON, no surrounding text.',
            },
            {
              role: 'user',
              content: reasonText,
            },
          ],
          temperature: 0.3,
          max_tokens: 500,
        }),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        throw new Error(`LLM API responded with ${response.status}`);
      }

      const data: any = await response.json();
      const assistantMessage = data.choices?.[0]?.message?.content;
      if (!assistantMessage) {
        throw new Error('No assistant message in LLM response');
      }

      let parsed: {
        chiefComplaint: string;
        keySymptoms: string[];
        suggestedPrep: string;
      };

      try {
        parsed = JSON.parse(assistantMessage);
        if (typeof parsed.chiefComplaint !== 'string') {
          throw new Error('Invalid chiefComplaint');
        }
        if (!Array.isArray(parsed.keySymptoms)) {
          throw new Error('Invalid keySymptoms');
        }
        if (parsed.keySymptoms.length > 3) {
          throw new Error('keySymptoms exceeds 3 items');
        }
        if (typeof parsed.suggestedPrep !== 'string') {
          throw new Error('Invalid suggestedPrep');
        }
      } catch (parseError) {
        console.error(
          `Failed to parse LLM JSON response for appointment ${appointmentId}: ${parseError}`,
        );
        await pool.query(
          `UPDATE ai_summaries SET status = 'UNAVAILABLE' WHERE appointment_id = $1`,
          [appointmentId],
        );
        const event: QueueSseEvent = {
          eventId: crypto.randomUUID(),
          type: 'SUMMARY_READY',
          timestamp: new Date().toISOString(),
          doctorId,
          payload: {
            appointmentId,
            status: 'UNAVAILABLE' as SummaryStatus,
          },
        };
        publishEvent(event);
        return;
      }

      const keySymptomsJson = JSON.stringify(parsed.keySymptoms);
      await pool.query(
        `UPDATE ai_summaries
         SET status = 'READY',
             chief_complaint = $1,
             key_symptoms_json = $2::jsonb,
             suggested_prep = $3,
             model_name = 'clinicqueue-summarizer'
         WHERE appointment_id = $4`,
        [
          parsed.chiefComplaint,
          keySymptomsJson,
          parsed.suggestedPrep,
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
    } catch (error) {
      clearTimeout(timeoutId);

      const errorMsg = error instanceof Error ? error.message : String(error);
      console.error(
        `AI summary generation failed for appointment ${appointmentId}: ${errorMsg}`,
      );

      try {
        await pool.query(
          `UPDATE ai_summaries SET status = 'UNAVAILABLE' WHERE appointment_id = $1`,
          [appointmentId],
        );
      } catch (dbError) {
        console.error(`Failed to update ai_summaries status: ${dbError}`);
      }

      const event: QueueSseEvent = {
        eventId: crypto.randomUUID(),
        type: 'SUMMARY_READY',
        timestamp: new Date().toISOString(),
        doctorId,
        payload: {
          appointmentId,
          status: 'UNAVAILABLE' as SummaryStatus,
        },
      };
      publishEvent(event);
    }
  } catch (outerError) {
    console.error(
      `[AiSummaryService] Unhandled error for appointment ${appointmentId}:`,
      outerError,
    );
  }
}
