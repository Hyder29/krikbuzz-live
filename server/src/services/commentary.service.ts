
import prisma from "../config/prisma";
import { generateGeminiResponse } from "./gemini.service";
import { broadcastCommentary } from "../websocket/ws.server";

interface BallCommentaryInput {
  id: string;
  matchId: string;
  seq: number;
  innings: number;
  over: number;
  ballInOver: number;
  runs: number;
  isWicket: boolean;
}

const GEMINI_COMMENTARY_INTERVAL_MS = 15 * 60 * 1000;

let lastGeminiCommentaryAt = 0;

const generateFallbackCommentary = (ball: BallCommentaryInput) => {
  const over = `${ball.over}.${ball.ballInOver}`;

  if (ball.isWicket) {
    return `WICKET! A breakthrough at ${over} in innings ${((ball.innings - 1) % 2) + 1}.`;
  }

  if (ball.runs === 6) {
    return `SIX! A maximum of six runs at ${over}.`;
  }

  if (ball.runs === 4) {
    return `FOUR! Four runs added at ${over}.`;
  }

  if (ball.runs === 0) {
    return `A dot ball at ${over}. No runs added.`;
  }

  return `${ball.runs} run${ball.runs === 1 ? "" : "s"} added at ${over}.`;
};

export const generateBallCommentary = async (
  ball: BallCommentaryInput
) => {
  try {
    let commentary = generateFallbackCommentary(ball);

    const now = Date.now();
    const canUseGemini =
      now - lastGeminiCommentaryAt >= GEMINI_COMMENTARY_INTERVAL_MS;

    if (canUseGemini) {
      // Reserve the interval before making the request.
      lastGeminiCommentaryAt = now;

      try {
        const displayedInnings = ((ball.innings - 1) % 2) + 1;

        const prompt = `
You are a professional cricket commentator.
Write exactly one short, exciting commentary sentence.

Use ONLY these facts:
Innings: ${displayedInnings}
Over: ${ball.over}.${ball.ballInOver}
Runs scored: ${ball.runs}
Wicket: ${ball.isWicket ? "Yes" : "No"}

Do not invent player names, statistics, or match events.
If runs are 0, describe a dot ball.
If runs are 4 or 6, describe the correct boundary.
Keep it under 25 words.
`;

        commentary = await generateGeminiResponse(prompt);
      } catch (error) {
        console.error(
          "Gemini commentary unavailable. Using fallback commentary."
        );
      }
    }

    await prisma.ball.update({
      where: { id: ball.id },
      data: { commentary },
    });

    broadcastCommentary(ball.matchId, {
      ballId: ball.id,
      seq: ball.seq,
      commentary,
    });

    console.log(`🤖 Commentary: ${commentary}`);
  } catch (error) {
    console.error("Commentary service failed:", error);
  }
};
