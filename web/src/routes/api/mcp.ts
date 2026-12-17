import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { readRequestBody } from '@modelcontextprotocol/sdk/server/requestBody.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { createFileRoute } from '@tanstack/react-router';

import { createLogger } from '@/lib/logger';
import type { Db } from '@/server/db/client.server';
import { getDb } from '@/server/db/client.server';
import { writeAudit } from '@/server/mcp/audit.server';
import { getMcpAuthContext, type McpAuthContext } from '@/server/mcp/auth-context.server';
import { consumeRateLimit } from '@/server/mcp/rate-limit.server';
import {
  getRegisteredTool,
  isScopeAllowed,
  registeredTools,
  type McpToolContext
} from '@/server/mcp/register-tools.server';

const logger = createLogger('McpRoute');

const SERVER_INFO = { name: 'spendsense-mcp', version: '1.0.0' } as const;

interface PendingToolCall {
  id: unknown;
  tool: string;
}

interface JsonRpcResponseMessage {
  id?: unknown;
  error?: unknown;
  result?: { isError?: boolean; content?: unknown[] };
}

const secondsToNextMinute = (now: Date): number =>
  Math.max(1, Math.ceil((60_000 - (now.getTime() % 60_000)) / 1000));

// Reads the JSON-RPC body from a clone so the transport still owns the
// original request stream, and remembers tools/call messages for audit.
// The read is bounded by the SDK's own request-body limit (4 MiB): an
// unbounded clone().json() would buffer and parse the whole body before the
// transport's guard runs, so an oversized request could cost memory here
// first. Over-limit bodies skip audit entirely; the transport still answers
// them with its 413.
const collectPendingToolCalls = async (request: Request): Promise<PendingToolCall[]> => {
  if (request.method !== 'POST') {
    return [];
  }
  try {
    const body = await readRequestBody(request.clone());
    if (body.tooLarge || body.text === '') {
      return [];
    }
    const parsed: unknown = JSON.parse(body.text);
    const messages = Array.isArray(parsed) ? parsed : [parsed];
    return messages.flatMap((message) => {
      if (!message || typeof message !== 'object') {
        return [];
      }
      const candidate = message as {
        id?: unknown;
        method?: unknown;
        params?: { name?: unknown };
      };
      if (candidate.method !== 'tools/call') {
        return [];
      }
      return [
        {
          id: candidate.id,
          tool: typeof candidate.params?.name === 'string' ? candidate.params.name : 'unknown'
        }
      ];
    });
  } catch {
    // Non-JSON bodies are rejected by the transport itself; nothing to audit.
    return [];
  }
};

const asMessages = (payload: unknown): JsonRpcResponseMessage[] =>
  (Array.isArray(payload) ? payload : [payload]) as JsonRpcResponseMessage[];

// One audit row per tools/call. Metadata only: tool name, status, row count
// and error name. For ok calls rowCount is the number of returned content
// blocks (one JSON text block per tool call); the audit table deliberately
// holds metadata only, so it never parses payload content out of the response.
const writeToolCallAudits = async (
  db: Db,
  auth: McpAuthContext,
  pending: PendingToolCall[],
  response: Response
): Promise<void> => {
  if (pending.length === 0) {
    return;
  }
  const payload: unknown = await response.clone().json();
  const messages = asMessages(payload);

  for (const call of pending) {
    const message = messages.find((entry) => entry.id === call.id);
    const knownTool = getRegisteredTool(call.tool) !== undefined;

    const errorName = !knownTool
      ? 'UnknownTool'
      : message?.error
        ? 'JsonRpcError'
        : message
          ? message.result?.isError
            ? 'ToolError'
            : null
          : 'NoResponse';

    if (errorName) {
      await writeAudit(db, {
        userId: auth.userId,
        tokenId: auth.tokenId,
        tool: call.tool,
        status: 'error',
        rowCount: null,
        errorName
      });
      continue;
    }

    await writeAudit(db, {
      userId: auth.userId,
      tokenId: auth.tokenId,
      tool: call.tool,
      status: 'ok',
      rowCount: Array.isArray(message?.result?.content) ? message.result.content.length : 0,
      errorName: null
    });
  }
};

// Audit is best-effort metadata: its failure must never mask the tool
// response, and the log line stays fixed-string (no payload, no error details).
const auditSafely = async (
  db: Db,
  auth: McpAuthContext,
  pending: PendingToolCall[],
  response: Response
): Promise<void> => {
  try {
    await writeToolCallAudits(db, auth, pending, response);
  } catch {
    logger.warn('mcp audit write failed');
  }
};

const createMcpServer = (ctx: McpToolContext): McpServer => {
  const server = new McpServer(SERVER_INFO);
  for (const tool of registeredTools) {
    server.registerTool(
      tool.name,
      { description: tool.description, inputSchema: tool.inputSchema },
      async (input) => {
        if (!isScopeAllowed(ctx.auth.scope, tool.requiredScope)) {
          return {
            content: [
              { type: 'text', text: `Permission denied: ${tool.name} requires more scope.` }
            ],
            isError: true
          };
        }
        // The SDK's CallToolResult has an open index signature while
        // McpToolResult is the closed shape this codebase owns; they are
        // structurally identical for the fields the SDK reads.
        return (await tool.handler(ctx, input)) as CallToolResult;
      }
    );
  }
  return server;
};

// Plain server route handler (same shape as /api/sync/*): auth -> rate limit
// -> stateless SDK transport -> audit. Exported so tests call it directly
// without a live server.
export const handleMcpRequest = async (request: Request): Promise<Response> => {
  const db = getDb();

  const auth = await getMcpAuthContext(db, request);
  if (auth instanceof Response) {
    return auth;
  }

  const now = new Date();
  const { allowed } = await consumeRateLimit(db, { tokenId: auth.tokenId, now });
  if (!allowed) {
    return Response.json(
      { error: 'Too Many Requests' },
      { status: 429, headers: { 'Retry-After': String(secondsToNextMinute(now)) } }
    );
  }

  const pendingToolCalls = await collectPendingToolCalls(request);

  // Stateless mode: no session id is generated or expected, so a fresh
  // server + transport pair per request is the documented pattern and no
  // state survives between requests. JSON responses (no SSE) keep the
  // handler a simple Request -> Response function on Workers.
  const server = createMcpServer({ db, auth });
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true
  });
  await server.connect(transport);

  const response = await transport.handleRequest(request);

  await auditSafely(db, auth, pendingToolCalls, response);

  return response;
};

export const Route = createFileRoute('/api/mcp')({
  server: {
    handlers: {
      GET: async ({ request }) => handleMcpRequest(request),
      POST: async ({ request }) => handleMcpRequest(request)
    }
  }
});
