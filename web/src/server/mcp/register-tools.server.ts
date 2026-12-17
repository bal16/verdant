import { z } from 'zod';

import type { Db } from '../db/client.server';
import type { McpAuthContext } from './auth-context.server';
import type { McpTokenScope } from './token.server';

// Everything a tool handler receives: the request's Db plus the owner
// context resolved from the bearer token. Tools never take a userId from
// their input.
export interface McpToolContext {
  db: Db;
  auth: McpAuthContext;
}

export interface McpToolResult {
  content: { type: 'text'; text: string }[];
  isError?: boolean;
}

export interface RegisteredTool {
  name: string;
  description: string;
  inputSchema: z.ZodType;
  requiredScope: McpTokenScope;
  handler: (ctx: McpToolContext, input: unknown) => Promise<McpToolResult>;
}

// Placeholder tool used only by the Task 3 transport/route tests; Task 4
// removes it when the six read tools are registered.
const pingTool: RegisteredTool = {
  name: 'ping',
  description: 'Health check. Returns a short pong text.',
  inputSchema: z.object({}),
  requiredScope: 'read',
  handler: async () => ({ content: [{ type: 'text', text: 'pong' }] })
};

export const registeredTools: RegisteredTool[] = [pingTool];

export const getRegisteredTool = (name: string): RegisteredTool | undefined =>
  registeredTools.find((tool) => tool.name === name);

// A read token satisfies read tools; read_write satisfies everything.
export const isScopeAllowed = (granted: McpTokenScope, required: McpTokenScope): boolean =>
  required === 'read' || granted === 'read_write';
