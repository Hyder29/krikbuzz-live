import { simulateMatch } from "../controllers/admin.controller";
import { Router } from "express";
import { askMatch } from "../controllers/ask.controller";
import { authenticate, requireAdmin } from "../middleware/auth.middleware";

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



const router = Router();

// Match APIs
router.get("/", getMatches);
router.get("/:id/balls", getMatchBalls);
router.get("/:id/score", getMatchScoreController);
router.post("/:id/simulate", authenticate, requireAdmin, simulateMatch);

// Leaderboard
router.get("/:id/leaderboard", getLeaderboard);

// Prediction APIs
router.post("/:id/predictions", authenticate, createPrediction);

// Fan Chat APIs
router.get("/:id/chat", getChatMessages);
router.post("/:id/chat", authenticate, sendChatMessage);
router.post("/:id/ask", authenticate, askMatch);

export default router;
