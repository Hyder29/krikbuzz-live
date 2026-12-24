
import prisma from "../config/prisma";

const getBucketIndex = (runs: number): number => {
  if (runs <= 5) return 0;
  if (runs <= 10) return 1;
  return 2;
};

export const scoreCompletedOver = async (
  matchId: string,
  innings: number,
  over: number
) => {
  // Get all balls from this over.
  const balls = await prisma.ball.findMany({
    where: {
      matchId,
      innings,
      over,
    },
  });

  if (balls.length === 0) return;

  // An over is complete after six legal balls,
  // or when the innings ends early.
  const legalBalls = balls.filter((ball) => ball.isLegal).length;
  const wickets = await prisma.ball.count({
    where: {
      matchId,
      innings,
      isWicket: true,
    },
  });

  const inningsLegalBalls = await prisma.ball.count({
    where: {
      matchId,
      innings,
      isLegal: true,
    },
  });

  const isOverComplete =
    legalBalls >= 6 || wickets >= 10 || inningsLegalBalls >= 120;

  if (!isOverComplete) return;

  const totalRuns = balls.reduce((sum, ball) => sum + ball.runs, 0);
  const actualBucket = getBucketIndex(totalRuns);

  const predictions = await prisma.prediction.findMany({
    where: {
      matchId,
      innings,
      over,
      isScored: false,
    },
  });

  for (const prediction of predictions) {
    const predictedBucket = getBucketIndex(
      prediction.bucket === "ZERO_TO_FIVE"
        ? 3
        : prediction.bucket === "SIX_TO_TEN"
          ? 8
          : 11
    );

    const difference = Math.abs(actualBucket - predictedBucket);

    const points =
      difference === 0 ? 10 : difference === 1 ? 3 : 0;

    await prisma.prediction.update({
      where: { id: prediction.id },
      data: {
        points,
        isScored: true,
      },
    });
  }

 const displayedInnings = ((innings - 1) % 2) + 1;

console.log(
  `🏆 Predictions scored | Innings ${displayedInnings} | Over ${over} | Runs ${totalRuns}`
);
};
