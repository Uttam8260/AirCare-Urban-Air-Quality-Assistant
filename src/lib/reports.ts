export type LocalReport = {
  id: string;
  type: string;
  description: string;
  location: string;
  reportedAt: string;
};

const STORAGE_KEY = 'aircare.local-reports.v1';
const REPORT_TYPES = ['Construction dust', 'Vehicle smoke', 'Garbage burning', 'Industrial smoke', 'Other'];

export function validateReport(input: Omit<LocalReport, 'id' | 'reportedAt'>): string[] {
  const errors: string[] = [];
  if (!REPORT_TYPES.includes(input.type)) errors.push('Choose a valid observation type.');
  if (input.description.trim().length < 8 || input.description.length > 500) errors.push('Description must be 8–500 characters.');
  if (input.location.length > 120) errors.push('Location must be 120 characters or fewer.');
  return errors;
}

export function saveLocalReport(input: Omit<LocalReport, 'id' | 'reportedAt'>): LocalReport {
  const errors = validateReport(input);
  if (errors.length) throw new Error(errors.join(' '));
  const report: LocalReport = { ...input, description: input.description.trim(), id: crypto.randomUUID(), reportedAt: new Date().toISOString() };
  const reports = getLocalReports();
  localStorage.setItem(STORAGE_KEY, JSON.stringify([report, ...reports].slice(0, 50)));
  return report;
}

export function getLocalReports(): LocalReport[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(value) ? value.filter(isLocalReport) : [];
  } catch {
    return [];
  }
}

function isLocalReport(value: unknown): value is LocalReport {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return ['id', 'type', 'description', 'location', 'reportedAt'].every((key) => typeof record[key] === 'string');
}
