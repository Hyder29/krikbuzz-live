
import WebSocket from "ws";

const socket = new WebSocket(
  "ws://localhost:5000/ws?matchId=demo&since=6257"
);

let previousSeq = 6257;

socket.on("open", () => {
  console.log("SUCCESS: Reconnected to WebSocket!");
  console.log("Replaying balls after sequence 6257...");
});

socket.on("message", (data) => {
  const event = JSON.parse(data.toString());

  if (event.type === "ball") {
    const seq = event.data.seq;

    console.log(
      `Ball received: ${seq} | Runs: ${event.data.runs}`
    );

    if (seq !== previousSeq + 1) {
      console.log("WARNING: Sequence gap detected!");
    }

    previousSeq = seq;
  }
});

socket.on("error", (error) => {
  console.log("ERROR:", error.message);
});

setTimeout(() => {
  socket.close();
  console.log("Replay test completed.");
}, 10000);
