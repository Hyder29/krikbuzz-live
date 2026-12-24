
import prisma from "../config/prisma";

export const getMatchContext = async (matchId: string) => {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
  });

  if (!match) {
    throw new Error("Match not found");
  }

  const latestBall = await prisma.ball.findFirst({
    where: { matchId },
    orderBy: { seq: "desc" },
  });

  const currentCycle = latestBall?.innings ?? 1;
  const currentDisplayedInnings =
    ((currentCycle - 1) % 2) + 1;

  const inningsData = await Promise.all(
    [1, 2].map(async (displayedInnings) => {
      const targetCycle =
        displayedInnings === currentDisplayedInnings
          ? currentCycle
          : currentCycle - 1;

      if (targetCycle < 1) {
        return {
          innings: displayedInnings,
          runs: 0,
          wickets: 0,
          legalBalls: 0,
          overs: "0.0",
        };
      }

      const [runs, wickets, legalBalls] = await Promise.all([
        prisma.ball.aggregate({
          where: {
            matchId,
            innings: targetCycle,
          },
          _sum: { runs: true },
        }),
        prisma.ball.count({
          where: {
            matchId,
            innings: targetCycle,
            isWicket: true,
          },
        }),
        prisma.ball.count({
          where: {
            matchId,
            innings: targetCycle,
            isLegal: true,
          },
        }),
      ]);

      return {
        innings: displayedInnings,
        runs: runs._sum.runs ?? 0,
        wickets,
        legalBalls,
        overs: `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`,
      };
    })
  );

  return {
    match: {
      id: match.id,
      title: match.title,
      teamA: match.teamA,
      teamB: match.teamB,
      status: match.status,
    },
    innings: inningsData,
    latestBall: latestBall
      ? {
          seq: latestBall.seq,
          innings: currentDisplayedInnings,
          over: latestBall.over,
          ballInOver: latestBall.ballInOver,
          runs: latestBall.runs,
          isWicket: latestBall.isWicket,
          commentary: latestBall.commentary,
        }
      : null,
  };
};
