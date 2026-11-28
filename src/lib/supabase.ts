import { createClient } from '@supabase/supabase-js';
import type { Profile } from '../types';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

export const supabase = supabaseUrl && supabaseAnonKey
  ? createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  })
  : null;

export function profileFromRow(value: Record<string, unknown>): Profile {
  return {
    id: String(value.id),
    fullName: String(value.full_name ?? ''),
    email: String(value.email ?? ''),
    phoneNumber: optionalString(value.phone_number),
    city: optionalString(value.city),
    state: optionalString(value.state),
    country: optionalString(value.country),
    postalCode: optionalString(value.postal_code),
    avatarUrl: optionalString(value.avatar_url),
    preferredLanguage: String(value.preferred_language ?? 'en'),
    preferredAqiStandard: String(value.preferred_aqi_standard ?? 'CPCB'),
    preferredCity: optionalString(value.preferred_city),
    preferredCityCountry: optionalString(value.preferred_city_country),
    preferredCityLatitude: optionalNumber(value.preferred_city_latitude),
    preferredCityLongitude: optionalNumber(value.preferred_city_longitude),
    preferredActivity: String(value.preferred_activity ?? 'Exercise'),
    preferredActivityHour: optionalNumber(value.preferred_activity_hour) ?? 8,
    sensitivities: Array.isArray(value.sensitivities)
      ? value.sensitivities.filter((item): item is string => typeof item === 'string')
      : [],
    preferredTheme: value.preferred_theme === 'dark' ? 'dark' : 'light',
    createdAt: String(value.created_at ?? ''),
    updatedAt: String(value.updated_at ?? ''),
  };
}

function optionalString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function optionalNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}
