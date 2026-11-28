import { afterEach, describe, expect, it } from 'vitest';
import { readConsent, readFunctionalPreferences, saveConsent, saveFunctionalPreferences } from './consent';

const values = new Map<string, string>();
const storage = {
  getItem: (key: string) => values.get(key) ?? null,
  setItem: (key: string, value: string) => { values.set(key, value); },
  removeItem: (key: string) => { values.delete(key); },
  clear: () => values.clear(),
};

Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });

afterEach(() => storage.clear());

describe('cookie consent and functional preferences', () => {
  it('does not enable analytics when all is accepted', () => {
    const consent = saveConsent(true);
    expect(consent).toMatchObject({ essential: true, functional: true, analytics: false });
    expect(readConsent()?.decidedAt).toBeTruthy();
  });

  it('keeps preferences disabled when optional storage is rejected', () => {
    saveConsent(false);
    saveFunctionalPreferences({ theme: 'dark', city: { name: 'Pune', latitude: 18.52, longitude: 73.85 } });
    expect(readFunctionalPreferences()).toEqual({});
  });

  it('removes previously saved functional choices when consent is withdrawn', () => {
    saveConsent(true);
    saveFunctionalPreferences({ theme: 'dark' });
    saveConsent(false);
    expect(readFunctionalPreferences()).toEqual({});
  });
});
