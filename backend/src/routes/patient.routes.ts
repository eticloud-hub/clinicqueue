import { Router, Request, Response } from 'express';
import { optionalJwt, authenticateJwt } from '../middleware/auth.js';
import { createAppointment, getAppointmentByToken, cancelAppointment, getQueue as getQueueSvc } from '../services/bookingService.js';
import { UserRole } from '../types/contract.js';
import type { AuthenticatedRequest } from '../middleware/auth.js';

const router = Router();

// GET /api/patient/slots - get available slots (optional JWT for SSE polling)
router.get('/slots', optionalJwt, async (req: Request, res: Response) => {
  try {
    const slots = await getAvailableSlotsService(3);
    res.json({ slots });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch slots' });
  }
});

async function getAvailableSlotsService(limit = 3) {
  const { pool } = await import('../config/db.js');
  const result = await pool.query(`
    SELECT ds.id as slot_id, ds.doctor_id, d.full_name as doctor_name, d.specialty, ds.slot_start_time
    FROM doctor_slots ds
    JOIN doctors d ON ds.doctor_id = d.id
    WHERE ds.slot_date = CURRENT_DATE AND ds.is_available = TRUE
    ORDER BY ds.slot_start_time ASC
    LIMIT $1
  `, [limit]);
  return result.rows.map((row: any) => ({
    slotId: row.slot_id,
    doctorId: row.doctor_id,
    doctorName: row.doctor_name,
    specialty: row.specialty,
    slotTime: new Date(row.slot_start_time).toLocaleTimeString('en-US', { hour12: false }),
  }));
}

// POST /api/patient/book - book an appointment
router.post('/book', optionalJwt, async (req: Request, res: Response) => {
  try {
    const { doctorId, slotId, patientName, patientPhone, reasonText, smsOptIn } = req.body;
    if (!doctorId || !slotId || !patientName || !patientPhone || !reasonText) {
      res.status(400).json({ error: 'Missing required fields' });
      return;
    }
    const result = await createAppointment({
      doctorId,
      slotId,
      patientName,
      patientPhone,
      reasonText,
      smsOptIn: smsOptIn ?? true,
    });
    res.status(201).json({ appointment: result.appointment, bookingToken: result.bookingToken });
  } catch (err: any) {
    if (err.message.includes('Slot conflict')) {
      res.status(409).json({ error: err.message });
    } else if (err.message.includes('not found')) {
      res.status(404).json({ error: err.message });
    } else {
      res.status(500).json({ error: err.message });
    }
  }
});

// GET /api/patient/status - get appointment status by phone (optional JWT)
router.get('/status', optionalJwt, async (req: Request, res: Response) => {
  try {
    const { phone } = req.query;
    if (!phone || typeof phone !== 'string') {
      res.status(400).json({ error: 'Missing phone query parameter' });
      return;
    }
    const active = await getActiveAppointmentByPhoneService(phone);
    if (!active) {
      res.json({ hasActive: false, status: 'No active appointment found today.' });
    } else {
      const { appointment, queuePosition, doctor } = active;
      res.json({
        hasActive: true,
        status: appointment.status,
        expectedStartTime: appointment.expectedStartTime,
        queuePosition: queuePosition + 1,
        doctorName: doctor.fullName,
        doctorSpecialty: doctor.specialty,
      });
    }
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch status' });
  }
});

async function getActiveAppointmentByPhoneService(phone: string) {
  const { pool } = await import('../config/db.js');
  const today = new Date().toISOString().split('T')[0];
  const result = await pool.query(`
    SELECT a.id, a.doctor_id, a.slot_id, a.patient_name, a.patient_phone, a.reason_text,
           a.status, a.scheduled_start_time, a.expected_start_time, a.cumulative_delay_min,
           a.sms_opt_in, a.booking_token
    FROM appointments a
    WHERE a.patient_phone = $1
      AND a.scheduled_start_time::date = $2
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

// GET /api/patient/queue - get queue appointments (optional JWT)
router.get('/queue', optionalJwt, async (req: Request, res: Response) => {
  try {
    const { doctorId } = req.query;
    const queue = await getQueueService(doctorId as string | undefined);
    res.json({ queue });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch queue' });
  }
});

async function getQueueService(doctorId?: string) {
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

// POST /api/patient/cancel - cancel appointment (requires booking token)
router.post('/cancel', optionalJwt, async (req: Request, res: Response) => {
  try {
    const { appointmentId, bookingToken } = req.body;
    if (!appointmentId) {
      res.status(400).json({ error: 'Missing appointmentId' });
      return;
    }
    const { role } = (req as AuthenticatedRequest).user || {};
    await cancelAppointment(appointmentId, role as 'PATIENT' | 'STAFF', undefined, bookingToken);
    res.json({ success: true, message: 'Appointment cancelled' });
  } catch (err: any) {
    if (err.message.includes('Invalid or missing booking token')) {
      res.status(403).json({ error: err.message });
    } else if (err.message.includes('not found')) {
      res.status(404).json({ error: err.message });
    } else {
      res.status(500).json({ error: err.message });
    }
  }
});

export { router as patientRoutes };