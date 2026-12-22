import { readModuleControls } from "../services/moduleControlsService.js";

export function requireModuleEnabled(key) {
  return async (req, res, next) => {
    try {
      const flags = await readModuleControls();
      if (flags[key] === false) {
        return res.status(404).json({ ok: false, message: "This module is not available." });
      }
      return next();
    } catch (error) {
      console.error("Module control read failed:", error.message);
      return res.status(503).json({ ok: false, message: "Module access is temporarily unavailable." });
    }
  };
}

export function requirePrivateOwner(req, res, next) {
  const email = String(process.env.OWNER_EMAIL || "").trim().toLowerCase();
  if (!email || req.user?.role !== "owner" || req.user?.email?.toLowerCase() !== email || !String(req.user?.id || "").startsWith("owner:")) {
    return res.status(403).json({ ok: false, message: "Forbidden" });
  }
  return next();
}
