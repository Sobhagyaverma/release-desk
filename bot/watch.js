// Posts new uploads within seconds while it runs on your machine: npm run watch
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { run } from './release.js';

export async function watch({ statePath, check, save, rounds, seconds, log = console.log }) {
  const read = () => readFile(statePath, 'utf8').catch(() => '');
  for (let i = 0; i < rounds; i++) {
    const before = await read();
    try {
      await check();
    } catch (err) {
      log(`${err.message} (will retry)`);
    }
    if (await read() !== before) await save();
    await sleep(seconds * 1000);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const statePath = `${root}state/posted.json`;
  const git = (...args) => execFileSync('git', args, { cwd: root, stdio: 'pipe' });
  // Learn what GitHub already posted, so nothing goes out twice. Stops here if this fails.
  git('pull', '--rebase', '--autostash');
  console.log('Watching for new uploads. Ctrl+C to stop.');
  // shortcut: stops after an hour because each check costs 2 of YouTube's 10,000 daily units
  await watch({
    statePath,
    rounds: 240,
    seconds: 15,
    check: () => run({ env: process.env, statePath }),
    save: () => {
      try {
        git('add', 'state/posted.json');
        git('commit', '-m', 'Record posted videos', '--', 'state/posted.json');
        git('pull', '--rebase', '--autostash');
        git('push');
      } catch {
        console.log('Could not push the posted list. Run "git push" before the next GitHub run, or it may post again.');
      }
    },
  });
  console.log('Stopped after one hour. Run it again if you need more time.');
}
