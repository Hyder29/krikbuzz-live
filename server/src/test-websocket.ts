
import WebSocket from "ws";
const API_URL =
  "https://krikbuzz-live-fjsk.onrender.com/api/matches/demo/balls?since=0";

const WS_URL =
  "wss://krikbuzz-live-fjsk.onrender.com/ws?matchId=demo&since=";

const TEST_DURATION_MS = 12000;
const REPLAY_BALL_COUNT = 5;

async function main() {
  let socket: WebSocket | undefined;
  let previousSeq = 0;
  let receivedCount = 0;
  let sequenceErrors = 0;
  let finished = false;

  function finish() {
    if (finished) return;
    finished = true;

    console.log("\n========== RECONNECT TEST ==========");
    console.log("Balls received:", receivedCount);
    console.log("Sequence errors:", sequenceErrors);

    if (receivedCount > 0 && sequenceErrors === 0) {
      console.log("RESULT: PASS - Sequential replay verified");
    } else {
      console.log("RESULT: FAIL - Replay needs investigation");
    }

    console.log("====================================\n");

    socket?.close();
    process.exit(sequenceErrors === 0 && receivedCount > 0 ? 0 : 1);
  }

  try {
    // Fetch the latest sequence from the local API.
    const response = await fetch(API_URL);

    if (!response.ok) {
      throw new Error(`API returned HTTP ${response.status}`);
    }

    const result = await response.json() as {
      balls?: { seq: number }[];
    };

    const balls = result.balls ?? [];

    if (balls.length < REPLAY_BALL_COUNT) {
      throw new Error("Not enough balls available for replay test.");
    }

    const latestSeq = balls[balls.length - 1].seq;

    // Start five balls behind the latest sequence.
    previousSeq = latestSeq - REPLAY_BALL_COUNT;

    console.log("Latest sequence:", latestSeq);
    console.log("Reconnecting from sequence:", previousSeq);
    console.log("Expected replay balls:", REPLAY_BALL_COUNT);

    socket = new WebSocket(`${WS_URL}${previousSeq}`);

    socket.on("open", () => {
      console.log("\nSUCCESS: WebSocket reconnected!");
      console.log("Waiting for replay and live balls...\n");
    });

    socket.on("message", (raw) => {
      try {
        const event = JSON.parse(raw.toString());

        if (event.type !== "ball") return;

        const seq = event.data?.seq;

        if (!Number.isInteger(seq)) return;

        console.log(
          `Ball received: ${seq} | Runs: ${event.data.runs}`
        );

        if (seq !== previousSeq + 1) {
          console.log(
            `WARNING: Expected ${previousSeq + 1}, received ${seq}`
          );
          sequenceErrors++;
        }

        previousSeq = seq;
        receivedCount++;
      } catch (error) {
        console.error("Message parsing error:", error);
        sequenceErrors++;
      }
    });

    socket.on("error", (error) => {
      console.error("WebSocket error:", error.message);
      sequenceErrors++;
      finish();
    });

    socket.on("close", () => {
      if (!finished) {
        console.log("WebSocket connection closed.");
        finish();
      }
    });

    setTimeout(finish, TEST_DURATION_MS);
  } catch (error) {
    console.error("Reconnect test failed:", error);
    process.exit(1);
  }
}

main();
