import { describe, expect, it } from 'vitest';
import { aqiCategory, calculateAqi, pollutantSubIndex } from './aqi';
import type { PollutantReading } from '../types';

describe('CPCB-style pollutant sub-indices', () => {
  it('maps breakpoint values to the published band bounds', () => {
    expect(pollutantSubIndex('PM2.5', 30)).toBe(50);
    expect(pollutantSubIndex('PM2.5', 60)).toBe(100);
    expect(pollutantSubIndex('PM10', 100)).toBe(100);
    expect(pollutantSubIndex('PM10', 50)).toBe(50);
    expect(pollutantSubIndex('NO₂', 40)).toBe(50);
    expect(pollutantSubIndex('O₃', 50)).toBe(50);
    expect(pollutantSubIndex('SO₂', 40)).toBe(50);
    expect(pollutantSubIndex('CO', 1)).toBe(50);
    expect(pollutantSubIndex('CO', 1.1)).toBe(51);
  });

  it('returns null for missing, negative, and out-of-range data', () => {
    expect(pollutantSubIndex('PM2.5', null)).toBeNull();
    expect(pollutantSubIndex('PM2.5', -2)).toBeNull();
    expect(pollutantSubIndex('PM10', 9999)).toBeNull();
  });

  it('uses the maximum valid sub-index and requires three pollutants including particles', () => {
    const readings: PollutantReading[] = [
      { label: 'PM2.5', value: 80, unit: 'µg/m³' },
      { label: 'PM10', value: 60, unit: 'µg/m³' },
      { label: 'NO₂', value: 100, unit: 'µg/m³' },
    ];
    const snapshot = calculateAqi(readings);
    expect(snapshot.aqi).toBe(166);
    expect(snapshot.dominant).toBe('PM2.5');
    expect(calculateAqi(readings.slice(0, 2)).aqi).toBeNull();
  });
});

describe('AQI categories', () => {
  it.each([[0, 'Good'], [50, 'Good'], [51, 'Satisfactory'], [101, 'Moderate'], [201, 'Poor'], [301, 'Very poor'], [401, 'Severe']] as const)(
    'classifies %i as %s',
    (value, label) => expect(aqiCategory(value).category).toBe(label),
  );
  it('marks missing AQI unavailable', () => expect(aqiCategory(null).category).toBe('Unavailable'));
});
