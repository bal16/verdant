import { and, eq } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { handleMcpRequest } from '@/routes/api/mcp';
import * as schema from '../db/schema';
import { createToken, revokeToken, type CreatedToken } from './token.server';

const testDatabaseUrl = process.env.TEST_DATABASE_URL?.trim();
const userSuffix = `${process.pid}-${Date.now()}`;
const userA = `mcp-route-a-${userSuffix}`;

// Header version for requests that do not start with `initialize`; a
// stateless server has no negotiated version to remember, so the client
// states it on every request.
const PROTOCOL_VERSION = '2025-06-18';

const rpcRequest = (
  token: string | null,
  body: unknown,
  extraHeaders: Record<string, string> = {}
): Request =>
  new Request('http://localhost/api/mcp', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...extraHeaders
    },
    body: JSON.stringify(body)
  });

const initializeBody = {
  jsonrpc: '2.0',
  id: 1,
  method: 'initialize',
  params: {
    protocolVersion: PROTOCOL_VERSION,
    capabilities: {},
    clientInfo: { name: 'route-test', version: '0.0.0' }
  }
};

const toolsListBody = { jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} };

const toolCallBody = (id: number, name: string, args: Record<string, unknown> = {}) => ({
  jsonrpc: '2.0',
  id,
  method: 'tools/call',
  params: { name, arguments: args }
});

describe.skipIf(!testDatabaseUrl)('MCP route (TEST_DATABASE_URL)', () => {
  let pool: Pool;
  let db: NodePgDatabase<typeof schema>;
  let validToken: CreatedToken;
  let otherToken: CreatedToken;
  let revokedToken: CreatedToken;
  let expiredToken: CreatedToken;
  let rateToken: CreatedToken;

  const versionHeaders = { 'mcp-protocol-version': PROTOCOL_VERSION };

  const seedToken = async (
    name: string,
    options: { expiresAt?: Date | null; revoked?: boolean } = {}
  ): Promise<CreatedToken> => {
    const token = await createToken(db, {
      userId: userA,
      name,
      scope: 'read',
      expiresAt: options.expiresAt ?? null
    });
    if (options.revoked) {
      await revokeToken(db, { userId: userA, id: token.id });
    }
    return token;
  };

  const auditRows = async (tool: string) =>
    db
      .select()
      .from(schema.mcpAudit)
      .where(and(eq(schema.mcpAudit.userId, userA), eq(schema.mcpAudit.tool, tool)));

  // Scoped to this file's user: other test files run against the same
  // throwaway database in parallel and create their own drafts.
  const draftsForUser = async () =>
    db.select().from(schema.mcpDrafts).where(eq(schema.mcpDrafts.userId, userA));

  beforeAll(async () => {
    // The route resolves its own Db through getDb(), which reads the
    // runtime env; point it at the throwaway database for this worker.
    process.env.DATABASE_URL = testDatabaseUrl;
    pool = new Pool({ connectionString: testDatabaseUrl });
    db = drizzle(pool, { schema });

    await db.insert(schema.authUser).values({
      id: userA,
      name: 'MCP Route Test',
      email: `${userA}@example.invalid`
    });

    validToken = await seedToken('Route valid');
    otherToken = await seedToken('Route other');
    revokedToken = await seedToken('Route revoked', { revoked: true });
    expiredToken = await seedToken('Route expired', { expiresAt: new Date(Date.now() - 60_000) });
    rateToken = await seedToken('Route rate limited');
  });

  afterAll(async () => {
    delete process.env.DATABASE_URL;
    await pool.query('delete from "user" where id = $1', [userA]);
    await pool.end();
  });

  it('rejects a request without an Authorization header', async () => {
    const response = await handleMcpRequest(rpcRequest(null, toolsListBody));

    expect(response.status).toBe(401);
    expect(response.headers.get('www-authenticate')).toBe('Bearer realm="spendsense"');
    await expect(response.json()).resolves.toEqual({ error: 'Unauthorized' });
  });

  it('rejects garbage, revoked and expired tokens with the same 401', async () => {
    const garbage = `sss_${'A'.repeat(43)}`;
    for (const token of [garbage, revokedToken.plaintext, expiredToken.plaintext]) {
      const response = await handleMcpRequest(rpcRequest(token, toolsListBody));
      expect(response.status, token.slice(0, 8)).toBe(401);
      expect(response.headers.get('www-authenticate')).toBe('Bearer realm="spendsense"');
      await expect(response.json()).resolves.toEqual({ error: 'Unauthorized' });
    }
  });

  it('answers initialize with protocolVersion and serverInfo, and stamps lastUsedAt', async () => {
    const response = await handleMcpRequest(rpcRequest(validToken.plaintext, initializeBody));

    expect(response.status).toBe(200);
    const payload = await response.json();
    expect(typeof payload.result?.protocolVersion).toBe('string');
    expect(typeof payload.result?.serverInfo?.name).toBe('string');
    expect(typeof payload.result?.serverInfo?.version).toBe('string');

    const [row] = await db
      .select()
      .from(schema.mcpTokens)
      .where(eq(schema.mcpTokens.id, validToken.id));
    expect(row.lastUsedAt).not.toBeNull();
  });

  it('serves tools/list as an independent request with no prior initialize', async () => {
    const response = await handleMcpRequest(
      rpcRequest(validToken.plaintext, toolsListBody, versionHeaders)
    );

    expect(response.status).toBe(200);
    const payload = await response.json();
    expect(Array.isArray(payload.result?.tools)).toBe(true);
    const toolNames = payload.result.tools.map((tool: { name: string }) => tool.name);
    expect(toolNames).toHaveLength(8);
    expect(toolNames).toEqual(
      expect.arrayContaining([
        'confirm_transaction',
        'get_analytics',
        'get_overview',
        'list_budgets_progress',
        'list_categories',
        'list_transactions',
        'list_wallets',
        'propose_transaction'
      ])
    );
  });

  it('denies write tools to a read-scope token without side effects', async () => {
    const draftsBefore = await draftsForUser();

    const calls = [
      toolCallBody(5, 'propose_transaction', {
        type: 'expense',
        amountIdr: 1000,
        walletId: `scope-wallet-${userSuffix}`,
        categoryId: `scope-category-${userSuffix}`
      }),
      toolCallBody(6, 'confirm_transaction', { draftId: `scope-draft-${userSuffix}` })
    ];

    for (const body of calls) {
      const response = await handleMcpRequest(
        rpcRequest(validToken.plaintext, body, versionHeaders)
      );

      expect(response.status).toBe(200);
      const payload = await response.json();
      // The registry's per-tool scope gate answers before the handler runs,
      // so the wallet/category/draft ids above are never looked up.
      expect(payload.error).toBeUndefined();
      expect(payload.result?.isError).toBe(true);
      expect(payload.result?.content?.[0]?.text).toContain('Permission denied');
    }

    const draftsAfter = await draftsForUser();
    expect(draftsAfter).toHaveLength(draftsBefore.length);
  });

  it('rate-limits the 61st request in a minute and keeps other tokens independent', async () => {
    // Seed the current window with ONE upsert instead of 60 round trips. If
    // the minute rolls between seeding and the request, the request lands in
    // a fresh window (count 1); reseed that window and retry instead of
    // sleeping until a safe second.
    let limited: Response | undefined;
    for (let attempt = 0; attempt < 3 && limited?.status !== 429; attempt += 1) {
      const now = new Date();
      const windowStart = new Date(Math.floor(now.getTime() / 60_000) * 60_000);
      await db
        .insert(schema.mcpRateLimits)
        .values({ tokenId: rateToken.id, windowStart, count: 60 })
        .onConflictDoUpdate({
          target: [schema.mcpRateLimits.tokenId, schema.mcpRateLimits.windowStart],
          set: { count: 60 }
        });

      limited = await handleMcpRequest(
        rpcRequest(rateToken.plaintext, toolsListBody, versionHeaders)
      );
    }

    expect(limited?.status).toBe(429);
    await expect(limited?.json()).resolves.toEqual({ error: 'Too Many Requests' });
    const retryAfter = Number(limited?.headers.get('retry-after'));
    expect(Number.isInteger(retryAfter)).toBe(true);
    expect(retryAfter).toBeGreaterThan(0);
    expect(retryAfter).toBeLessThanOrEqual(60);

    const other = await handleMcpRequest(
      rpcRequest(otherToken.plaintext, toolsListBody, versionHeaders)
    );
    expect(other.status).toBe(200);
  });

  it('records an error audit row for an unknown tool call', async () => {
    const response = await handleMcpRequest(
      rpcRequest(validToken.plaintext, toolCallBody(3, 'definitely_missing_tool'), versionHeaders)
    );

    expect(response.status).toBe(200);
    const payload = await response.json();
    // SDK 1.32.2 reports an unknown tool as an isError tool result rather
    // than a JSON-RPC error; the audit contract (error row) is the same.
    expect(payload.error).toBeUndefined();
    expect(payload.result?.isError).toBe(true);

    const rows = await auditRows('definitely_missing_tool');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      tokenId: validToken.id,
      status: 'error',
      rowCount: null
    });
    expect(rows[0].errorName).toBeTruthy();
  });

  it('records an ok audit row with rowCount for a successful read tool call', async () => {
    const response = await handleMcpRequest(
      rpcRequest(validToken.plaintext, toolCallBody(4, 'list_categories'), versionHeaders)
    );

    expect(response.status).toBe(200);
    const payload = await response.json();
    expect(payload.error).toBeUndefined();
    expect(payload.result?.isError).not.toBe(true);
    expect(payload.result?.content?.[0]).toMatchObject({ type: 'text' });
    expect(JSON.parse(payload.result.content[0].text)).toEqual([]);

    const rows = await auditRows('list_categories');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      tokenId: validToken.id,
      status: 'ok',
      rowCount: 1,
      errorName: null
    });
  });
});
