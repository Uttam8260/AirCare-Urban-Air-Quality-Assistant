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
  if (/precaution|protect|careful|sensitiv|vulnerable|what should|how should|what can|advise|recommend|mask|safe|run|exercise|outside|outdoor/.test(q)) {
    if (value == null) return `I don't have enough pollutant data for ${context.location.name} to calculate an AQI right now. Check your local official monitoring station for current readings before heading out.`;
    const cat = aqiCategory(value);
    const sensitive = context.sensitivities.length > 0;
    const dominant = snapshot?.dominant ?? null;
    const dominantNote = dominant ? ` The main pollutant is ${dominant}.` : '';
    let advice: string;
    if (cat.category === 'Good') {
      advice = `With the estimated model-based AQI at ${category} in ${context.location.name}, air quality is good.${dominantNote} Outdoor activity is generally fine for everyone. Enjoy your day — no special precautions are needed.`;
    } else if (cat.category === 'Satisfactory') {
      advice = `With the estimated model-based AQI at ${category} in ${context.location.name}, air quality is satisfactory.${dominantNote} Most people can go outdoors normally. Sensitive individuals (asthma, allergies, heart or lung conditions) may want to avoid prolonged strenuous exertion outdoors and monitor symptoms.`;
    } else if (cat.category === 'Moderate') {
      advice = `The estimated model-based AQI is ${category} in ${context.location.name}.${dominantNote} At this level, general outdoor activity is usually acceptable for healthy adults, but sensitive groups — children, older adults, or people with respiratory or heart conditions — should limit prolonged vigorous outdoor exertion. Practical steps: take breaks in cool, ventilated indoor spaces; use a well-fitting N95 or KN95 mask if outdoors for extended periods; keep windows closed if outdoor levels remain elevated; and check the AQI forecast before planning intense exercise. This is model-based Open-Meteo data, not official station data.${sensitive ? ' You have indicated a sensitive household — extra caution is recommended.' : ''}`;
    } else if (cat.category === 'Poor') {
      advice = `The estimated model-based AQI is ${category} in ${context.location.name} — this is in the Poor range.${dominantNote} Sensitive groups should avoid outdoor exertion entirely; healthy adults should minimise time outdoors and avoid strenuous activity. Wear an N95 or KN95 mask if you must go out. Keep windows and doors closed, run an air purifier with a HEPA filter indoors if possible, and avoid adding indoor pollution (cooking smoke, candles, incense). Check official guidance for real-time updates. This is model-based Open-Meteo data, not official station data.${sensitive ? ' Sensitive household members should stay indoors.' : ''}`;
    } else {
      advice = `The estimated model-based AQI is ${category} in ${context.location.name} — this is in the ${cat.category} range.${dominantNote} Everyone should avoid outdoor exertion. Stay indoors with windows and doors closed. Use HEPA air purification if available, avoid adding any indoor smoke or fumes, and follow official health authority guidance. This is model-based Open-Meteo data, not official station data.${sensitive ? ' Sensitive household members are at highest risk — avoid any outdoor exposure.' : ''}`;
    }
    return advice;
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
  if (/\baqi\b|explain/.test(q)) {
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
