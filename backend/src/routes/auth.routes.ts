import { Router, Request, Response } from 'express';
import { signDemoToken, authenticateJwt, optionalJwt } from '../middleware/auth.js';
import { User } from '../types/contract.js';

const router = Router();

// POST /api/auth/signin - demo signin with JWT token
router.post('/signin', (req: Request, res: Response) => {
  const { id, role, doctorId } = req.body as { id: string; role: string; doctorId?: string };
  if (!id || !role) {
    res.status(400).json({ error: 'Missing required fields: id, role' });
    return;
  }
  const user: User = {
    id,
    email: `${id}@clinicqueue.example`,
    role: role as 'PATIENT' | 'DOCTOR' | 'STAFF',
    fullName: 'Demo User',
    phone: undefined,
    doctorId,
  };
  const token = signDemoToken(user);
  res.json({ token, user });
});

// GET /api/auth/me - get current user (optional JWT)
router.get('/me', optionalJwt, (req: Request, res: Response) => {
  if ((req as any).user) {
    const { id, role, doctorId, fullName } = (req as any).user;
    res.json({ id, role, doctorId, fullName });
  } else {
    res.json({ id: null, role: null, doctorId: null, fullName: null });
  }
});

export { router as authRoutes };