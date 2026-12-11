import { Router, Request, Response } from 'express';
import { authenticateJwt, requireRole } from '../middleware/auth.js';
import { getDoctors, getDoctorSlots, createAppointment, cancelAppointment, updateAppointmentStatus, getAppointmentByToken as getAppointmentByTokenSvc, getActiveAppointmentByPhoneService, getQueueService } from '../services/bookingService.js';
import type { AuthenticatedRequest } from '../middleware/auth.js';
import { UserRole } from '../types/contract.js';

const router = Router();

// GET /api/doctor - list all doctors (require DOCTOR or STAFF)
router.get('/', authenticateJwt, requireRole('DOCTOR', 'STAFF'), async (req: Request, res: Response) => {
  try {
    const doctors = await getDoctors();
    res.json({ doctors });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch doctors' });
  }
});

// GET /api/doctor/slots - get available slots for a doctor
router.get('/slots', authenticateJwt, requireRole('DOCTOR', 'STAFF'), async (req: Request, res: Response) => {
  try {
    const { doctorId } = req.query;
    if (!doctorId || typeof doctorId !== 'string') {
      res.status(400).json({ error: 'Missing doctorId query parameter' });
      return;
    }
    const slots = await getDoctorSlotsService(doctorId);
    res.json({ slots });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch slots' });
  }
});

async function getDoctorSlotsService(doctorId: string) {
  const { pool } = await import('../config/db.js');
  const today = new Date().toISOString().split('T')[0];
  const result = await pool.query(`
    SELECT ds.id as slot_id, ds.slot_start_time, ds.is_available
    FROM doctor_slots ds
    WHERE ds.doctor_id = $1 AND ds.slot_date = $2 AND ds.is_available = TRUE
    ORDER BY ds.slot_start_time ASC
  `, [doctorId, today]);
  return result.rows.map((row: any) => ({
    slotId: row.slot_id,
    slotTime: new Date(row.slot_start_time).toLocaleTimeString('en-US', { hour12: false }),
    isAvailable: row.is_available,
  }));
}

// POST /api/doctor/book - create appointment (require DOCTOR or STAFF)
router.post('/book', authenticateJwt, requireRole('DOCTOR', 'STAFF'), async (req: Request, res: Response) => {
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

// GET /api/doctor/status - get patient's appointment status (require DOCTOR or STAFF)
router.get('/status', authenticateJwt, requireRole('DOCTOR', 'STAFF'), async (req: Request, res: Response) => {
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

// GET /api/doctor/queue - get queue appointments (require DOCTOR or STAFF)
router.get('/queue', authenticateJwt, requireRole('DOCTOR', 'STAFF'), async (req: Request, res: Response) => {
  try {
    const { doctorId } = req.query;
    const queue = await getQueueService(doctorId as string | undefined);
    res.json({ queue });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch queue' });
  }
});

// POST /api/doctor/cancel - cancel appointment (require STAFF)
router.post('/cancel', authenticateJwt, requireRole('STAFF'), async (req: Request, res: Response) => {
  try {
    const { appointmentId } = req.body;
    if (!appointmentId) {
      res.status(400).json({ error: 'Missing appointmentId' });
      return;
    }
    const user = (req as AuthenticatedRequest).user;
    const role = user?.role;
    const userId = user?.id;
    if (!role) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    await cancelAppointment(appointmentId, role as 'PATIENT' | 'STAFF', userId);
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

// GET /api/doctor/appointment/:token - get appointment by booking token (require DOCTOR or STAFF)
router.get('/appointment/:token', authenticateJwt, requireRole('DOCTOR', 'STAFF'), async (req: Request, res: Response) => {
  try {
    const { token } = req.params;
    const tokenStr = Array.isArray(token) ? token[0] : token;
    const result = await getAppointmentByTokenService(tokenStr!);
    res.json({ appointment: result.appointment, queuePosition: result.queuePosition });
  } catch (err: any) {
    if (err.message.includes('not found')) {
      res.status(404).json({ error: err.message });
    } else {
      res.status(500).json({ error: err.message });
    }
  }
});

async function getAppointmentByTokenService(bookingToken: string) {
  const { pool } = await import('../config/db.js');
  const result = await pool.query(
    `SELECT a.id, a.doctor_id, a.slot_id, a.patient_name, a.patient_phone, a.reason_text, a.status,
             a.scheduled_start_time, a.expected_start_time, a.cumulative_delay_min, a.booking_token,
             d.full_name as doctorName, d.specialty
     FROM appointments a
     JOIN doctors d ON a.doctor_id = d.id
     WHERE a.booking_token = $1`,
    [bookingToken]
  );

  if (result.rows.length === 0) {
    throw new Error('Appointment not found');
  }

  const row = result.rows[0];
  const appointment = {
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
  };

  // Calculate queue position
  const queueResult = await pool.query(
    `SELECT COUNT(*) as count FROM appointments
     WHERE doctor_id = $1
       AND status IN ('BOOKED', 'CHECKED_IN', 'IN_PROGRESS')
       AND scheduled_start_time < $2`,
    [appointment.doctorId, appointment.scheduledStartTime]
  );

  const queuePosition = parseInt(queueResult.rows[0].count, 10);

  return { appointment, queuePosition };
}

export { router as doctorRoutes };