import { v4 as uuidv4 } from 'uuid';
import type {
  QueueSseEvent,
  QueueSsePayload,
  QueueDelayUpdate,
  AppointmentStatus,
} from '../types/contract.js';
import { publishEvent } from './eventBus.js';
import { pool } from '../config/db.js';
import { ForbiddenError, NotFoundError } from '../utils/errors.js';
import { serializeDelayEvent } from '../utils/serializers.js';
import { sendDelayAlerts } from './notificationService.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function toUuidOrNull(value?: string): string | null {
  if (!value) return null;
  return UUID_REGEX.test(value) ? value : null;
}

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
 * Apply a delay to all appointments for a doctor.
 * Validates the actor is authorized, inserts delay event,
 * updates appointments, emits SSE, and sends notifications.
 */
export async function applyDoctorDelay(
  doctorId: string,
  delayMinutes: number,
  actorUser: { role: 'PATIENT' | 'DOCTOR' | 'STAFF'; userId: string; doctorId?: string }
): Promise<{
  delayEvent: {
    id: string;
    doctorId: string;
    delayMinutes: number;
    triggeredBy: string | null;
    createdAt: string;
  };
  affectedCount: number;
  updatedAppointments: QueueDelayUpdate[];
}> {
  if (!Number.isInteger(delayMinutes) || delayMinutes < 1 || delayMinutes > 120) {
    throw new ForbiddenError('Delay must be an integer between 1 and 120 minutes');
  }

  if (actorUser.role === 'PATIENT') {
    throw new ForbiddenError('Only STAFF or DOCTOR can apply delays');
  }

  const actorDoctorId = actorUser.doctorId ?? actorUser.userId;
  if (actorUser.role === 'DOCTOR' && actorDoctorId !== doctorId) {
    throw new ForbiddenError('Doctor can only apply delays to their own appointments');
  }

  const actorUuid = toUuidOrNull(actorUser.userId);

  const result = await withTransaction(async (client) => {
    const doctorResult = await client.query(
      `SELECT id FROM doctors WHERE id = $1`,
      [doctorId]
    );

    if (doctorResult.rows.length === 0) {
      throw new NotFoundError('Doctor not found');
    }

    // Insert row into delay_events matching 001_init.sql (id UUID default, triggered_by UUID)
    const delayInsertResult = await client.query(
      `INSERT INTO delay_events (doctor_id, delay_minutes, triggered_by, created_at)
       VALUES ($1, $2, $3, now())
       RETURNING id, doctor_id, delay_minutes, triggered_by, created_at`,
      [doctorId, delayMinutes, actorUuid]
    );

    // Execute UPDATE appointments - only BOOKED and CHECKED_IN statuses
    const updateResult = await client.query(
      `UPDATE appointments
       SET expected_start_time = expected_start_time + ($1 * INTERVAL '1 minute'),
           cumulative_delay_min = cumulative_delay_min + $1
       WHERE doctor_id = $2
         AND status IN ('BOOKED', 'CHECKED_IN')
       RETURNING id, doctor_id, slot_id, patient_name, patient_phone, reason_text, status,
                 scheduled_start_time, expected_start_time, cumulative_delay_min, sms_opt_in, booking_token`,
      [delayMinutes, doctorId]
    );

    // Write audit log for DELAY_APPLIED
    await client.query(
      `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, metadata_json)
       VALUES ($1, 'DELAY_APPLIED', 'doctors', $2, jsonb_build_object('delay_minutes', $3::int, 'affected_count', $4::int))`,
      [actorUuid, doctorId, delayMinutes, updateResult.rows.length]
    );

    return {
      delayEventRow: delayInsertResult.rows[0],
      updatedRows: updateResult.rows,
    };
  });

  const updatedAppointments: QueueDelayUpdate[] = result.updatedRows.map((row: any) => ({
    appointmentId: row.id,
    expectedStartTime: row.expected_start_time,
    cumulativeDelayMin: row.cumulative_delay_min,
    bookingToken: row.booking_token,
  }));

  const doctorResult = await pool.query(
    `SELECT full_name as doctor_name, specialty FROM doctors WHERE id = $1`,
    [doctorId]
  );

  const fullAppointments = result.updatedRows.map((row: any) => ({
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
    doctorName: doctorResult.rows[0]?.doctor_name || '',
    specialty: doctorResult.rows[0]?.specialty || '',
  }));

  try {
    const delayEvent: QueueSseEvent = {
      eventId: uuidv4(),
      type: 'DELAY_APPLIED',
      timestamp: new Date().toISOString(),
      doctorId,
      payload: {
        updatedAppointments,
        delayMinutes,
      } as QueueSsePayload,
    };
    publishEvent(delayEvent);
  } catch (err) {
    console.error(`Failed to publish DELAY_APPLIED SSE for ${doctorId}:`, err);
  }

  try {
    void sendDelayAlerts(fullAppointments).catch((err) => {
      console.error(`Failed to send delay alerts for ${doctorId}:`, err);
    });
  } catch (err) {
    console.error(`Failed to launch delay alerts for ${doctorId}:`, err);
  }

  return {
    delayEvent: serializeDelayEvent(result.delayEventRow),
    affectedCount: result.updatedRows.length,
    updatedAppointments,
  };
}
