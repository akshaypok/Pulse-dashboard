import crypto from 'node:crypto';

/** Bearer-token check for the JSON API. With no TING_API_TOKEN set, the API is closed. */
export function authorized(req: Request) {
  const token = process.env.TING_API_TOKEN;
  if (!token) return false;
  const given = Buffer.from(req.headers.get('authorization') ?? '');
  const want = Buffer.from(`Bearer ${token}`);
  return given.length === want.length && crypto.timingSafeEqual(given, want);
}
