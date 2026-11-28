import { supabase } from './supabase';
import { validateReport, type LocalReport } from './reports';

type ReportRow = {
  id: string;
  type: string;
  description: string;
  location: string;
  reported_at: string;
};

export async function fetchPrivateReports(): Promise<LocalReport[]> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase.from('pollution_reports')
    .select('id,type,description,location,reported_at')
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw new Error(error.message);
  return (data as ReportRow[]).map((row) => ({
    id: row.id,
    type: row.type,
    description: row.description,
    location: row.location,
    reportedAt: row.reported_at,
  }));
}

export async function savePrivateReport(userId: string, report: Omit<LocalReport, 'id' | 'reportedAt'>): Promise<LocalReport> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const errors = validateReport(report);
  if (errors.length) throw new Error(errors.join(' '));
  const { data, error } = await supabase.from('pollution_reports')
    .insert({
      user_id: userId,
      type: report.type,
      description: report.description.trim(),
      location: report.location.trim(),
    })
    .select('id,type,description,location,reported_at')
    .single();
  if (error) throw new Error(error.message);
  const row = data as ReportRow;
  return {
    id: row.id,
    type: row.type,
    description: row.description,
    location: row.location,
    reportedAt: row.reported_at,
  };
}
