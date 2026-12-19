// Posts new YouTube uploads to Discord and Telegram. Run by .github/workflows/release.yml.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

async function getJson(url) {
  const res = await fetch(url);
  if (res.status === 404 && url.includes('/playlistItems?')) return { items: [] }; // channel with no uploads yet
  if (!res.ok) throw new Error(`YouTube returned ${res.status}`);
  return res.json();
}

async function send(name, url, body) {
  // The URL holds a secret, so it never goes into an error message.
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  }).catch(() => { throw new Error(`${name} could not be reached`); });
  if (!res.ok) throw new Error(`${name} returned ${res.status}`);
}

function destinations(env) {
  const out = {};
  if (env.DISCORD_WEBHOOK_URL) {
    out.discord = text => send('Discord', env.DISCORD_WEBHOOK_URL, { content: text, allowed_mentions: { parse: [] } });
  }
  if (env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID) {
    out.telegram = text => send('Telegram', `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`,
      { chat_id: env.TELEGRAM_CHAT_ID, text });
  }
  return out;
}

async function loadState(path) {
  let raw;
  try {
    raw = await readFile(path, 'utf8');
  } catch (err) {
    if (err.code === 'ENOENT') return {};
    throw err;
  }
  const state = JSON.parse(raw); // a corrupt file stops the run before anything is posted
  if (!Object.values(state).every(Array.isArray)) throw new Error('State file has the wrong shape');
  return state;
}

export async function run({ env, statePath, videoId, dryRun }) {
  const { YOUTUBE_API_KEY: key, YOUTUBE_CHANNEL_ID: channel } = env;
  if (!key || !channel) throw new Error('Set YOUTUBE_API_KEY and YOUTUBE_CHANNEL_ID');
  const posts = destinations(env);
  if (!Object.keys(posts).length && !dryRun) throw new Error('Set a Discord webhook or a Telegram bot and chat');

  const api = (path, params) => getJson(`https://www.googleapis.com/youtube/v3/${path}?${new URLSearchParams({ ...params, key })}`);
  const channels = await api('channels', { part: 'contentDetails', id: channel });
  const playlistId = channels.items?.[0]?.contentDetails.relatedPlaylists.uploads;
  if (!playlistId) throw new Error('Channel not found. Check YOUTUBE_CHANNEL_ID');
  const { items } = await api('playlistItems', { part: 'snippet', maxResults: 50, playlistId });
  const uploads = items.map(i => ({ id: i.snippet.resourceId.videoId, title: i.snippet.title }));

  const state = await loadState(statePath);
  const save = async () => {
    if (dryRun) return;
    await mkdir(dirname(statePath), { recursive: true });
    await writeFile(statePath, JSON.stringify(state, null, 2) + '\n');
  };
  const record = async (name, id) => {
    state[name] = [...state[name].filter(x => x !== id), id].slice(-200);
    await save();
  };

  // A destination seen for the first time records what already exists instead of posting it.
  const added = Object.keys(posts).filter(name => !state[name]);
  for (const name of added) state[name] = uploads.map(u => u.id).reverse();
  if (added.length) await save();

  let picked;
  if (videoId) {
    const found = await api('videos', { part: 'snippet', id: videoId });
    if (!found.items?.length) throw new Error('Video not found or not public');
    picked = { id: videoId, title: found.items[0].snippet.title };
  }

  const message = v => `${v.title}\nhttps://youtu.be/${v.id}`;
  if (dryRun) {
    console.log(picked ? message(picked) : uploads.slice(0, 3).map(message).join('\n\n'));
    return;
  }

  const failures = [];
  for (const [name, post] of Object.entries(posts)) {
    // Only the newest 10 count as new, so deleting a video can't revive an old one.
    const fresh = picked ? [picked] : uploads.slice(0, 10).filter(u => !state[name].includes(u.id)).reverse().slice(0, 3);
    for (const v of fresh) {
      try {
        await post(message(v));
      } catch (err) {
        failures.push(err.message);
        break; // keep order; retry on the next run
      }
      await record(name, v.id);
      console.log(`Posted ${v.id} to ${name}`);
    }
  }
  if (failures.length) throw new Error(failures.join('; '));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  run({
    env: process.env,
    statePath: fileURLToPath(new URL('../state/posted.json', import.meta.url)),
    videoId: process.env.VIDEO_ID || undefined,
    dryRun: ['1', 'true'].includes(process.env.DRY_RUN),
  }).catch(err => {
    console.error(err.message);
    process.exitCode = 1;
  });
}
