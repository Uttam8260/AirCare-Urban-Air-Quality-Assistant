export function modelHour(value: string): number | null {
  const match = value.match(/T(\d{2}):(\d{2})/);
  if (!match) return null;
  const hour = Number(match[1]);
  return hour >= 0 && hour <= 23 ? hour : null;
}

export function nextForecastTimes(times: Array<string | number | null>, currentTime: string | null): string[] {
  const validTimes = times.filter((time): time is string => typeof time === 'string');
  if (!currentTime || !/^\d{4}-\d{2}-\d{2}T\d{2}/.test(currentTime)) return validTimes.slice(0, 24);
  const currentHour = currentTime.slice(0, 13);
  return validTimes.filter((time) => time.slice(0, 13) >= currentHour).slice(0, 24);
}

export function formatModelTime(value: string, includeDate = false): string {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!match) return 'Time unavailable';
  const [, year, month, day, rawHour, minute] = match;
  const hour = Number(rawHour);
  const period = hour >= 12 ? 'PM' : 'AM';
  const clock = `${hour % 12 || 12}:${minute} ${period}`;
  if (!includeDate) return clock;
  const weekday = new Intl.DateTimeFormat('en', { weekday: 'short', timeZone: 'UTC' })
    .format(new Date(Date.UTC(Number(year), Number(month) - 1, Number(day))));
  return `${weekday}, ${clock}`;
}
