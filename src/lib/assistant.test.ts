import { describe, expect, it } from 'vitest';
import { buildFallbackAnswer } from './assistant';

const context = {
  location: { name: 'Pune', latitude: 18.52, longitude: 73.85 },
  air: null,
  activity: 'Exercise' as const,
  sensitivities: [],
};

describe('AI fallback assistant', () => {
  it('answers AQI questions without inventing readings', () => {
    expect(buildFallbackAnswer('What is today’s AQI?', context)).toContain('unavailable');
  });

  it('provides safe indoor guidance', () => {
    const answer = buildFallbackAnswer('How can I improve indoor air?', context);
    expect(answer).toContain('HEPA');
    expect(answer).toContain('Avoid ozone generators');
  });

  it('explains sustainable alternatives honestly when asked', () => {
    const answer = buildFallbackAnswer('What are low-emission commute alternatives today?', context);
    expect(answer).toContain('model estimate');
    expect(answer).toContain('burning');
  });
});
