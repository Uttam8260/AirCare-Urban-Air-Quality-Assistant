import type { Activity, AirData, Location, Sensitivity } from '../types';
import { aqiCategory } from './aqi';
import { formatModelTime } from './time';

export type ChatMessage = { role: 'user' | 'assistant'; text: string };
export type ChatContext = {
  location: Location;
  air: AirData | null;
  activity: Activity;
  sensitivities: Sensitivity[];
};

export function buildFallbackAnswer(question: string, context: ChatContext): string {
  const q = question.toLowerCase();
  const snapshot = context.air?.current;
  const value = snapshot?.aqi;
  const category = value == null ? 'unavailable' : `${value} (${aqiCategory(value).category})`;
  if (/sustainab|alternat|emission|transit|carpool|walk|cycl|burn|eco|commute/.test(q)) {
    const elevated = value != null && value > 100;
    const timing = elevated
      ? `Because ${context.location.name}'s estimated model-based AQI is ${category}, favor public transit, carpooling, or combining trips off-peak instead of solo driving, and move vigorous active travel indoors or to a cleaner forecast hour.`
      : value == null
        ? `Current AQI is unavailable for ${context.location.name}, so check local official guidance before long outdoor rides.`
        : `With ${context.location.name}'s estimated model-based AQI at ${category}, walking or cycling short trips along low-traffic side streets, using transit, and bundling errands cuts both tailpipe emissions and street-level exposure.`;
    return `${timing} At home, vent cooking outdoors (or use electric/induction cooking) and avoid burning leaves, trash, or incense because open smoke spikes fine particles directly at breathing height. Open-Meteo data is a model estimate, not official station data.`;
  }
  if (/run|exercise|safe|outside|outdoor/.test(q)) {
    if (value == null) return `I can't confirm current conditions for ${context.location.name}: there isn't enough valid pollutant data to calculate an AQI. Check local official guidance before strenuous outdoor activity.`;
    const cautious = value > 100 || context.sensitivities.length > 0;
    return `For ${context.location.name}, the estimated model-based AQI is ${category}, with ${snapshot?.dominant ?? 'no dominant pollutant available'} as the largest valid sub-index. ${cautious ? 'Consider a shorter or lighter outing, or move strenuous activity indoors—especially since you selected a sensitive household preference.' : 'Outdoor activity may be reasonable; reduce intensity if you feel irritation.'} This is not a medical assessment, and official station data is unavailable.`;
  }
  if (/cause|pollutant|why/.test(q)) {
    if (value == null) return `Pollutant data for ${context.location.name} is incomplete, so I can't identify a dominant pollutant reliably right now.`;
    return `The largest calculated pollutant sub-index in the current Open-Meteo CAMS model estimate is ${snapshot?.dominant ?? 'unavailable'}. That indicates which reported pollutant drives the index here; it does not identify a specific local source.`;
  }
  if (/indoor|home|purifier|ventilat|cook/.test(q)) {
    return 'Use an appropriately sized mechanical HEPA air cleaner where needed, vent cooking emissions outdoors when possible, and avoid smoking or burning indoors. Ventilate when outdoor air is cleaner; close windows during outdoor pollution episodes if practical. Avoid ozone generators—ozone can harm lungs. Plants alone do not meaningfully clean room air.';
  }
  if (/best time|when|travel/.test(q)) {
    const best = context.air?.hourly.filter((point) => point.aqi != null).slice(0, 24).sort((a, b) => (a.aqi ?? Infinity) - (b.aqi ?? Infinity))[0];
    if (!best) return 'There is not enough valid forecast pollutant data to compare outdoor time windows right now.';
    return `The lowest calculated AQI among available forecast hours is ${best.aqi} at ${formatModelTime(best.time)}. This is a model forecast, not a guarantee; check again before leaving.`;
  }
  if (/aqi|today|explain/.test(q)) {
    if (value == null) return `Today's AQI is unavailable for ${context.location.name}: CPCB-style AQI needs at least three valid pollutant sub-indices, including PM2.5 or PM10.`;
    return `For ${context.location.name}, the estimated model-based AQI is ${category}. The index uses the maximum valid CPCB-style pollutant sub-index, not an average; ${snapshot?.dominant ?? 'The dominant pollutant is unavailable'} contributes the highest value. Official station data is unavailable.`;
  }
  return `I can help with outdoor activity, current AQI, forecast timing, indoor air, or low-emission alternatives. For ${context.location.name}, the estimated model-based AQI is ${category}.`;
}

export async function askAssistant(
  question: string,
  context: ChatContext,
  signal?: AbortSignal,
): Promise<{ answer: string; source: 'gemini' | 'fallback' }> {
  try {
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal,
      body: JSON.stringify({
        question,
        location: { name: context.location.name },
        current: context.air?.current ?? null,
        hourly: context.air?.hourly.slice(0, 24) ?? [],
        preferences: { activity: context.activity, sensitivities: context.sensitivities },
      }),
    });
    if (!response.ok) throw new Error(`Assistant service returned ${response.status}`);
    const result = (await response.json()) as { answer?: unknown };
    if (typeof result.answer !== 'string' || !result.answer.trim()) throw new Error('Assistant service returned an invalid answer');
    return { answer: result.answer, source: 'gemini' };
  } catch {
    return { answer: buildFallbackAnswer(question, context), source: 'fallback' };
  }
}
