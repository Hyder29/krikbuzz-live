
import { Response } from "express";
import { z } from "zod";
import { PredictionBucket } from "@prisma/client";
import prisma from "../config/prisma";
import { AuthRequest } from "../middleware/auth.middleware";

const predictionSchema = z.object({
  innings: z.number().int().min(1).max(2),
  over: z.number().int().min(1).max(20),
  bucket: z.nativeEnum(PredictionBucket),
});

// POST /api/matches/:id/predictions
export const createPrediction = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    const matchId = req.params.id;
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({
        message: "Authentication required",
      });
    }

    if (typeof matchId !== "string") {
      return res.status(400).json({
        message: "Invalid match ID",
      });
    }

    const parsed = predictionSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        message: "Invalid prediction data",
        errors: parsed.error.flatten(),
      });
    }

    const { innings, over, bucket } = parsed.data;

    const match = await prisma.match.findUnique({
      where: { id: matchId },
    });

    if (!match) {
      return res.status(404).json({
        message: "Match not found",
      });
    }

    const latestBall = await prisma.ball.findFirst({
      where: { matchId },
      orderBy: { seq: "desc" },
    });

    let expectedInningsCycle = 1;
    let expectedInnings = 1;
    let expectedOver = 1;

    if (latestBall) {
      const inningsBalls = await prisma.ball.findMany({
        where: {
          matchId,
          innings: latestBall.innings,
        },
        select: {
          isLegal: true,
          isWicket: true,
        },
      });

      const legalBalls = inningsBalls.filter(
        (ball) => ball.isLegal
      ).length;

      const wickets = inningsBalls.filter(
        (ball) => ball.isWicket
      ).length;

      const inningsFinished =
        legalBalls >= 120 || wickets >= 10;

      expectedInningsCycle = inningsFinished
        ? latestBall.innings + 1
        : latestBall.innings;

      expectedInnings =
        ((expectedInningsCycle - 1) % 2) + 1;

      if (inningsFinished) {
        expectedOver = 1;
      } else if (latestBall.over < 20) {
        expectedOver = latestBall.over + 1;
      } else {
        return res.status(409).json({
          message:
            "The final over is already in progress. Wait for the next innings.",
        });
      }
    }

    if (
      innings !== expectedInnings ||
      over !== expectedOver
    ) {
      return res.status(409).json({
        message: "Predictions are closed or this is not the next over",
        nextAvailable: {
          innings: expectedInnings,
          over: expectedOver,
        },
      });
    }

    const prediction = await prisma.prediction.create({
      data: {
        userId,
        matchId,
        innings: expectedInningsCycle,
        over: expectedOver,
        bucket,
      },
    });

    return res.status(201).json({
      message: "Prediction submitted successfully",
      prediction,
    });
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      return res.status(409).json({
        message: "You have already predicted for this over",
      });
    }

    console.error("Create prediction error:", error);

    return res.status(500).json({
      message: "Failed to submit prediction",
    });
  }
};
