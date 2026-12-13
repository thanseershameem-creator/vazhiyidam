import { handle } from '../server/api.mjs';

export const config = { maxDuration: 30 };

export default async function handler(request) {
  const forwarded = request.headers.get('x-forwarded-for') || '';
  const ip = forwarded.split(',')[0].trim() || request.headers.get('x-real-ip') || 'unknown';
  return handle(request, { ip });
}
