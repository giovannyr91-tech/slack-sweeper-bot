require("dotenv").config();
const { App } = require("@slack/bolt");
const http = require("http");

const REQUIRED_ENV = ["SLACK_BOT_TOKEN", "SLACK_SIGNING_SECRET", "SLACK_APP_TOKEN"];
const missing = REQUIRED_ENV.filter((k) => !process.env[k]);
if (missing.length) {
  console.error("❌ Missing required env vars:", missing.join(", "));
  process.exit(1);
}

let appReady = false;
const logEvent = (level, message, data = {}) => {
  console.log(JSON.stringify({
    timestamp: new Date().toISOString(),
    level,
    message,
    ...data,
  }));
};

const app = new App({
  token: process.env.SLACK_BOT_TOKEN,
  signingSecret: process.env.SLACK_SIGNING_SECRET,
  socketMode: true,
  appToken: process.env.SLACK_APP_TOKEN,
});

const TRIGGER_KEYWORDS = [
  "sweeper coverage",
  "LJAM",
  "4-hour sweeper blocks",
  "sweeper blocks",
];

const WINDOW_START_HOUR = 7;
const WINDOW_END_HOUR = 16;

const RESPONSE_TEXT = process.env.RESPONSE_TEXT || "DispatchZipity: Zipity will take it ✅";

// Dedup: Slack occasionally delivers the same event twice on retry
const respondedMessages = new Set();

function isWithinTimeWindow() {
  const hour = parseInt(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Los_Angeles",
      hour: "numeric",
      hour12: false,
    }).format(new Date()),
    10
  );
  return hour >= WINDOW_START_HOUR && hour < WINDOW_END_HOUR;
}

function containsTriggerKeywords(text) {
  const lowerText = text.toLowerCase();
  return TRIGGER_KEYWORDS.some((kw) => lowerText.includes(kw.toLowerCase()));
}

app.message(async ({ message, say }) => {
  try {
    // Skip all special subtypes (bot_message, message_changed, message_deleted, etc.)
    if (message.subtype || !message.text) return;

    // Skip duplicate deliveries
    if (respondedMessages.has(message.ts)) return;

    const hasKeywords = containsTriggerKeywords(message.text);
    const inWindow = isWithinTimeWindow();

    logEvent("info", "Message received", {
      channel: message.channel,
      user: message.user,
      text_length: message.text.length,
      keywords_matched: hasKeywords,
      in_time_window: inWindow,
    });

    if (hasKeywords && inWindow) {
      // Use thread parent ts so replies inside threads also land in the right thread
      const threadTs = message.thread_ts || message.ts;
      await say({ text: RESPONSE_TEXT, thread_ts: threadTs });

      respondedMessages.add(message.ts);
      if (respondedMessages.size > 1000) respondedMessages.clear();

      logEvent("info", "Auto-response sent", {
        channel: message.channel,
        thread_ts: threadTs,
        dedup_set_size: respondedMessages.size,
      });
    } else {
      logEvent("debug", "Message skipped", {
        reason: !hasKeywords ? "no_keywords" : "outside_window",
      });
    }
  } catch (error) {
    logEvent("error", "Error handling message", {
      error_message: error.message,
      error_stack: error.stack,
    });
  }
});

async function shutdown(signal) {
  logEvent("info", `Shutdown signal received: ${signal}`);
  appReady = false;
  try {
    await app.stop();
    logEvent("info", "App stopped successfully");
    process.exit(0);
  } catch (error) {
    logEvent("error", "Error during shutdown", {
      error_message: error.message,
    });
    process.exit(1);
  }
}
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

// Health check endpoint for deployment verification
const healthServer = http.createServer((req, res) => {
  if (req.url === "/health") {
    res.writeHead(appReady ? 200 : 503, { "Content-Type": "application/json" });
    res.end(JSON.stringify({
      status: appReady ? "healthy" : "starting",
      timestamp: new Date().toISOString(),
    }));
  } else {
    res.writeHead(404);
    res.end();
  }
});

(async () => {
  try {
    logEvent("info", "Starting DispatchZipity...", {
      trigger_keywords: TRIGGER_KEYWORDS,
      window_start_hour: WINDOW_START_HOUR,
      window_end_hour: WINDOW_END_HOUR,
      timezone: "America/Los_Angeles",
    });

    await app.start();
    appReady = true;

    logEvent("info", "DispatchZipity started successfully");

    // Start health check server on port 3000
    healthServer.listen(3000, () => {
      logEvent("info", "Health check server started on port 3000");
    });
  } catch (error) {
    logEvent("error", "Failed to start DispatchZipity", {
      error_message: error.message,
      error_stack: error.stack,
    });
    process.exit(1);
  }
})();
