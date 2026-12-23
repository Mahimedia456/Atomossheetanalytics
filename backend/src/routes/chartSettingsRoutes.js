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
export default router;
