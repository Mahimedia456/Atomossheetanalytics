import React, { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useChartSettings } from '../context/ChartSettingsContext';
import { chartKey, chartReportFromPath } from '../services/chartSettingsCatalog';
import SelectedChart, { chartData } from './SelectedChart';

const chartLimits = [
  { label: 'Top 10', value: '10' },
  { label: 'Top 25', value: '25' },
  { label: 'Top 50', value: '50' },
  { label: 'All', value: 'all' },
];

// For report charts without a page-controlled limit, clamp their existing
// Recharts data props. No changes to upstream data, filters or API requests.
function limitElementTree(node, count) {
  if (Array.isArray(node)) return node.map(child => limitElementTree(child, count));
  if (!React.isValidElement(node)) return node;
  const props = {};
  if (Array.isArray(node.props?.data)) props.data = node.props.data.slice(0, count);
  if (node.props?.children !== undefined) {
    props.children = React.Children.map(node.props.children, child => limitElementTree(child, count));
  }
  return Object.keys(props).length ? React.cloneElement(node, props) : node;
}

export default function ChartCard({
  title,
  subtitle = '',
  children,
  data: chartSourceData,
  pieSeriesAsSlices = false,
  limit = '10',
  onLimitChange,
  showLimit = true,
  height = 340,
  className = '',
  contentClassName = '',
  contentOverflow = 'hidden',
}) {
  const location = useLocation();
  const { charts, values = {}, visibility = {} } = useChartSettings();
  const report = chartReportFromPath(location.pathname);
  const key = chartKey(report, title);
  const chartIsVisible = !key || visibility[key] !== false;
  const selectedMode = key ? (charts[key] || 'original') : 'original';
  const configuredLimit = key ? (values[key] || 'default') : 'default';
  const isOwnerControlled = configuredLimit !== 'default';
  const numericLimit = isOwnerControlled && configuredLimit !== 'all'
    ? Number(configuredLimit) : null;

  // With a page-managed limit, setting its state is essential: otherwise
  // selecting All could never recover items already sliced by the page.
  const initialLimit = useRef(null);
  useEffect(() => {
    if (!chartIsVisible || typeof onLimitChange !== 'function') return;
    if (isOwnerControlled) {
      if (initialLimit.current === null) initialLimit.current = String(limit);
      if (String(limit) !== configuredLimit) onLimitChange(configuredLimit);
    } else if (initialLimit.current !== null) {
      const saved = initialLimit.current;
      initialLimit.current = null;
      if (String(limit) !== saved) onLimitChange(saved);
    }
  }, [onLimitChange, isOwnerControlled, configuredLimit, limit, chartIsVisible]);

  // Keep the hook call order stable; hide the whole card including PDF export.
  if (!chartIsVisible) return null;

  const chartChildren = numericLimit === null
    ? children : limitElementTree(children, numericLimit);
  const displayData = Array.isArray(chartSourceData) && numericLimit !== null
    ? chartSourceData.slice(0, numericLimit) : chartSourceData;
  const parsed = selectedMode === 'horizontal'
    ? chartData(chartChildren, displayData) : null;
  const count = parsed?.rows?.length || 0;
  const seriesCount = parsed?.series?.length || 1;
  const actualHeight = count
    ? Math.max(height, count * (seriesCount > 1 ? 32 * seriesCount + 18 : 47) + 85)
    : height;
  const overflowClassName = contentOverflow === 'auto'
    ? 'overflow-auto'
    : contentOverflow === 'visible' ? 'overflow-visible' : 'overflow-hidden';

  return <section className={['dashboard-card min-w-0 overflow-hidden p-5', className].join(' ')}>
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        <h3 className="text-sm font-black uppercase tracking-[0.14em] text-white">{title}</h3>
        {subtitle ? <p className="mt-1 text-xs leading-5 text-zinc-500">{subtitle}</p> : null}
      </div>
      {showLimit && !isOwnerControlled ? <select value={limit}
        onChange={event => onLimitChange?.(event.target.value)}
        disabled={!onLimitChange}
        className="h-10 shrink-0 rounded-full border border-zinc-800 bg-black px-4 text-xs font-black text-zinc-300 outline-none transition hover:border-[#00dcc5] focus:border-[#00dcc5] disabled:cursor-default disabled:opacity-60">
        {chartLimits.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
      </select> : null}
    </div>
    <div className={['relative min-w-0', overflowClassName, contentClassName].join(' ')}
      style={{ height: `${actualHeight}px` }}>
      {selectedMode === 'original'
        ? chartChildren
        : <SelectedChart key={selectedMode} mode={selectedMode} data={displayData} pieSeriesAsSlices={pieSeriesAsSlices}>
          {chartChildren}
        </SelectedChart>}
    </div>
  </section>;
}

// ATOMOS_OWNER_SETTINGS_3TABS_V1
// ATOMOS_SAT_AGENT_PIE_CHARTCARD_V1

// ATOMOS_GRAPH_VISIBILITY_V1
