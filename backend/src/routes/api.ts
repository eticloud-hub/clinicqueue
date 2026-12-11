import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { authenticateJwt, optionalJwt, requireRole, signDemoToken } from '../middleware/auth.js';
import { createAppointment, getDoctors, getDoctorSlots, getAppointmentByToken, cancelAppointment, updateAppointmentStatus, getQueue as getQueueSvc, getActiveAppointmentByPhoneService } from '../services/bookingService.js';
import { applyDoctorDelay } from '../services/delayService.js';
import { getRecentNotifications } from '../services/notificationService.js';
import { twilioWebhookHandler } from '../services/twilioWebhookService.js';
import { publishEvent, registerClient } from '../services/eventBus.js';
import type { AuthenticatedRequest } from '../middleware/auth.js';
import type { UserRole, AppointmentStatus } from '../types/contract.js';
import { AppError, NotFoundError, ForbiddenError } from '../utils/errors.js';

const router = Router();

// ===== Zod Validation Schemas =====

const demoLoginSchema = z.object({
  id: z.string().min(1).optional(),
  role: z.enum(['PATIENT', 'DOCTOR', 'STAFF']),
  doctorId: z.string().optional(),
});

function normalizePhoneInput(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const cleaned = value.trim().replace(/[\s\-()]/g, '');
  if (/^\d{10}$/.test(cleaned)) {
    return `+91${cleaned}`;
  }
  return cleaned;
}

const e164PhoneSchema = z.preprocess(
  normalizePhoneInput,
  z.string().regex(/^\+[1-9]\d{7,14}$/, 'Phone number must be valid E.164 or 10-digit Indian mobile number')
);

const bookAppointmentSchema = z.object({
  doctorId: z.string().min(1),
  slotId: z.string().min(1),
  patientName: z.string().min(1).max(100),
  patientPhone: e164PhoneSchema,
  reasonText: z.string().min(1).max(500),
  smsOptIn: z.boolean().optional().default(true),
});

const cancelAppointmentSchema = z.object({
  appointmentId: z.string().min(1).optional(),
  bookingToken: z.string().optional(),
});

const updateStatusSchema = z.object({
  status: z.enum(['BOOKED', 'CHECKED_IN', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'NO_SHOW']),
});

const applyDelaySchema = z.object({
  delayMinutes: z.number().int().min(1).max(120),
});

const queueQuerySchema = z.object({
  doctorId: z.string().optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

const slotsQuerySchema = z
  .object({
    doctorId: z.string().min(1).optional(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  })
  .refine((data) => Boolean(data.doctorId || data.date), {
    message: 'Either doctorId or date query parameter is required',
  });

const statusQuerySchema = z.object({
  phone: e164PhoneSchema,
});

const notificationsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).optional().default(50),
});

// ===== Helper middleware =====

function validate(schema: z.ZodSchema) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Validation failed',
        issues: result.error.issues.map(issue => ({
          path: issue.path.join('.'),
          message: issue.message,
          code: issue.code,
        })),
      });
      return;
    }
    req.body = result.data;
    next();
  };
}

function validateQuery(schema: z.ZodSchema) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.query);
    if (!result.success) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Validation failed',
        issues: result.error.issues.map(issue => ({
          path: issue.path.join('.'),
          message: issue.message,
          code: issue.code,
        })),
      });
      return;
    }
    // Express req.query is read-only, store validated data on req.validatedQuery
    (req as any).validatedQuery = result.data;
    next();
  };
}

// ===== PUBLIC ROUTES (no auth required) =====

// GET /api/v1/health
router.get('/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// POST /api/v1/auth/demo-login
router.post('/auth/demo-login', validate(demoLoginSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id, role, doctorId } = req.body as {
      id?: string;
      role: UserRole;
      doctorId?: string;
    };

    if (role === 'DOCTOR') {
      const targetDoctorId = doctorId || 'doc_01';
      const { pool } = await import('../config/db.js');
      const doctorResult = await pool.query(
        `SELECT d.id, d.user_id, d.full_name, u.email
         FROM doctors d
         JOIN users u ON d.user_id = u.id
         WHERE d.id = $1`,
        [targetDoctorId]
      );

      if (doctorResult.rows.length > 0) {
        const docRow = doctorResult.rows[0];
        const user = {
          id: docRow.user_id as string,
          email: docRow.email as string,
          role: 'DOCTOR' as UserRole,
          fullName: docRow.full_name as string,
          doctorId: docRow.id as string,
        };
        const token = signDemoToken(user);
        res.json({ token, user });
        return;
      }

      if (!doctorId && id) {
        const fallbackUser = {
          id,
          email: `${id}@clinicqueue.example`,
          role,
          fullName: 'Demo Doctor',
          doctorId: targetDoctorId,
        };
        const token = signDemoToken(fallbackUser);
        res.json({ token, user: fallbackUser });
        return;
      }

      throw new NotFoundError(`Doctor not found: ${targetDoctorId}`);
    }

    const resolvedId =
      id || (role === 'STAFF' ? 'usr_staff_01' : 'usr_patient_01');
    const user: any = {
      id: resolvedId,
      email: `${resolvedId}@clinicqueue.example`,
      role,
      fullName: role === 'STAFF' ? 'Front Desk Coordinator' : 'Demo User',
      phone: undefined,
      doctorId,
    };
    const token = signDemoToken(user);
    res.json({ token, user });
  } catch (err) {
    next(err);
  }
});

// ===== PATIENT ROUTES (optional JWT for tracking) =====

// GET /api/v1/doctors
router.get('/doctors', optionalJwt, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const doctors = await getDoctors();
    res.json({ doctors });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/doctors/:id/slots
router.get('/doctors/:id/slots', optionalJwt, validateQuery(slotsQuerySchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const doctorIdParam = Array.isArray(id) ? id[0] : id;
    if (!doctorIdParam) {
      throw new AppError('Doctor ID required', 400, 'VALIDATION_ERROR');
    }
    const { doctorId, date } = (req as any).validatedQuery as {
      doctorId?: string;
      date?: string;
    };
    // If doctorId provided in query, verify it matches the path param
    if (doctorId && doctorId !== doctorIdParam) {
      throw new AppError('Doctor ID mismatch', 400, 'VALIDATION_ERROR');
    }
    const today = new Date().toISOString().split('T')[0] || '2026-12-08';
    const slots = await getDoctorSlots(doctorIdParam, date ?? today);
    res.json({ slots });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/appointments
router.post('/appointments', optionalJwt, validate(bookAppointmentSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { doctorId, slotId, patientName, patientPhone, reasonText, smsOptIn } = req.body;
    const result = await createAppointment({
      doctorId,
      slotId,
      patientName,
      patientPhone,
      reasonText,
      smsOptIn,
    });
    res.status(201).json({ appointment: result.appointment, bookingToken: result.bookingToken });
  } catch (err: any) {
    if (err.message.includes('Slot conflict') || err.message.includes('no longer available')) {
      res.status(409).json({ error: 'SLOT_CONFLICT', message: err.message });
    } else if (err.message.includes('not found')) {
      res.status(404).json({ error: 'NOT_FOUND', message: err.message });
    } else {
      next(err);
    }
  }
});

// GET /api/v1/appointments/track/:bookingToken
router.get('/appointments/track/:bookingToken', optionalJwt, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { bookingToken } = req.params;
    const tokenStr = Array.isArray(bookingToken) ? bookingToken[0] : bookingToken;
    if (!tokenStr) {
      throw new AppError('Booking token required', 400, 'VALIDATION_ERROR');
    }
    const result = await getAppointmentByToken(tokenStr);
    res.json({ appointment: result.appointment, queuePosition: result.queuePosition });
  } catch (err: any) {
    if (err.message.includes('not found')) {
      res.status(404).json({ error: 'NOT_FOUND', message: err.message });
    } else {
      next(err);
    }
  }
});

// ===== AUTHENTICATED PATIENT ROUTES (require JWT) =====

// PATCH /api/v1/appointments/:id/status (PATIENT can only CANCEL)
router.patch('/appointments/:id/status', authenticateJwt, requireRole('PATIENT', 'DOCTOR', 'STAFF'), validate(updateStatusSchema), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const appointmentId = Array.isArray(id) ? id[0] : id;
    if (!appointmentId) {
      throw new AppError('Appointment ID required', 400, 'VALIDATION_ERROR');
    }
    const { status } = req.body;
    const user = req.user!;
    const userId = user.id;
    const role = user.role;

    // Patients can only cancel their own appointments
    if (role === 'PATIENT' && status !== 'CANCELLED') {
      throw new ForbiddenError('Patients can only cancel appointments');
    }

    // updateAppointmentStatus expects role: 'PATIENT' | 'STAFF'
    let actorRole: 'PATIENT' | 'STAFF';
    if (role === 'DOCTOR') {
      actorRole = 'STAFF';
    } else {
      actorRole = role as 'PATIENT' | 'STAFF';
    }
    const updatedAppointment = await updateAppointmentStatus(appointmentId, status, {
      role: actorRole,
      userId,
    });
    res.json({
      appointment: updatedAppointment,
      success: true,
      message: `Appointment status updated to ${status}`,
    });
  } catch (err: any) {
    if (err.message.includes('not found')) {
      res.status(404).json({ error: 'NOT_FOUND', message: err.message });
    } else if (err.message.includes('Forbidden') || err.message.includes('Unauthorized')) {
      res.status(403).json({ error: 'FORBIDDEN', message: err.message });
    } else {
      next(err);
    }
  }
});

// DELETE /api/v1/appointments/:id (requires booking token for PATIENT)
router.delete('/appointments/:id', authenticateJwt, requireRole('PATIENT', 'DOCTOR', 'STAFF'), validate(cancelAppointmentSchema), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const appointmentId = Array.isArray(id) ? id[0] : id;
    if (!appointmentId) {
      throw new AppError('Appointment ID required', 400, 'VALIDATION_ERROR');
    }
    const { bookingToken } = req.body;
    const user = req.user!;
    const role = user.role;
    const userId = user.id;

    // PATIENT must provide booking token, STAFF/DOCTOR don't need it
    if (role === 'PATIENT' && !bookingToken) {
      throw new ForbiddenError('Booking token required for patient cancellation');
    }

    // Map DOCTOR role to STAFF for the service (service only accepts PATIENT | STAFF)
    let actorRole: 'PATIENT' | 'STAFF';
    if (role === 'DOCTOR') {
      actorRole = 'STAFF';
    } else {
      actorRole = role as 'PATIENT' | 'STAFF';
    }

    await cancelAppointment(appointmentId, actorRole, userId, bookingToken);
    res.json({ success: true, message: 'Appointment cancelled' });
  } catch (err: any) {
    if (err.message.includes('Invalid or missing booking token')) {
      res.status(403).json({ error: 'FORBIDDEN', message: err.message });
    } else if (err.message.includes('not found')) {
      res.status(404).json({ error: 'NOT_FOUND', message: err.message });
    } else {
      next(err);
    }
  }
});

// ===== STAFF/DOCTOR ROUTES =====

// GET /api/v1/queue
router.get('/queue', authenticateJwt, requireRole('DOCTOR', 'STAFF'), validateQuery(queueQuerySchema), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const { doctorId, date } = (req as any).validatedQuery as {
      doctorId?: string;
      date?: string;
    };
    // If DOCTOR, restrict to their own queue
    if (req.user!.role === 'DOCTOR' && doctorId && doctorId !== req.user!.doctorId) {
      throw new ForbiddenError('Doctors can only view their own queue');
    }
    const queueDate = date ?? '2026-12-08';
    const queue = await getQueueSvc(
      doctorId ?? (req.user!.role === 'DOCTOR' ? req.user!.doctorId : undefined),
      queueDate
    );
    res.json({ queue });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/doctors/:id/delay
router.post('/doctors/:id/delay', authenticateJwt, requireRole('DOCTOR', 'STAFF'), validate(applyDelaySchema), async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const doctorId = Array.isArray(id) ? id[0] : id;
    if (!doctorId) {
      throw new AppError('Doctor ID required', 400, 'VALIDATION_ERROR');
    }
    const { delayMinutes } = req.body;
    const user = req.user!;

    const result = await applyDoctorDelay(doctorId, delayMinutes, {
      role: user.role as 'PATIENT' | 'DOCTOR' | 'STAFF',
      userId: user.id,
      doctorId: user.doctorId,
    });

    res.json({
      delayEvent: result.delayEvent,
      affectedCount: result.affectedCount,
      updatedAppointments: result.updatedAppointments,
    });
  } catch (err: any) {
    if (err.message.includes('not found')) {
      res.status(404).json({ error: 'NOT_FOUND', message: err.message });
    } else if (err.message.includes('Forbidden') || err.message.includes('Unauthorized')) {
      res.status(403).json({ error: 'FORBIDDEN', message: err.message });
    } else {
      next(err);
    }
  }
});

// ===== STAFF ONLY ROUTES =====

// GET /api/v1/notifications
router.get('/notifications', authenticateJwt, requireRole('STAFF'), validateQuery(notificationsQuerySchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { limit } = (req as any).validatedQuery as { limit?: number };
    const notifications = await getRecentNotifications(limit ?? 50);
    res.json({ notifications });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/webhooks/twilio (no auth - inbound from Twilio)
router.post('/webhooks/twilio', twilioWebhookHandler);

// GET /api/v1/events/stream (SSE endpoint)
router.get('/events/stream', optionalJwt, (req: Request, res: Response) => {
  // Extract token from query string for authentication
  const token = (Array.isArray(req.query.token) ? req.query.token[0] : req.query.token) as string | undefined;
  const user = (req as AuthenticatedRequest).user;

  // Determine subscription scope based on role
  let scope: 'clinic' | 'doctor' | 'booking' = 'clinic';
  let scopeId: string | undefined;

  if (user) {
    if (user.role === 'STAFF') {
      scope = 'clinic';
    } else if (user.role === 'DOCTOR') {
      scope = 'doctor';
      scopeId = user.doctorId;
    } else if (user.role === 'PATIENT') {
      // For PATIENT, they might be tracking a specific booking
      scope = 'booking';
      scopeId = token;
    }
  }

  // Register client with event bus (handles headers, heartbeat, and close cleanup)
  registerClient(res, scope, scopeId ?? 'clinic');
});

// POST /api/v1/demo/reset (admin/testing only - requires STAFF)
router.post('/demo/reset', authenticateJwt, requireRole('STAFF'), async (_req: Request, res: Response, next: NextFunction) => {
  try {
    // Reset mock database if in test mode
    if (process.env.NODE_ENV === 'test' && globalThis.__MOCK_POOL__) {
      const mockDbModule = '../../scripts/mock-db.js';
      const { resetMockDb } = (await import(mockDbModule)) as {
        resetMockDb: () => void;
      };
      resetMockDb();
    }

    const { resetAndSeedDatabase } = await import('../db/seed.js');
    await resetAndSeedDatabase();

    res.json({
      reset: true,
      seededCount: 8,
      success: true,
      message: 'Demo data reset complete',
    });
  } catch (err) {
    next(err);
  }
});

export { router as apiRoutes };