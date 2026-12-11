import { pool } from '../config/db.js';
import { env } from '../config/env.js';
import type { Appointment, Doctor, AppointmentStatus } from '../types/contract.js';
import { createAppointment } from './bookingService.js';
import { NotFoundError } from '../utils/errors.js';
import type { Request, Response } from 'express';

interface TwilioIncomingMessage {
  From: string;
  Body: string;
  To?: string;
  MessageSid?: string;
  MessageStatus?: string;
  [key: string]: string | number | boolean | undefined;
}

const LOG_LEVEL = env.NODE_ENV === 'production' ? 'info' : 'debug';

function log(message: string): void {
  if (LOG_LEVEL === 'debug') {
    console.log(`[TwilioWebhook] ${message}`);
  }
}

/**
 * Format the current date as YYYY-MM-DD for the current day in server timezone.
 */
function getTodayDate(): string {
  const now = new Date();
  return now.toISOString().split('T')[0] ?? '';
}

interface AvailableSlot {
  slotId: string;
  doctorId: string;
  doctorName: string;
  specialty: string;
  slotTime: string;
}

/**
 * Query next 3 available slots across all doctors, ordered by scheduled start time.
 */
async function getAvailableSlots(limit = 3): Promise<AvailableSlot[]> {
  const today = getTodayDate();

  const result = await pool.query(`
    SELECT ds.id as slot_id, ds.doctor_id, d.full_name as doctor_name, d.specialty, ds.slot_start_time
    FROM doctor_slots ds
    JOIN doctors d ON ds.doctor_id = d.id
    WHERE ds.slot_date::text = $1 AND ds.is_available = TRUE
    ORDER BY ds.slot_start_time ASC
    LIMIT $2
  `, [today, limit]);

  return result.rows.map((row: any) => ({
    slotId: row.slot_id,
    doctorId: row.doctor_id,
    doctorName: row.doctor_name,
    specialty: row.specialty,
    slotTime: new Date(row.slot_start_time).toLocaleTimeString('en-US', { hour12: false }),
  }));
}

/**
 * Format slots as a numbered reply list.
 */
function formatSlotsReply(slots: AvailableSlot[]): string {
  if (slots.length === 0) {
    return 'No slots available today. Please check tomorrow.';
  }

  const lines = slots.map((slot, index) => {
    return `${index + 1}. ${slot.doctorName} (${slot.specialty}) @ ${slot.slotTime}`;
  });

  return `Available slots:\n${lines.join('\n')}\nReply: BOOK <number> to book.`;
}

/**
 * Find active appointment for a phone number on the current day.
 */
async function getActiveAppointmentByPhone(phone: string): Promise<{ appointment: Appointment; queuePosition: number; doctor: Pick<Doctor, 'fullName' | 'specialty'> } | null> {
  const today = getTodayDate();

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
  const appointment: Appointment = {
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
 * Format appointment ID for user-friendly display.
 */
function formatAppointmentId(appointmentId: string): string {
  return appointmentId.toUpperCase();
}

/**
 * Handle Twilio webhook request and return SMS reply.
 * Parses case-insensitive commands: SLOTS, BOOK <n>, STATUS, CANCEL.
 */
export async function handleTwilioWebhook(req: TwilioIncomingMessage): Promise<string> {
  const body = (req.Body || '').trim().toLowerCase();
  const fromPhone: string = req.From ?? '';

  log(`Processing webhook from ${fromPhone}: "${body}"`);

  // Parse command parts
  const parts = body.split(/\s+/);
  const command = (parts[0] ?? '').toUpperCase();

  try {
    switch (command) {
      case 'SLOTS': {
        const slots = await getAvailableSlots(3);
        return formatSlotsReply(slots);
      }

      case 'BOOK': {
        const optionNumber = parseInt(parts[1] ?? '', 10);
        if (!Number.isInteger(optionNumber) || optionNumber < 1 || optionNumber > 3) {
          return 'Invalid option. Reply: BOOK <1-3> (e.g., BOOK 1)';
        }

        // Get slots and select the one at the specified option
        const slots = await getAvailableSlots(3);
        if (slots.length === 0 || optionNumber > slots.length) {
          return `No slots available today. Reply SLOTS to see options.`;
        }

        const selectedSlot = slots[optionNumber - 1];
        if (!selectedSlot) {
          return `No slots available today. Reply SLOTS to see options.`;
        }

        // Book the appointment
        const bookingResult = await createAppointment({
          doctorId: selectedSlot.doctorId,
          slotId: selectedSlot.slotId,
          patientName: 'SMS Patient', // Default name from SMS
          patientPhone: fromPhone,
          reasonText: 'SMS booking',
          smsOptIn: true,
        });

        const trackerUrl = `${env.FRONTEND_URL}/track/${bookingResult.bookingToken}`;
        return `Confirmed! Appointment ${formatAppointmentId(bookingResult.appointment.id)} with ${selectedSlot.doctorName}. Tracker: ${trackerUrl}`;
      }

      case 'STATUS': {
        const active = await getActiveAppointmentByPhone(fromPhone);
        if (!active) {
          return 'No active appointment found today.';
        }

        const expectedTime = new Date(active.appointment.expectedStartTime).toLocaleTimeString('en-US', { hour12: false });
        return `Status: ${active.appointment.status}. Expected time: ${expectedTime}. Queue position: ${active.queuePosition + 1}`;
      }

      case 'CANCEL': {
        const active = await getActiveAppointmentByPhone(fromPhone);
        if (!active) {
          return 'No active appointment to cancel.';
        }

        await withTransaction(async (client) => {
          const appResult = await client.query(
            `SELECT a.id, a.slot_id FROM appointments a
             WHERE a.patient_phone = $1 AND a.scheduled_start_time::date = $2::date`,
            [fromPhone, getTodayDate()]
          );

          if (appResult.rows.length === 0) {
            throw new NotFoundError('Appointment not found');
          }

          const appointmentId = appResult.rows[0].id;
          const slotId = appResult.rows[0].slot_id;

          // Update status to CANCELLED
          await client.query(
            `UPDATE appointments SET status = 'CANCELLED' WHERE id = $1`,
            [appointmentId]
          );

          // Set doctor_slots.is_available = TRUE
          await client.query(
            `UPDATE doctor_slots SET is_available = TRUE WHERE id = $1`,
            [slotId]
          );
        });

        return 'Your appointment has been cancelled.';
      }

      default: {
        return 'Commands: SLOTS, BOOK <1-3>, STATUS, CANCEL';
      }
    }
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    log(`Error processing webhook: ${errMsg}`);
    return 'Sorry, an error occurred. Please try again.';
  }
}

/**
 * Express.js route handler for Twilio webhook.
 */
export async function twilioWebhookHandler(req: Request, res: Response): Promise<void> {
  const body = req.body;

  let reply = 'Sorry, an error occurred.';
  try {
    reply = await handleTwilioWebhook(body);
  } catch (err) {
    log(`Error in webhook handler: ${err}`);
  }

  // Send Twilio MMS response
  res.type('text/xml');
  res.send(`<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Message>${reply}</Message>
</Response>`);
}