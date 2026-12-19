import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { run } from '../bot/release.js';

const env = {
  YOUTUBE_API_KEY: 'yt', YOUTUBE_CHANNEL_ID: 'UC1',
  DISCORD_WEBHOOK_URL: 'https://discord.test/hook',
  TELEGRAM_BOT_TOKEN: 'tok', TELEGRAM_CHAT_ID: '@demo',
};
const video = id => ({ snippet: { title: `T ${id}`, resourceId: { videoId: id } } });
let sent, uploads, failing;
function stub(ids) {
  sent = [];
  uploads = ids; // newest first, like YouTube
  failing = null;
  globalThis.fetch = async (url, init) => {
    url = String(url);
    const ok = json => ({ ok: true, status: 200, json: async () => json });
    if (url.includes('/channels?')) return ok({ items: [{ contentDetails: { relatedPlaylists: { uploads: 'UU1' } } }] });
    if (url.includes('/playlistItems?')) return ok({ items: uploads.map(video) });
    if (url.includes('/videos?')) return ok({ items: url.includes('id=gone') ? [] : [{ snippet: { title: 'Picked' } }] });
    const to = url.includes('discord') ? 'discord' : 'telegram';
    const body = JSON.parse(init.body);
    if (failing === to && (body.content ?? body.text).endsWith('/b')) return { ok: false, status: 500 };
    sent.push({ to, body });
    return ok({});
  };
}
const fresh = async () => join(await mkdtemp(join(tmpdir(), 'rd-')), 'posted.json');
const state = async p => JSON.parse(await readFile(p, 'utf8'));
const texts = to => sent.filter(s => s.to === to).map(s => s.body.content ?? s.body.text);

test('first run records videos and posts nothing', async () => {
  const statePath = await fresh();
  stub(['b', 'a']);
  await run({ env, statePath });
  assert.equal(sent.length, 0);
  assert.deepEqual(await state(statePath), { discord: ['a', 'b'], telegram: ['a', 'b'] });
});

test('corrupt state fails and posts nothing', async () => {
  const statePath = await fresh();
  await writeFile(statePath, '{oops');
  stub(['a']);
  await assert.rejects(run({ env, statePath }));
  assert.equal(sent.length, 0);
});

test('posts new videos once, oldest first, at most 3, title and link only', async () => {
  const statePath = await fresh();
  stub(['old']);
  await run({ env, statePath });
  stub(['e', 'd', 'c', 'b', 'old']);
  await run({ env, statePath });
  assert.deepEqual(texts('discord'), ['b', 'c', 'd'].map(id => `T ${id}\nhttps://youtu.be/${id}`));
  assert.deepEqual(texts('telegram'), texts('discord'));
  assert.deepEqual(sent[0].body.allowed_mentions, { parse: [] });
  assert.equal(sent.find(s => s.to === 'telegram').body.chat_id, '@demo');
  sent = [];
  await run({ env, statePath });
  assert.equal(texts('discord').length, 1); // the fourth one
  sent = [];
  await run({ env, statePath });
  assert.equal(sent.length, 0);
});

test('a failed destination retries without reposting to the other', async () => {
  const statePath = await fresh();
  stub(['old']);
  await run({ env, statePath });
  stub(['b', 'a', 'old']);
  failing = 'telegram';
  await assert.rejects(run({ env, statePath }));
  assert.equal(texts('discord').length, 2);
  assert.deepEqual((await state(statePath)).telegram, ['old', 'a']);
  stub(['b', 'a', 'old']);
  await run({ env, statePath });
  assert.equal(texts('discord').length, 0);
  assert.deepEqual(texts('telegram'), ['T b\nhttps://youtu.be/b']);
});

test('videoId posts one video, even as the first run, without flooding later', async () => {
  const statePath = await fresh();
  stub(['b', 'a']);
  await run({ env, statePath, videoId: 'a' });
  assert.deepEqual(texts('discord'), ['Picked\nhttps://youtu.be/a']);
  sent = [];
  await run({ env, statePath });
  assert.equal(sent.length, 0);
  await assert.rejects(run({ env, statePath, videoId: 'gone' }));
});

test('dry run posts and writes nothing', async () => {
  const statePath = await fresh();
  stub(['a']);
  await run({ env, statePath, videoId: 'a', dryRun: true });
  assert.equal(sent.length, 0);
  await assert.rejects(readFile(statePath));
});

test('only configured destinations are used, and one is required', async () => {
  const statePath = await fresh();
  stub(['a']);
  await run({ env: { ...env, TELEGRAM_BOT_TOKEN: '' }, statePath, videoId: 'a' });
  assert.deepEqual(sent.map(s => s.to), ['discord']);
  await assert.rejects(run({ env: { YOUTUBE_API_KEY: 'yt', YOUTUBE_CHANNEL_ID: 'UC1' }, statePath }));
});
