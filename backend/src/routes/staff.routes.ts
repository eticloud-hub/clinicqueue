import { Router, Request, Response } from 'express';
import { authenticateJwt, requireRole } from '../middleware/auth.js';
import { getQueue as getQueueSvc, cancelAppointment, updateAppointmentStatus, getAppointmentByToken, getActiveAppointmentByPhoneService } from '../services/bookingService.js';
import type { AuthenticatedRequest } from '../middleware/auth.js';

const router = Router();

// GET /api/staff/queue - get all queue appointments (require STAFF)
router.get('/queue', authenticateJwt, requireRole('STAFF'), async (req: Request, res: Response) => {
  try {
    const { doctorId } = req.query;
    const queue = await getQueueSvc(doctorId as string | undefined);
    res.json({ queue });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch queue' });
  }
});

// GET /api/staff/appointments - get all appointments (require STAFF)
router.get('/appointments', authenticateJwt, requireRole('STAFF'), async (req: Request, res: Response) => {
  try {
    const { doctorId, status } = req.query;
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

    if (status) {
      paramCount++;
      if (paramCount > 1) query += ` AND`;
      query += ` AND a.status = $${paramCount}`;
      params.push(status);
    }

    query += ` ORDER BY a.scheduled_start_time ASC`;
    const result = await pool.query(query, params);
    res.json({ appointments: result.rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch appointments' });
  }
});

// POST /api/staff/cancel - cancel appointment (require STAFF)
router.post('/cancel', authenticateJwt, requireRole('STAFF'), async (req: Request, res: Response) => {
  try {
    const { appointmentId } = req.body;
    if (!appointmentId) {
      res.status(400).json({ error: 'Missing appointmentId' });
      return;
    }
    const user = (req as AuthenticatedRequest).user;
    const userId = user?.id;
    await cancelAppointment(appointmentId, 'STAFF', userId);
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

// GET /api/staff/appointment/:token - get appointment by booking token (require STAFF)
router.get('/appointment/:token', authenticateJwt, requireRole('STAFF'), async (req: Request, res: Response) => {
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

export { router as staffRoutes };