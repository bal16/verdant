import { describe, expect, it } from 'vitest';

import { getSignInErrorMessageKey } from './sign-in-error';

describe('getSignInErrorMessageKey', () => {
  it('maps the invite rejection code to the not-invited copy key', () => {
    expect(getSignInErrorMessageKey('EMAIL_NOT_INVITED')).toBe('signInNotInvited');
  });

  it('maps every other code to the generic failure copy key', () => {
    for (const code of [
      'UNAUTHORIZED',
      'ACCESS_DENIED',
      'unknown-error',
      'email_not_invited',
      '',
      undefined,
      null,
      403,
      { code: 'EMAIL_NOT_INVITED' }
    ]) {
      expect(getSignInErrorMessageKey(code)).toBe('signInFailed');
    }
  });
});
