export type CookieConsent = {
  essential: true;
  functional: boolean;
  analytics: boolean;
  decidedAt: string;
};

export type FunctionalPreferences = {
  city?: { name: string; country?: string; latitude: number; longitude: number };
  theme?: 'light' | 'dark';
};

const CONSENT_KEY = 'aircare.cookie-consent.v1';
const PREFERENCES_KEY = 'aircare.functional-preferences.v1';

export function readConsent(): CookieConsent | null {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(CONSENT_KEY) ?? 'null');
    if (!isRecord(parsed) || parsed.essential !== true || typeof parsed.functional !== 'boolean' ||
        typeof parsed.analytics !== 'boolean' || typeof parsed.decidedAt !== 'string') return null;
    return { essential: true, functional: parsed.functional, analytics: parsed.analytics, decidedAt: parsed.decidedAt };
  } catch {
    return null;
  }
}

export function saveConsent(functional: boolean): CookieConsent {
  const value: CookieConsent = {
    essential: true,
    functional,
    analytics: false,
    decidedAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(CONSENT_KEY, JSON.stringify(value));
    if (!functional) localStorage.removeItem(PREFERENCES_KEY);
  } catch {
    throw new Error('Your browser could not save this choice. Check its storage settings and try again.');
  }
  return value;
}

export function readFunctionalPreferences(): FunctionalPreferences {
  if (!readConsent()?.functional) return {};
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(PREFERENCES_KEY) ?? '{}');
    if (!isRecord(parsed)) return {};
    const city = parsed.city;
    return {
      ...(isLocation(city) ? { city } : {}),
      ...(parsed.theme === 'light' || parsed.theme === 'dark' ? { theme: parsed.theme } : {}),
    };
  } catch {
    return {};
  }
}

export function saveFunctionalPreferences(value: FunctionalPreferences) {
  if (!readConsent()?.functional) return;
  try {
    localStorage.setItem(PREFERENCES_KEY, JSON.stringify(value));
  } catch {
    throw new Error('Could not save your preference in this browser.');
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isLocation(value: unknown): value is NonNullable<FunctionalPreferences['city']> {
  if (!isRecord(value)) return false;
  return typeof value.name === 'string' &&
    (value.country === undefined || typeof value.country === 'string') &&
    typeof value.latitude === 'number' && Number.isFinite(value.latitude) &&
    typeof value.longitude === 'number' && Number.isFinite(value.longitude);
}
