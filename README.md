# Release Desk

Two small tools for releasing AI-made songs and short films on YouTube.

- **Idea machine** (web page): enter a topic, pick Song or Short film, and get 5 titles, a description and 15 hashtags in Hinglish on a Studio-style upload screen. Regenerate any block.
- **Release bot**: finds new public uploads, including Shorts, and posts title and link to Discord and Telegram. Run it on your machine with `npm run watch` to post within seconds of YouTube listing a video, or let GitHub Actions run it on a schedule.

## See it

- Live page: https://release-desk-52bb.vercel.app
- Discord demo channel: https://discord.gg/XUH9Ss58AD
- Telegram demo channel: https://t.me/releasedesk_demo

## Run the page

Needs Node 22 or newer and a [Gemini API key](https://aistudio.google.com/apikey). No packages to install.

```bash
cp .env.example .env.local   # add GEMINI_API_KEY
npm run dev                  # http://localhost:3000
npm test
```

Deploy: import the repo in Vercel and add the `GEMINI_API_KEY` environment variable.

## Set up the bot

In the repository, under Settings → Secrets and variables → Actions:

| Name | Kind | What it is |
|---|---|---|
| `YOUTUBE_API_KEY` | secret | Key with "YouTube Data API v3" enabled |
| `YOUTUBE_CHANNEL_ID` | variable | Starts with `UC`. The bot stays off until this is set |
| `DISCORD_WEBHOOK_URL` | secret | Channel settings → Integrations → Webhooks |
| `TELEGRAM_BOT_TOKEN` | secret | From @BotFather |
| `TELEGRAM_CHAT_ID` | variable | `@yourchannel`, with the bot added as admin |

Run it from Actions → Release bot → Run workflow. The first run records existing videos and posts nothing. Give a video ID to post that one, or tick `dry_run` to only print the message.

## Post within seconds

The GitHub workflow is scheduled four times an hour, but GitHub does not guarantee when, or whether, a run starts. In testing, runs started by hand worked and no scheduled run had started yet. To post right away, put the bot values in `.env.local` and run `npm run watch`. It checks every 15 seconds for up to an hour.

## Limits

- The page uses a free Gemini quota that can run out. "Use your own Gemini key" covers that; the key passes through the server and is not stored.
- The rate limit (5 requests a minute per visitor) resets when the server restarts.
- GitHub can run schedules late or skip them, and disables them in a public repo after 60 days without activity.
- A premiere or scheduled stream may be posted before it starts.

## How it was built

Plain HTML, CSS and JavaScript, one Vercel function, Node's built-in test runner. Built with Claude Code.
