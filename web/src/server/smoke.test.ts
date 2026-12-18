import { describe, expect, it } from 'vitest';

import { DEFAULT_THEME, THEMES } from '@/components/themes/theme.config';

describe('web scaffold smoke test', () => {
  it('ships exactly the Verdant theme as the default', () => {
    expect(DEFAULT_THEME).toBe('spendsense');
    expect(THEMES).toEqual([{ name: 'Verdant', value: 'spendsense' }]);
  });
});
