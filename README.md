# Slack Sweeper Bot

Auto-responds to sweeper coverage messages with **"Zipity will take it"** — only between **7:00 AM and 4:00 PM Pacific Time**.

---

## Trigger Keywords

The bot fires when a message contains ANY of these:
- `sweeper coverage`
- `LJAM`
- `4-hour sweeper blocks`
- `sweeper blocks`

---

## Setup (One-Time)

### 1. Create a Slack App
1. Go to [api.slack.com/apps](https://api.slack.com/apps) → **Create New App** → **From Scratch**
2. Name it (e.g. `Sweeper Bot`) and pick your workspace

### 2. Enable Socket Mode
- Go to **Socket Mode** in the left sidebar → Enable it
- Generate an **App-Level Token** with `connections:write` scope → copy it as `SLACK_APP_TOKEN`

### 3. Add Bot OAuth Scopes
Under **OAuth & Permissions** → **Bot Token Scopes**, add:
- `channels:history`
- `chat:write`
- `groups:history` (if using private channels)

Install the app to your workspace → copy the **Bot User OAuth Token** as `SLACK_BOT_TOKEN`

### 4. Enable Events
- Go to **Event Subscriptions** → Enable
- Under **Subscribe to Bot Events**, add: `message.channels` and `message.groups`

### 5. Get Signing Secret
- Go to **Basic Information** → copy **Signing Secret** as `SLACK_SIGNING_SECRET`

### 6. Invite Bot to Channel
In Slack: `/invite @SweeperBot` in the channel you want it to monitor

---

## Install & Run

```bash
# Clone / copy files
npm install

# Set up environment
cp .env.example .env
# Fill in your 3 tokens in .env

# Start the bot
npm start
```

---

## Deploy Options

| Option | Best For | Notes |
|---|---|---|
| **Docker on Raspberry Pi** | ✅ **Recommended** — Home lab, always-on | Full control, no external service, runs alongside other agents |
| **Railway.app** | Zero infrastructure, cloud | Free tier, auto-deploy from GitHub, no setup |
| **Local machine** | Testing / development | `npm start` manually |
| **Render / Fly.io** | Alternative cloud | Similar to Railway |
| **Netlify** | ❌ Not suitable | Serverless breaks Socket Mode |

---

## Production Deployment (Docker on Raspberry Pi)

### Step 1: Prepare Slack Credentials
From your Slack app (api.slack.com/apps), get:
- `SLACK_BOT_TOKEN` = `xoxb-...`
- `SLACK_SIGNING_SECRET` = `...`
- `SLACK_APP_TOKEN` = `xapp-...`

### Step 2: Copy to Pi
Copy the entire `slack-sweeper-bot` directory to your Pi:

```bash
scp -r slack-sweeper-bot/ gio1213@192.168.1.130:~/slack-sweeper-bot
```

### Step 3: Create .env on Pi
SSH into the Pi and create `.env`:

```bash
ssh gio1213@192.168.1.130
cd ~/slack-sweeper-bot
cp .env.example .env
# Edit .env and paste the three Slack tokens:
nano .env
```

### Step 4: Build & Run with Docker
On the Pi, build the image:

```bash
cd ~/slack-sweeper-bot
docker build -t slack-sweeper-bot .
docker run -d --name slack-sweeper-bot \
  --restart unless-stopped \
  --env-file .env \
  -p 3000:3000 \
  slack-sweeper-bot
```

Or use docker-compose if you have a `docker-compose.yml` for multiple services:

```bash
# Copy the example
cp docker-compose.example.yml docker-compose.yml
# Edit to add your .env path:
nano docker-compose.yml
# Then run:
docker-compose up -d
```

### Step 5: Verify Deployment
Check the container is running:

```bash
docker ps | grep slack-sweeper-bot
```

Check logs:

```bash
docker logs slack-sweeper-bot
```

Expected output (in order):
```
{"timestamp":"...","level":"info","message":"Starting DispatchZipity..."}
{"timestamp":"...","level":"info","message":"DispatchZipity started successfully"}
{"timestamp":"...","level":"info","message":"Health check server started on port 3000"}
```

Check the health endpoint from Pi:

```bash
curl http://localhost:3000/health
# Expected: {"status":"healthy","timestamp":"2026-06-07T..."}
```

### Step 6: Test the Bot
In your Slack workspace:

1. Post a message with "sweeper coverage" (between 7 AM and 4 PM PT)
2. The bot should reply with: **"DispatchZipity: Zipity will take it ✅"**
3. Check Pi logs for: `"message":"Auto-response sent"`

If the bot doesn't respond, check:
- Is it within 7 AM – 4 PM PT? (check `in_time_window: true` in logs)
- Did the Slack app have the message event permission? (check `Event Subscriptions`)
- Are the tokens correct? (check `docker logs` for auth errors)

---

## Monitoring & Troubleshooting

### Health Check
Verify the bot is running from the Pi:
```bash
curl http://localhost:3000/health
# Expected: {"status":"healthy","timestamp":"2026-06-07T..."}
```

The container is configured to auto-restart if it crashes (`restart: unless-stopped`).

### Read Logs
View live logs from the Pi:
```bash
docker logs -f slack-sweeper-bot
```

Logs are JSON-formatted and searchable:
```json
{
  "timestamp": "2026-06-07T...",
  "level": "info",
  "message": "Message received",
  "channel": "C123456",
  "keywords_matched": true,
  "in_time_window": true
}
```

Search for:
- `"level":"error"` → troubleshoot failures
- `"message":"Auto-response sent"` → verify responses working
- `"in_time_window":false` → check if message was outside PT business hours

### Restart the Bot
From the Pi:
```bash
docker restart slack-sweeper-bot
```

### Stop the Bot
```bash
docker stop slack-sweeper-bot
```

### View Container Status
```bash
docker ps -a | grep slack-sweeper-bot
```

---

## Update Deployment
After making code changes:

1. Update the files locally
2. Copy to Pi:
   ```bash
   scp -r slack-sweeper-bot/ gio1213@192.168.1.130:~/slack-sweeper-bot
   ```
3. Rebuild and restart on Pi:
   ```bash
   ssh gio1213@192.168.1.130
   cd ~/slack-sweeper-bot
   docker build -t slack-sweeper-bot .
   docker restart slack-sweeper-bot
   ```

---

## Alternative: Deploy to Railway.app (No Pi)
If you prefer cloud hosting instead of Pi:

1. Go to [railway.app](https://railway.app)
2. Click **"Start a New Project"** → **"Deploy from GitHub"**
3. Link your GitHub repo
4. Add environment variables:
   - `SLACK_BOT_TOKEN`
   - `SLACK_SIGNING_SECRET`
   - `SLACK_APP_TOKEN`
5. Railway auto-detects `package.json` and deploys

Both options are production-ready!
