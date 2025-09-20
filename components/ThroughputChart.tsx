import React, { useMemo, useState } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, Brush } from 'recharts';
import { type LogHistoryItem, type GpuMetric, ThroughputView } from '../types';

interface RunData {
  name: string;
  displayName: string;
  logHistory: LogHistoryItem[];
  color: string;
  gpuMetrics?: GpuMetric[];
}

interface ThroughputChartProps {
  runs: RunData[];
  zoomDomain: { start: number; end: number } | null;
  view: ThroughputView;
  smoothingWindow: number;
}

const CustomTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-slate-800 border border-slate-600 p-3 rounded-md shadow-lg">
        <p className="label text-slate-300 font-bold">{`Step: ${label?.toLocaleString()}`}</p>
        {payload.map((pld: any) => (
          pld.value && <p key={pld.dataKey} style={{ color: pld.color }} className="text-sm font-medium">
            {`${pld.name}: ${pld.value?.toFixed(2)} samples/sec`}
          </p>
        ))}
      </div>
    );
  }
  return null;
};

const movingAverage = (data: (number | null)[], windowSize: number): (number | null)[] => {
  if (!data || data.length === 0) return [];
  const smoothed: (number | null)[] = [];
  for (let i = 0; i < data.length; i++) {
    const windowStart = Math.max(0, i - windowSize + 1);
    const windowSlice = data.slice(windowStart, i + 1);
    const validValues = windowSlice.filter(v => v !== null) as number[];
    if (validValues.length === 0) {
      smoothed.push(null);
      continue;
    }
    const sum = validValues.reduce((acc, val) => acc + val, 0);
    smoothed.push(sum / validValues.length);
  }
  return smoothed;
};

// Define constant objects for recharts props to prevent re-renders
const chartMargin = { top: 5, right: 30, left: 20, bottom: 5 };
const yAxisLabel = { value: 'Samples/sec', angle: -90, position: 'insideLeft', fill: '#10b981', offset: -10 };
const tooltipCursor = { stroke: '#475569', strokeWidth: 1 };
const activeDot = { r: 6 };


const ThroughputChart: React.FC<ThroughputChartProps> = ({ runs, zoomDomain, view, smoothingWindow }) => {
  const [hoveredRunName, setHoveredRunName] = useState<string | null>(null);
  const [hiddenLines, setHiddenLines] = useState<Set<string>>(new Set());

  const handleLegendEnter = (e: any) => {
      const key = e.dataKey;
      const match = key.match(/throughput_([^_]+)/);
      if (match) setHoveredRunName(match[1]);
  };

  const handleLegendLeave = () => {
      setHoveredRunName(null);
  };
  
  const handleLegendClick = (data: any) => {
    const { dataKey } = data;
    setHiddenLines(prev => {
      const newSet = new Set(prev);
      if (newSet.has(dataKey)) {
        newSet.delete(dataKey);
      } else {
        newSet.add(dataKey);
      }
      return newSet;
    });
  };
  
  const renderLegendText = (value: string, entry: any) => {
      const { color, dataKey } = entry;
      const isActive = !hiddenLines.has(dataKey);
      return <span style={{ color: isActive ? color : '#6b7280', textDecoration: isActive ? 'none' : 'line-through', cursor: 'pointer' }}>{value}</span>;
  };

  const { chartData, lines, hasData } = useMemo(() => {
    const dataMap = new Map<number, any>();
    const lineDefinitions: any[] = [];
    let hasThroughputData = false;

    runs.forEach(run => {
      const throughputLogs = run.logHistory.filter(item => item['train_samples_per_second'] !== undefined || item['samples_per_second'] !== undefined);
      if (throughputLogs.length > 0) {
        hasThroughputData = true;
        
        const rawKey = `throughput_${run.name}_raw`;
        const smoothedKey = `throughput_${run.name}_smoothed`;

        if (view === 'raw' || view === 'both') {
            lineDefinitions.push({ dataKey: rawKey, name: `${run.displayName} Throughput`, stroke: run.color });
        }
        if (view === 'smoothed' || view === 'both') {
            lineDefinitions.push({ dataKey: smoothedKey, name: `${run.displayName} Smoothed`, stroke: run.color, strokeDasharray: "3 3" });
        }

        const rawValues = throughputLogs.map(log => log['train_samples_per_second'] ?? log['samples_per_second'] ?? null);
        const smoothedValues = movingAverage(rawValues, smoothingWindow);

        throughputLogs.forEach((log, index) => {
            if (!dataMap.has(log.step)) {
                dataMap.set(log.step, { step: log.step });
            }
            const entry = dataMap.get(log.step)!;
            if (view === 'raw' || view === 'both') entry[rawKey] = rawValues[index];
            if (view === 'smoothed' || view === 'both') entry[smoothedKey] = smoothedValues[index];
        });
      }
    });

    const sortedData = Array.from(dataMap.values()).sort((a, b) => a.step - b.step);
    return { chartData: sortedData, lines: lineDefinitions, hasData: hasThroughputData };
  }, [runs, view, smoothingWindow]);
  
  const brushIndexes = useMemo(() => {
    if (!zoomDomain || chartData.length === 0) return {};
    
    let startIndex = chartData.findIndex(d => d.step >= zoomDomain.start);
    if (startIndex === -1) startIndex = 0;

    let endIndex = -1;
    for (let i = chartData.length - 1; i >= 0; i--) {
        if (chartData[i].step <= zoomDomain.end) {
            endIndex = i;
            break;
        }
    }
    if (endIndex === -1) endIndex = chartData.length - 1;

    return { startIndex, endIndex };
  }, [chartData, zoomDomain]);

  if (!hasData) {
    return <p className="text-slate-400 text-center py-8">No training throughput data (`train_samples_per_second` or `samples_per_second`) found in logs.</p>;
  }

  return (
    <div style={{ width: '100%', height: 400 }}>
       <ResponsiveContainer>
        <LineChart data={chartData} margin={chartMargin}>
          <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
          <XAxis 
            dataKey="step" 
            stroke="#9ca3af"
            tick={{ fill: '#9ca3af' }}
            tickFormatter={(tick) => tick.toLocaleString()}
          />
          <YAxis 
            label={yAxisLabel}
            stroke="#10b981"
            tick={{ fill: '#10b981' }}
          />
          <Tooltip cursor={tooltipCursor} content={<CustomTooltip />} />
          <Legend onMouseEnter={handleLegendEnter} onMouseLeave={handleLegendLeave} onClick={handleLegendClick} formatter={renderLegendText} />
          {lines.map(line => (
             <Line
                key={line.dataKey}
                type="monotone"
                dataKey={line.dataKey}
                name={line.name}
                stroke={line.stroke}
                strokeWidth={2}
                dot={false}
                activeDot={activeDot}
                connectNulls
                strokeDasharray={line.strokeDasharray}
                strokeOpacity={hoveredRunName && !line.dataKey.includes(`throughput_${hoveredRunName}_`) ? 0.2 : 1}
                hide={hiddenLines.has(line.dataKey)}
             />
          ))}
          <Brush 
            {...brushIndexes}
            key={zoomDomain ? `${zoomDomain.start}-${zoomDomain.end}` : 'no-zoom'}
            dataKey="step" 
            height={30} 
            stroke="#10b981" 
            fill="#1e293b" 
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
};

export default ThroughputChart;