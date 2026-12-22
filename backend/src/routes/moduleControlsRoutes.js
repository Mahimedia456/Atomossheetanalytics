import { Router } from "express";
import { requireAuth } from "../middleware/authMiddleware.js";
import { requirePrivateOwner } from "../middleware/moduleAccessMiddleware.js";
import { isModuleStoreWritable, MODULE_KEYS, readModuleControls, saveModuleControl } from "../services/moduleControlsService.js";

const router = Router();
router.get("/", requireAuth, async (req, res) => {
  try {
    res.setHeader("Cache-Control", "no-store, private");
    res.json({ ok: true, modules: await readModuleControls(), storageReady: isModuleStoreWritable() });
  } catch (error) {
    res.status(503).json({ ok: false, message: "Module settings temporarily unavailable." });
  }
});
router.put("/", requireAuth, requirePrivateOwner, async (req, res) => {
  const { module, enabled } = req.body || {};
  if (!MODULE_KEYS.includes(module) || typeof enabled !== "boolean") {
    return res.status(400).json({ ok: false, message: "Invalid module or value." });
  }
  try {
    res.setHeader("Cache-Control", "no-store, private");
    const modules = await saveModuleControl(module, enabled);
    return res.json({ ok: true, modules, storageReady: isModuleStoreWritable() });
  } catch (error) {
    return res.status(error.status || 503).json({ ok: false, message: error.message || "Could not save module controls." });
  }
});
export default router;
