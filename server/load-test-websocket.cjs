
const WebSocket = require("ws");

const API_URL =
  "https://krikbuzz-live-fjsk.onrender.com/api/matches/demo/balls?since=0";

const WS_BASE_URL =
  "wss://krikbuzz-live-fjsk.onrender.com/ws?matchId=demo&since=";

const CLIENT_COUNT = 50;
const TEST_DURATION_MS = 30000;
const CONNECTION_TIMEOUT_MS = 20000;

const clients = [];
const received = Array.from(
  { length: CLIENT_COUNT },
  () => new Map()
);

let connected = 0;
let failed = 0;
let baselineSeq = 0;
let testStarted = false;
let startTime;

async function getLatestSequence() {
  const response = await fetch(API_URL);

  if (!response.ok) {
    throw new Error(`API returned HTTP ${response.status}`);
  }

  const result = await response.json();
  const balls = result.balls || [];

  return balls.length ? balls[balls.length - 1].seq : 0;
}

function finish() {
  const allSeq = new Set();

  for (const map of received) {
    for (const seq of map.keys()) {
      allSeq.add(seq);
    }
  }

  const sequences = [...allSeq].sort((a, b) => a - b);

  let missing = 0;
  let maxSpread = 0;
  let totalSpread = 0;
  let samples = 0;

  for (const seq of sequences) {
    const timestamps = received.map((map) => map.get(seq));
    const present = timestamps.filter(
      (time) => time !== undefined
    );

    missing += CLIENT_COUNT - present.length;

    if (present.length > 0) {
      const spread =
        Math.max(...present) - Math.min(...present);

      maxSpread = Math.max(maxSpread, spread);
      totalSpread += spread;
      samples++;
    }
  }

  console.log("\n========== WEBSOCKET LOAD TEST ==========");
  console.log("Clients requested:", CLIENT_COUNT);
  console.log("Clients connected:", connected);
  console.log("Connection failures:", failed);
  console.log("Baseline sequence:", baselineSeq);
  console.log("Unique live ball sequences:", sequences.length);
  console.log("Missing deliveries:", missing);
  console.log(
    "Average delivery spread:",
    samples
      ? `${(totalSpread / samples).toFixed(2)} ms`
      : "N/A"
  );
  console.log("Maximum delivery spread:", `${maxSpread} ms`);
  console.log("=========================================\n");

  for (const client of clients) {
    if (
      client.readyState === WebSocket.OPEN ||
      client.readyState === WebSocket.CONNECTING
    ) {
      client.close();
    }
  }

  process.exit(0);
}

async function startTest() {
  try {
    // Ignore all historical messages received before this point.
    baselineSeq = await getLatestSequence();

    testStarted = true;
    startTime = Date.now();

    console.log("All clients settled.");
    console.log("Fresh baseline sequence:", baselineSeq);
    console.log("Testing live deliveries for 30 seconds...");

  } catch (error) {
    console.error("Could not fetch fresh baseline:", error.message);
    finish();
  }
}

async function main() {
  try {
    const initialSeq = await getLatestSequence();

    console.log("Initial sequence:", initialSeq);
    console.log(`Connecting ${CLIENT_COUNT} clients...`);

    const settled = Array(CLIENT_COUNT).fill(false);

    function markSettled(index, success) {
      if (settled[index]) return;

      settled[index] = true;

      if (success) {
        connected++;
      } else {
        failed++;
      }

      if (connected + failed === CLIENT_COUNT) {
        startTest();
      }
    }

    for (let i = 0; i < CLIENT_COUNT; i++) {
      const ws = new WebSocket(
        `${WS_BASE_URL}${initialSeq}`
      );

      clients.push(ws);

      ws.on("open", () => {
        markSettled(i, true);
      });

      ws.on("error", () => {
        markSettled(i, false);
      });

      ws.on("close", () => {
        markSettled(i, false);
      });

      ws.on("message", (raw) => {
        if (!testStarted) return;

        try {
          const message = JSON.parse(raw.toString());

          if (message.type !== "ball") return;

          const seq = message.data?.seq;

          if (
            Number.isInteger(seq) &&
            seq > baselineSeq &&
            !received[i].has(seq)
          ) {
            received[i].set(seq, Date.now());
          }
        } catch (error) {
          console.log("Message parsing error:", error.message);
        }
      });
    }

    setTimeout(() => {
      if (!testStarted) {
        console.log("Connection timeout: not all clients settled.");
        finish();
      }
    }, CONNECTION_TIMEOUT_MS);

    const check = setInterval(() => {
      if (
        testStarted &&
        Date.now() - startTime >= TEST_DURATION_MS
      ) {
        clearInterval(check);
        finish();
      }
    }, 500);

  } catch (error) {
    console.error("Load test failed:", error.message);
    process.exit(1);
  }
}

main();
