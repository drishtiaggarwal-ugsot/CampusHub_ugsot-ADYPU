// Run with node --test scripts/firestore.test.mjs on Node 22.15+ with TypeScript support.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const mocks = {
  'server-only': 'export {}',
  '@/lib/auth': 'export const getCurrentUser = async () => globalThis.student; export const getSessionIdToken = async () => globalThis.student ? "fixture" : null;',
  '@/lib/firebase': 'export const firebaseConfig = {projectId: "demo-campus", apiKey: "fixture"};',
};
registerHooks({
  resolve(name, context, next) {
    if (Object.hasOwn(mocks, name)) return { shortCircuit: true, url: 'data:text/javascript,' + encodeURIComponent(mocks[name]) };
    if (name.startsWith('@/')) return { shortCircuit: true, url: new URL('../' + name.slice(2) + '.ts', import.meta.url).href };
    return next(name === 'next/server' ? 'next/server.js' : name, context);
  },
});
const { createDbClient } = await import('../lib/db/client.ts');
const { getPublishedNoticeboardEvents } = await import('../lib/db/noticeboard-events.ts');
const { getEventRegistrationStatuses } = await import('../lib/db/events.ts');
const { firestoreQuery, encodeFirestoreValue, resetFirestoreProbeCache } = await import('../lib/db/firestore-rest.ts');
const { getLeaderboardEntries, getUserLeaderboardPosition } = await import('../lib/db/leaderboard.ts');
const { POST } = await import('../app/api/profile/onboarding/route.ts');
const now = new Date().toISOString();
const requests = [];
let fixtures;
function documents(rows) {
  return Response.json(rows.map(row => ({document: {
    fields: Object.fromEntries(Object.entries(row).map(([k,v]) => [k,encodeFirestoreValue(v)])),
  }})));
}
test.beforeEach(() => {
  resetFirestoreProbeCache();
  globalThis.student = {id:'alice', role:'student'};
  fixtures = {};
  requests.length = 0;
  globalThis.fetch = async (url, init) => {
    const query = JSON.parse(init.body || '{}').structuredQuery;
    requests.push({url, init, query});
    if (!query) return Response.json({}, {status:403});
    return documents(fixtures[query.from[0].collectionId] ?? []);
  };
});

test('guest queries retain visibility constraints and skip profile reads', async () => {
  globalThis.student = null;
  const db = await createDbClient();
  await db.from('profiles').select('*');
  assert.ok(requests.every(r => !r.query || r.query.from[0].collectionId !== 'profiles'));
  fixtures.projects = [{title:'Other'}, {title:'Campus'}];
  const result = await db.from('projects').select('*').or('title.ilike.%camp%').limit(1);
  assert.equal(result.data[0].title, 'Campus');
  const {query} = requests.at(-1);
  assert.equal(query.where.fieldFilter.field.fieldPath,'is_hidden');
  assert.equal(query.where.fieldFilter.value.booleanValue,false);
  assert.equal(query.limit,undefined);
});

test('large membership lists keep privacy filter in every chunk', async () => {
  const db = await createDbClient();
  await db.from('profiles').select('*').in('id', Array.from({length:21},(_,i)=>String(i)));
  const reads = requests.filter(r=>r.query.from[0].collectionId==='profiles');
  assert.equal(reads.length,3);
  for (const {query,init} of reads) {
    assert.equal(init.headers.Authorization,'Bearer fixture');
    assert.equal(query.where.compositeFilter.filters[1].fieldFilter.field.fieldPath,'is_profile_private');
  }
});

test('a denied query never retries as an unrestricted collection read', async () => {
  let calls = 0;
  globalThis.fetch = async () => { calls++; return Response.json({}, {status:403}); };
  await assert.rejects(firestoreQuery('projects',[],{column:'created_at',ascending:false}),/403/);
  assert.equal(calls,1);
});

test('missing index preserves predicates and sorts before limiting', async () => {
  const queries = [];
  globalThis.fetch = async (_,init) => {
    queries.push(JSON.parse(init.body).structuredQuery);
    return queries.length === 1 ? Response.json({error:{status:'FAILED_PRECONDITION'}},{status:400}) :
      documents([{created_at:'2024'}, {created_at:'2026'}]);
  };
  const rows = await firestoreQuery('projects',[{column:'is_hidden',op:'==',value:false}],{column:'created_at',ascending:false},1);
  assert.deepEqual(queries[1].where,queries[0].where);
  assert.equal(queries[1].limit,undefined);
  assert.deepEqual(rows.map(r=>r.created_at),['2026']);
});

test('new posts carry visibility flags and denied writes do not report success', async () => {
  const db = await createDbClient();
  const result = await db.from('forum_posts').insert({title:'Fixture'});
  assert.equal(JSON.parse(requests.at(-1).init.body).fields.is_hidden.booleanValue,false);
  assert.ok(result.error);
  const cancel = await db.rpc('cancel_event_registration',{p_event_id:'fixture'});
  assert.ok(cancel.error);
  const onboarding = await POST(new Request('http://localhost/api/profile/onboarding',{method:'POST',body:'{}'}));
  assert.equal(onboarding.status,500);
});

test('rankings exclude private and hidden students, ignore self-likes and apply date and category filters', async () => {
  fixtures.profiles = ['alice','bob','private','hidden'].map(id=>({
    id,email:id+'@example.org', full_name:id, is_profile_private:id==='private', is_hidden_from_leaderboard:id==='hidden',
  }));
  fixtures.projects = [{id:'p',owner_id:'alice',created_at:now}];
  fixtures.project_likes = ['alice','bob'].map(user_id=>({user_id,project_id:'p',created_at:now}));
  fixtures.event_registrations = ['bob','private','hidden'].map(user_id=>({user_id,registered_at:'2020-01-01'}));
  assert.deepEqual((await getLeaderboardEntries()).map(r=>[r.userId,r.score]),[['alice',16],['bob',2]]);
  assert.equal((await getUserLeaderboardPosition('bob')).pointsToNextRank,14);
  assert.equal((await getLeaderboardEntries({categoryFilter:'events'}))[0].userId,'bob');
  assert.equal((await getLeaderboardEntries({timeFilter:'month'})).length,1);
});

test('a catalog failure is distinct from a successful empty events list', async () => {
  assert.deepEqual(await getPublishedNoticeboardEvents(), []);
  globalThis.fetch = async () => Response.json({}, {status: 503});
  await assert.rejects(getPublishedNoticeboardEvents(), {name: 'NoticeboardEventError', status: 503});
});

test('registration lookup reports an outage only when there are events to check', async () => {
  globalThis.fetch = async () => Response.json({}, {status: 503});
  assert.deepEqual(await getEventRegistrationStatuses([]), []);
  await assert.rejects(getEventRegistrationStatuses(['fixture']), {name: 'EventDataError', status: 503});
});

test('availability and registration both close at midnight in Pune', async (t) => {
  t.mock.timers.enable({apis: ['Date'], now: Date.parse('2026-12-31T18:29:59Z')});
  const event = {id: 'fixture', is_published: true, capacity: 5, registration_deadline: '2026-12-31'};
  fixtures.event_catalog = [event];
  const query = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (init.method === 'GET' && url.includes('/event_catalog/')) {
      const [row] = await documents([event]).json();
      return Response.json(row.document);
    }
    return query(url, init);
  };
  const isOpen = async () => (await getEventRegistrationStatuses(['fixture']))[0].registrationOpen;
  assert.equal(await isOpen(), true);
  t.mock.timers.tick(1000);
  assert.equal(await isOpen(), false);
  const db = await createDbClient();
  const result = await db.rpc('register_for_event', {p_event_id: 'fixture'});
  assert.equal(result.data[0].result, 'deadline_passed');
  assert.ok(requests.every(({init}) => init.method !== 'PATCH'));
});

test('registration enforces publication, duplicate, deadline and capacity checks before writing', async () => {
  const db = await createDbClient();
  const event = {is_published:false, capacity:1, registration_deadline:'2099-01-01'};
  const register = () => db.rpc('register_for_event',{p_event_id:'fixture'});
  const query = globalThis.fetch;
  const writes = [];
  globalThis.fetch = async (url,init) => {
    if (init.method==='POST') return query(url,init);
    if (init.method==='GET' && url.includes('/event_catalog/')) {
      const [row] = await documents([event]).json();
      return Response.json(row.document);
    }
    if (init.method==='GET') return Response.json({}, {status:404});
    writes.push(init.method);
    return Response.json({});
  };
  assert.equal((await register()).error.status,404);
  event.is_published = true;
  fixtures.event_registrations = [{user_id:'alice'}];
  assert.equal((await register()).data[0].result,'already_registered');
  fixtures.event_registrations = [{user_id:'bob'}];
  assert.equal((await register()).data[0].result,'full');
  fixtures.event_registrations = [];
  event.registration_deadline = '2000-01-01';
  assert.equal((await register()).data[0].result,'deadline_passed');
  assert.deepEqual(writes,[]);
  event.registration_deadline = '2099-01-01';
  assert.equal((await register()).data[0].result,'registered');
  assert.equal((await db.rpc('cancel_event_registration',{p_event_id:'fixture'})).data,true);
  assert.deepEqual(writes,['PATCH','DELETE']);
});

test('organizer moderation can still retrieve hidden content', async () => {
  globalThis.student = {id:'organizer',role:'organizer'};
  const db = await createDbClient();
  await db.from('forum_posts').select('*').in('id',['reported']);
  assert.equal(requests.at(-1).query.where.fieldFilter.field.fieldPath,'id');
});
