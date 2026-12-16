import { describe, expect, it } from 'vitest';

import { rawSearchDiffers, syncSearchTextFromUrl } from './search';

describe('syncSearchTextFromUrl', () => {
  it('returns the same state when the URL value has not moved', () => {
    const state = { text: 'abc', lastWritten: 'abc', lastExternal: 'abc' };
    expect(syncSearchTextFromUrl(state, 'abc')).toBe(state);
  });

  it('syncs the input when navigation changes the URL externally (back/forward)', () => {
    const state = { text: 'abc', lastWritten: 'abc', lastExternal: 'abc' };
    const next = syncSearchTextFromUrl(state, 'xyz');
    expect(next.text).toBe('xyz');
    expect(next.lastExternal).toBe('xyz');
  });

  it('syncs a cleared URL param to empty text', () => {
    const state = { text: 'abc', lastWritten: 'abc', lastExternal: 'abc' };
    expect(syncSearchTextFromUrl(state, undefined).text).toBe('');
  });

  it('does not overwrite in-flight typing when our own debounced write echoes back', () => {
    // User typed "abcd" locally; URL still echoes the last written
    // "abc" — the external value equals lastWritten, so text stays.
    const state = { text: 'abcd', lastWritten: 'abc', lastExternal: undefined };
    const next = syncSearchTextFromUrl(state, 'abc');
    expect(next.text).toBe('abcd');
    expect(next.lastExternal).toBe('abc');
  });
});

describe('rawSearchDiffers', () => {
  it('is false when the raw query matches the sanitized params', () => {
    expect(rawSearchDiffers('?month=2026-02&page=2', { month: '2026-02', page: '2' })).toBe(false);
    expect(rawSearchDiffers('', {})).toBe(false);
  });

  it('detects tampered values that validateSearch dropped', () => {
    expect(rawSearchDiffers('?month=2026-13&type=bogus', {})).toBe(true);
    expect(rawSearchDiffers('?page=abc', {})).toBe(true);
    expect(rawSearchDiffers('?page=1', {})).toBe(true);
  });

  it('detects changed values and unexpected extra keys', () => {
    expect(rawSearchDiffers('?month=2026-02', { month: '2026-03' })).toBe(true);
    expect(rawSearchDiffers('?month=2026-02&extra=1', { month: '2026-02' })).toBe(true);
  });
});
