import React, { useState, useEffect, useMemo, useRef } from 'react';
import ReactDOM from 'react-dom/client';
import { type Run, type ProcessedRun, type FilterState } from './types';
import Dashboard from './components/Dashboard';
import SidebarLite from './components/SidebarLite';
import { processRuns } from './utils';

// This should match the payload from zip.worker.ts
interface BundledRun {
  id: string;
  displayName: string;
  tags: string[];
  stateText: string;
  configText?: string;
  // Other fields are not used for processing but are present
  [key: string]: any;
}

// TypeScript definition for the embedded data
declare global {
  interface Window {
    AUTOTRAIN_DATA?: {
      runs: BundledRun[];
      filterState: FilterState;
    };
  }
}

// Define the handle type for the Dashboard ref, even if not used, to satisfy TypeScript
interface DashboardHandle {
  generateReportHtml: () => string;
  generateThumbnails: () => Promise<Record<string, string>>;
}

const AppLite: React.FC = () => {
  const [runs, setRuns] = useState<Run[]>([]);
  const [filterState, setFilterState] = useState<FilterState | null>(null);
  const dashboardRef = useRef<DashboardHandle>(null);

  // Load data from the window object on initial render
  useEffect(() => {
    if (window.AUTOTRAIN_DATA) {
      try {
        const loadedRuns: Run[] = window.AUTOTRAIN_DATA.runs.map((br: BundledRun) => ({
            name: br.id,
            state: JSON.parse(br.stateText),
            stateText: br.stateText,
            configText: br.configText,
            tags: br.tags,
            gpuMetrics: [], // Not part of the bundle
        }));
        
        // Sort runs by checkpoint number, similar to the main app
        loadedRuns.sort((a, b) => (
          parseInt(a.name.split('-')[1] || '0', 10) - parseInt(b.name.split('-')[1] || '0', 10)
        ));
        setRuns(loadedRuns);
        setFilterState(window.AUTOTRAIN_DATA.filterState);

      } catch (e) {
        console.error("Failed to parse artifact data.", e);
      }
    } else {
      console.error("AutoTrain Companion data not found. The artifact might be corrupted.");
    }
  }, []);

  const runDisplayNames = useMemo(() => {
    if (!window.AUTOTRAIN_DATA) return {};
    return window.AUTOTRAIN_DATA.runs.reduce((acc, run) => {
        acc[run.id] = run.displayName;
        return acc;
    }, {} as Record<string, string>);
  }, []);

  // FIX: Provide an empty object for `runColors` as the second argument to `processRuns` to satisfy its signature.
  // The lite viewer uses default, index-based coloring and does not persist color settings.
  const allProcessedRuns = useMemo(() => processRuns(runs, {}), [runs]);

  const allProcessedRunsWithDisplayName = useMemo((): ProcessedRun[] => {
    return allProcessedRuns.map(run => ({
      ...run,
      displayName: runDisplayNames[run.name] || run.name,
    }));
  }, [allProcessedRuns, runDisplayNames]);


  const filterOptions = useMemo(() => {
    const nodes = new Set<string>();
    const gpus = new Set<string>();
    const allTags = new Set<string>();
    let minLr = Infinity, maxLr = -Infinity, minBatch = Infinity, maxBatch = -Infinity;
    
    allProcessedRuns.forEach(run => {
        const { node, gpu, learningRate, batchSize } = run.hyperparameters;
        if (node) nodes.add(node);
        if (gpu) gpus.add(gpu);
        run.tags.forEach(tag => allTags.add(tag));
        if (learningRate > 0) {
            minLr = Math.min(minLr, learningRate);
            maxLr = Math.max(maxLr, learningRate);
        }
        if (batchSize > 0) {
            minBatch = Math.min(minBatch, batchSize);
            maxBatch = Math.max(maxBatch, batchSize);
        }
    });
    return {
        nodes: Array.from(nodes).sort(), gpus: Array.from(gpus).sort(), tags: Array.from(allTags).sort(),
        lrRange: { min: minLr === Infinity ? 0 : minLr, max: maxLr === -Infinity ? 0 : maxLr },
        batchSizeRange: { min: minBatch === Infinity ? 0 : minBatch, max: maxBatch === -Infinity ? 0 : maxBatch },
    };
  }, [allProcessedRuns]);


  const processedVisibleRuns = useMemo((): ProcessedRun[] => {
    if (!filterState) return [];
    const visibleRunIds = new Set(filterState.visibility.runs.filter(r => r.visible).map(r => r.id));
    return allProcessedRunsWithDisplayName.filter(run => {
        if (!visibleRunIds.has(run.name)) return false;
        const { filters } = filterState;
        if (filters.search) {
            const term = filters.search.toLowerCase();
            if (!run.displayName.toLowerCase().includes(term) && !run.tags.some(t => t.toLowerCase().includes(term))) return false;
        }
        if (filters.nodes.length > 0 && (!run.hyperparameters.node || !filters.nodes.includes(run.hyperparameters.node))) return false;
        if (filters.gpus.length > 0 && (!run.hyperparameters.gpu || !filters.gpus.includes(run.hyperparameters.gpu))) return false;
        if (filters.tags.length > 0 && !filters.tags.every(tag => run.tags.includes(tag))) return false;
        if (run.hyperparameters.learningRate < filters.learningRate.min || run.hyperparameters.learningRate > filters.learningRate.max) return false;
        if (run.hyperparameters.batchSize < filters.batchSize.min || run.hyperparameters.batchSize > filters.batchSize.max) return false;
        return true;
    });
  }, [allProcessedRunsWithDisplayName, filterState]);

  if (!filterState) {
    return (
        <div className="min-h-screen bg-slate-900 text-slate-200 flex flex-col items-center justify-center">
          <div className="bg-slate-800 p-8 rounded-lg">
            <h2 className="text-2xl font-bold text-slate-100 mb-2">Loading Artifact Data...</h2>
            <p className="text-slate-400">If this message persists, the artifact data may be missing or corrupted.</p>
          </div>
        </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-900 text-slate-200 flex flex-col items-center">
      <header className="w-full py-4 px-4 sm:px-6 md:px-8 text-center border-b border-slate-700/50 sticky top-0 bg-slate-900/80 backdrop-blur-sm z-10">
        <h1 className="text-3xl sm:text-4xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-sky-400 to-blue-600">AutoTrain Companion (Lite)</h1>
        <p className="text-sm text-slate-400">Self-Contained Artifact Viewer</p>
      </header>
      <div className="w-full flex-grow flex">
        <SidebarLite
          allRuns={allProcessedRunsWithDisplayName}
          filterState={filterState}
          setFilterState={setFilterState}
          filterOptions={filterOptions}
        />
        <main className="flex-grow p-4 sm:p-6 md:p-8 overflow-auto">
           <Dashboard 
              ref={dashboardRef}
              runs={processedVisibleRuns} 
              filterState={filterState}
           />
        </main>
      </div>
    </div>
  );
};

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <AppLite />
  </React.StrictMode>
);