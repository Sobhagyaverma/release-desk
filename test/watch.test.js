import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { watch } from '../bot/watch.js';

test('saves only when something was posted, and survives errors', async () => {
  const statePath = join(await mkdtemp(join(tmpdir(), 'rd-')), 'posted.json');
  await writeFile(statePath, '1');
  let round = 0, saves = 0;
  const errors = [];
  await watch({
    statePath,
    rounds: 3,
    seconds: 0,
    check: async () => {
      round++;
      if (round === 2) { await writeFile(statePath, '2'); throw new Error('Telegram returned 500'); }
    },
    save: () => saves++,
    log: m => errors.push(m),
  });
  assert.equal(round, 3);
  assert.equal(saves, 1); // the half-successful round is still saved
  assert.ok(errors.some(m => m.includes('Telegram returned 500')));
});
