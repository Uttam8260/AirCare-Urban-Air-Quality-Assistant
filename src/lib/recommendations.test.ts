import { describe, expect, it } from 'vitest';
import { buildRecommendations, buildSustainableAlternatives, bestOutdoorWindow } from './recommendations';
import { calculateAqi } from './aqi';

const hours = [
  { time: '2026-11-26T09:00', pm25: 40, pm10: 30, aqi: 60 },
  { time: '2026-11-26T13:00', pm25: 20, pm10: 30, aqi: 40 },
  { time: '2026-11-26T18:00', pm25: 75, pm10: 80, aqi: 150 },
];

describe('outdoor planning', () => {
  it('finds the lowest weighted AQI window within forecast points', () => {
    expect(bestOutdoorWindow(hours, 13)?.aqi).toBe(40);
    expect(bestOutdoorWindow([{ ...hours[0], aqi: null }], 9)).toBeNull();
  });

  it('adapts recommendations to elevated AQI and selected sensitivities', () => {
    const air = calculateAqi([
      { label: 'PM2.5', value: 120, unit: 'µg/m³' },
      { label: 'PM10', value: 80, unit: 'µg/m³' },
      { label: 'NO₂', value: 80, unit: 'µg/m³' },
    ]);
    const plan = buildRecommendations(air, hours, { activity: 'Exercise', preferredHour: 13, sensitivities: ['children'] });
    expect(plan[0].action).toContain('indoors');
    expect(plan.some((item) => item.title.includes('forecast window'))).toBe(true);
    expect(plan.some((item) => item.title.toLowerCase().includes('low-emission'))).toBe(true);
    expect(plan.every((item) => item.reason.length > 10)).toBe(true);
  });

  it('builds sustainable alternatives with clear why explanations', () => {
    const air = calculateAqi([
      { label: 'PM2.5', value: 80, unit: 'µg/m³' },
      { label: 'PM10', value: 60, unit: 'µg/m³' },
      { label: 'NO₂', value: 40, unit: 'µg/m³' },
    ]);
    const swaps = buildSustainableAlternatives(air, { activity: 'Commute', preferredHour: 8, sensitivities: [] });
    expect(swaps.length).toBeGreaterThanOrEqual(4);
    expect(swaps.every((swap) => swap.why.length > 15 && swap.action.length > 15)).toBe(true);
  });

  it('does not make up an AQI if data is insufficient', () => {
    const plan = buildRecommendations(null, [], { activity: 'Commute', preferredHour: 8, sensitivities: [] });
    expect(plan[0].title).toContain('unavailable');
    expect(plan.some((item) => item.title.toLowerCase().includes('low-emission'))).toBe(true);
  });
});
