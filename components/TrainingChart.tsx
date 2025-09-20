import React, { useMemo, useState } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, Brush } from 'recharts';
import { type LogHistoryItem, type GpuMetric } from '../types';

interface RunData {
  name: string;
  displayName: string;
  logHistory: LogHistoryItem[];
  bestModelCheckpointStep: number | null;
  color: string;
  gpuMetrics?: GpuMetric[];
}

interface TrainingChartProps {
  runs: RunData[];
  zoomDomain: { start: number; end: number } | null;
}

const CustomTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    const epoch = payload[0].payload.epoch;
    return (
      <div className="bg-slate-800 border border-slate-600 p-3 rounded-md shadow-lg">
        <p className="label text-slate-300 font-bold">{`Step: ${label?.toLocaleString()}`}</p>
        {epoch && <p className="intro text-slate-400 text-sm mb-2">{`Epoch: ${epoch.toFixed(2)}`}</p>}
        {payload.map((pld: any) => (
          <p key={pld.dataKey} style={{ color: pld.color }} className="text-sm font-medium">
            {`${pld.name}: ${typeof pld.value === 'number' ? pld.value.toPrecision(4) : pld.value}`}
          </p>
        ))}
      </div>
    );
  }
  return null;
};

const BestMetricDot = (props: any) => {
  const { cx, cy, stroke, payload, bestModelCheckpointStep } = props;
  if (bestModelCheckpointStep && payload.step === bestModelCheckpointStep) {
    return <circle cx={cx} cy={cy} r={6} stroke="white" strokeWidth={2} fill={stroke} />;
  }
  return null;
};

// Define constant objects for recharts props to prevent re-renders
const chartMargin = { top: 5, right: 30, left: 20, bottom: 5 };
const yAxisLeftLabel = { value: 'Loss', angle: -90, position: 'insideLeft', fill: '#8884d8', offset: -10 };
const yAxisRightLabel = { value: 'Learning Rate', angle: 90, position: 'insideRight', fill: '#82ca9d', offset: -10 };
const tooltipCursor = { stroke: '#475569', strokeWidth: 1 };
const activeDot = { r: 6 };

const TrainingChart: React.FC<TrainingChartProps> = ({ runs, zoomDomain }) => {
  const [hoveredRunName, setHoveredRunName] = useState<string | null>(null);
  const [hiddenLines, setHiddenLines] = useState<Set<string>>(new Set());

  const handleLegendEnter = (e: any) => {
      const key = e.dataKey;
      const match = key.match(/_(.+)$/);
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

  const { chartData, lines } = useMemo(() => {
    const dataMap = new Map<number, any>();
    const lineDefinitions: any[] = [];

    runs.forEach(run => {
        lineDefinitions.push(
            { yAxisId: "left", dataKey: `loss_${run.name}`, name: `${run.displayName} Loss`, stroke: run.color, bestModelCheckpointStep: run.bestModelCheckpointStep },
            { yAxisId: "right", dataKey: `lr_${run.name}`, name: `${run.displayName} LR`, stroke: run.color, strokeDasharray: "5 5", isLR: true }
        );

        const trainingLogs = run.logHistory.filter(item => item.loss !== undefined && item.learning_rate !== undefined);
        trainingLogs.forEach(log => {
            if (!dataMap.has(log.step)) {
                dataMap.set(log.step, { step: log.step });
            }
            const entry = dataMap.get(log.step)!;
            entry.epoch = log.epoch;
            entry[`loss_${run.name}`] = log.loss;
            entry[`lr_${run.name}`] = log.learning_rate;
        });
    });

    const sortedData = Array.from(dataMap.values()).sort((a, b) => a.step - b.step);
    return { chartData: sortedData, lines: lineDefinitions };
  }, [runs]);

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


  if (runs.length === 0 || chartData.length === 0) {
    return <p className="text-slate-400 text-center py-8">Select at least one run with training logs to display the chart.</p>;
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
            yAxisId="left" 
            label={yAxisLeftLabel}
            stroke="#8884d8"
            tick={{ fill: '#8884d8' }}
            tickFormatter={(tick) => typeof tick === 'number' ? tick.toPrecision(3) : tick}
          />
          <YAxis 
            yAxisId="right" 
            orientation="right" 
            label={yAxisRightLabel}
            stroke="#82ca9d"
            tick={{ fill: '#82ca9d' }}
            tickFormatter={(tick) => typeof tick === 'number' ? tick.toExponential(2) : tick}
          />
          <Tooltip cursor={tooltipCursor} content={<CustomTooltip />} />
          <Legend onMouseEnter={handleLegendEnter} onMouseLeave={handleLegendLeave} onClick={handleLegendClick} formatter={renderLegendText} />
          {lines.map(line => (
             <Line
                key={line.dataKey}
                yAxisId={line.yAxisId}
                type="monotone"
                dataKey={line.dataKey}
                name={line.name}
                stroke={line.stroke}
                strokeWidth={2}
                dot={line.isLR ? false : <BestMetricDot bestModelCheckpointStep={line.bestModelCheckpointStep} />}
                activeDot={activeDot}
                connectNulls
                strokeDasharray={line.strokeDasharray}
                strokeOpacity={hoveredRunName && !line.dataKey.endsWith(hoveredRunName) ? 0.2 : 1}
                hide={hiddenLines.has(line.dataKey)}
             />
          ))}
          <Brush 
            {...brushIndexes}
            key={zoomDomain ? `${zoomDomain.start}-${zoomDomain.end}` : 'no-zoom'}
            dataKey="step" 
            height={30} 
            stroke="#8884d8" 
            fill="#1e293b" 
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
};

export default TrainingChart;