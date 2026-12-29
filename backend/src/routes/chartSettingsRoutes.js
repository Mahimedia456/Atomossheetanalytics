import { chartValueStorageReady, readChartValueLimits, saveChartValueLimit } from '../services/chartValueSettingsService.js';
import { chartVisibilityStorageReady, readChartVisibility, saveChartVisibility } from '../services/chartVisibilityService.js';
import { Router } from 'express';
import { requireAuth } from '../middleware/authMiddleware.js';
import { requirePrivateOwner } from '../middleware/moduleAccessMiddleware.js';
import { chartStorageReady, readChartSettings, saveChartSetting } from '../services/chartSettingsService.js';
const router=Router();
router.get('/',requireAuth,async(req,res)=>{
  try {res.setHeader('Cache-Control','private, no-store');res.json({ok:true,charts:await readChartSettings(),storageReady:chartStorageReady()});}
  catch(error){res.status(503).json({ok:false,message:'Chart configuration temporarily unavailable.'});}
});
router.put('/',requireAuth,requirePrivateOwner,async(req,res)=>{
  try {const charts=await saveChartSetting(req.body?.key,req.body?.type);res.setHeader('Cache-Control','private, no-store');res.json({ok:true,charts,storageReady:chartStorageReady()});}
  catch(error){res.status(error.status||503).json({ok:false,message:error.message||'Could not save chart settings.'});}
});

// Private value-limit configuration: all users may read the applied limit; owner alone may update it.
router.get('/values', requireAuth, async (req,res) => {
  try {
    res.setHeader('Cache-Control','private, no-store');
    res.json({ ok:true, limits:await readChartValueLimits(), storageReady:chartValueStorageReady() });
  } catch (error) { res.status(503).json({ ok:false,message:'Chart value controls temporarily unavailable.' }); }
});
router.put('/values', requireAuth, requirePrivateOwner, async (req,res) => {
  try {
    const limits=await saveChartValueLimit(req.body?.key, req.body?.limit);
    res.setHeader('Cache-Control','private, no-store');
    res.json({ ok:true,limits,storageReady:chartValueStorageReady() });
  } catch (error) { res.status(error.status||503).json({ ok:false,message:error.message||'Could not save chart value limit.' }); }
});
// Applied visibility can be read by every signed-in role. Only the private owner can save it.
router.get('/visibility', requireAuth, async (req, res) => {
  try {
    const visibility = await readChartVisibility();
    res.setHeader('Cache-Control', 'private, no-store');
    return res.json({ ok: true, visibility, storageReady: chartVisibilityStorageReady() });
  } catch (error) {
    console.error('Graph visibility read failed:', error.message);
    return res.status(503).json({ ok: false, message: 'Graph visibility temporarily unavailable.' });
  }
});

router.put('/visibility', requireAuth, requirePrivateOwner, async (req, res) => {
  try {
    const visibility = await saveChartVisibility(req.body?.key, req.body?.visible);
    res.setHeader('Cache-Control', 'private, no-store');
    return res.json({ ok: true, visibility, storageReady: chartVisibilityStorageReady() });
  } catch (error) {
    console.error('Graph visibility save failed:', error.message);
    return res.status(error.status || 503).json({ ok: false, message: error.message || 'Graph visibility save failed.' });
  }
});

export default router;

// ATOMOS_GRAPH_VISIBILITY_V1
