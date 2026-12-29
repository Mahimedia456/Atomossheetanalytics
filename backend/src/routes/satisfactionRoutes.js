import express from "express";

import {
  getSatisfactionReport,
  syncSatisfaction,
  saveSatisfactionInternalNote,
  saveSatisfactionAgent,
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

router.put(
  "/agent",
  requireAuth,
  requirePermission("satisfaction:view"),
  saveSatisfactionAgent
);

router.get(
  "/",
  requireAuth,
  requirePermission("satisfaction:view"),
  getSatisfactionReport
);

export default router;
// ATOMOS_SAT_AGENT_ROUTE_V1
