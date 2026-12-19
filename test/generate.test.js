import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/generate.js';
import { good } from './fixture.js';

let calls = [];
const stub = (status, body) => {
  calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url, init });
    if (status === 'timeout') throw new Error('timeout');
    return { ok: status === 200, status, json: async () => body };
  };
};
const reply = data => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(data) }] } }] });
let ip = 0;
async function post(body, headers = {}, method = 'POST') {
  const res = { status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
  await handler({ method, body, headers: { 'x-forwarded-for': `10.0.0.${++ip}`, ...headers } }, res);
  return res;
}
const input = { topic: 'barish', type: 'song' };
process.env.GEMINI_API_KEY = 'server-key';

test('good reply returns 200', async () => {
  stub(200, reply(good()));
  const r = await post(input);
  assert.equal(r.code, 200);
  assert.equal(r.body.titles.length, 5);
  assert.equal(calls[0].init.headers['x-goog-api-key'], 'server-key');
});

test('visitor key is the one sent, block returns only that key', async () => {
  stub(200, reply(good()));
  const r = await post({ ...input, block: 'titles' }, { 'x-user-key': 'mine' });
  assert.equal(calls[0].init.headers['x-goog-api-key'], 'mine');
  assert.deepEqual(Object.keys(r.body), ['titles']);
});

test('only POST', async () => assert.equal((await post(input, {}, 'GET')).code, 405));

test('bad input is 400 and never calls the model', async () => {
  stub(200, reply(good()));
  const bad = [undefined, { ...input, topic: '' }, { ...input, topic: '   ' }, { ...input, topic: 'a'.repeat(5000) },
    { ...input, type: 'x' }, { ...input, block: '__proto__' }];
  for (const b of bad) assert.equal((await post(b)).code, 400);
  assert.equal(calls.length, 0);
});

test('upstream failures map to clear statuses without leaking the key', async () => {
  for (const [upstream, body, code] of [[429, {}, 429], [403, {}, 401], [400, { error: { message: 'API key not valid' } }, 401],
    [500, {}, 502], [200, {}, 502], [200, reply({ titles: [] }), 502], ['timeout', {}, 502]]) {
    stub(upstream, body);
    const r = await post(input);
    assert.equal(r.code, code, `${upstream}`);
    assert.ok(!JSON.stringify(r.body).includes('server-key'));
  }
});

test('rate limit applies to the server key only', async () => {
  stub(200, reply(good()));
  const same = { 'x-forwarded-for': '1.2.3.4' };
  for (let i = 0; i < 5; i++) assert.equal((await post(input, same)).code, 200);
  assert.equal((await post(input, same)).code, 429);
  assert.equal((await post(input, { ...same, 'x-user-key': 'mine' })).code, 200);
});

test('no key anywhere is 500', async () => {
  delete process.env.GEMINI_API_KEY;
  assert.equal((await post(input)).code, 500);
  process.env.GEMINI_API_KEY = 'server-key';
});

test('default model is the fast stable one and failures log the reason', async () => {
  delete process.env.GEMINI_MODEL;
  stub(404, { error: { message: 'model not found' } });
  const logged = [];
  const original = console.error;
  console.error = (...a) => logged.push(a.join(' '));
  try { await post(input); } finally { console.error = original; }
  assert.ok(calls[0].url.includes('/models/gemini-3.5-flash-lite:'));
  assert.ok(logged.join().includes('404') && logged.join().includes('model not found'));
  assert.ok(!logged.join().includes('server-key'));
});
