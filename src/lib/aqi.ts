import type { AirSnapshot, Pollutant, PollutantReading } from '../types';

type Breakpoint = { low: number; high: number; indexLow: number; indexHigh: number };

export const CPCB_BREAKPOINTS: Record<Pollutant, Breakpoint[]> = {
  'PM2.5': [
    { low: 0, high: 30, indexLow: 0, indexHigh: 50 },
    { low: 31, high: 60, indexLow: 51, indexHigh: 100 },
    { low: 61, high: 90, indexLow: 101, indexHigh: 200 },
    { low: 91, high: 120, indexLow: 201, indexHigh: 300 },
    { low: 121, high: 250, indexLow: 301, indexHigh: 400 },
    { low: 251, high: 500, indexLow: 401, indexHigh: 500 },
  ],
  PM10: [
    { low: 0, high: 50, indexLow: 0, indexHigh: 50 },
    { low: 51, high: 100, indexLow: 51, indexHigh: 100 },
    { low: 101, high: 250, indexLow: 101, indexHigh: 200 },
    { low: 251, high: 350, indexLow: 201, indexHigh: 300 },
    { low: 351, high: 430, indexLow: 301, indexHigh: 400 },
    { low: 431, high: 600, indexLow: 401, indexHigh: 500 },
  ],
  'NO₂': [
    { low: 0, high: 40, indexLow: 0, indexHigh: 50 },
    { low: 41, high: 80, indexLow: 51, indexHigh: 100 },
    { low: 81, high: 180, indexLow: 101, indexHigh: 200 },
    { low: 181, high: 280, indexLow: 201, indexHigh: 300 },
    { low: 281, high: 400, indexLow: 301, indexHigh: 400 },
    { low: 401, high: 1000, indexLow: 401, indexHigh: 500 },
  ],
  'O₃': [
    { low: 0, high: 50, indexLow: 0, indexHigh: 50 },
    { low: 51, high: 100, indexLow: 51, indexHigh: 100 },
    { low: 101, high: 168, indexLow: 101, indexHigh: 200 },
    { low: 169, high: 208, indexLow: 201, indexHigh: 300 },
    { low: 209, high: 748, indexLow: 301, indexHigh: 400 },
    { low: 749, high: 1000, indexLow: 401, indexHigh: 500 },
  ],
  'SO₂': [
    { low: 0, high: 40, indexLow: 0, indexHigh: 50 },
    { low: 41, high: 80, indexLow: 51, indexHigh: 100 },
    { low: 81, high: 380, indexLow: 101, indexHigh: 200 },
    { low: 381, high: 800, indexLow: 201, indexHigh: 300 },
    { low: 801, high: 1600, indexLow: 301, indexHigh: 400 },
    { low: 1601, high: 2000, indexLow: 401, indexHigh: 500 },
  ],
  CO: [
    { low: 0, high: 1, indexLow: 0, indexHigh: 50 },
    { low: 1.1, high: 2, indexLow: 51, indexHigh: 100 },
    { low: 2.1, high: 10, indexLow: 101, indexHigh: 200 },
    { low: 10.1, high: 17, indexLow: 201, indexHigh: 300 },
    { low: 17.1, high: 34, indexLow: 301, indexHigh: 400 },
    { low: 34.1, high: 50, indexLow: 401, indexHigh: 500 },
  ],
};

export const POLLUTANT_VARIABLES: Record<Pollutant, { key: string; unit: string; divisor: number }> = {
  'PM2.5': { key: 'pm2_5', unit: 'µg/m³', divisor: 1 },
  PM10: { key: 'pm10', unit: 'µg/m³', divisor: 1 },
  'NO₂': { key: 'nitrogen_dioxide', unit: 'µg/m³', divisor: 1 },
  'O₃': { key: 'ozone', unit: 'µg/m³', divisor: 1 },
  'SO₂': { key: 'sulphur_dioxide', unit: 'µg/m³', divisor: 1 },
  CO: { key: 'carbon_monoxide', unit: 'mg/m³', divisor: 1000 },
};

export function pollutantSubIndex(pollutant: Pollutant, rawValue: number | null | undefined): number | null {
  if (rawValue == null || !Number.isFinite(rawValue) || rawValue < 0) return null;
  const converted = rawValue;
  const value = pollutant === 'CO' ? Math.round(converted * 10) / 10 : Math.round(converted);
  const breakpoint = CPCB_BREAKPOINTS[pollutant].find(({ low, high }) => value >= low && value <= high);
  if (!breakpoint) return null;
  const index =
    ((breakpoint.indexHigh - breakpoint.indexLow) / (breakpoint.high - breakpoint.low)) *
      (value - breakpoint.low) +
    breakpoint.indexLow;
  return Math.round(index);
}

export function aqiCategory(aqi: number | null): { category: string; color: string } {
  if (aqi == null) return { category: 'Unavailable', color: '#91a39a' };
  if (aqi <= 50) return { category: 'Good', color: '#2e9b71' };
  if (aqi <= 100) return { category: 'Satisfactory', color: '#9abf37' };
  if (aqi <= 200) return { category: 'Moderate', color: '#e8b02e' };
  if (aqi <= 300) return { category: 'Poor', color: '#e87936' };
  if (aqi <= 400) return { category: 'Very poor', color: '#d9534f' };
  return { category: 'Severe', color: '#8f3f72' };
}

export function calculateAqi(readings: PollutantReading[]): AirSnapshot {
  const valid = readings
    .map((reading) => ({ reading, index: pollutantSubIndex(reading.label, reading.value) }))
    .filter((entry): entry is { reading: PollutantReading; index: number } => entry.index !== null);
  const hasParticle = valid.some(({ reading }) => reading.label === 'PM2.5' || reading.label === 'PM10');
  const aqi = valid.length >= 3 && hasParticle ? Math.max(...valid.map(({ index }) => index)) : null;
  const dominant = valid.sort((a, b) => b.index - a.index)[0]?.reading.label ?? 'Unavailable';
  return {
    aqi,
    ...aqiCategory(aqi),
    dominant,
    pollutants: readings,
    source: 'Open-Meteo CAMS model',
    timestamp: null,
    limitation: 'Model-grid estimate; not an official CPCB station observation. CPCB-style sub-indices require at least three valid pollutants, including PM2.5 or PM10.',
  };
}
