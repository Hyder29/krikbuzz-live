
import { Request, Response } from "express";
import { simulateBallManually } from "../services/ballSimulator.service";

export const simulateMatch = async (
  req: Request,
  res: Response
) => {
  try {
    const matchId = req.params.id;

    if (matchId !== "demo") {
      return res.status(404).json({
        message: "Match not found",
      });
    }

    const ball = await simulateBallManually();

    return res.status(201).json({
      message: "Ball simulated successfully",
      ball,
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Simulation failed";

    if (message === "A ball is already being generated") {
      return res.status(409).json({ message });
    }

    if (message === "Simulation is currently in an innings break") {
      return res.status(409).json({ message });
    }

    console.error("Admin simulation error:", error);

    return res.status(500).json({
      message: "Simulation failed",
    });
  }
};
