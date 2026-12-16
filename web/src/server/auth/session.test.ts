import { describe, expect, it } from 'vitest';

import { requireAdminUser, toSessionUser, type SessionUser } from './session.server';

const admin: SessionUser = {
  id: 'u1',
  email: 'admin@example.invalid',
  name: 'Admin',
  isAdmin: true
};
const plain: SessionUser = {
  id: 'u2',
  email: 'user@example.invalid',
  name: 'User',
  isAdmin: false
};

describe('toSessionUser', () => {
  it('maps role admin to isAdmin and every other role to non-admin', () => {
    expect(
      toSessionUser({ id: 'u1', email: 'a@example.invalid', name: 'A', role: 'admin' }).isAdmin
    ).toBe(true);
    expect(
      toSessionUser({ id: 'u2', email: 'b@example.invalid', name: 'B', role: 'user' }).isAdmin
    ).toBe(false);
    expect(toSessionUser({ id: 'u3', email: 'c@example.invalid', name: 'C' }).isAdmin).toBe(false);
  });
});

describe('requireAdminUser', () => {
  it('returns the user unchanged for admins', () => {
    expect(requireAdminUser(admin)).toBe(admin);
  });

  it('throws a 403 response for non-admins', () => {
    let caught: unknown;
    try {
      requireAdminUser(plain);
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(Response);
    expect((caught as Response).status).toBe(403);
  });
});
