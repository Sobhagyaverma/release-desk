import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPrompt, schemaFor, validate } from '../lib/prompt.js';
import { good } from './fixture.js';

test('prompt has topic, type, Hinglish and forbids invented names', () => {
  const p = buildPrompt({ topic: 'barish ki raat', type: 'film' });
  for (const s of ['barish ki raat', 'short film', 'Hinglish', 'Never invent names']) assert.ok(p.includes(s), s);
});

test('schemaFor a block has only that key', () => {
  assert.deepEqual(Object.keys(schemaFor('titles').properties), ['titles']);
  assert.deepEqual(Object.keys(schemaFor().properties), ['titles', 'description', 'hashtags']);
});

test('validate accepts a good reply and a single block', () => {
  assert.equal(validate(good()).titles.length, 5);
  assert.deepEqual(Object.keys(validate(good(), 'hashtags')), ['hashtags']);
});

test('validate rejects bad shapes', () => {
  const breakers = [d => d.titles.pop(), d => d.hashtags.pop(), d => (d.description = ''), d => (d.titles[0] = 3)];
  for (const breakIt of breakers) { const d = good(); breakIt(d); assert.throws(() => validate(d)); }
  assert.throws(() => validate(null));
});

test('validate cleans hashtags and titles', () => {
  const d = good();
  d.hashtags[0] = 'lofi beats';
  d.titles[0] = '<Barish> song';
  const out = validate(d);
  assert.equal(out.hashtags[0], '#lofibeats');
  assert.equal(out.titles[0], 'Barish song');
});
