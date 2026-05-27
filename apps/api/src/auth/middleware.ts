import { IncomingMessage } from 'node:http';
import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || 'super-secret-default-key-for-mvp';

export class AuthError extends Error {
  status: number;
  constructor(message: string, status: number = 401) {
    super(message);
    this.name = 'AuthError';
    this.status = status;
  }
}

export interface UserPayload {
  id: string;
  email: string;
  role: string;
}

/**
 * Valida el Authorization header de la request y comprueba los roles.
 * Lanza un error atrapable (AuthError) si no es válido o carece de permisos.
 */
export function authenticate(req: IncomingMessage, roles: string[] = []): UserPayload {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new AuthError('No authorization token provided', 401);
  }

  const token = authHeader.substring(7);

  try {
    const decoded = jwt.verify(token, JWT_SECRET) as UserPayload;

    if (roles.length > 0 && !roles.includes(decoded.role)) {
      throw new AuthError(`Forbidden: Requires one of roles: ${roles.join(', ')}`, 403);
    }

    return decoded;
  } catch (err: any) {
    if (err instanceof AuthError) throw err;
    throw new AuthError('Invalid or expired token', 401);
  }
}

/**
 * Genera un token estático o por petición para desarrollo / login base.
 */
export function generateToken(userId: string, email: string, role: string) {
  return jwt.sign({ id: userId, email, role }, JWT_SECRET, { expiresIn: '7d' });
}
