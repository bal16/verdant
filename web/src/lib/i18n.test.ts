import { describe, expect, it } from 'vitest';

import { copyByLocale, parseWebLocale } from './i18n';

const keysOf = (value: unknown, prefix = ''): string[] => {
  if (Array.isArray(value)) {
    return [`${prefix}[]`];
  }
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([key, nested]) =>
      keysOf(nested, prefix ? `${prefix}.${key}` : key)
    );
  }
  return [prefix];
};

describe('web dictionary parity', () => {
  it('en and id expose exactly the same key structure', () => {
    expect(keysOf(copyByLocale.id).sort()).toEqual(keysOf(copyByLocale.en).sort());
  });

  it('has no empty user-visible strings in either locale', () => {
    const walk = (value: unknown): void => {
      if (Array.isArray(value)) {
        value.forEach(walk);
      } else if (value && typeof value === 'object') {
        Object.values(value).forEach(walk);
      } else {
        expect(String(value).trim().length).toBeGreaterThan(0);
      }
    };
    walk(copyByLocale.en);
    walk(copyByLocale.id);
  });

  it('provides seven weekday labels Mon..Sun in both locales', () => {
    expect(copyByLocale.en.analytics.weekdaysShort).toHaveLength(7);
    expect(copyByLocale.id.analytics.weekdaysShort).toHaveLength(7);
  });
});

describe('parseWebLocale', () => {
  it('accepts en/id and defaults everything else to en', () => {
    expect(parseWebLocale('id')).toBe('id');
    expect(parseWebLocale('en')).toBe('en');
    expect(parseWebLocale('fr')).toBe('en');
    expect(parseWebLocale('')).toBe('en');
    expect(parseWebLocale(undefined)).toBe('en');
    expect(parseWebLocale(null)).toBe('en');
  });
});
