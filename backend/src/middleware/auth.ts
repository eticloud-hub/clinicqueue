import jwt from 'jsonwebtoken';
import type { Request, Response, NextFunction } from 'express';
import type { User } from '../types/contract.js';
import { ForbiddenError } from '../utils/errors.js';

const JWT_SECRET = process.env.JWT_SECRET ?? 'default-dev-jwt-secret-change-in-production';

export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    role: string;
    doctorId?: string;
    fullName: string;
  };
}

/**
 * Sign a demo HS256 JWT valid for 12 hours.
 * @param user The user object containing id, role, and optional doctorId
 */
export function signDemoToken(user: User): string {
  const payload = {
    sub: user.id,
    role: user.role,
    ...(user.doctorId && { doctorId: user.doctorId }),
  };

  return jwt.sign(payload, JWT_SECRET, {
    expiresIn: '12h',
    algorithm: 'HS256',
  });
}

/**
 * Express middleware: authenticate JWT token from Authorization Bearer header
 * or ?token= query parameter (for SSE EventSource requests).
 * Attaches req.user if valid, throws 401 if missing or invalid.
 */
export function authenticateJwt(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  let token = '';

  // Try Authorization header first
  const authHeader = req.headers['authorization'];
  if (authHeader && typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    token = authHeader.substring(7);
  }

  // Fall back to query parameter for EventSource requests
  if (!token && req.query && typeof req.query === 'object') {
    const queryToken = req.query.token as string | undefined;
    if (queryToken) {
      token = queryToken;
    }
  }

  if (!token) {
    res.status(401).json({ error: 'Unauthorized: No token provided' });
    return;
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET) as {
      sub: string;
      role: string;
      doctorId?: string | undefined;
    };

    req.user = {
      id: decoded.sub,
      role: decoded.role,
      doctorId: decoded.doctorId,
      fullName: '',  // fullName not in JWT, set empty default
    };
    next();
  } catch (err) {
    res.status(401).json({ error: 'Unauthorized: Invalid token' });
  }
}

/**
 * Express middleware: optional JWT authentication.
 * Attaches req.user if a valid Bearer token is present, otherwise continues without error.
 */
export function optionalJwt(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  let token = '';

  // Try Authorization header first
  const authHeader = req.headers['authorization'];
  if (authHeader && typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    token = authHeader.substring(7);
  }

  // Fall back to query parameter for EventSource requests
  if (!token && req.query && typeof req.query === 'object') {
    const queryToken = req.query.token as string | undefined;
    if (queryToken) {
      token = queryToken;
    }
  }

  if (token) {
    try {
      const decoded = jwt.verify(token, JWT_SECRET) as {
        sub: string;
        role: string;
        doctorId?: string | undefined;
      };

      req.user = {
        id: decoded.sub,
        role: decoded.role,
        doctorId: decoded.doctorId,
        fullName: '',  // fullName not in JWT, set empty default
      };
    } catch (err) {
      // Invalid token - continue without setting req.user
    }
  }

  next();
}

/**
 * Express middleware: require specific user roles.
 * Throws 403 FORBIDDEN if user is not authenticated or role doesn't match.
 * @param allowedRoles One or more allowed UserRole values
 */
export function requireRole(...allowedRoles: string[]): (req: AuthenticatedRequest, res: Response, next: NextFunction) => void {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user || !allowedRoles.includes(req.user.role as string)) {
      throw new ForbiddenError('Insufficient permissions');
    }
    next();
  };
}