import type { Db } from '../db/client.server';
import { authenticateToken, touchToken, type McpTokenScope } from './token.server';

export interface McpAuthContext {
  userId: string;
  tokenId: string;
  scope: McpTokenScope;
}

const UNAUTHORIZED_HEADERS = { 'WWW-Authenticate': 'Bearer realm="spendsense"' } as const;

const unauthorized = (): Response =>
  Response.json({ error: 'Unauthorized' }, { status: 401, headers: UNAUTHORIZED_HEADERS });

// Only the exact `Bearer <token>` scheme is accepted; any other header is
// treated like a missing one so every failure path returns the same
// generic 401 (no hint about whether a token exists).
const parseBearerToken = (request: Request): string | null => {
  const header = request.headers.get('authorization')?.trim();
  if (!header) {
    return null;
  }
  const match = /^Bearer\s+(\S+)$/i.exec(header);
  return match?.[1] ?? null;
};

// Resolves the request's personal access token to its owner context.
// Returns a ready 401 Response (with the Bearer challenge) instead of
// throwing so the route can pass it through untouched.
export const getMcpAuthContext = async (
  db: Db,
  request: Request
): Promise<McpAuthContext | Response> => {
  const rawToken = parseBearerToken(request);
  if (!rawToken) {
    return unauthorized();
  }

  const token = await authenticateToken(db, rawToken);
  if (!token) {
    return unauthorized();
  }

  await touchToken(db, { tokenId: token.tokenId });

  return { userId: token.userId, tokenId: token.tokenId, scope: token.scope };
};
