import type { Activity, AirSnapshot, HourlyPoint, Sensitivity } from '../types';
import { aqiCategory } from './aqi';
import { modelHour } from './time';

export type Recommendation = {
  title: string;
  action: string;
  when: string;
  reason: string;
  data: string;
  effort: string;
  cost: string;
  limitation: string;
  tone: 'good' | 'caution' | 'urgent';
};

export type SustainableAlternative = {
  category: 'MOBILITY' | 'DAILY ROUTINE' | 'HOME ENERGY' | 'ZERO BURNING';
  title: string;
  action: string;
  why: string;
  tradeoff: string;
};

export type PlanPreferences = { activity: Activity; preferredHour: number; sensitivities: Sensitivity[] };

export function bestOutdoorWindow(hourly: HourlyPoint[], preferredHour: number): HourlyPoint | null {
  const candidates = hourly
    .filter((point) => point.aqi != null)
    .slice(0, 24)
    .sort((a, b) => {
      const hourA = modelHour(a.time) ?? preferredHour;
      const hourB = modelHour(b.time) ?? preferredHour;
      const distanceA = Math.abs(hourA - preferredHour);
      const distanceB = Math.abs(hourB - preferredHour);
      const scoreA = (a.aqi ?? Infinity) + Math.min(distanceA, 24 - distanceA) * 2;
      const scoreB = (b.aqi ?? Infinity) + Math.min(distanceB, 24 - distanceB) * 2;
      return scoreA - scoreB;
    });
  return candidates[0] ?? null;
}

export function buildRecommendations(
  air: AirSnapshot | null,
  hourly: HourlyPoint[],
  preferences: PlanPreferences,
): Recommendation[] {
  const window = bestOutdoorWindow(hourly, preferences.preferredHour);
  const aqi = air?.aqi ?? null;
  const sensitive = preferences.sensitivities.length > 0;
  const windowLabel = window
    ? new Date(2000, 0, 1, modelHour(window.time) ?? 0, Number(window.time.slice(14, 16))).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    : 'No reliable window in the available forecast';
  if (aqi == null) {
    return [
      {
        title: 'Plan with current conditions unavailable',
        action: 'Check local official air-quality guidance before strenuous outdoor activity. Refresh when connectivity is available.',
        when: 'Until model data is available',
        reason: 'Air-quality readings are missing or do not meet the minimum data needed to calculate CPCB-style AQI, so assuming air is clean could misjudge exposure.',
        data: 'No valid calculated AQI',
        effort: 'Low',
        cost: 'Free',
        limitation: 'Model forecast only; no official station data is connected.',
        tone: 'caution',
      },
      lowEmissionRoutineCard(preferences, null, 'Unavailable'),
    ];
  }
  const activityNoun = preferences.activity === 'Exercise' ? 'vigorous exercise' : preferences.activity.toLowerCase();
  const recommendations: Recommendation[] = [];
  if (aqi <= 100) {
    recommendations.push({
      title: 'A reasonable time to head outside',
      action: `Consider your planned ${activityNoun}; choose lower-traffic side streets and shorten or ease intensity if you notice irritation.`,
      when: 'Current conditions',
      reason: `Estimated AQI is ${aqi} (${aqiCategory(aqi).category}). Lower-traffic routes reduce brief spikes from nearby tailpipe exhaust while keeping your routine active.`,
      data: `Estimated model-based AQI ${aqi}; dominant pollutant ${air?.dominant ?? 'unavailable'}.`,
      effort: 'Low',
      cost: 'Free',
      limitation: 'AQI is a model-based estimate, not a medical assessment.',
      tone: 'good',
    });
  } else {
    recommendations.push({
      title: sensitive ? 'Choose a lower-exposure option' : 'Reduce outdoor exertion',
      action: sensitive
        ? 'Move exercise indoors if possible, keep outdoor time shorter, and follow your clinician’s existing care plan.'
        : 'Consider lighter activity, a shorter route away from busy roads, or an indoor alternative.',
      when: 'Now',
      reason: `Estimated AQI is ${aqi} (${aqiCategory(aqi).category}).${sensitive ? ' Selected household sensitivities warrant extra caution.' : ''} Faster breathing during exertion draws more pollutants deeper into the lungs.`,
      data: `Estimated model-based AQI ${aqi}; dominant pollutant ${air?.dominant ?? 'unavailable'}.`,
      effort: 'Low',
      cost: 'Free to low',
      limitation: 'This is general guidance, not a health diagnosis. Follow local health advisories.',
      tone: aqi > 200 ? 'urgent' : 'caution',
    });
  }
  if (window) {
    recommendations.push({
      title: `Your lower-AQI forecast window: ${windowLabel}`,
      action: `If your ${activityNoun} is flexible, consider moving it to this forecast hour.`,
      when: windowLabel,
      reason: `Among the next 24 forecast hours, this balances the lowest estimated AQI with your preferred time (${String(preferences.preferredHour).padStart(2, '0')}:00), helping cut peak exposure.`,
      data: `Forecast AQI estimate ${window.aqi}; PM2.5 ${window.pm25 == null ? 'unavailable' : `${window.pm25.toFixed(1)} µg/m³`}; PM10 ${window.pm10 == null ? 'unavailable' : `${window.pm10.toFixed(1)} µg/m³`}.`,
      effort: 'Low',
      cost: 'Free',
      limitation: 'Forecast conditions can change and this estimate does not account for every street-level source.',
      tone: 'good',
    });
  }
  recommendations.push(lowEmissionRoutineCard(preferences, aqi, air?.dominant ?? 'Unavailable'));
  recommendations.push({
    title: 'Keep indoor air in mind',
    action: 'When outdoor pollution is elevated, keep windows closed if practical and avoid adding indoor smoke; ventilate when outdoor conditions improve.',
    when: 'As conditions change',
    reason: 'Indoor air reflects both outdoor pollution entering through openings and indoor combustion sources such as cooking smoke, so timing ventilation protects indoor breathing space.',
    data: 'Outdoor AQI estimate and forecast trend',
    effort: 'Low',
    cost: 'Free',
    limitation: 'Room ventilation and building conditions vary; use local advice for specific health concerns.',
    tone: aqi > 100 ? 'caution' : 'good',
  });
  return recommendations;
}

function lowEmissionRoutineCard(
  preferences: PlanPreferences,
  aqi: number | null,
  dominant: string,
): Recommendation {
  const highPollution = aqi != null && aqi > 100;
  if (preferences.activity === 'Commute') {
    return {
      title: 'Shift to a low-emission commute routine',
      action: highPollution
        ? 'Combine errands into one trip, use rail or public transit, carpool, or work remotely if available; avoid idling in congested traffic.'
        : 'Walk, cycle on quieter streets, or take public transit instead of solo driving, and bundle errands into a single trip.',
      when: `Around ${String(preferences.preferredHour).padStart(2, '0')}:00`,
      reason: 'Stop-and-go motor traffic concentrates exhaust (NO₂, CO, and fine particles) right at street breathing height; cutting solo vehicle miles lowers both your exposure and neighborhood emissions.',
      data: aqi == null
        ? 'Selected activity: Commute (AQI unavailable)'
        : `Selected activity: Commute; estimated AQI ${aqi}; dominant pollutant ${dominant}`,
      effort: 'Low to medium',
      cost: 'Free to low',
      limitation: 'Transit coverage, safe cycling infrastructure, and schedule flexibility vary by neighborhood.',
      tone: highPollution ? 'caution' : 'good',
    };
  }
  if (preferences.activity === 'Exercise') {
    return {
      title: 'Choose low-emission travel to your workout',
      action: highPollution
        ? 'Skip driving to a gym or park; do bodyweight or indoor mobility work at home and save outdoor runs for cleaner forecast hours.'
        : 'Start your run or ride directly from home or along greenways rather than driving to a trailhead.',
      when: `Around ${String(preferences.preferredHour).padStart(2, '0')}:00`,
      reason: 'Avoiding a short car trip eliminates cold-start exhaust emissions—when catalytic converters are coolest and emit more pollutants—while keeping exertion away from traffic corridors.',
      data: aqi == null
        ? 'Selected activity: Exercise (AQI unavailable)'
        : `Selected activity: Exercise; estimated AQI ${aqi}; dominant pollutant ${dominant}`,
      effort: 'Low',
      cost: 'Free',
      limitation: 'Home space and outdoor air quality vary; adapt intensity to how you feel.',
      tone: 'good',
    };
  }
  return {
    title: 'Keep outdoor errands low-emission',
    action: 'Group errands into one loop on foot or transit where practical, turn off engines while waiting, and never burn yard trimmings or household waste.',
    when: `Around ${String(preferences.preferredHour).padStart(2, '0')}:00`,
    reason: 'Local idling and small-scale open burning release concentrated PM2.5 and smoke directly into the same air your household breathes.',
    data: aqi == null
      ? 'Selected activity: Outdoor time (AQI unavailable)'
      : `Selected activity: Outdoor time; estimated AQI ${aqi}; dominant pollutant ${dominant}`,
    effort: 'Low',
    cost: 'Free',
    limitation: 'Distance, weather, and mobility needs determine which errands can be done without a car.',
    tone: 'good',
  };
}

export function buildSustainableAlternatives(
  air: AirSnapshot | null,
  preferences: PlanPreferences,
): SustainableAlternative[] {
  const aqi = air?.aqi ?? null;
  const elevated = aqi != null && aqi > 100;
  const dominant = air?.dominant ?? 'Unavailable';
  return [
    {
      category: 'MOBILITY',
      title: elevated ? 'Public transit or carpool over solo driving' : 'Walk or cycle on low-traffic side streets',
      action: elevated
        ? 'Use metro, bus, shared rides, or remote meetings for non-urgent trips instead of a single-occupancy vehicle.'
        : 'Swap short car or motorbike trips (< 3 km) for walking or cycling along shaded, low-traffic streets during cleaner hours.',
      why: 'Reduces tailpipe NO₂, CO, and brake/tire particulate emissions in dense streets while keeping personal exposure away from heavy traffic.',
      tradeoff: 'Takes extra travel time or planning; check the hourly forecast before active travel.',
    },
    {
      category: 'DAILY ROUTINE',
      title: 'Trip-chaining & zero engine idling',
      action: `Plan your ${preferences.activity.toLowerCase()} and daily errands in one off-peak loop, and switch off your engine if parked for more than 30 seconds.`,
      why: 'Fewer cold starts and less idling prevent avoidable fuel burn and curb localized exhaust spikes outside schools, shops, and homes.',
      tradeoff: 'Requires grouping errands ahead of time; avoid turning off AC in unsafe extreme heat.',
    },
    {
      category: 'HOME ENERGY',
      title: 'Electric or induction cooking with outdoor venting',
      action: 'Favor electric, induction, or clean-burning stoves with a vented range hood over solid fuels or unvented burners, and reduce unnecessary AC/heater load.',
      why: 'Indoor combustion emits PM2.5 and NO₂ directly into living spaces, while lower electricity demand reduces upstream power-plant emissions.',
      tradeoff: 'Equipment changes carry upfront cost; even without new appliances, using lids and outdoor venting helps right away.',
    },
    {
      category: 'ZERO BURNING',
      title: 'Compost or municipal pickup instead of burning',
      action: 'Compost dry leaves or use municipal waste collection rather than burning garden debris, trash, or smoky incense.',
      why: dominant === 'PM2.5' || dominant === 'PM10'
        ? `Open burning produces dense smoke and fine particles—especially relevant when ${dominant} is already the largest sub-index here.`
        : 'Open burning releases dense PM2.5, soot, and toxic gases that linger at ground level and worsen neighborhood air for hours.',
      tradeoff: 'Requires local waste or compost space; report recurring illegal burning through local civic channels.',
    },
  ];
}
