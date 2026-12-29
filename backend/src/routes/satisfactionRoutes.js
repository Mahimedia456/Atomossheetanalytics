import express from "express";

import {
  getSatisfactionReport,
  syncSatisfaction,
  saveSatisfactionInternalNote,
} from "../controllers/satisfactionController.js";

import {
  requireAuth,
  requirePermission,
} from "../middleware/authMiddleware.js";

const router = express.Router();

router.post(
  "/sync",
  requireAuth,
  requirePermission("satisfaction:view"),
  syncSatisfaction
);

router.put(
  "/internal-note",
  requireAuth,
  requirePermission("satisfaction:view"),
  saveSatisfactionInternalNote
);

router.get(
  "/",
  requireAuth,
  requirePermission("satisfaction:view"),
  getSatisfactionReport
);

export default router;