
import { Router } from "express";
import { askMatch } from "../controllers/ask.controller";

import {
  getMatches,
  getMatchBalls,
  getMatchScoreController,
} from "../controllers/match.controller";

import { createPrediction } from "../controllers/prediction.controller";
import { getLeaderboard } from "../controllers/leaderboard.controller";

import {
  getChatMessages,
  sendChatMessage,
} from "../controllers/chat.controller";

import { authenticate } from "../middleware/auth.middleware";

const router = Router();

// Match APIs
router.get("/", getMatches);
router.get("/:id/balls", getMatchBalls);
router.get("/:id/score", getMatchScoreController);

// Leaderboard
router.get("/:id/leaderboard", getLeaderboard);

// Prediction APIs
router.post("/:id/predictions", authenticate, createPrediction);

// Fan Chat APIs
router.get("/:id/chat", getChatMessages);
router.post("/:id/chat", authenticate, sendChatMessage);
router.post("/:id/ask", authenticate, askMatch);

export default router;
