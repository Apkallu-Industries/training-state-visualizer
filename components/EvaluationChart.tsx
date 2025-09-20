import React, { useMemo, useState } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, Brush } from 'recharts';
import { type LogHistoryItem, type GpuMetric } from '../types';

interface RunData {
  name: string;
  displayName: string;
  logHistory: LogHistoryItem[];
  bestEvalLossStep: number | null;
  color: string;
  gpuMetrics?: GpuMetric[];
}

interface EvaluationChartProps {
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
  const { cx, cy, stroke, payload, bestEvalLossStep } = props;
  if (bestEvalLossStep && payload.step === bestEvalLossStep) {
    return <circle cx={cx} cy={cy} r={6} stroke="white" strokeWidth={2} fill={stroke} />;
  }
  return null;
};

// Define constant objects for recharts props to prevent re-renders
const chartMargin = { top: 5, right: 30, left: 20, bottom: 5 };
const yAxisLeftLabel = { value: 'Eval Loss', angle: -90, position: 'insideLeft', fill: '#f97316', offset: -10 };
const yAxisRightLabel = { value: 'Eval Accuracy', angle: 90, position: 'insideRight', fill: '#3b82f6', offset: -10 };
const tooltipCursor = { stroke: '#475569', strokeWidth: 1 };
const activeDot = { r: 6 };


const EvaluationChart: React.FC<EvaluationChartProps> = ({ runs, zoomDomain }) => {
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

  const { chartData, lines, hasAccuracyData } = useMemo(() => {
    const dataMap = new Map<number, any>();
    const lineDefinitions: any[] = [];
    let accuracyDataFound = false;

    runs.forEach(run => {
        const hasAccuracy = run.logHistory.some(log => log['eval_accuracy'] !== undefined);
        if (hasAccuracy) accuracyDataFound = true;
        
        lineDefinitions.push(
            { yAxisId: "left", dataKey: `eval_loss_${run.name}`, name: `${run.displayName} Eval Loss`, stroke: run.color, bestEvalLossStep: run.bestEvalLossStep },
        );
        if (hasAccuracy) {
             lineDefinitions.push(
                { yAxisId: "right", dataKey: `eval_accuracy_${run.name}`, name: `${run.displayName} Eval Acc`, stroke: run.color, strokeDasharray: "5 5" }
            );
        }

        const evalLogs = run.logHistory.filter(item => item['eval_loss'] !== undefined || item['eval_accuracy'] !== undefined);
        evalLogs.forEach(log => {
            if (!dataMap.has(log.step)) {
                dataMap.set(log.step, { step: log.step });
            }
            const entry = dataMap.get(log.step)!;
            entry.epoch = log.epoch;
            if (log['eval_loss'] !== undefined) entry[`eval_loss_${run.name}`] = log['eval_loss'];
            if (log['eval_accuracy'] !== undefined) entry[`eval_accuracy_${run.name}`] = log['eval_accuracy'];
        });
    });
    
    const sortedData = Array.from(dataMap.values()).sort((a, b) => a.step - b.step);
    return { chartData: sortedData, lines: lineDefinitions, hasAccuracyData: accuracyDataFound };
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
    return <p className="text-slate-400 text-center py-8">Select at least one run with evaluation logs to display the chart.</p>;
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
            stroke="#f97316"
            tick={{ fill: '#f97316' }}
            tickFormatter={(tick) => typeof tick === 'number' ? tick.toPrecision(3) : tick}
          />
          {hasAccuracyData && (
            <YAxis 
                yAxisId="right" 
                orientation="right" 
                label={yAxisRightLabel}
                stroke="#3b82f6"
                tick={{ fill: '#3b82f6' }}
                domain={[0, 1]}
                tickFormatter={(tick) => typeof tick === 'number' ? tick.toFixed(2) : tick}
            />
          )}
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
                dot={line.dataKey.includes('eval_loss') ? <BestMetricDot bestEvalLossStep={line.bestEvalLossStep} /> : false}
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
            stroke="#f97316" 
            fill="#1e293b" 
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
};

export default EvaluationChart;