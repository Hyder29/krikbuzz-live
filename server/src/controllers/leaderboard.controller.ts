
import { Request, Response } from "express";
import prisma from "../config/prisma";

export const getLeaderboard = async (
  req: Request,
  res: Response
) => {
  try {
    const matchId = req.params.id;

    if (typeof matchId !== "string") {
      return res.status(400).json({
        message: "Invalid match ID",
      });
    }

    const leaderboard = await prisma.prediction.groupBy({
      by: ["userId"],
      where: {
        matchId,
        isScored: true,
      },
      _sum: {
        points: true,
      },
      orderBy: {
        _sum: {
          points: "desc",
        },
      },
    });

    const users = await prisma.user.findMany({
      where: {
        id: {
          in: leaderboard.map((entry) => entry.userId),
        },
      },
      select: {
        id: true,
        name: true,
      },
    });

    const result = leaderboard.map((entry, index) => ({
      rank: index + 1,
      userId: entry.userId,
      name:
        users.find((user) => user.id === entry.userId)?.name ??
        "Unknown",
      points: entry._sum.points ?? 0,
    }));

    return res.status(200).json({
      matchId,
      leaderboard: result,
    });
  } catch (error) {
    console.error("Leaderboard error:", error);
    return res.status(500).json({
      message: "Failed to fetch leaderboard",
    });
  }
};
