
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

export const simulateBall = async (): Promise<Ball | null> => {
  const lastBall = await prisma.ball.findFirst({
    where: { matchId: MATCH_ID },
    orderBy: { seq: "desc" },
  });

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

    console.log(
      "🏏 Innings break completed. Starting next innings..."
    );
  }

  const ballsInCurrentInnings = inningsFinished ? 0 : legalBalls;

  const over = Math.floor(ballsInCurrentInnings / 6) + 1;
  const ballInOver = (ballsInCurrentInnings % 6) + 1;

  const runsOptions = [0, 0, 1, 1, 2, 3, 4, 6];

  const runs =
    runsOptions[
      Math.floor(Math.random() * runsOptions.length)
    ];

  const isWicket =
    wickets < MAX_WICKETS && Math.random() < 0.05;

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

  // AI commentary runs asynchronously.
  void generateBallCommentary(ball);

  await scoreCompletedOver(MATCH_ID, innings, over);

  return ball;
};

// Admin-only API will use this guarded function.
export const simulateBallManually = async (): Promise<Ball> => {
  if (isGeneratingBall) {
    throw new Error("A ball is already being generated");
  }

  isGeneratingBall = true;

  try {
    const ball = await simulateBall();

    if (!ball) {
      throw new Error("Simulation is currently in an innings break");
    }

    return ball;
  } finally {
    isGeneratingBall = false;
  }
};

export const startBallSimulator = () => {
  if (process.env.SIMULATOR_PAUSED === "true") {
    console.log("⏸️ Ball simulator paused for testing.");
    return;
  }

  if (simulatorTimer) {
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
