'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(process.argv[2] || __dirname);
const payload = path.resolve(process.argv[3] || path.join(__dirname, 'payload'));
const MARKER = 'ATOMOS_GRAPH_VISIBILITY_V1';

function read(relative) {
  const file = path.join(root, relative);
  if (!fs.existsSync(file)) throw Error('Required source missing: ' + relative);
  return fs.readFileSync(file, 'utf8');
}
function write(relative, content) {
  const file = path.join(root, relative);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content, 'utf8');
}
function replaceOnce(source, needle, replacement, relative) {
  const first = source.indexOf(needle);
  if (first === -1 || source.indexOf(needle, first + needle.length) !== -1) {
    throw Error(`Safe insertion anchor missing or repeated in ${relative}: ${needle.slice(0, 115)}`);
  }
  return source.slice(0, first) + replacement + source.slice(first + needle.length);
}
function patch(relative, changes) {
  const raw = read(relative);
  if (raw.includes(MARKER)) {
    console.log('Already installed: ' + relative);
    return;
  }
  // Normalize Windows CRLF for deterministic string replacement; restore original style.
  const wasCrLf = raw.includes('\r\n');
  let body = raw.replace(/\r\n/g, '\n');
  for (const [from, to] of changes) body = replaceOnce(body, from, to, relative);
  body += `\n// ${MARKER}\n`;
  write(relative, wasCrLf ? body.replace(/\n/g, '\r\n') : body);
}
function install(relative) {
  const target = path.join(root, relative);
  const content = fs.readFileSync(path.join(payload, relative), 'utf8');
  if (fs.existsSync(target)) {
    if (fs.readFileSync(target, 'utf8') !== content) throw Error('Refusing to overwrite existing custom source: ' + relative);
    console.log('Already installed: ' + relative);
    return;
  }
  write(relative, content);
}

install('backend/src/services/chartVisibilityService.js');
install('frontend/src/services/chartVisibilityApi.js');
install('frontend/src/pages/private/ChartVisibilityPage.jsx');

patch('backend/src/routes/chartSettingsRoutes.js', [
  ["import { chartValueStorageReady, readChartValueLimits, saveChartValueLimit } from '../services/chartValueSettingsService.js';",
   "import { chartValueStorageReady, readChartValueLimits, saveChartValueLimit } from '../services/chartValueSettingsService.js';\nimport { chartVisibilityStorageReady, readChartVisibility, saveChartVisibility } from '../services/chartVisibilityService.js';"],
  ['export default router;', `// Applied visibility can be read by every signed-in role. Only the private owner can save it.\nrouter.get('/visibility', requireAuth, async (req, res) => {\n  try {\n    const visibility = await readChartVisibility();\n    res.setHeader('Cache-Control', 'private, no-store');\n    return res.json({ ok: true, visibility, storageReady: chartVisibilityStorageReady() });\n  } catch (error) {\n    console.error('Graph visibility read failed:', error.message);\n    return res.status(503).json({ ok: false, message: 'Graph visibility temporarily unavailable.' });\n  }\n});\n\nrouter.put('/visibility', requireAuth, requirePrivateOwner, async (req, res) => {\n  try {\n    const visibility = await saveChartVisibility(req.body?.key, req.body?.visible);\n    res.setHeader('Cache-Control', 'private, no-store');\n    return res.json({ ok: true, visibility, storageReady: chartVisibilityStorageReady() });\n  } catch (error) {\n    console.error('Graph visibility save failed:', error.message);\n    return res.status(error.status || 503).json({ ok: false, message: error.message || 'Graph visibility save failed.' });\n  }\n});\n\nexport default router;`],
]);

patch('frontend/src/context/ChartSettingsContext.jsx', [
  ["import { getChartValueLimits, putChartValueLimit } from '../services/chartValueSettingsApi';",
   "import { getChartValueLimits, putChartValueLimit } from '../services/chartValueSettingsApi';\nimport { getChartVisibility, putChartVisibility } from '../services/chartVisibilityApi';"],
  ["  const [values, setValues] = useState({});",
   "  const [values, setValues] = useState({});\n  const [visibility, setVisibility] = useState({});\n  const [visibilityReady, setVisibilityReady] = useState(false);\n  const [visibilityError, setVisibilityError] = useState('');"],
  ["    const [chartResult, valueResult] = await Promise.allSettled([\n      getChartSettings(), getChartValueLimits(),\n    ]);",
   "    const [chartResult, valueResult, visibilityResult] = await Promise.allSettled([\n      getChartSettings(), getChartValueLimits(), getChartVisibility(),\n    ]);"],
  ["    setLoading(false);\n  }, [token]);",
   "    if (visibilityResult.status === 'fulfilled') {\n      setVisibility(visibilityResult.value.visibility || {});\n      setVisibilityReady(Boolean(visibilityResult.value.storageReady));\n      setVisibilityError('');\n    } else {\n      const err = visibilityResult.reason;\n      setVisibilityError(err?.response?.data?.message || err?.message || 'Graph visibility unavailable.');\n    }\n    setLoading(false);\n  }, [token]);"],
  ["      setValues({});\n      setStorageReady(false);",
   "      setValues({});\n      setVisibility({});\n      setVisibilityReady(false);\n      setVisibilityError('');\n      setStorageReady(false);"],
  ["  const value = useMemo(() => ({\n    charts, values, storageReady, valuesReady, error, valuesError,",
   "  const updateVisibility = useCallback(async (key, visible) => {\n    const data = await putChartVisibility(key, visible);\n    setVisibility(data.visibility || {});\n    setVisibilityReady(Boolean(data.storageReady));\n    return data;\n  }, []);\n\n  const value = useMemo(() => ({\n    charts, values, visibility, storageReady, valuesReady, visibilityReady, error, valuesError, visibilityError,"],
  ["    loading, refresh, update, updateValue,\n  }), [charts, values, storageReady, valuesReady, error, valuesError,\n    loading, refresh, update, updateValue]);",
   "    loading, refresh, update, updateValue, updateVisibility,\n  }), [charts, values, visibility, storageReady, valuesReady, visibilityReady, error, valuesError, visibilityError,\n    loading, refresh, update, updateValue, updateVisibility]);"],
]);

patch('frontend/src/components/ChartCard.jsx', [
  ["  const { charts, values = {} } = useChartSettings();",
   "  const { charts, values = {}, visibility = {} } = useChartSettings();"],
  ["  const key = chartKey(report, title);\n  const selectedMode",
   "  const key = chartKey(report, title);\n  const chartIsVisible = !key || visibility[key] !== false;\n  const selectedMode"],
  ["    if (typeof onLimitChange !== 'function') return;",
   "    if (!chartIsVisible || typeof onLimitChange !== 'function') return;"],
  ["  }, [onLimitChange, isOwnerControlled, configuredLimit, limit]);\n\n  const chartChildren",
   "  }, [onLimitChange, isOwnerControlled, configuredLimit, limit, chartIsVisible]);\n\n  // Keep the hook call order stable; hide the whole card including PDF export.\n  if (!chartIsVisible) return null;\n\n  const chartChildren"],
]);

patch('frontend/src/pages/private/OwnerSettingsPage.jsx', [
  ["import ValueSettingsPage from './ValueSettingsPage';",
   "import ValueSettingsPage from './ValueSettingsPage';\nimport ChartVisibilityPage from './ChartVisibilityPage';"],
  ["import { Settings2, ShieldCheck, LayoutGrid, BarChart3, ListFilter } from 'lucide-react';",
   "import { Settings2, ShieldCheck, LayoutGrid, BarChart3, ListFilter, Eye } from 'lucide-react';"],
  ["  { key: 'values', label: 'Values', icon: ListFilter },",
   "  { key: 'values', label: 'Values', icon: ListFilter },\n  { key: 'visibility', label: 'Graph Visibility', icon: Eye },"],
  ['Configure modules, chart designs and Top 10 / 25 / 50 / All values privately.',
   'Configure modules, chart designs, Top 10 / 25 / 50 / All values, and individual chart visibility privately.'],
  ["      {tab === 'values' ? <ValueSettingsPage/> : null}",
   "      {tab === 'values' ? <ValueSettingsPage/> : null}\n      {tab === 'visibility' ? <ChartVisibilityPage/> : null}"],
]);

console.log('ATOMOS_GRAPH_VISIBILITY_PATCH_STAGED_PASS');
