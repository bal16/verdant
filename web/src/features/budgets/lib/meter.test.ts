import { describe, expect, it } from 'vitest';

import { filledSegments } from './meter';

describe('filledSegments (10-segment display meter)', () => {
  it('fills nothing at 0% — including a zero-limit budget with spend (percent 0 over)', () => {
    // Service percent is 0 for a zero limit even when status is 'over'
    // (spent > 0); mobile fills 0 segments there, so display must too.
    expect(filledSegments(0)).toBe(0);
  });

  it('fills by ceil(percent/10) within the range', () => {
    expect(filledSegments(1)).toBe(1);
    expect(filledSegments(10)).toBe(1);
    expect(filledSegments(11)).toBe(2);
    expect(filledSegments(70)).toBe(7);
    expect(filledSegments(71)).toBe(8);
    expect(filledSegments(100)).toBe(10);
  });

  it('caps display at 10 while percent text stays uncapped', () => {
    expect(filledSegments(135)).toBe(10);
    expect(filledSegments(1000)).toBe(10);
  });

  it('never goes negative', () => {
    expect(filledSegments(-5)).toBe(0);
  });
});
