import { describe, expect, it } from 'vitest';
import { formatModelTime, modelHour, nextForecastTimes } from './time';

describe('Open-Meteo local wall-clock times', () => {
  it('formats the API local time without shifting to the browser timezone', () => {
    expect(formatModelTime('2026-11-26T18:35')).toBe('6:35 PM');
    expect(formatModelTime('2026-11-26T00:05')).toBe('12:05 AM');
    expect(formatModelTime('2026-11-26T18:35', true)).toContain('6:35 PM');
  });

  it('returns a safe fallback for malformed time data', () => {
    expect(modelHour('invalid')).toBeNull();
    expect(formatModelTime('invalid')).toBe('Time unavailable');
  });

  it('starts the forecast at the current local hour and limits it to 24 hours', () => {
    const times = Array.from({ length: 48 }, (_, index) => {
      const hour = String(index % 24).padStart(2, '0');
      const day = index < 24 ? '26' : '27';
      return `2026-11-${day}T${hour}:00`;
    });
    const future = nextForecastTimes(times, '2026-11-26T21:30');
    expect(future).toHaveLength(24);
    expect(future[0]).toBe('2026-11-26T21:00');
    expect(future[23]).toBe('2026-11-27T20:00');
  });
});
