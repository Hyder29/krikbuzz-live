
import { createServer } from "node:http";
import app from "./app";
import { createDemoMatch } from "./services/match.service";
import { startBallSimulator } from "./services/ballSimulator.service";
import { attachWebSocket } from "./websocket/ws.server";

const PORT = Number(process.env.PORT) || 5000;

const httpServer = createServer(app);

attachWebSocket(httpServer);

const startServer = async () => {
  try {
    await createDemoMatch();

    httpServer.listen(PORT, () => {
      console.log(
        `🚀 Krikbuzz Live API running on http://localhost:${PORT}`
      );

      startBallSimulator();
    });
  } catch (error) {
    console.error("Failed to start server:", error);
    process.exit(1);
  }
};

startServer();
