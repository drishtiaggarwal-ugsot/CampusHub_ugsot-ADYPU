import { liveEvents } from '@/lib/live-events';

export async function GET() {
  const feed = await liveEvents();
  if (!feed) {
    return Response.json({ error: 'External events are temporarily unavailable.' }, {
      status: 503, headers: { 'Cache-Control': 'no-store', 'Retry-After': '60' },
    });
  }
  return Response.json(feed, {
    headers: { 'Cache-Control': feed.partial || feed.events.some(event => event.deadlineAt) ? 'no-store' : 'public, max-age=0, s-maxage=300' },
  });
}
