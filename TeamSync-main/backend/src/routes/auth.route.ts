import { Router } from "express";
import passport from "passport";
import { config } from "../config/app.config";
import {
  googleLoginCallback,
  loginController,
  logOutController,
  registerUserController,
} from "../controllers/auth.controller";

const failedUrl = `${config.FRONTEND_GOOGLE_CALLBACK_URL}?status=failure`;

const authRoutes = Router();
const isGoogleOAuthConfigured =
  Boolean(config.GOOGLE_CLIENT_ID) &&
  Boolean(config.GOOGLE_CLIENT_SECRET) &&
  Boolean(config.GOOGLE_CALLBACK_URL);

authRoutes.post("/register", registerUserController);
authRoutes.post("/login", loginController);

authRoutes.post("/logout", logOutController);

authRoutes.get(
  "/google",
  isGoogleOAuthConfigured
    ? passport.authenticate("google", {
        scope: ["profile", "email"],
      })
    : (_req, res) =>
        res.status(503).json({
          message: "Google OAuth is not configured on this server",
        })
);

if (isGoogleOAuthConfigured) {
  authRoutes.get(
    "/google/callback",
    passport.authenticate("google", {
      failureRedirect: failedUrl,
    }),
    googleLoginCallback
  );
}

export default authRoutes;
