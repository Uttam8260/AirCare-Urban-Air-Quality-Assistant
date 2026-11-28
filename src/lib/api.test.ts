import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchAirData, searchCities } from './api';
import type { Location } from '../types';

afterEach(() => vi.unstubAllGlobals());

describe('data API errors', () => {
  it('surfaces HTTP failures with status', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 503 })));
    await expect(searchCities('Pune')).rejects.toMatchObject({ status: 503 });
  });

  it('rejects malformed JSON clearly', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('not json', { status: 200 })));
    await expect(searchCities('Pune')).rejects.toThrow('unreadable response');
  });

  it('converts CO units and returns the next local forecast hours', async () => {
    const location: Location = { name: 'Test city', latitude: 12, longitude: 77 };
    const air = {
      current: {
        time: '2026-11-26T12:30',
        pm2_5: 40,
        pm10: 45,
        nitrogen_dioxide: 20,
        ozone: 30,
        sulphur_dioxide: 15,
        carbon_monoxide: 400,
      },
      hourly: {
        time: ['2026-11-26T00:00', '2026-11-26T12:00', '2026-11-26T13:00'],
        pm2_5: [60, 40, 35],
        pm10: [70, 45, 40],
        nitrogen_dioxide: [20, 20, 18],
        ozone: [30, 30, 32],
        sulphur_dioxide: [15, 15, 14],
        carbon_monoxide: [500, 400, 390],
      },
    };
    const weather = { current: { temperature_2m: 22, relative_humidity_2m: 60, wind_speed_10m: 8, weather_code: 0 } };
    vi.stubGlobal('fetch', vi.fn((input: RequestInfo | URL) => {
      const body = String(input).includes('air-quality') ? air : weather;
      return Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));
    }));
    const result = await fetchAirData(location);
    expect(result.current.pollutants.find((item) => item.label === 'CO')).toMatchObject({ value: 0.4, unit: 'mg/m³' });
    expect(result.hourly.map((point) => point.time)).toEqual(['2026-11-26T12:00', '2026-11-26T13:00']);
  });
});
