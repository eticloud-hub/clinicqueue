import { Pool } from 'pg';
import { env } from '../config/env.js';
import { v4 as uuidv4 } from 'uuid';
import { QueueSseEvent, QueueSsePayload, AppointmentStatus, SummaryStatus, TriageUrgency } from '../types/contract.js';
import { serializeDoctor, serializeDoctorSlot } from '../utils/serializers.js';
import { publishEvent } from './eventBus.js';
import { pool } from '../config/db.js';
import { AppError, SlotConflictError, NotFoundError, ForbiddenError } from '../utils/errors.js';
import { generateSummaryAsync } from './aiSummaryService.js';
import { sendAppointmentConfirmation } from './notificationService.js';

/**
 * Execute a query inside a transaction.
 * Wraps BEGIN/COMMIT/ROLLBACK and error handling.
 */
async function withTransaction<T>(fn: (client: import('pg').PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Get all doctors from the database.
 */
export async function getDoctors() {
  const result = await pool.query(
    `SELECT id, user_id, full_name, specialty, clinic_location, slot_duration_min, rating, review_count, years_experience, patient_count_label, hours_label, about, avatar_url FROM doctors`
  );
  return result.rows.map(serializeDoctor);
}

/**
 * Get available slots for a doctor on a specific date.
 * @param doctorId The doctor's ID
 * @param date The date to check (YYYY-MM-DD format)
 */
export async function getDoctorSlots(doctorId: string, date: string) {
  const result = await pool.query(
    `SELECT id, doctor_id, slot_date::text AS slot_date, slot_start_time, is_available FROM doctor_slots WHERE doctor_id = $1 AND slot_date::text = $2 ORDER BY slot_start_time`,
    [doctorId, date]
  );
  return result.rows.map(serializeDoctorSlot);
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function toUuidOrNull(value?: string): string | null {
  if (!value) return null;
  return UUID_REGEX.test(value) ? value : null;
}

/**
 * Create a new appointment inside a transaction.
 * Locks the slot row with FOR UPDATE, checks availability,
 * creates the appointment, then after commit triggers AI summary
 * and notification, emits BOOKING_CREATED SSE event.
 *
 * Input expects: doctorId, slotId, patientName, patientPhone, reasonText, smsOptIn
 */
export async function createAppointment(input: {
  doctorId: string;
  slotId: string;
  patientName: string;
  patientPhone: string;
  reasonText: string;
  smsOptIn?: boolean;
}): Promise<{ appointment: any; bookingToken: string }> {
  const appointmentId = 'apt_' + uuidv4().toString().slice(0, 8);
  const bookingToken = 'tok_' + uuidv4().toString().slice(0, 10);

  const result = await withTransaction(async (client) => {
    // Lock and fetch the target slot row for update
    const slotResult = await client.query(
      `SELECT id, doctor_id, slot_start_time, is_available FROM doctor_slots WHERE id = $1 FOR UPDATE`,
      [input.slotId]
    );

    if (slotResult.rows.length === 0) {
      throw new NotFoundError('Slot not found');
    }

    const slotRow = slotResult.rows[0];
    if (slotRow.doctor_id !== input.doctorId) {
      throw new NotFoundError('Slot not found for specified doctor');
    }

    if (!slotRow.is_available) {
      throw new SlotConflictError('Slot is no longer available');
    }

    // Update slot to unavailable
    await client.query(
      `UPDATE doctor_slots SET is_available = FALSE WHERE id = $1`,
      [input.slotId]
    );

    // Insert into appointments with the slot's scheduled_start_time
    const smsOptIn = input.smsOptIn !== false;
    const insertResult = await client.query(
      `INSERT INTO appointments (id, doctor_id, slot_id, patient_name, patient_phone, reason_text, status, scheduled_start_time, expected_start_time, sms_opt_in, booking_token, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, 'BOOKED', $7, $7, $8, $9, now())
       RETURNING *`,
      [
        appointmentId,
        input.doctorId,
        input.slotId,
        input.patientName,
        input.patientPhone,
        input.reasonText,
        slotRow.slot_start_time,
        smsOptIn,
        bookingToken,
      ]
    );

    // Insert audit log for BOOKING_CREATED (explicitly cast $2::text for jsonb_build_object)
    await client.query(
      `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, metadata_json)
       VALUES (NULL, 'BOOKING_CREATED', 'appointment', $1, jsonb_build_object('doctor_id', $2::text))`,
      [appointmentId, input.doctorId]
    );

    // Serialize the appointment for return
    const dbRow = insertResult.rows[0];
    return {
      id: dbRow.id,
      doctorId: dbRow.doctor_id,
      slotId: dbRow.slot_id,
      patientName: dbRow.patient_name,
      patientPhone: dbRow.patient_phone,
      reasonText: dbRow.reason_text,
      status: dbRow.status as AppointmentStatus,
      scheduledStartTime: dbRow.scheduled_start_time,
      expectedStartTime: dbRow.expected_start_time,
      cumulativeDelayMin: dbRow.cumulative_delay_min,
      smsOptIn: dbRow.sms_opt_in,
      bookingToken: dbRow.booking_token,
    };
  });

  // After commit: trigger AI summary generation (fire-and-forget, never fails booking)
  try {
    void generateSummaryAsync(appointmentId, input.reasonText, input.doctorId).catch((err) => {
      console.error(`Async AI summary error for ${appointmentId}:`, err);
    });
  } catch (err) {
    console.error(`Failed to launch AI summary for ${appointmentId}:`, err);
  }

  // Fire-and-forget: appointment confirmation (never fails booking)
  try {
    void sendAppointmentConfirmation({
      id: appointmentId,
      doctorId: input.doctorId,
      slotId: input.slotId,
      patientName: input.patientName,
      patientPhone: input.patientPhone,
      reasonText: input.reasonText,
      status: 'BOOKED' as const,
      scheduledStartTime: String(result.scheduledStartTime),
      expectedStartTime: String(result.expectedStartTime),
      cumulativeDelayMin: 0,
      smsOptIn: result.smsOptIn,
      bookingToken,
    }).catch((err) => {
      console.error(`Async confirmation SMS error for ${appointmentId}:`, err);
    });
  } catch (err) {
    console.error(`Failed to launch confirmation SMS for ${appointmentId}:`, err);
  }

  // Emit BOOKING_CREATED via SSE
  try {
    const bookingEvent: QueueSseEvent = {
      eventId: uuidv4(),
      type: 'BOOKING_CREATED',
      timestamp: new Date().toISOString(),
      doctorId: input.doctorId,
      payload: {
        appointmentId,
        bookingToken,
        status: 'BOOKED' as const,
      } as QueueSsePayload,
    };
    publishEvent(bookingEvent);
  } catch (err) {
    console.error(`Failed to publish BOOKING_CREATED SSE for ${appointmentId}:`, err);
  }

  return {
    appointment: result,
    bookingToken,
  };
}

function parseAiSummaryFromRow(row: {
  ai_summary_status?: string | null;
  chief_complaint?: string | null;
  key_symptoms_json?: unknown;
  suggested_prep?: string | null;
  model_name?: string | null;
}) {
  if (!row.ai_summary_status) return undefined;

  let urgency: TriageUrgency = 'ROUTINE';
  let chiefComplaint = row.chief_complaint ?? null;
  if (chiefComplaint) {
    const match = /^\[(ROUTINE|PRIORITY|URGENT)\]\s*(.+)$/i.exec(chiefComplaint);
    if (match && match[1] && match[2]) {
      urgency = match[1].toUpperCase() as TriageUrgency;
      chiefComplaint = match[2].trim();
    }
  }

  let keySymptoms: string[] = [];
  if (Array.isArray(row.key_symptoms_json)) {
    keySymptoms = row.key_symptoms_json.filter(
      (item): item is string => typeof item === 'string' && item.trim().length > 0,
    );
  } else if (typeof row.key_symptoms_json === 'string' && row.key_symptoms_json.trim().length > 0) {
    try {
      const parsed = JSON.parse(row.key_symptoms_json);
      if (Array.isArray(parsed)) {
        keySymptoms = parsed.filter((item): item is string => typeof item === 'string');
      } else {
        keySymptoms = row.key_symptoms_json.split(',').map((s) => s.trim()).filter(Boolean);
      }
    } catch {
      keySymptoms = row.key_symptoms_json.split(',').map((s) => s.trim()).filter(Boolean);
    }
  }

  const prep = row.suggested_prep ?? null;

  return {
    status: row.ai_summary_status as SummaryStatus,
    chiefComplaint,
    urgency,
    keySymptoms,
    suggestedPrep: prep,
    doctorPrep: prep,
    modelName: row.model_name ?? undefined,
  };
}

/**
 * Get appointment by booking token.
 */
export async function getAppointmentByToken(bookingToken: string) {
  const result = await pool.query(
    `SELECT a.id, a.doctor_id, a.slot_id, a.patient_name, a.patient_phone, a.reason_text, a.status,
             a.scheduled_start_time, a.expected_start_time, a.cumulative_delay_min, a.sms_opt_in, a.booking_token,
             d.full_name as doctorName, d.specialty,
             ai.status as ai_summary_status, ai.chief_complaint, ai.key_symptoms_json, ai.suggested_prep, ai.model_name
     FROM appointments a
     JOIN doctors d ON a.doctor_id = d.id
     LEFT JOIN ai_summaries ai ON a.id = ai.appointment_id
     WHERE a.booking_token = $1`,
    [bookingToken]
  );

  if (result.rows.length === 0) {
    throw new NotFoundError('Appointment not found');
  }

  const row = result.rows[0];
  const appointment = {
    id: row.id,
    doctorId: row.doctor_id,
    slotId: row.slot_id,
    patientName: row.patient_name,
    patientPhone: row.patient_phone,
    reasonText: row.reason_text,
    status: row.status as AppointmentStatus,
    scheduledStartTime: row.scheduled_start_time,
    expectedStartTime: row.expected_start_time,
    cumulativeDelayMin: row.cumulative_delay_min,
    smsOptIn: row.sms_opt_in,
    bookingToken: row.booking_token,
    aiSummary: parseAiSummaryFromRow(row),
  };

  // Calculate queue position: count of active appointments for that doctor on that clinic date
  // with scheduled_start_time < appointment.scheduledStartTime
  const activeStatuses = new Set(['BOOKED', 'CHECKED_IN', 'IN_PROGRESS']);
  let queuePosition = 0;

  if (activeStatuses.has(appointment.status)) {
    const queueResult = await pool.query(
      `SELECT COUNT(*) as count FROM appointments
       WHERE doctor_id = $1
       AND status IN ('BOOKED', 'CHECKED_IN', 'IN_PROGRESS')
       AND (scheduled_start_time AT TIME ZONE 'Asia/Kolkata')::date = ($2::timestamptz AT TIME ZONE 'Asia/Kolkata')::date
       AND scheduled_start_time < $2`,
      [result.rows[0].doctor_id, result.rows[0].scheduled_start_time]
    );
    queuePosition = parseInt(queueResult.rows[0].count, 10);
  }

  return { appointment, queuePosition };
}

/**
 * Cancel an appointment.
 * STAFF can cancel any appointment; PATIENT must provide matching bookingToken.
 */
export async function cancelAppointment(
  appointmentId: string,
  actorRole: 'PATIENT' | 'STAFF',
  actorUserId?: string,
  bookingToken?: string
): Promise<void> {
  let doctorId = '';

  await withTransaction(async (client) => {
    // Fetch appointment details
    const appResult = await client.query(
      `SELECT a.*, d.id as doctor_id FROM appointments a JOIN doctors d ON a.doctor_id = d.id WHERE a.id = $1`,
      [appointmentId]
    );

    if (appResult.rows.length === 0) {
      throw new NotFoundError('Appointment not found');
    }

    const appointment = appResult.rows[0];
    doctorId = appointment.doctor_id;

    // Verify ownership: STAFF can cancel any; PATIENT must provide matching bookingToken
    if (actorRole === 'PATIENT') {
      if (!bookingToken || appointment.booking_token !== bookingToken) {
        throw new ForbiddenError('Invalid or missing booking token');
      }
    }
    // STAFF can cancel any appointment (no token check needed)

    // Update status to CANCELLED
    await client.query(
      `UPDATE appointments SET status = 'CANCELLED' WHERE id = $1`,
      [appointmentId]
    );

    // Set doctor_slots.is_available = TRUE
    await client.query(
      `UPDATE doctor_slots SET is_available = TRUE WHERE id = $1`,
      [appointment.slot_id]
    );

    // Insert audit log for BOOKING_CANCELLED
    await client.query(
      `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, metadata_json)
       VALUES ($1, 'BOOKING_CANCELLED', 'appointment', $2, jsonb_build_object('actor_role', $3::text))`,
      [toUuidOrNull(actorUserId), appointmentId, actorRole]
    );
  });

  // Emit BOOKING_CANCELLED via SSE
  const cancelEvent: QueueSseEvent = {
    eventId: uuidv4(),
    type: 'BOOKING_CANCELLED',
    timestamp: new Date().toISOString(),
    doctorId,
    payload: {
      appointmentId,
      status: 'CANCELLED' as const,
    },
  };
  publishEvent(cancelEvent);
}

/**
 * Get queue appointments joined with ai_summaries, ordered by scheduled_start_time ASC.
 * Optionally filter by doctorId and/or date.
 */
export async function getQueue(doctorId?: string, date?: string) {
  let query = `
    SELECT a.id, a.doctor_id, a.slot_id, a.patient_name, a.patient_phone, a.reason_text, a.status,
           a.scheduled_start_time, a.expected_start_time, a.cumulative_delay_min, a.sms_opt_in, a.booking_token,
           d.full_name as doctor_name, d.specialty,
           ai.status as ai_summary_status, ai.chief_complaint, ai.key_symptoms_json, ai.suggested_prep, ai.model_name
    FROM appointments a
    JOIN doctors d ON a.doctor_id = d.id
    LEFT JOIN ai_summaries ai ON a.id = ai.appointment_id
  `;
  const params: any[] = [];
  const conditions: string[] = [];

  if (doctorId) {
    params.push(doctorId);
    conditions.push(`a.doctor_id = $${params.length}`);
  }

  if (date) {
    params.push(date);
    conditions.push(`(a.scheduled_start_time AT TIME ZONE 'Asia/Kolkata')::date = $${params.length}::date`);
  }

  if (conditions.length > 0) {
    query += ` WHERE ${conditions.join(' AND ')}`;
  }

  query += ` ORDER BY a.scheduled_start_time ASC`;

  const result = await pool.query(query, params);
  return result.rows.map((row: any) => ({
    id: row.id,
    doctorId: row.doctor_id,
    slotId: row.slot_id,
    patientName: row.patient_name,
    patientPhone: row.patient_phone,
    reasonText: row.reason_text,
    status: row.status as AppointmentStatus,
    scheduledStartTime: row.scheduled_start_time,
    expectedStartTime: row.expected_start_time,
    cumulativeDelayMin: row.cumulative_delay_min,
    smsOptIn: row.sms_opt_in,
    bookingToken: row.booking_token,
    aiSummary: parseAiSummaryFromRow(row),
  }));
}

/**
 * Get queue appointments for a doctor.
 */
export async function getQueueService(doctorId?: string, date?: string) {
  const { pool } = await import('../config/db.js');
  let query = `
    SELECT a.id, a.doctor_id, a.slot_id, a.patient_name, a.patient_phone, a.reason_text, a.status,
           a.scheduled_start_time, a.expected_start_time, a.cumulative_delay_min, a.booking_token,
           d.full_name as doctorName, d.specialty
    FROM appointments a
    JOIN doctors d ON a.doctor_id = d.id
  `;
  const params: any[] = [];
  let paramCount = 0;

  if (doctorId) {
    paramCount++;
    query += ` WHERE a.doctor_id = $${paramCount}`;
    params.push(doctorId);
  }

  if (date) {
    paramCount++;
    query += ` AND a.scheduled_start_time::date = $${paramCount}`;
    params.push(date);
  }

  query += ` ORDER BY a.scheduled_start_time ASC`;
  const result = await pool.query(query, params);
  return result.rows.map((row: any) => ({
    id: row.id,
    doctorId: row.doctor_id,
    slotId: row.slot_id,
    patientName: row.patient_name,
    patientPhone: row.patient_phone,
    reasonText: row.reason_text,
    status: row.status,
    scheduledStartTime: row.scheduled_start_time,
    expectedStartTime: row.expected_start_time,
    cumulativeDelayMin: row.cumulative_delay_min,
    bookingToken: row.booking_token,
    doctorName: row.doctorName,
    doctorSpecialty: row.specialty,
  }));
}

/**
 * Get active appointment by phone for today.
 */
export async function getActiveAppointmentByPhoneService(phone: string) {
  const { pool } = await import('../config/db.js');
  const today = new Date().toISOString().split('T')[0];
  const result = await pool.query(`
    SELECT a.id, a.doctor_id, a.slot_id, a.patient_name, a.patient_phone, a.reason_text,
           a.status, a.scheduled_start_time, a.expected_start_time, a.cumulative_delay_min,
           a.sms_opt_in, a.booking_token
    FROM appointments a
    WHERE a.patient_phone = $1
      AND a.scheduled_start_time::date = $2::date
      AND a.status IN ('BOOKED', 'CHECKED_IN', 'IN_PROGRESS')
    ORDER BY a.scheduled_start_time ASC
  `, [phone, today]);

  if (result.rows.length === 0) {
    return null;
  }

  const row = result.rows[0];
  const appointment: any = {
    id: row.id,
    doctorId: row.doctor_id,
    slotId: row.slot_id,
    patientName: row.patient_name,
    patientPhone: row.patient_phone,
    reasonText: row.reason_text,
    status: row.status,
    scheduledStartTime: row.scheduled_start_time,
    expectedStartTime: row.expected_start_time,
    cumulativeDelayMin: row.cumulative_delay_min,
    smsOptIn: row.sms_opt_in,
    bookingToken: row.booking_token,
  };

  // Get doctor info
  const doctorResult = await pool.query(
    `SELECT full_name, specialty FROM doctors WHERE id = $1`,
    [appointment.doctorId]
  );

  // Calculate queue position
  const queueResult = await pool.query(
    `SELECT COUNT(*) as count FROM appointments
     WHERE doctor_id = $1
       AND status IN ('BOOKED', 'CHECKED_IN', 'IN_PROGRESS')
       AND scheduled_start_time < $2`,
    [appointment.doctorId, appointment.scheduledStartTime]
  );

  const queuePosition = parseInt(queueResult.rows[0].count, 10);

  return {
    appointment,
    queuePosition,
    doctor: {
      fullName: doctorResult.rows[0]?.full_name || 'Unknown',
      specialty: doctorResult.rows[0]?.specialty || 'Unknown',
    },
  };
}

/**
 * Update appointment status.
 * DOCTOR owns the appointment's doctorId (or actor is STAFF).
 */
export async function updateAppointmentStatus(
  appointmentId: string,
  status: string,
  actor: { role: 'PATIENT' | 'STAFF'; userId?: string }
): Promise<any> {
  let doctorId = '';
  let updatedAppointment: any = null;

  await withTransaction(async (client) => {
    // Fetch appointment with doctor info
    const appResult = await client.query(
      `SELECT a.*, d.id as doctor_id FROM appointments a JOIN doctors d ON a.doctor_id = d.id WHERE a.id = $1`,
      [appointmentId]
    );

    if (appResult.rows.length === 0) {
      throw new NotFoundError('Appointment not found');
    }

    const appointment = appResult.rows[0];
    doctorId = appointment.doctor_id;

    // Verify ownership: DOCTOR owns the appointment's doctorId, or actor is STAFF
    if (actor.role !== 'STAFF' && appointment.doctor_id !== actor.userId) {
      throw new ForbiddenError('Not authorized to update this appointment');
    }

    // Update status
    const updateResult = await client.query(
      `UPDATE appointments SET status = $1 WHERE id = $2 RETURNING *`,
      [status, appointmentId]
    );
    const dbRow = updateResult.rows[0];
    updatedAppointment = {
      id: dbRow.id,
      doctorId: dbRow.doctor_id,
      slotId: dbRow.slot_id,
      patientName: dbRow.patient_name,
      patientPhone: dbRow.patient_phone,
      reasonText: dbRow.reason_text,
      status: dbRow.status as AppointmentStatus,
      scheduledStartTime: dbRow.scheduled_start_time,
      expectedStartTime: dbRow.expected_start_time,
      cumulativeDelayMin: dbRow.cumulative_delay_min,
      smsOptIn: dbRow.sms_opt_in,
      bookingToken: dbRow.booking_token,
    };

    // Free slot if cancelled via status update
    if (status === 'CANCELLED') {
      await client.query(
        `UPDATE doctor_slots SET is_available = TRUE WHERE id = $1`,
        [appointment.slot_id]
      );
    }

    // Insert audit log
    await client.query(
      `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, metadata_json)
       VALUES ($1, 'STATUS_UPDATED', 'appointment', $2, jsonb_build_object('new_status', $3::text))`,
      [toUuidOrNull(actor.userId), appointmentId, status]
    );
  });

  // Emit STATUS_UPDATED via SSE
  try {
    const statusEvent: QueueSseEvent = {
      eventId: uuidv4(),
      type: 'STATUS_UPDATED',
      timestamp: new Date().toISOString(),
      doctorId,
      payload: {
        appointmentId,
        status: status as AppointmentStatus | SummaryStatus,
      },
    };
    publishEvent(statusEvent);
  } catch (err) {
    console.error(`Failed to publish STATUS_UPDATED SSE for ${appointmentId}:`, err);
  }

  return updatedAppointment;
}