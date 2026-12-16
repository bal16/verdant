import { getServerEnv } from '../db/client.server';
import { getAuth } from './auth.server';

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  isAdmin: boolean;
}

// SessionUser is the only user shape downstream tasks consume; the
// persisted `role` column is mapped here exactly once.
export const toSessionUser = (user: {
  id: string;
  email: string;
  name: string;
  role?: unknown;
}): SessionUser => ({
  id: user.id,
  email: user.email,
  name: user.name,
  isAdmin: user.role === 'admin'
});

const jsonError = (status: number, message: string): Response =>
  Response.json({ error: message }, { status });

export const getSessionUser = async (headers: Headers): Promise<SessionUser | null> => {
  const session = await getAuth(getServerEnv()).api.getSession({ headers });
  return session ? toSessionUser(session.user) : null;
};

// Throws a 401 JSON Response for callers (server routes/functions)
// that require an authenticated user.
export const requireSessionUser = async (headers: Headers): Promise<SessionUser> => {
  const user = await getSessionUser(headers);
  if (!user) {
    throw jsonError(401, 'Unauthorized');
  }
  return user;
};

// Throws a 403 JSON Response when the signed-in user is not an
// admin; returns the user unchanged otherwise.
export const requireAdminUser = (user: SessionUser): SessionUser => {
  if (!user.isAdmin) {
    throw jsonError(403, 'Forbidden');
  }
  return user;
};
