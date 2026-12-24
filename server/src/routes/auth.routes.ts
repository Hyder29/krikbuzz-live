
import { Router, Response } from "express";
import { signup, login } from "../controllers/auth.controller";
import {
  authenticate,
  AuthRequest,
} from "../middleware/auth.middleware";

const router = Router();

router.post("/signup", signup);
router.post("/login", login);

router.get("/me", authenticate, (req: AuthRequest, res: Response) => {
  return res.status(200).json({
    message: "Authentication successful",
    user: req.user,
  });
});

export default router;
