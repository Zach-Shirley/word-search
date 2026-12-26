import { afterEach, describe, expect, it, vi } from 'vitest';
import { load, save } from '../src/storage';

afterEach(() => vi.unstubAllGlobals());

describe('storage', () => {
  it('saves and loads', () => {
    const m = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => m.set(k, v) });
    save('a', '1');
    expect(load('a')).toBe('1');
    expect(load('b')).toBeNull();
  });
  it('carries on when the browser blocks storage', () => {
    const blocked = () => { throw new Error('blocked'); };
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked });
    expect(load('a')).toBeNull();
    expect(() => save('a', '1')).not.toThrow();
  });
});
