// Run with node --test scripts/live-events.test.mjs. No credentials or network required.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

registerHooks({
  resolve(name, context, next) {
    if (name === 'server-only') return { shortCircuit: true, url: 'data:text/javascript,export {}' };
    if (name.startsWith('@/')) return { shortCircuit: true, url: new URL('../' + name.slice(2) + '.ts', import.meta.url).href };
    return next(name === 'next/server' ? 'next/server.js' : name, context);
  },
});
const { GET } = await import('../app/api/events/live/route.ts');

const contests = 'https://codeforces.com/api/contest.list?gym=false';
const ctf = 'https://ctftime.org/api/v1/events/?limit=50';
const founders = 'https://100xfounder.com/events.json';
const brabble = 'https://brabble.ai/rss/hackathons.xml';
const rss = (...items) => '<?xml version="1.0"?><rss version="2.0"><channel>' + items.join('') + '</channel></rss>';
const hackathon = ({ title = 'Build &amp; Ship', slug = 'internshala-build-and-ship', deadline = 'Sat, 26 Dec 2026 02:00:00 GMT', mode = 'Online', link = 'https://brabble.ai/s/' + slug } = {}) =>
  '<item><title>' + title + '</title><link>' + link + '</link><category>HACKATHON</category><pubDate>' + deadline + '</pubDate><description>Student hackathon · via Internshala - Registration closes soon - ' + mode + '</description></item>';

const gemini = /^https:\/\/generativelanguage\.googleapis\.com\/v1beta\/models\/[\w.-]+:generateContent$/;
const mlh = 'https://www.mlh.com/seasons/2027/events/';
const gdg = 'https://gdg.community.dev/gdg-pune/';
const key = 'fixture-gemini-key';
const contest = {
  id: 2300, name: 'Programming round', phase: 'BEFORE', durationSeconds: 7200,
  startTimeSeconds: Date.parse('2026-12-27T19:00:00Z') / 1000,
};
const meetup = {
  id: 10059, name: 'Startup demo day', city: 'Pune', venue: null,
  start: '2026-12-27T09:00:00+00:00', end: '2026-12-27T11:00:00+00:00',
  page_url: 'https://100xfounder.com/?p=10059',
};

// Move beyond the previous test's cache lifetime without exposing a production reset hook.
let clock = Date.parse('2026-12-25T19:00:00Z');
test.beforeEach(t => {
  t.mock.timers.enable({ apis: ['Date'], now: clock });
  clock += 2 * 60 * 60 * 1000;
  const previous = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  t.after(() => {
    if (previous === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previous;
  });
});

function providers(t, overrides = {}) {
  const responses = { [ctf]: [], [brabble]: rss(), [contests]: { status: 'OK', result: [] }, [founders]: { events: [] }, ...overrides };
  const requests = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    const request = new Request(url, init);
    requests.push({ request, signal: init?.signal });
    const fixture = responses[gemini.test(request.url) ? 'gemini' : request.url];
    if (typeof fixture === 'function') return fixture();
    if (typeof fixture === 'string') return new Response(fixture, { headers: { 'Content-Type': 'application/rss+xml' } });
    return Response.json(fixture ?? {}, { status: fixture ? 200 : 503 });
  });
  return requests;
}

test('keyless feeds deduplicate, discard expired and other-city events, and use Pune dates', async t => {
  const calls = providers(t, {
    [contests]: { status: 'OK', result: [contest, { ...contest, id: 2301 },
      { ...contest, id: 2302, name: 'Ended', phase: 'FINISHED', startTimeSeconds: 1 }] },
    [founders]: { events: [
      meetup, { ...meetup, id: 2, name: 'Away', city: 'Noida' },
      { ...meetup, id: 3, name: 'Expired', start: '2026-12-23T10:00:00Z', end: '2026-12-23T13:00:00Z' },
      { ...meetup, id: 4, name: 'Bad date', start: '2027-02-28T10:00:00Z', end: '2027-02-29T13:00:00Z' },
    ] },
  });
  const response = await GET();
  assert.equal(response.status, 200);
  const { events, partial, updatedAt } = await response.json();
  assert.equal(partial, false);
  assert.equal(updatedAt, new Date().toISOString());
  assert.deepEqual(events.map(e => [e.title, e.start]), [
    [meetup.name, '2026-12-27'], [contest.name, '2026-12-28'],
  ]);
  assert.ok(events.every(e => e.type === 'external' && e.where === 'Out of campus'));
  assert.equal(events[0].sourceUrl, meetup.page_url);
  assert.deepEqual(calls.map(c => c.request.url).sort(), [brabble, founders, contests, ctf].sort());
  assert.ok(calls.every(c => c.signal instanceof AbortSignal));
});

test('Gemini only adds dated events from successfully retrieved approved sources', async t => {
  process.env.GEMINI_API_KEY = key;
  const event = {
    title: 'Pune Hackathon', source: 'MLH', start: '2026-12-29', end: '2026-12-30',
    mode: 'Offline', category: 'Hackathon', place: 'Pune',
  };
  const events = [
    { ...event, sourceUrl: 'https://invalid.example/' },
    { ...event, title: 'Impossible date', start: '2027-02-29', end: '2027-02-29' },
    { ...event, title: 'Reversed dates', end: '2026-12-28' },
    { ...event, title: 'Unretrieved', source: 'GDG Pune' },
    { ...event, title: 'Unknown source', source: 'Other' },
  ];
  const calls = providers(t, { gemini: { candidates: [{
    finishReason: 'STOP',
    content: { parts: [{ text: JSON.stringify({ events }) }] },
    urlContextMetadata: { urlMetadata: [
      { retrievedUrl: mlh, urlRetrievalStatus: 'URL_RETRIEVAL_STATUS_SUCCESS' },
      { retrievedUrl: gdg, urlRetrievalStatus: 'URL_RETRIEVAL_STATUS_ERROR' },
    ] },
  }] } });
  const response = await GET();
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.deepEqual(body.events.map(e => [e.title, e.sourceUrl]), [[event.title, mlh]]);
  assert.equal(body.partial, true);
  assert.ok(!JSON.stringify(body).includes(key));
  const google = calls.find(c => gemini.test(c.request.url));
  assert.ok(google?.signal instanceof AbortSignal);
  assert.equal(google.request.method, 'POST');
  assert.equal(google.request.headers.get('x-goog-api-key'), key);
  const payload = await google.request.json();
  assert.ok(payload.tools.some(tool => tool.urlContext || tool.url_context));
  const prompt = payload.contents[0].parts[0].text;
  assert.ok(prompt.includes(mlh) && prompt.includes(gdg));
  assert.ok(!JSON.stringify(payload).includes(key));
  for (const { request } of calls) {
    assert.ok(!request.url.includes(key));
    if (request !== google.request) assert.ok(!request.headers.has('x-goog-api-key'));
  }
});

test('a failed Gemini request leaves direct listings available with a partial status', async t => {
  process.env.GEMINI_API_KEY = key;
  providers(t, {
    [founders]: { events: [meetup] },
    gemini: () => Response.json({ error: key }, { status: 429 }),
  });
  const response = await GET();
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.partial, true);
  assert.deepEqual(body.events.map(e => e.title), [meetup.name]);
  assert.ok(!JSON.stringify(body).includes(key));
});

test('one timed-out provider does not hide another provider’s valid empty list', async t => {
  providers(t, { [contests]: () => { throw new DOMException('Timed out', 'TimeoutError'); } });
  const response = await GET();
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.partial, true);
  assert.deepEqual(body.events, []);
});

test('a total outage returns a generic 503 without leaking credentials or provider errors', async t => {
  process.env.GEMINI_API_KEY = key;
  const unavailable = () => { throw new Error('upstream debug ' + key); };
  providers(t, { [ctf]: unavailable, [contests]: unavailable, [founders]: unavailable, [brabble]: unavailable, gemini: unavailable });
  const response = await GET();
  assert.equal(response.status, 503);
  const body = await response.json();
  assert.deepEqual(Object.keys(body), ['error']);
  assert.equal(typeof body.error, 'string');
  assert.doesNotMatch(body.error, /fixture-gemini-key|upstream debug/);
});

test('overlapping requests and immediate reloads share a fetch until the feed expires', async t => {
  const calls = providers(t, { [contests]: { status: 'OK', result: [contest] } });
  const [first, second] = await Promise.all([GET(), GET()]);
  const feed = await first.json();
  assert.equal(feed.events.length, 1);
  assert.deepEqual(await second.json(), feed);
  assert.deepEqual(await (await GET()).json(), feed);
  assert.deepEqual(calls.map(c => c.request.url).sort(), [brabble, founders, contests, ctf].sort());
  t.mock.timers.tick(31 * 60_000);
  const refreshed = await (await GET()).json();
  assert.notEqual(refreshed.updatedAt, feed.updatedAt);
  assert.deepEqual(refreshed.events, feed.events);
  assert.equal(calls.length, 7);
});

test('Brabble adds online and Pune hackathon deadlines, not expired or unverified listings', async t => {
  const deadline = new Date(Date.now() + 25 * 60_000).toUTCString();
  const past = new Date(Date.now() - 1_000).toUTCString();
  const calls = providers(t, { [brabble]: rss(
    hackathon({ deadline }),
    hackathon({ title: 'Duplicate listing', link: 'https://brabble.ai/s/internshala-build-and-ship', deadline }),
    hackathon({ title: '<![CDATA[Pune Hack Day]]>', slug: 'devpost-pune-hack-day', deadline, mode: 'In person: Pune' }),
    hackathon({ title: 'Past deadline', slug: 'internshala-expired', deadline: past }),
    hackathon({ title: 'Out of area', slug: 'devpost-delhi', deadline, mode: 'In person: Delhi' }),
    hackathon({ title: 'Unsafe link', link: 'https://brabble.ai.evil.test/s/devpost-fake', deadline }),
    hackathon({ title: 'Script link', link: 'javascript:alert(1)', deadline }),
    hackathon({ title: 'Credential link', link: 'https://brabble.ai@evil.test/s/devpost-fake', deadline }),
    hackathon({ title: 'Query link', link: 'https://brabble.ai/s/devpost-fake?redirect=https://evil.test', deadline }),
  ) });
  const response = await GET();
  const body = await response.json();
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(body.events.length, 2);
  assert.ok(body.events.some(e => e.title === 'Build & Ship' && e.source === 'Brabble'
    && e.sourcePlatform === 'Internshala' && e.mode === 'Online'));
  assert.ok(body.events.some(e => e.title === 'Pune Hack Day' && e.source === 'Brabble'
    && e.sourcePlatform === 'Devpost' && e.mode === 'Offline'));
  assert.ok(body.events.every(e => e.deadlineAt === new Date(deadline).toISOString()
    && e.attributionUrl === 'https://brabble.ai/hackathons'));
  t.mock.timers.tick(26 * 60_000);
  assert.deepEqual((await (await GET()).json()).events, []);
  assert.equal(calls.filter(c => c.request.url === brabble).length, 1);
});

test('Brabble listings remain ordered by displayed application date', async t => {
  const deadlineInFiveDays = new Date(Date.now() + 5 * 86_400_000).toUTCString();
  const deadlineInThreeDays = new Date(Date.now() + 3 * 86_400_000).toUTCString();
  providers(t, { [brabble]: rss(
    hackathon({ title: 'Later deadline', slug: 'internshala-later-deadline', deadline: deadlineInFiveDays }),
    hackathon({ title: 'Earlier deadline', slug: 'devpost-earlier-deadline', deadline: deadlineInThreeDays, mode: 'In person: Pune' }),
  ) });

  const { events } = await (await GET()).json();
  assert.deepEqual(events.map(event => event.title), ['Earlier deadline', 'Later deadline']);
  assert.deepEqual(events.map(event => event.start), [...events.map(event => event.start)].sort());
});

test('65 earlier Codeforces contests do not hide a still-open Pune hackathon', async t => {
  const earlierContests = Array.from({ length: 65 }, (_, index) => ({
    ...contest,
    id: 4000 + index,
    name: 'Earlier round ' + index,
    startTimeSeconds: (Date.now() + (index + 1) * 60 * 60_000) / 1000,
  }));
  const deadline = new Date(Date.now() + 20 * 86_400_000).toUTCString();
  providers(t, {
    [contests]: { status: 'OK', result: earlierContests },
    [brabble]: rss(hackathon({
      title: 'Still-open Pune hackathon',
      slug: 'devpost-still-open-pune-hackathon',
      deadline,
      mode: 'In person: Pune',
    })),
  });

  const response = await GET();
  assert.equal(response.status, 200);
  const { events } = await response.json();
  assert.equal(events.length, 64);
  assert.ok(events.some(event => event.title === 'Still-open Pune hackathon'
    && event.category === 'Hackathon' && event.deadlineAt === new Date(deadline).toISOString()));
});

test('64 earlier Brabble listings do not hide a later Pune hackathon', async t => {
  const deadlineBase = Date.parse(new Date(Date.now() + 20 * 86_400_000).toISOString().slice(0, 10) + 'T06:30:00.000Z');
  const earlierListings = Array.from({ length: 64 }, (_, index) => hackathon({
    title: 'Earlier online hackathon ' + index,
    slug: 'internshala-earlier-online-' + index,
    deadline: new Date(deadlineBase + (index + 1) * 60_000).toUTCString(),
  }));
  const targetDeadline = new Date(deadlineBase + 65 * 60_000).toUTCString();
  providers(t, {
    [brabble]: rss(...earlierListings, hackathon({
      title: 'Later Pune hackathon',
      slug: 'devpost-later-pune-hackathon',
      deadline: targetDeadline,
      mode: 'In person: Pune',
    })),
  });

  const response = await GET();
  assert.equal(response.status, 200);
  const { events } = await response.json();
  assert.equal(events.length, 64);
  assert.ok(events.some(event => event.title === 'Later Pune hackathon'
    && event.category === 'Hackathon' && event.deadlineAt === new Date(targetDeadline).toISOString()));
});

test('earlier Pune meetups and online contests do not take slots from eligible hackathons', async t => {
  const earlierContests = Array.from({ length: 63 }, (_, index) => ({
    ...contest,
    id: 5000 + index,
    name: index === 0 ? 'Earlier online contest' : 'Earlier contest ' + index,
    startTimeSeconds: (Date.now() + (index + 1) * 60 * 60_000) / 1000,
  }));
  const meetupStart = new Date(Date.now() + 30 * 60_000);
  const earlierMeetup = {
    ...meetup,
    name: 'Earlier Pune meetup',
    start: meetupStart.toISOString(),
    end: new Date(meetupStart.getTime() + 60 * 60_000).toISOString(),
  };
  const now = Date.now();
  providers(t, {
    [contests]: { status: 'OK', result: earlierContests },
    [founders]: { events: [earlierMeetup] },
    [brabble]: rss(
      hackathon({
        title: 'Reserved Pune hackathon',
        slug: 'devpost-reserved-pune-hackathon',
        deadline: new Date(now + 20 * 86_400_000).toUTCString(),
        mode: 'In person: Pune',
      }),
      hackathon({
        title: 'Reserved online hackathon',
        slug: 'internshala-reserved-online-hackathon',
        deadline: new Date(now + 21 * 86_400_000).toUTCString(),
      }),
    ),
  });

  const response = await GET();
  assert.equal(response.status, 200);
  const { events } = await response.json();
  assert.equal(events.length, 64);
  assert.ok(events.length <= 64);
  assert.ok(events.some(event => event.title === 'Reserved Pune hackathon' && event.category === 'Hackathon'));
  assert.ok(events.some(event => event.title === 'Reserved online hackathon' && event.category === 'Hackathon'));
});

test('an expired reserved Pune deadline promotes the next cached Pune hackathon without refetching', async t => {
  const now = Date.now();
  const expiringDeadline = new Date(now + 60_000).toUTCString();
  const laterDeadline = new Date(now + 20 * 86_400_000).toUTCString();
  const earlierContests = Array.from({ length: 63 }, (_, index) => ({
    ...contest,
    id: 6000 + index,
    name: 'Earlier online contest ' + index,
    startTimeSeconds: (now + (index + 1) * 60 * 60_000) / 1000,
  }));
  const calls = providers(t, {
    [contests]: { status: 'OK', result: earlierContests },
    [brabble]: rss(
      hackathon({
        title: 'Expiring Pune hackathon',
        slug: 'devpost-expiring-pune-hackathon',
        deadline: expiringDeadline,
        mode: 'In person: Pune',
      }),
      hackathon({
        title: 'Cached Pune replacement',
        slug: 'unstop-cached-pune-replacement',
        deadline: laterDeadline,
        mode: 'In person: Pune',
      }),
    ),
  });

  const initial = await (await GET()).json();
  assert.equal(initial.events.length, 64);
  assert.ok(initial.events.length <= 64);
  assert.ok(initial.events.some(event => event.title === 'Expiring Pune hackathon'));
  assert.ok(!initial.events.some(event => event.title === 'Cached Pune replacement'));
  const initialUpdatedAt = initial.updatedAt;
  const upstreamCallCount = calls.length;

  t.mock.timers.tick(61_000);
  const refreshedSelection = await (await GET()).json();
  assert.equal(refreshedSelection.events.length, 64);
  assert.ok(refreshedSelection.events.length <= 64);
  assert.ok(!refreshedSelection.events.some(event => event.title === 'Expiring Pune hackathon'));
  assert.ok(refreshedSelection.events.some(event => event.title === 'Cached Pune replacement'
    && event.category === 'Hackathon'));
  assert.equal(refreshedSelection.updatedAt, initialUpdatedAt);
  assert.equal(calls.length, upstreamCallCount);
});

test('online competitions survive deadline overflow and use IST across months', async t => {
  const row = { id: 123, title: 'Winter round', onsite: false,
    start: '2027-01-31T18:00:00+00:00', finish: '2027-01-31T21:00:00+00:00' };
  const items = Array.from({ length: 70 }, (_, i) => hackathon({
    title: 'Online ' + i, slug: 'unstop-' + (12000 + i),
    deadline: new Date(Date.now() + (i + 1) * 60_000).toUTCString(),
  }));
  providers(t, { [brabble]: rss(...items), [ctf]: [row, row,
    { ...row, title: 'In person', onsite: true }, { ...row, title: 'Bad id', id: '../' },
    { ...row, title: 'Invalid', finish: 'bad' }, { ...row, title: 'Past', start: '2025-01-01T10:00:00Z', finish: '2025-01-01T15:00:00Z' }] });
  const { events } = await (await GET()).json();
  assert.equal(events.length, 64);
  assert.deepEqual(events.filter(e => e.source === 'CTFtime').map(e => [e.title, e.start, e.end, e.mode, e.sourceUrl]),
    [['Winter round', '2027-01-31', '2027-02-01', 'Online', 'https://ctftime.org/event/123']]);
});

test('CTFtime outage preserves other providers', async t => {
  providers(t, { [ctf]: {}, [contests]: { status: 'OK', result: [{
    ...contest, startTimeSeconds: Date.now() / 1000 + 3600,
  }] } });
  const { partial, events } = await (await GET()).json();
  assert.equal(partial, true);
  assert.equal(events[0].source, 'Codeforces');
});

test('Brabble is rate limited independently if the combined feed reports a partial outage', async t => {
  const calls = providers(t, { [contests]: () => { throw new Error('outage'); } });
  assert.equal((await (await GET()).json()).partial, true);
  t.mock.timers.tick(61_000);
  assert.equal((await (await GET()).json()).partial, true);
  assert.equal(calls.filter(c => c.request.url === contests).length, 2);
  assert.equal(calls.filter(c => c.request.url === brabble).length, 1);
  t.mock.timers.tick(60 * 60_000);
  await GET();
  assert.equal(calls.filter(c => c.request.url === brabble).length, 2);
});

test('Brabble application deadline expires exactly at Pune midnight', async t => {
  const deadlineInstant = Date.parse('2026-12-29T18:30:00.000Z');
  t.mock.timers.setTime(deadlineInstant - 1_000);
  const calls = providers(t, {
    [brabble]: rss(hackathon({ deadline: new Date(deadlineInstant).toUTCString() })),
  });

  const beforeDeadline = await (await GET()).json();
  assert.equal(beforeDeadline.events.length, 1);
  assert.equal(beforeDeadline.events[0].start, '2026-12-30');
  assert.equal(beforeDeadline.events[0].deadlineAt, new Date(deadlineInstant).toISOString());

  t.mock.timers.setTime(deadlineInstant);
  const atDeadline = await (await GET()).json();
  assert.deepEqual(atDeadline.events, []);
  assert.equal(calls.filter(call => call.request.url === brabble).length, 1);
});
