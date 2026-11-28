import type { AirData, AirSnapshot, HourlyPoint, Location, Pollutant, PollutantReading, WeatherSnapshot } from '../types';
import { calculateAqi, POLLUTANT_VARIABLES } from './aqi';
import { nextForecastTimes } from './time';

const AIR_API = 'https://air-quality-api.open-meteo.com/v1/air-quality';
const WEATHER_API = 'https://api.open-meteo.com/v1/forecast';
const GEO_API = 'https://geocoding-api.open-meteo.com/v1/search';
const pollutantLabels = Object.keys(POLLUTANT_VARIABLES) as Pollutant[];
const variables = pollutantLabels.map((label) => POLLUTANT_VARIABLES[label].key);

export class DataRequestError extends Error {
  constructor(message: string, public readonly status?: number) {
    super(message);
    this.name = 'DataRequestError';
  }
}

async function requestJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, { signal });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new DataRequestError('Could not reach the data service. Check your connection and try again.');
  }
  if (!response.ok) throw new DataRequestError(`Data service returned ${response.status}. Please try again.`, response.status);
  try {
    return (await response.json()) as T;
  } catch {
    throw new DataRequestError('The data service returned an unreadable response.');
  }
}

type AirResponse = {
  current?: Record<string, number | string | null>;
  hourly?: Record<string, (string | number | null)[] | undefined>;
};
type WeatherResponse = {
  current?: Record<string, number | string | null>;
};

function readingsFor(data: Record<string, number | string | null> | undefined): PollutantReading[] {
  return pollutantLabels.map((label) => {
    const config = POLLUTANT_VARIABLES[label];
    const raw = data?.[config.key];
    const value = typeof raw === 'number' && Number.isFinite(raw) ? raw / config.divisor : null;
    return { label, value, unit: config.unit };
  });
}

function formatWeatherCode(code: number | null): string {
  if (code == null) return 'Unavailable';
  if (code === 0) return 'Clear sky';
  if (code <= 3) return 'Partly cloudy';
  if (code <= 48) return 'Foggy';
  if (code <= 67) return 'Rain';
  if (code <= 77) return 'Snow';
  if (code <= 82) return 'Rain showers';
  if (code <= 86) return 'Snow showers';
  if (code <= 99) return 'Thunderstorms';
  return 'Weather observed';
}

export async function fetchAirData(location: Location, signal?: AbortSignal): Promise<AirData> {
  const params = new URLSearchParams({
    latitude: String(location.latitude),
    longitude: String(location.longitude),
    current: variables.join(','),
    hourly: variables.join(','),
    forecast_days: '2',
    timezone: 'auto',
  });
  const weatherParams = new URLSearchParams({
    latitude: String(location.latitude),
    longitude: String(location.longitude),
    current: 'temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code',
    timezone: 'auto',
  });
  const [air, weather] = await Promise.all([
    requestJson<AirResponse>(`${AIR_API}?${params}`, signal),
    requestJson<WeatherResponse>(`${WEATHER_API}?${weatherParams}`, signal),
  ]);
  if (!air.current && !air.hourly) throw new DataRequestError('No air-quality readings are available for this location.');
  const current: AirSnapshot = calculateAqi(readingsFor(air.current));
  const timestamp = typeof air.current?.time === 'string' ? air.current.time : null;
  current.timestamp = timestamp;
  const allTimes = air.hourly?.time ?? [];
  const futureTimes = nextForecastTimes(allTimes, timestamp);
  const hourly: HourlyPoint[] = futureTimes.flatMap((time) => {
      const index = allTimes.indexOf(time);
      if (index < 0) return [];
      const hourlyRecord: Record<string, number | string | null> = {};
      variables.forEach((variable) => {
        const values = air.hourly?.[variable];
        hourlyRecord[variable] = Array.isArray(values) ? values[index] ?? null : null;
      });
      const available = readingsFor(hourlyRecord);
      const pm25 = typeof hourlyRecord.pm2_5 === 'number' ? hourlyRecord.pm2_5 : null;
      const pm10 = typeof hourlyRecord.pm10 === 'number' ? hourlyRecord.pm10 : null;
      return [{
        time,
        pm25,
        pm10,
        aqi: calculateAqi(available).aqi,
      }];
    });
  const currentWeather = weather.current;
  const weatherSnapshot: WeatherSnapshot = {
    temperature: typeof currentWeather?.temperature_2m === 'number' ? currentWeather.temperature_2m : null,
    humidity: typeof currentWeather?.relative_humidity_2m === 'number' ? currentWeather.relative_humidity_2m : null,
    windSpeed: typeof currentWeather?.wind_speed_10m === 'number' ? currentWeather.wind_speed_10m : null,
    description: formatWeatherCode(typeof currentWeather?.weather_code === 'number' ? currentWeather.weather_code : null),
  };
  return { current, hourly, weather: weatherSnapshot, fetchedAt: new Date().toISOString() };
}

export async function searchCities(query: string, signal?: AbortSignal): Promise<Location[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];
  const params = new URLSearchParams({ name: trimmed, count: '6', language: 'en', format: 'json' });
  const data = await requestJson<{ results?: Array<{ name: string; country?: string; latitude: number; longitude: number }> }>(
    `${GEO_API}?${params}`,
    signal,
  );
  return (data.results ?? []).map(({ name, country, latitude, longitude }) => ({ name, country, latitude, longitude }));
}
