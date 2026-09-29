# Slack Sweeper Bot

A Slack bot that claims open delivery "sweeper" blocks for a delivery team automatically, during business hours, so a dispatcher doesn't have to watch the channel all day.

## The problem

When a delivery station needs extra coverage, it posts a request in a shared Slack channel, and delivery partners claim it first come, first served. A dispatcher who is busy routing drivers often misses the message and loses the block, even though the team has capacity.

## What it does

- Watches the channel for coverage requests (keywords such as `sweeper coverage` and `sweeper blocks`)
- Replies in the thread within seconds to claim the block
- Only responds from **7:00 AM to 4:00 PM Pacific**, when the team can actually take the work
- Ignores edits, deletions, and other bots, and skips duplicate Slack deliveries so it never claims twice

## How it's built

| Piece | Choice | Why |
|---|---|---|
| Runtime | Node.js + [Slack Bolt](https://slack.dev/bolt-js) | Official Slack SDK |
| Connection | Socket Mode | No public URL or open inbound port needed |
| Hosting | Docker on a home server, `restart: unless-stopped` | Always on, restarts itself after a crash or reboot |
| Monitoring | `/health` endpoint + structured JSON logs | Easy to check and search what it did and why |
| Shutdown | Handles SIGTERM/SIGINT | Clean restarts during deploys |

Design notes:
- **Time-zone safe:** the business-hours check uses `America/Los_Angeles` explicitly, so it works on a server set to UTC.
- **Replies in threads:** it answers in the original message's thread, including requests posted inside threads.
- **Fails fast:** it exits at startup with a clear error if any Slack token is missing.

---

## Setup

### 1. Create the Slack app
1. Go to [api.slack.com/apps](https://api.slack.com/apps) → **Create New App** → **From Scratch**
2. **Socket Mode:** enable it and generate an app-level token with `connections:write` (this is `SLACK_APP_TOKEN`)
3. **OAuth & Permissions → Bot Token Scopes:** add `channels:history`, `chat:write`, and `groups:history` (for private channels). Install to the workspace and copy the bot token (`SLACK_BOT_TOKEN`)
4. **Event Subscriptions:** enable, then subscribe to `message.channels` and `message.groups`
5. **Basic Information:** copy the signing secret (`SLACK_SIGNING_SECRET`)
6. In Slack, run `/invite @SweeperBot` in the channel to monitor

### 2. Run locally
```bash
npm install
cp .env.example .env   # fill in the three tokens
npm start
```

### 3. Run with Docker
```bash
cp docker-compose.example.yml docker-compose.yml
docker compose up -d
docker logs -f slack-sweeper-bot
curl http://localhost:3000/health   # {"status":"healthy",...}
```

Optional: set `RESPONSE_TEXT` in `.env` to change the reply message.

## Troubleshooting

Search the JSON logs:
- `"message":"Auto-response sent"`: the bot claimed a block
- `"in_time_window":false`: message arrived outside business hours
- `"level":"error"`: check tokens and Slack app permissions

| Symptom | Check |
|---|---|
| No reply | Is it between 7 AM and 4 PM PT? Is the bot invited to the channel? |
| Auth errors in logs | Regenerate the tokens and restart |
| Replies to nothing | Confirm `message.channels` / `message.groups` event subscriptions |

Deploy options: any always-on Docker host works (home server, Railway, Render, Fly.io). Serverless platforms like Netlify don't work, because Socket Mode needs a long-running process.
