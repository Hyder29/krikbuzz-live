
import prisma from "../config/prisma";
import type { Ball } from "@prisma/client";

export const getMatchScore = async (matchId: string) => {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    include: {
      balls: {
        orderBy: { seq: "asc" },
      },
    },
  });

  if (!match) {
    return null;
  }

  const latestBall = match.balls[match.balls.length - 1];

  const inningsCycle = latestBall?.innings ?? 1;

  // Convert internal innings cycle into cricket innings.
  const innings = inningsCycle % 2 === 1 ? 1 : 2;

  const battingTeam =
    innings === 1 ? match.teamA : match.teamB;

  const inningsBalls = match.balls.filter(
    (ball: Ball) => ball.innings === inningsCycle
  );

  const totalRuns = inningsBalls.reduce(
    (total: number, ball: Ball) => total + ball.runs,
    0
  );

  const totalWickets = inningsBalls.filter(
    (ball: Ball) => ball.isWicket
  ).length;

  const legalBalls = inningsBalls.filter(
    (ball: Ball) => ball.isLegal
  ).length;

  const completedOvers = Math.floor(legalBalls / 6);
  const ballsInCurrentOver = legalBalls % 6;

  const overs = `${completedOvers}.${ballsInCurrentOver}`;

  const runRate =
    legalBalls > 0
      ? Number((totalRuns / (legalBalls / 6)).toFixed(2))
      : 0;

  return {
    matchId: match.id,
    title: match.title,
    battingTeam,
    innings,
    inningsLabel: innings === 1 ? "1st Innings" : "2nd Innings",
    runs: totalRuns,
    wickets: totalWickets,
    overs,
    legalBalls,
    runRate,
  };
};
