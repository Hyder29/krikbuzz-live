
import { Server, IncomingMessage } from "node:http";
import {
  WebSocket,
  WebSocketServer,
} from "ws";
import prisma from "../config/prisma";

type Ball = Awaited<
  ReturnType<typeof prisma.ball.findMany>
>[number];

type ChatMessage = Awaited<
  ReturnType<typeof prisma.chatMessage.findMany>
>[number];

interface ClientConnection {
  socket: WebSocket;
  ready: boolean;
  lastSentSeq: number;
  pendingBalls: Ball[];
}

const wss = new WebSocketServer({ noServer: true });

const matchClients = new Map<
  string,
  Set<ClientConnection>
>();

const sendBall = (client: ClientConnection, ball: Ball) => {
  if (client.socket.readyState !== WebSocket.OPEN) return;

  client.socket.send(
    JSON.stringify({
      type: "ball",
      data: ball,
    })
  );

  client.lastSentSeq = ball.seq;
};

// Broadcast live cricket balls.
export const broadcastBall = (ball: Ball) => {
  const clients = matchClients.get(ball.matchId);

  if (!clients) return;

  for (const client of clients) {
    if (!client.ready) {
      client.pendingBalls.push(ball);
      continue;
    }

    if (ball.seq > client.lastSentSeq) {
      sendBall(client, ball);
    }
  }
};

// Broadcast chat messages to everyone watching the match.
export const broadcastChatMessage = (
  matchId: string,
  message: ChatMessage
) => {
  const clients = matchClients.get(matchId);

  if (!clients) return;

  const payload = JSON.stringify({
    type: "chat",
    data: message,
  });
  

  for (const client of clients) {
    if (
      client.ready &&
      client.socket.readyState === WebSocket.OPEN
    ) {
      client.socket.send(payload);
    }
  }
};
export const broadcastCommentary = (
  matchId: string,
  data: {
    ballId: string;
    seq: number;
    commentary: string;
  }
) => {
  const clients = matchClients.get(matchId);

  if (!clients) return;

  const payload = JSON.stringify({
    type: "commentary",
    data,
  });

  for (const client of clients) {
    if (
      client.ready &&
      client.socket.readyState === WebSocket.OPEN
    ) {
      client.socket.send(payload);
    }
  }
};

const handleConnection = async (
  socket: WebSocket,
  request: IncomingMessage
) => {
  const url = new URL(
    request.url ?? "/",
    "http://localhost"
  );

  const matchId = url.searchParams.get("matchId");
  const sinceValue = url.searchParams.get("since") ?? "0";
  const since = Number(sinceValue);

  if (
    !matchId ||
    !Number.isSafeInteger(since) ||
    since < 0
  ) {
    socket.close(1008, "Invalid matchId or since");
    return;
  }

  const client: ClientConnection = {
    socket,
    ready: false,
    lastSentSeq: since,
    pendingBalls: [],
  };

  try {
    const match = await prisma.match.findUnique({
      where: { id: matchId },
      select: { id: true },
    });

    if (!match) {
      socket.close(1008, "Match not found");
      return;
    }

    if (!matchClients.has(matchId)) {
      matchClients.set(matchId, new Set());
    }

    const clients = matchClients.get(matchId)!;
    clients.add(client);

    socket.on("close", () => {
      clients.delete(client);

      if (clients.size === 0) {
        matchClients.delete(matchId);
      }
    });

    const missedBalls = await prisma.ball.findMany({
      where: {
        matchId,
        seq: { gt: since },
      },
      orderBy: { seq: "asc" },
    });

    for (const ball of missedBalls) {
      sendBall(client, ball);
    }

    client.pendingBalls.sort(
      (a, b) => a.seq - b.seq
    );

    for (const ball of client.pendingBalls) {
      if (ball.seq > client.lastSentSeq) {
        sendBall(client, ball);
      }
    }

    client.pendingBalls = [];
    client.ready = true;

    console.log(
      `🔌 WebSocket connected: ${matchId}, since=${since}`
    );
  } catch (error) {
    console.error("WebSocket connection error:", error);
    socket.close(1011, "Internal server error");
  }
};

export const attachWebSocket = (server: Server) => {
  server.on("upgrade", (request, socket, head) => {
    const url = new URL(
      request.url ?? "/",
      "http://localhost"
    );

    if (url.pathname !== "/ws") {
      socket.destroy();
      return;
    }

    wss.handleUpgrade(request, socket, head, (ws) => {
      void handleConnection(ws, request);
    });
  });

  console.log("🔌 WebSocket server attached at /ws");
};
