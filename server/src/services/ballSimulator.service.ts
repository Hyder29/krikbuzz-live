
import prisma from "../config/prisma";
import { broadcastBall } from "../websocket/ws.server";
import type { Ball } from "@prisma/client";
import { scoreCompletedOver } from "./prediction.service";
import { generateBallCommentary } from "./commentary.service";

const MATCH_ID = "demo";
const BALL_INTERVAL = 3000;
const MAX_OVERS = 20;
const MAX_WICKETS = 10;
const INNINGS_BREAK_MS = 30000;

let inningsBreakStartedAt: number | null = null;



let simulatorTimer: NodeJS.Timeout | null = null;
let isGeneratingBall = false;

export const simulateBall = async () => {
  const lastBall = await prisma.ball.findFirst({
    where: { matchId: MATCH_ID },
    orderBy: { seq: "desc" },
  });

  // Each innings cycle has its own increasing ID.
  const currentInnings = lastBall?.innings ?? 1;

  const inningsBalls = await prisma.ball.findMany({
    where: {
      matchId: MATCH_ID,
      innings: currentInnings,
    },
    orderBy: { seq: "asc" },
  });

  const legalBalls = inningsBalls.filter(
  (ball: Ball) => ball.isLegal
).length;

const wickets = inningsBalls.filter(
  (ball: Ball) => ball.isWicket
).length;

  // Start a new innings after 20 overs or 10 wickets.
  const inningsFinished =
    legalBalls >= MAX_OVERS * 6 ||
    wickets >= MAX_WICKETS;

  const innings = inningsFinished
    ? currentInnings + 1
    : currentInnings;
    if (inningsFinished) {
  if (inningsBreakStartedAt === null) {
    inningsBreakStartedAt = Date.now();

    console.log(
      "⏸️ Innings break started. Next innings begins shortly..."
    );

    return null;
  }

  if (Date.now() - inningsBreakStartedAt < INNINGS_BREAK_MS) {
    return null;
  }

  inningsBreakStartedAt = null;

  console.log("🏏 Innings break completed. Starting next innings...");
}

  const ballsInCurrentInnings = inningsFinished
    ? 0
    : legalBalls;

  const over = Math.floor(ballsInCurrentInnings / 6) + 1;
  const ballInOver = (ballsInCurrentInnings % 6) + 1;

  const runsOptions = [0, 0, 1, 1, 2, 3, 4, 6];

  const runs =
    runsOptions[
      Math.floor(Math.random() * runsOptions.length)
    ];

  const isWicket = wickets < MAX_WICKETS && Math.random() < 0.05;

  const ball = await prisma.ball.create({
    data: {
      matchId: MATCH_ID,
      seq: (lastBall?.seq ?? 0) + 1,
      innings,
      over,
      ballInOver,
      runs,
      isWicket,
      isLegal: true,
    },
  });

  const displayedInnings = ((innings - 1) % 2) + 1;

  console.log(
    `🏏 Innings ${displayedInnings} | ${over}.${ballInOver} | Runs: ${runs} | Wicket: ${isWicket}`
  );

  broadcastBall(ball);

// Generate AI commentary without delaying live ball broadcasting.
void generateBallCommentary(ball);

await scoreCompletedOver(MATCH_ID, innings, over);

return ball;
};

export const startBallSimulator = () => {
 if (process.env.SIMULATOR_PAUSED === "true") {
  console.log("⏸️ Ball simulator paused for testing.");
  return;
}
  

  console.log("🏏 Live T20 simulator started...");

  simulatorTimer = setInterval(async () => {
    if (isGeneratingBall) return;

    isGeneratingBall = true;

    try {
      await simulateBall();
    } catch (error) {
      console.error("Ball simulation error:", error);
    } finally {
      isGeneratingBall = false;
    }
  }, BALL_INTERVAL);
};
