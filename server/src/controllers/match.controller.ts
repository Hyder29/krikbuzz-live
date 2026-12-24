
import { Request, Response } from "express";
import prisma from "../config/prisma";
import { getMatchScore } from "../services/score.service";

// GET /api/matches
export const getMatches = async (_req: Request, res: Response) => {
  try {
    const matches = await prisma.match.findMany({
      orderBy: {
        createdAt: "desc",
      },
    });

    return res.status(200).json({ matches });
  } catch (error) {
    console.error("Get matches error:", error);

    return res.status(500).json({
      message: "Failed to fetch matches",
    });
  }
};

// GET /api/matches/:id/balls?since=0
export const getMatchBalls = async (req: Request, res: Response) => {
  try {
    const id = req.params.id;

    if (typeof id !== "string") {
      return res.status(400).json({
        message: "Invalid match ID",
      });
    }

    const since = Number(req.query.since ?? 0);

    if (!Number.isSafeInteger(since) || since < 0) {
      return res.status(400).json({
        message: "since must be a non-negative integer",
      });
    }

    const match = await prisma.match.findUnique({
      where: { id },
      select: { id: true },
    });

    if (!match) {
      return res.status(404).json({
        message: "Match not found",
      });
    }

    const balls = await prisma.ball.findMany({
      where: {
        matchId: id,
        seq: { gt: since },
      },
      orderBy: { seq: "asc" },
    });

   const formattedBalls = balls.map((ball) => ({
  ...ball,
  innings: ((ball.innings - 1) % 2) + 1,
}));

return res.status(200).json({
  matchId: id,
  balls: formattedBalls,
});
  } catch (error) {
    console.error("Get match balls error:", error);

    return res.status(500).json({
      message: "Failed to fetch match balls",
    });
  }
};

// GET /api/matches/:id/score
export const getMatchScoreController = async (
  req: Request,
  res: Response
) => {
  try {
    const id = req.params.id;

    if (typeof id !== "string") {
      return res.status(400).json({
        message: "Invalid match ID",
      });
    }

    const score = await getMatchScore(id);

    if (!score) {
      return res.status(404).json({
        message: "Match not found",
      });
    }

    return res.status(200).json({ score });
  } catch (error) {
    console.error("Get match score error:", error);

    return res.status(500).json({
      message: "Failed to calculate match score",
    });
  }
};
