import express from "express";
import {
  getFeatureRequestReport,
  syncTickets,
} from "../controllers/ticketController.js";
import {
  requireAuth,
  requirePermission,
} from "../middleware/authMiddleware.js";

const router = express.Router();

// Feature Requests shares the Ticket Google Sheet cache. No second sheet fetch.
router.get("/", requireAuth, requirePermission("tickets:view"), getFeatureRequestReport);
router.post("/sync", requireAuth, requirePermission("tickets:view"), syncTickets);

export default router;
