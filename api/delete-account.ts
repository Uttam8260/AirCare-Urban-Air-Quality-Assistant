import { createClient } from '@supabase/supabase-js';

type ApiRequest = {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
};
type ApiResponse = {
  setHeader(name: string, value: string): ApiResponse;
  status(code: number): ApiResponse;
  json(body: unknown): ApiResponse;
};

const recentDeletes = new Map<string, number[]>();

export default async function handler(request: ApiRequest, response: ApiResponse) {
  response.setHeader('Cache-Control', 'no-store');
  if (request.method !== 'POST') return response.status(405).json({ error: 'Method not allowed' });
  const host = request.headers.host;
  const origin = request.headers.origin;
  if (typeof host !== 'string' || (origin !== undefined &&
      (typeof origin !== 'string' || !sameOrigin(origin, host)))) {
    return response.status(403).json({ error: 'Origin not allowed' });
  }
  const authorization = request.headers.authorization;
  if (typeof authorization !== 'string' || !authorization.startsWith('Bearer ')) {
    return response.status(401).json({ error: 'Sign in again before deleting your account.' });
  }
  const url = process.env.SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anonKey || !serviceRoleKey) {
    return response.status(503).json({ error: 'Secure account deletion is not configured on this deployment.' });
  }

  try {
    const token = authorization.slice('Bearer '.length);
    const publicClient = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await publicClient.auth.getUser(token);
    if (error || !data.user) return response.status(401).json({ error: 'Your session expired. Sign in again.' });
    const now = Date.now();
    if (recentDeletes.size > 500) {
      for (const [id, times] of recentDeletes) {
        if (!times.some((time) => now - time < 60_000)) recentDeletes.delete(id);
      }
    }
    const attempts = (recentDeletes.get(data.user.id) ?? []).filter((time) => now - time < 60_000);
    if (attempts.length >= 2) return response.status(429).json({ error: 'Please wait before trying account deletion again.' });
    recentDeletes.set(data.user.id, [...attempts, now]);

    const adminClient = createClient(url, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { error: deleteError } = await adminClient.auth.admin.deleteUser(data.user.id);
    if (deleteError) return response.status(502).json({ error: 'Account deletion could not be completed. Please contact support.' });
    return response.status(200).json({ deleted: true });
  } catch {
    return response.status(502).json({ error: 'Account deletion is temporarily unavailable.' });
  }
}

function sameOrigin(origin: string, host: string): boolean {
  try {
    return new URL(origin).host.toLowerCase() === host.toLowerCase();
  } catch {
    return false;
  }
}
