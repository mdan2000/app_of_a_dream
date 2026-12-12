import { json, withRequest } from '@/lib/http';

export const runtime = 'nodejs';
export const maxDuration = 10;

export const POST = withRequest(async (ctx) =>
  json({ next: '/' }, { headers: { 'set-cookie': ctx.endSession() } }),
);
