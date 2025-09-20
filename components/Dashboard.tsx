
import React, { useState, useMemo, useRef, useEffect, forwardRef, useImperativeHandle } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { toPng } from 'html-to-image';
import { type ProcessedRun, type FilterState } from '../types';
import TrainingChart from './TrainingChart';
import JsonViewer from './JsonViewer';
import EvaluationChart from './EvaluationChart';
import ThroughputChart from './ThroughputChart';

interface DashboardProps {
  runs: ProcessedRun[];
  filterState: FilterState;
}

// --- Report Generation Functions ---
// Note: These now take ProcessedRun[] directly

const generateReportSummaryHtml = (bestRun: ProcessedRun | null) => {
  if (!bestRun) return '';
  return `
    <section class="bg-slate-800 rounded-lg p-4 sm:p-6 border border-amber-400/50">
        <h2 class="text-2xl font-bold text-slate-100 mb-4 flex items-center gap-3">
            <span class="text-amber-400">🏆</span> Best Performing Run
        </h2>
        <div class="grid grid-cols-2 md:grid-cols-4 gap-4 text-center">
            <div>
                <p class="text-sm text-slate-400 uppercase font-medium">Run Name</p>
                <p class="text-xl font-bold font-mono" style="color: ${bestRun.color};">${bestRun.displayName}</p>
            </div>
            <div>
                <p class="text-sm text-slate-400 uppercase font-medium">Best Eval Loss</p>
                <p class="text-xl font-bold text-sky-400">${bestRun.bestEvalLoss?.toFixed(4) ?? 'N/A'}</p>
            </div>
            <div>
                <p class="text-sm text-slate-400 uppercase font-medium">Best Eval Step</p>
                <p class="text-xl font-bold text-sky-400">${bestRun.bestEvalLossStep?.toLocaleString() ?? 'N/A'}</p>
            </div>
             <div>
                <p class="text-sm text-slate-400 uppercase font-medium">Total Train Time</p>
                <p class="text-xl font-bold text-sky-400">${bestRun.trainRuntime}</p>
            </div>
        </div>
    </section>
  `;
};

const generateHyperparametersTableHtml = (runs: ProcessedRun[]) => {
    const hyperparams = [
        { title: 'Base Model', value: (r: ProcessedRun) => r.hyperparameters.model },
        { title: 'Batch Size', value: (r: ProcessedRun) => r.hyperparameters.batchSize },
        { title: 'Learning Rate', value: (r: ProcessedRun) => r.hyperparameters.learningRate },
        { title: 'LR Scheduler', value: (r: ProcessedRun) => r.hyperparameters.lrScheduler },
    ];

    const header = `
        <tr class="border-b border-slate-700">
            <th class="p-2 text-sm font-medium text-slate-400 uppercase tracking-wider text-left">Parameter</th>
            ${runs.map(run => `<th class="p-2 text-sm font-medium font-mono text-center" style="color: ${run.color}">${run.displayName}</th>`).join('')}
        </tr>
    `;

    const body = hyperparams.map(param => {
        const values = runs.map(run => param.value(run));
        const allSame = new Set(values).size === 1;

        const highlightedValues = runs.map((run, idx) => {
            const value = values[idx];
            return allSame ? `${value}` : `<strong style="color: #facc15; font-weight: 600;">${value}</strong>`;
        });
        
        return `
        <tr class="border-b border-slate-700/50">
            <td class="p-2 font-medium text-slate-300">${param.title}</td>
            ${runs.map((run, idx) => `<td class="p-2 font-semibold text-sky-400 text-center font-mono">${highlightedValues[idx]}</td>`).join('')}
        </tr>
    `}).join('');

    return `<table class="w-full"><thead>${header}</thead><tbody>${body}</tbody></table>`;
};

const generateStatsTableHtml = (runs: ProcessedRun[]) => {
    const metrics = [
        { title: 'Current Step', value: (r: ProcessedRun) => r.state.global_step.toLocaleString() },
        { title: 'Total Steps', value: (r: ProcessedRun) => r.state.max_steps.toLocaleString() },
        { title: 'Current Epoch', value: (r: ProcessedRun) => r.state.epoch.toFixed(2) },
        { title: 'Total Train Time', value: (r: ProcessedRun) => r.trainRuntime },
        { title: 'Best Eval Loss', value: (r: ProcessedRun) => r.bestEvalLoss?.toFixed(4) ?? 'N/A' },
        { title: 'Best Eval Step', value: (r: ProcessedRun) => r.bestEvalLossStep?.toLocaleString() ?? 'N/A' },
        { title: 'Best Ckpt (Trainer)', value: (r: ProcessedRun) => r.state.best_model_checkpoint?.split('/').pop() ?? 'N/A' },
    ];

    const header = `
        <tr class="border-b border-slate-700">
            <th class="p-2 text-sm font-medium text-slate-400 uppercase tracking-wider text-left">Metric</th>
            ${runs.map(run => `<th class="p-2 text-sm font-medium font-mono text-center" style="color: ${run.color}">${run.displayName}</th>`).join('')}
        </tr>
    `;

    const body = metrics.map(metric => `
        <tr class="border-b border-slate-700/50">
            <td class="p-2 font-medium text-slate-300">${metric.title}</td>
            ${runs.map(run => `<td class="p-2 font-semibold text-sky-400 text-center font-mono">${metric.value(run)}</td>`).join('')}
        </tr>
    `).join('');

    return `<table class="w-full"><thead>${header}</thead><tbody>${body}</tbody></table>`;
};


// --- GPU Components ---

const GpuLoggerInfo: React.FC = () => {
    const [isCopied, setIsCopied] = useState(false);
    const code = [
      'import subprocess', 'import json', 'import time', 'import sys', 'from datetime import datetime', '', 'try:',
      '    import psutil', 'except ImportError:',
      '    print("psutil not found. CPU/Host RAM metrics will be skipped. Run \'pip install psutil\'")', '    psutil = None',
      '', 'def get_gpu_metrics():', '    try:', '        result = subprocess.run(', '            [', '                \'nvidia-smi\',',
      '                \'--query-gpu=utilization.gpu,temperature.gpu,memory.used\',',
      '                \'--format=csv,noheader,nounits\'', '            ],', '            stdout=subprocess.PIPE,',
      '            stderr=subprocess.PIPE,', '            text=True,', '            check=True', '        )',
      '        gpu_util, gpu_temp, mem_used_mb = result.stdout.strip().split(\', \')', '        return {',
      '            "gpu_util": float(gpu_util),', '            "gpu_temp": int(gpu_temp),',
      '            "mem_used_mb": int(mem_used_mb),', '        }',
      '    except (FileNotFoundError, subprocess.CalledProcessError, ValueError) as e:',
      '        # nvidia-smi not found or failed', '        return {}', '', 'def get_host_metrics():',
      '    if not psutil:', '        return {}', '    return {',
      '        "cpu_percent": psutil.cpu_percent(),', '        "host_mem_percent": psutil.virtual_memory().percent,',
      '    }', '', 'def main(output_path):', '    print(f"Logging GPU and host metrics to: {output_path}")',
      '    print("Press Ctrl+C to stop.")', '    while True:', '        try:', '            metrics = {',
      '                "ts": datetime.utcnow().isoformat() + "Z",', '                **get_gpu_metrics(),',
      '                **get_host_metrics(),', '            }', '            with open(output_path, \'a\') as f:',
      '                f.write(json.dumps(metrics) + \'\\\\n\')', '            time.sleep(10)',
      '        except KeyboardInterrupt:', '            print("\\\\nStopping logger.")', '            break',
      '        except Exception as e:', '            print(f"An error occurred: {e}")',
      '            time.sleep(30) # Wait longer after an error', '', 'if __name__ == "__main__":',
      '    if len(sys.argv) != 2:', '        print("Usage: python gpu_logger.py <output_path>")',
      '        print("Example: python gpu_logger.py ./my_training_run/checkpoint-500/gpu_metrics.jsonl")',
      '        sys.exit(1)', '    main(sys.argv[1])',
    ].join('\n');
    const handleCopy = () => {
        navigator.clipboard.writeText(code);
        setIsCopied(true);
        setTimeout(() => setIsCopied(false), 2000);
    };
    return (
        <div className="bg-slate-900/50 p-4 rounded-lg border border-slate-700">
            <p className="text-slate-400 text-sm mb-2">To capture system metrics, save the code below as <code className="font-mono text-sky-400">gpu_logger.py</code> and run it from your terminal during training, pointing it to your checkpoint directory.</p>
            <p className="text-slate-500 text-xs mb-4">Example: <code className="font-mono">python gpu_logger.py ./tinyllama_sft/checkpoint-500/gpu_metrics.jsonl</code></p>
            <div className="relative">
                <pre className="text-xs bg-slate-900 p-3 rounded-md overflow-x-auto max-h-40"><code>{code}</code></pre>
                <button onClick={handleCopy} className="absolute top-2 right-2 bg-slate-700 hover:bg-slate-600 text-slate-200 text-xs font-bold py-1 px-2 rounded-md">{isCopied ? 'Copied!' : 'Copy'}</button>
            </div>
        </div>
    );
};

interface GpuChartProps {
    runs: ProcessedRun[];
}

const gpuChartMargin = { top: 5, right: 30, left: 20, bottom: 5 };
const yAxisLeftLabelGpu = { value: 'Utilization (%)', angle: -90, position: 'insideLeft', fill: '#8884d8', offset: -10 };
const yAxisRightLabelGpu = { value: 'Temp (°C) / Memory (MB)', angle: 90, position: 'insideRight', fill: '#d884c3', offset: 10 };
const tooltipCursorGpu = { stroke: '#475569', strokeWidth: 1 };
const tooltipContentStyleGpu = { backgroundColor: 'rgba(30, 41, 59, 0.9)', borderColor: '#475569' };
const tooltipLabelStyleGpu = { color: '#cbd5e1', fontWeight: 'bold' };
const activeDotGpu = { r: 6 };

const GpuChart: React.FC<GpuChartProps> = ({ runs }) => {
    const [hiddenLines, setHiddenLines] = useState<Set<string>>(new Set());

    const { chartData, lines } = useMemo(() => {
        const dataMap = new Map<number, any>();
        const lineDefinitions: any[] = [];

        runs.forEach(run => {
            if (run.gpuMetrics && run.gpuMetrics.length > 0) {
                lineDefinitions.push({ dataKey: `gpu_util_${run.name}`, name: `${run.displayName} GPU Util (%)`, stroke: run.color, yAxisId: 'left' });
                lineDefinitions.push({ dataKey: `cpu_percent_${run.name}`, name: `${run.displayName} CPU Util (%)`, stroke: run.color, yAxisId: 'left', strokeDasharray: '5 5' });
                lineDefinitions.push({ dataKey: `gpu_temp_${run.name}`, name: `${run.displayName} GPU Temp (°C)`, stroke: run.secondaryColor, yAxisId: 'right' });
                lineDefinitions.push({ dataKey: `mem_used_mb_${run.name}`, name: `${run.displayName} GPU Mem (MB)`, stroke: run.secondaryColor, yAxisId: 'right', strokeDasharray: '5 5' });

                run.gpuMetrics.forEach(metric => {
                    const ts = new Date(metric.ts).getTime();
                    if (!dataMap.has(ts)) dataMap.set(ts, { ts });
                    
                    const entry = dataMap.get(ts)!;
                    if (metric.gpu_util !== undefined) entry[`gpu_util_${run.name}`] = metric.gpu_util;
                    if (metric.cpu_percent !== undefined) entry[`cpu_percent_${run.name}`] = metric.cpu_percent;
                    if (metric.gpu_temp !== undefined) entry[`gpu_temp_${run.name}`] = metric.gpu_temp;
                    if (metric.mem_used_mb !== undefined) entry[`mem_used_mb_${run.name}`] = metric.mem_used_mb;
                });
            }
        });

        const sortedData = Array.from(dataMap.values()).sort((a, b) => a.ts - b.ts);
        return { chartData: sortedData, lines: lineDefinitions };
    }, [runs]);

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

    return (
        <div style={{ width: '100%', height: 400 }}>
            <ResponsiveContainer>
                <LineChart data={chartData} margin={gpuChartMargin}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                    <XAxis dataKey="ts" stroke="#9ca3af" tick={{ fill: '#9ca3af' }} domain={['dataMin', 'dataMax']} type="number" tickFormatter={(ts) => new Date(ts).toLocaleTimeString()} />
                    <YAxis yAxisId="left" label={yAxisLeftLabelGpu} stroke="#8884d8" tick={{ fill: '#8884d8' }} domain={[0, 100]} />
                    <YAxis yAxisId="right" orientation="right" label={yAxisRightLabelGpu} stroke="#d884c3" tick={{ fill: '#d884c3' }} />
                    <Tooltip
                        cursor={tooltipCursorGpu}
                        contentStyle={tooltipContentStyleGpu}
                        labelStyle={tooltipLabelStyleGpu}
                        labelFormatter={(ts) => new Date(ts).toLocaleString()}
                        formatter={(value, name) => [typeof value === 'number' ? value.toFixed(2) : value, name]}
                    />
                    <Legend onClick={handleLegendClick} formatter={renderLegendText} />
                    {lines.map(line => (
                        <Line key={line.dataKey} yAxisId={line.yAxisId} type="monotone" dataKey={line.dataKey} name={line.name} stroke={line.stroke} strokeWidth={2} dot={false} activeDot={activeDotGpu} connectNulls strokeDasharray={line.strokeDasharray} hide={hiddenLines.has(line.dataKey)} />
                    ))}
                </LineChart>
            </ResponsiveContainer>
        </div>
    );
};


// --- Metadata Component ---
const RunMetadata: React.FC<{ runs: ProcessedRun[] }> = ({ runs }) => {
    if (runs.length === 0) return null;

    const getCommonOrVaries = (key: (r: ProcessedRun) => any) => {
        if (runs.length === 0) return null;
        const values = new Set(runs.map(key));
        if (values.size === 1) {
            const firstValue = values.values().next().value;
            return firstValue !== 'N/A' && firstValue !== undefined ? String(firstValue) : null;
        }
        return "Varies";
    };
    
    const args = (run: ProcessedRun) => (run.state as any).args || {};

    const metadata = [
        { title: 'Model', value: getCommonOrVaries(r => args(r).model_name_or_path?.split('/').pop() ?? 'N/A') },
        { title: 'Dataset', value: getCommonOrVaries(r => args(r).dataset_name ?? 'N/A') },
        { title: 'Batch Size', value: getCommonOrVaries(r => `${args(r).per_device_train_batch_size} (x${args(r).gradient_accumulation_steps} accum)`) },
        { title: 'Max Steps', value: getCommonOrVaries(r => args(r).max_steps?.toLocaleString() ?? 'N/A') },
        { title: 'Epochs', value: getCommonOrVaries(r => args(r).num_train_epochs ?? 'N/A') },
    ].filter(item => item.value && item.value !== 'N/A' && !item.value.includes('undefined'));

    if (metadata.length === 0) return null;

    return (
        <div className="bg-slate-800 rounded-lg p-4 sm:p-6">
            <h2 className="text-2xl font-bold text-slate-100 mb-4">Run Configuration</h2>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
                {metadata.map(item => (
                    <div key={item.title}>
                        <p className="text-sm text-slate-400 uppercase font-medium">{item.title}</p>
                        <p className="text-lg font-semibold text-sky-400 truncate" title={item.value || ''}>{item.value}</p>
                    </div>
                ))}
            </div>
        </div>
    );
};


// --- Main Dashboard Component ---
const Dashboard = forwardRef<({ generateReportHtml: () => string; generateThumbnails: () => Promise<Record<string, string>> }), DashboardProps>(({ runs, filterState }, ref) => {
  const [jsonViewerRunName, setJsonViewerRunName] = useState<string>('');
  const [zoomDomain, setZoomDomain] = useState<{ start: number; end: number } | null>(null);

  const trainingChartRef = useRef<HTMLDivElement>(null);
  const evaluationChartRef = useRef<HTMLDivElement>(null);
  const throughputChartRef = useRef<HTMLDivElement>(null);
  const gpuChartRef = useRef<HTMLDivElement>(null);

  const jsonViewerData = useMemo(() => {
    return runs.find(r => r.name === jsonViewerRunName)?.state || runs[0]?.state || null;
  }, [runs, jsonViewerRunName]);
  
  const hasGpuData = useMemo(() => runs.some(r => r.gpuMetrics && r.gpuMetrics.length > 0), [runs]);
  
  // Update jsonViewerRunName if the selected run is no longer visible
  useEffect(() => {
    if (runs.length > 0 && !runs.some(r => r.name === jsonViewerRunName)) {
      setJsonViewerRunName(runs[0].name);
    } else if (runs.length === 0) {
      setJsonViewerRunName('');
    }
  }, [runs, jsonViewerRunName]);


  const handleJumpToStep = (step: number | null) => {
    if (step === null) return;
    const windowSize = 400; // a window of +/- 200 steps
    setZoomDomain({ start: Math.max(0, step - windowSize / 2), end: step + windowSize / 2 });
  };
  
  const handleResetZoom = () => setZoomDomain(null);
  
  const generateReportHtml = (): string => {
    if (runs.length === 0) return "<h1>No runs to display in report.</h1>";
  
    const overallBestRun = runs.reduce((best, current) => {
        if (!best) return current;
        if (current.bestEvalLoss === null) return best;
        if (best.bestEvalLoss === null || current.bestEvalLoss < best.bestEvalLoss) {
            return current;
        }
        return best;
    }, null as ProcessedRun | null);

    const trainingChartHtml = trainingChartRef.current?.querySelector('.recharts-wrapper')?.innerHTML ?? '<p class="text-red-400">Error: Could not render Training chart.</p>';
    const evaluationChartHtml = evaluationChartRef.current?.querySelector('.recharts-wrapper')?.innerHTML ?? '<p class="text-red-400">Error: Could not render Evaluation chart.</p>';
    const throughputChartHtml = throughputChartRef.current?.querySelector('.recharts-wrapper')?.innerHTML ?? '<p class="text-red-400">Error: Could not render Throughput chart, or no data was available.</p>';
    const gpuChartHtml = hasGpuData ? (gpuChartRef.current?.querySelector('.recharts-wrapper')?.innerHTML ?? '<p class="text-red-400">Error: Could not render GPU chart.</p>') : '';
    
    const summaryHtml = generateReportSummaryHtml(overallBestRun);
    const hyperparamsHtml = generateHyperparametersTableHtml(runs);
    const statsTableHtml = generateStatsTableHtml(runs);
    const presetJsonString = JSON.stringify(filterState, null, 2);
  
    return `
      <!DOCTYPE html>
      <html lang="en">
      <head>
          <meta charset="UTF-8">
          <title>Training Report - ${new Date().toLocaleDateString()}</title>
          <script src="https://cdn.tailwindcss.com"></script>
          <style>
              @media print {
                  body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
                  .no-print { display: none; }
              }
              body { font-family: sans-serif; }
              .recharts-legend-wrapper { text-align: center; }
              .recharts-default-legend { padding: 0; margin: 0; }
              .recharts-legend-item { display: inline-block; margin: 0 10px; }
              .recharts-surface { display: inline-block; width: 10px; height: 10px; margin-right: 4px; vertical-align: middle; }
          </style>
          <script type="application/json" id="embedded-preset">${presetJsonString}</script>
      </head>
      <body class="bg-slate-900 text-slate-200 p-4 sm:p-6 md:p-8">
          <header class="w-full mb-8 text-center">
              <h1 class="text-4xl sm:text-5xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-sky-400 to-blue-600">Training Run Report</h1>
              <p class="text-slate-400 mt-2">Generated on ${new Date().toLocaleString()}</p>
              <button onclick="window.print()" class="no-print mt-4 bg-sky-600 hover:bg-sky-700 text-white font-bold py-2 px-4 rounded-lg">Print or Save as PDF</button>
          </header>
          
          <main class="space-y-6">
              ${summaryHtml}
              <section class="bg-slate-800 rounded-lg p-4 sm:p-6">
                  <h2 class="text-2xl font-bold text-slate-100 mb-4">⚙️ Run Details & Hyperparameters</h2>
                  <div class="overflow-x-auto">${hyperparamsHtml}</div>
              </section>
              <section class="bg-slate-800 rounded-lg p-4 sm:p-6">
                  <h2 class="text-2xl font-bold text-slate-100 mb-4">📊 Statistics Comparison</h2>
                  <div class="overflow-x-auto">${statsTableHtml}</div>
              </section>
              <section class="bg-slate-800 rounded-lg p-4 sm:p-6">
                  <h2 class="text-2xl font-bold text-slate-100 mb-4">Training Logs</h2>
                  <div class="recharts-wrapper" style="width: 100%; height: 400px; position: relative;">${trainingChartHtml}</div>
              </section>
              <section class="bg-slate-800 rounded-lg p-4 sm:p-6">
                  <h2 class="text-2xl font-bold text-slate-100 mb-4">Evaluation Logs</h2>
                  <div class="recharts-wrapper" style="width: 100%; height: 400px; position: relative;">${evaluationChartHtml}</div>
              </section>
              <section class="bg-slate-800 rounded-lg p-4 sm:p-6">
                  <h2 class="text-2xl font-bold text-slate-100 mb-4">Training Throughput</h2>
                  <div class="recharts-wrapper" style="width: 100%; height: 400px; position: relative;">${throughputChartHtml}</div>
              </section>
              ${hasGpuData ? `
                <section class="bg-slate-800 rounded-lg p-4 sm:p-6">
                    <h2 class="text-2xl font-bold text-slate-100 mb-4">Host & GPU Telemetry</h2>
                    <div class="recharts-wrapper" style="width: 100%; height: 400px; position: relative;">${gpuChartHtml}</div>
                </section>
              ` : ''}
          </main>
      </body>
      </html>
    `;
  };

  const generateThumbnails = async (): Promise<Record<string, string>> => {
      const thumbnails: Record<string, string> = {};
      const options = { backgroundColor: '#1e293b' };
      const refs = [
          { name: 'training', ref: trainingChartRef },
          { name: 'evaluation', ref: evaluationChartRef },
          { name: 'throughput', ref: throughputChartRef },
          { name: 'telemetry', ref: gpuChartRef }
      ];

      for (const { name, ref } of refs) {
          if (ref.current) {
              try {
                  thumbnails[name] = await toPng(ref.current, options);
              } catch (e) {
                  console.error(`Failed to generate thumbnail for ${name}:`, e);
              }
          }
      }
      return thumbnails;
  };

  useImperativeHandle(ref, () => ({
    generateReportHtml,
    generateThumbnails
  }));
  
  if (runs.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-center animate-fadeIn">
        <div className="bg-slate-800 p-8 rounded-lg">
          <h2 className="text-2xl font-bold text-slate-100 mb-2">No Runs to Display</h2>
          <p className="text-slate-400">Select one or more runs from the sidebar, or adjust your filters.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fadeIn">
      <RunMetadata runs={runs} />

      <div className="bg-slate-800 rounded-lg p-4 sm:p-6">
        <h2 className="text-2xl font-bold text-slate-100 mb-4">Statistics Comparison</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-slate-700">
                <th className="p-2 text-sm font-medium text-slate-400 uppercase tracking-wider">Metric</th>
                {runs.map(run => (
                  <th key={run.name} className="p-2 text-sm font-medium font-mono text-center" style={{color: run.color}}>{run.displayName}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[
                { title: 'Current Step', value: (r: ProcessedRun) => r.state.global_step.toLocaleString() },
                { title: 'Total Steps', value: (r: ProcessedRun) => r.state.max_steps.toLocaleString() },
                { title: 'Current Epoch', value: (r: ProcessedRun) => r.state.epoch.toFixed(2) },
                { title: 'Total Train Time', value: (r: ProcessedRun) => r.trainRuntime },
                { title: 'Best Eval Loss', value: (r: ProcessedRun) => r.bestEvalLoss?.toFixed(4) ?? 'N/A' },
                { title: 'Best Eval Step', value: (r: ProcessedRun) => r.bestEvalLossStep?.toLocaleString() ?? 'N/A', jumpable: true },
                { title: 'Best Ckpt (Trainer)', value: (r: ProcessedRun) => r.state.best_model_checkpoint?.split('/').pop() ?? 'N/A' },
              ].map(metric => (
                <tr key={metric.title} className="border-b border-slate-700/50">
                  <td className="p-2 font-medium text-slate-300">{metric.title}</td>
                  {runs.map(run => (
                    <td key={run.name} className="p-2 font-semibold text-sky-400 text-center font-mono">
                       {metric.value(run)}
                       {metric.jumpable && run.bestEvalLossStep && (
                          <button 
                            onClick={() => handleJumpToStep(run.bestEvalLossStep)}
                            className="ml-2 text-xs bg-sky-800 hover:bg-sky-700 p-1 rounded-full w-6 h-6 inline-flex items-center justify-center"
                            title={`Zoom to step ${run.bestEvalLossStep}`}
                          >
                            🔎
                          </button>
                        )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      
      {zoomDomain && (
        <div className="my-4 text-center">
          <button
            onClick={handleResetZoom}
            className="bg-slate-700 hover:bg-slate-600 text-slate-200 font-bold py-1 px-3 rounded-lg text-sm transition-colors"
          >
            Reset Chart Zoom
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="bg-slate-800 rounded-lg p-4 sm:p-6" ref={trainingChartRef}>
          <h2 className="text-2xl font-bold text-slate-100 mb-4">Training Logs</h2>
          <TrainingChart runs={runs} zoomDomain={zoomDomain} />
        </div>
        <div className="bg-slate-800 rounded-lg p-4 sm:p-6" ref={evaluationChartRef}>
          <h2 className="text-2xl font-bold text-slate-100 mb-4">Evaluation Logs</h2>
          <EvaluationChart runs={runs} zoomDomain={zoomDomain} />
        </div>
      </div>
      
      <div className="bg-slate-800 rounded-lg p-4 sm:p-6 mt-6" ref={throughputChartRef}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-2xl font-bold text-slate-100">Training Throughput</h2>
        </div>
        <ThroughputChart runs={runs} zoomDomain={zoomDomain} view={filterState.ui.throughputView} smoothingWindow={filterState.ui.throughputSmoothing} />
      </div>

      <div className="bg-slate-800 rounded-lg p-4 sm:p-6 mt-6">
          <h2 className="text-2xl font-bold text-slate-100 mb-4 flex items-center gap-3">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 12h14M5 12a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v4a2 2 0 01-2 2M5 12a2 2 0 00-2 2v4a2 2 0 002 2h14a2 2 0 002-2v-4a2 2 0 00-2-2m-2-4h.01M17 16h.01" /></svg>
            Host & GPU Telemetry
          </h2>
          <GpuLoggerInfo />
          {hasGpuData ? (
            <div ref={gpuChartRef} className="mt-4">
              <GpuChart runs={runs} />
            </div>
          ) : (
            <p className="text-center text-slate-500 mt-4 text-sm">No <code className="font-mono">gpu_metrics.jsonl</code> files found. Run the logger to see system stats.</p>
          )}
      </div>

      <div className="bg-slate-800 rounded-lg p-4 sm:p-6 mt-6">
         <div className="flex justify-between items-center mb-4">
            <h2 className="text-xl font-bold text-slate-100">Raw JSON Data</h2>
            <select
                value={jsonViewerRunName}
                onChange={(e) => setJsonViewerRunName(e.target.value)}
                className="bg-slate-700 border border-slate-600 rounded-md p-2 text-slate-200 focus:ring-sky-500 focus:border-sky-500"
            >
                {runs.map(run => (
                    <option key={run.name} value={run.name}>{run.displayName}</option>
                ))}
            </select>
        </div>
        {jsonViewerData && <JsonViewer data={jsonViewerData} />}
      </div>
    </div>
  );
});

export default Dashboard;