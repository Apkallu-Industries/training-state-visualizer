import React, { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { type TrainerState, type GpuMetric, type Run, type ProcessedRun, type LogHistoryItem, type FilterState } from './types';
import WelcomeScreen from './components/WelcomeScreen';
import Dashboard from './components/Dashboard';
import Sidebar from './components/Sidebar';
import Ajv from "ajv";
import { processRuns } from './utils';

// TypeScript definitions for the File System Access API
interface FileSystemFileHandle {
  getFile: () => Promise<File>;
  name: string;
}

declare global {
  interface Window {
    showOpenFilePicker: (options?: any) => Promise<FileSystemFileHandle[]>;
  }
}

// --- Dashboard Handle Type ---
interface DashboardHandle {
  generateReportHtml: () => string;
  generateThumbnails: () => Promise<Record<string, string>>;
}

// --- State Management & Persistence ---
const STORAGE_KEY_FILTERS = 'autotrain.filters.v1';
const STORAGE_KEY_NAMES = 'autotrain.names.v1';
const STORAGE_KEY_COLORS = 'autotrain.colors.v1';
const OLD_STORAGE_KEY_FILTERS = 'autotrain-companion-filters';

// --- Configuration Constants ---
const LIVE_REFRESH_INTERVAL_MS = 15000; // 15 seconds
const MAX_FILE_SIZE_MB = 200; // 200MB per file (for trainer_state.json files)
const BUNDLE_SIZE_WARNING_MB = 500; // 500MB warning threshold
const DEBOUNCE_DELAY_MS = 300; // 300ms for debounced saves

const defaultFilterState: FilterState = {
    version: "1.0",
    ui: {
        axisMode: "steps",
        throughputSmoothing: 5,
        throughputView: "raw",
        sidebar: { expanded: { Node: true, GPU: true } }
    },
    filters: {
        search: "",
        nodes: [],
        gpus: [],
        tags: [],
        learningRate: { min: 0, max: 0 },
        batchSize: { min: 0, max: 0 }
    },
    visibility: { runs: [] }
};

const useDebouncedSave = <T,>(fn: (s: T) => void, delay = DEBOUNCE_DELAY_MS) => {
    // FIX: Explicitly initialize useRef with undefined to prevent "Expected 1 arguments, but got 0" error which can occur with some strict TypeScript configurations.
    const t = useRef<number | undefined>(undefined);
    return (s: T) => {
        window.clearTimeout(t.current);
        t.current = window.setTimeout(() => fn(s), delay);
    };
};

const migrateOldFilterState = (oldState: any, runs: ProcessedRun[]): FilterState => {
    const newState = JSON.parse(JSON.stringify(defaultFilterState)); // deep copy
    newState.filters.search = oldState.search ?? "";
    // FIX: Replaced `Array.from` with `Array.isArray` check to avoid a cryptic static analysis error.
    // This is functionally equivalent for JSON-parsed data and more explicit.
    newState.filters.nodes = Array.isArray(oldState.nodes) ? oldState.nodes : [];
    newState.filters.gpus = Array.isArray(oldState.gpus) ? oldState.gpus : [];
    newState.filters.tags = Array.isArray(oldState.tags) ? oldState.tags : [];
    newState.filters.learningRate = oldState.lr ?? { min: 0, max: 0 };
    newState.filters.batchSize = oldState.batchSize ?? { min: 0, max: 0 };
    newState.ui.sidebar.expanded = (Array.isArray(oldState.expandedSections) ? oldState.expandedSections : []).reduce((acc: Record<string, boolean>, section) => {
        if (typeof section === 'string') acc[section] = true;
        return acc;
    }, {});
    newState.visibility.runs = runs.map(r => ({ id: r.name, visible: true }));
    return newState;
}

const loadFilters = (runs: ProcessedRun[]): FilterState => {
    try {
        const rawV1 = localStorage.getItem(STORAGE_KEY_FILTERS);
        if (rawV1) {
            const parsed = JSON.parse(rawV1);
            if (parsed.version?.startsWith("1.")) return parsed;
        }
        
        const rawOld = localStorage.getItem(OLD_STORAGE_KEY_FILTERS);
        if (rawOld) {
            console.log("Migrating old filter state...");
            const parsedOld = JSON.parse(rawOld);
            const migratedState = migrateOldFilterState(parsedOld, runs);
            localStorage.setItem(STORAGE_KEY_FILTERS, JSON.stringify(migratedState));
            localStorage.removeItem(OLD_STORAGE_KEY_FILTERS);
            return migratedState;
        }
    } catch (e) {
        console.error("Failed to load or migrate filters, using defaults.", e);
    }
    return defaultFilterState;
};

const App: React.FC = () => {
  const [runs, setRuns] = useState<Run[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isBundling, setIsBundling] = useState<boolean>(false);
  const [liveFileHandle, setLiveFileHandle] = useState<FileSystemFileHandle | null>(null);

  // --- New Centralized State ---
  const [filterState, setFilterState] = useState<FilterState>(() => loadFilters([]));
  const [runDisplayNames, setRunDisplayNames] = useState<Record<string, string>>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY_NAMES);
      return stored ? JSON.parse(stored) : {};
    } catch { return {}; }
  });
  const [runColors, setRunColors] = useState<Record<string, string>>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY_COLORS);
      return stored ? JSON.parse(stored) : {};
    } catch { return {}; }
  });

  const dashboardRef = React.useRef<DashboardHandle>(null);
  
  // Debounced persistence for filter state
  const debouncedSaveFilters = useDebouncedSave((state: FilterState) => {
    localStorage.setItem(STORAGE_KEY_FILTERS, JSON.stringify(state));
  });

  useEffect(() => {
    debouncedSaveFilters(filterState);
  }, [filterState]);

  // Persistence for run display names
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY_NAMES, JSON.stringify(runDisplayNames));
  }, [runDisplayNames]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY_COLORS, JSON.stringify(runColors));
  }, [runColors]);


  useEffect(() => {
    const styleId = 'app-global-styles';
    if (document.getElementById(styleId)) return;
    const style = document.createElement('style');
    style.id = styleId;
    style.innerHTML = `
      @keyframes fadeIn {
        from { opacity: 0; transform: translateY(10px); }
        to { opacity: 1; transform: translateY(0); }
      }
      .animate-fadeIn {
        animation: fadeIn 0.5s ease-out forwards;
      }
    `;
    document.head.appendChild(style);
  }, []);

  const handleFilesSelected = useCallback(async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setIsLoading(true);
    setError(null);
    
    try {
      // Smart file size validation - only check files we actually need to read
      const relevantFiles = Array.from(files).filter(file => {
        const fileName = file.name.toLowerCase();
        // Only validate size for files we actually read: trainer_state.json, config.json, gpu_metrics.jsonl
        return fileName === 'trainer_state.json' || 
               fileName === 'config.json' || 
               fileName === 'gpu_metrics.jsonl';
      });
      
      const maxFileSize = MAX_FILE_SIZE_MB * 1024 * 1024; // Convert MB to bytes
      const oversizedFiles = relevantFiles.filter(file => file.size > maxFileSize);
      
      if (oversizedFiles.length > 0) {
        throw new Error(`Training data files too large: ${oversizedFiles.map(f => f.name).join(', ')}. Maximum size is ${MAX_FILE_SIZE_MB}MB per file. Note: Large model files (model.safetensors, optimizer.pt) are automatically skipped as they're not needed for visualization.`);
      }
      
      const filesByDir = new Map<string, { trainerState?: File, gpuMetrics?: File, config?: File }>();
      console.log(`Processing ${files.length} files from selected directory...`);
      
      for (const file of Array.from(files)) {
          // Skip large model files that we don't need
          const fileName = file.name.toLowerCase();
          if (fileName.includes('model.safetensors') || 
              fileName.includes('optimizer.pt') || 
              fileName.includes('scheduler.pt') ||
              fileName.includes('.bin') ||
              file.size > 500 * 1024 * 1024) { // Skip files over 500MB
            console.log(`⏭️ Skipping large file: ${file.name} (${(file.size / 1024 / 1024).toFixed(1)}MB)`);
            continue;
          }
          
          const path = (file as any).webkitRelativePath || file.name;
          const trainerStateMatch = path.match(/(.*\/checkpoint-\d+)\/trainer_state\.json$/);
          const gpuMetricsMatch = path.match(/(.*\/checkpoint-\d+)\/gpu_metrics\.jsonl$/);
          const configMatch = path.match(/(.*\/checkpoint-\d+)\/config\.json$/);
          
          // Also check for standalone GPU metrics file in root directory
          const standaloneGpuMetricsMatch = path.match(/^([^\/]+)\/gpu_metrics\.jsonl$/);
          
          const dirPath = trainerStateMatch?.[1] || gpuMetricsMatch?.[1] || configMatch?.[1] || standaloneGpuMetricsMatch?.[1];

          if (dirPath) {
              if (!filesByDir.has(dirPath)) filesByDir.set(dirPath, {});
              const dirFiles = filesByDir.get(dirPath)!;
              if (trainerStateMatch) {
                dirFiles.trainerState = file;
                console.log(`📊 Found trainer_state.json in: ${dirPath}`);
              }
              else if (gpuMetricsMatch) {
                dirFiles.gpuMetrics = file;
                console.log(`💻 Found gpu_metrics.jsonl in: ${dirPath}`);
              }
              else if (configMatch) {
                dirFiles.config = file;
                console.log(`⚙️ Found config.json in ${dirPath}`);
              }
              else if (standaloneGpuMetricsMatch) {
                dirFiles.gpuMetrics = file;
                console.log(`💻 Found standalone gpu_metrics.jsonl in: ${dirPath}`);
              }
          }
      }
      if (filesByDir.size === 0) throw new Error('No `trainer_state.json` files found in any `checkpoint-*` subdirectories and no standalone `gpu_metrics.jsonl` file found. Please ensure your training directory contains checkpoint folders with trainer_state.json files or a gpu_metrics.jsonl file for GPU monitoring data.');
      
      const loadedRuns: Run[] = [];
      await Promise.all(Array.from(filesByDir.entries()).map(async ([dirPath, { trainerState, gpuMetrics, config }]) => {
          // If we have trainer_state.json, process it normally
          if (trainerState) {
              try {
                  const stateText = await trainerState.text();
                  
                  // Validate JSON before parsing
                  let json;
                  try {
                    json = JSON.parse(stateText);
                  } catch (parseError) {
                    console.warn(`Invalid JSON in ${dirPath}/trainer_state.json:`, parseError);
                    return;
                  }
                  
                  // Validate trainer state structure
                  if (!json.log_history || !Array.isArray(json.log_history)) {
                    console.warn(`Invalid trainer state structure in ${dirPath}`);
                    return;
                  }
                  
                  const name = dirPath.match(/(checkpoint-\d+)$/)?.[1] ?? `unknown-${Math.random()}`;
                  let parsedGpuMetrics: GpuMetric[] | undefined = undefined;
                  if (gpuMetrics) {
                      try {
                        const metricsText = await gpuMetrics.text();
                        parsedGpuMetrics = metricsText.split('\n').filter(Boolean).map(line => {
                          try {
                            return JSON.parse(line);
                          } catch (e) {
                            console.warn(`Invalid GPU metrics line in ${dirPath}:`, e);
                            return null;
                          }
                        }).filter(Boolean);
                      } catch (e) {
                        console.warn(`Failed to parse GPU metrics in ${dirPath}:`, e);
                      }
                  }
                  
                  let configText: string | undefined = undefined;
                  if (config) {
                    try {
                      configText = await config.text();
                      // Validate config JSON
                      JSON.parse(configText);
                    } catch (e) {
                      console.warn(`Invalid config JSON in ${dirPath}:`, e);
                      configText = undefined;
                    }
                  }
                  
                  if (json.log_history?.length > 0) {
                    loadedRuns.push({ name, state: json, stateText, configText, gpuMetrics: parsedGpuMetrics, tags: [] });
                  }
              } catch (e) { console.warn(`Could not process files in ${dirPath}:`, e); }
          }
          // If we only have GPU metrics (standalone), create a synthetic run for GPU monitoring
          else if (gpuMetrics && !trainerState) {
              try {
                  const metricsText = await gpuMetrics.text();
                  const parsedGpuMetrics = metricsText.split('\n').filter(Boolean).map(line => {
                    try {
                      return JSON.parse(line);
                    } catch (e) {
                      console.warn(`Invalid GPU metrics line in ${dirPath}:`, e);
                      return null;
                    }
                  }).filter(Boolean);
                  
                  if (parsedGpuMetrics.length > 0) {
                      // Create a synthetic trainer state for GPU-only runs
                      const syntheticState = {
                          log_history: [{
                              step: 0,
                              loss: 0,
                              learning_rate: 0,
                              epoch: 0,
                              eval_loss: null,
                              eval_runtime: null,
                              eval_samples_per_second: null,
                              eval_steps_per_second: null,
                              train_runtime: null,
                              train_samples_per_second: null,
                              train_steps_per_second: null,
                              total_flos: null,
                              train_loss: null
                          }],
                          best_metric: null,
                          best_model_checkpoint: null,
                          epoch: 0,
                          global_step: 0,
                          is_hyper_param_search: false,
                          is_local_process_zero: true,
                          is_world_process_zero: true,
                          max_steps: 0,
                          num_train_epochs: 0,
                          total_flos: 0,
                          trial_name: null,
                          trial_params: null
                      };
                      
                      const name = `gpu-monitor-${dirPath}`;
                      loadedRuns.push({ 
                          name, 
                          state: syntheticState, 
                          stateText: JSON.stringify(syntheticState), 
                          configText: undefined, 
                          gpuMetrics: parsedGpuMetrics, 
                          tags: ['gpu-only'] 
                      });
                      console.log(`💻 Created GPU monitoring run: ${name}`);
                  }
              } catch (e) { console.warn(`Could not process GPU metrics in ${dirPath}:`, e); }
          }
      }));
      
      if (loadedRuns.length === 0) throw new Error('Found files, but none could be parsed or contained valid data. Please ensure your training directory contains valid trainer_state.json files or gpu_metrics.jsonl files.');
      loadedRuns.sort((a, b) => (parseInt(a.name.split('-')[1] || '0', 10) - parseInt(b.name.split('-')[1] || '0', 10)));
      setRuns(loadedRuns);
      setRunDisplayNames(prev => loadedRuns.reduce((acc, run) => ({ ...acc, [run.name]: acc[run.name] ?? run.name }), prev));

    } catch (e) {
      setError(e instanceof Error ? e.message : 'An unknown error occurred.');
      setRuns([]);
    } finally {
      setIsLoading(false);
    }
  }, []);
  
  const handleEnableLiveRefresh = useCallback(async () => {
    if (!window.showOpenFilePicker) {
      setError("Your browser does not support the File System Access API for live refresh.");
      return;
    }
    try {
      const [handle] = await window.showOpenFilePicker({ types: [{ description: 'trainer_state.json', accept: { 'application/json': ['.json'] } }] });
      setLiveFileHandle(handle);
      setError(null);
    } catch (e) { console.info("File picker was cancelled or failed.", e); }
  }, []);

  useEffect(() => {
    if (!liveFileHandle) return;
    let isPolling = true;
    let timeoutId: number | undefined;
    
    const pollFile = async () => {
      if (!isPolling) return;
      try {
        const file = await liveFileHandle.getFile();
        const stateText = await file.text();
        
        // Validate JSON before parsing
        let json;
        try {
          json = JSON.parse(stateText);
        } catch (parseError) {
          console.warn("Invalid JSON in live refresh file:", parseError);
          return;
        }
        
        // Validate that it's a valid trainer state
        if (!json.log_history || !Array.isArray(json.log_history)) {
          console.warn("Live refresh file doesn't contain valid log_history");
          return;
        }
        
        setRuns(prevRuns => {
          const newRuns = prevRuns.filter(r => r.name !== 'live-update');
          newRuns.push({ name: 'live-update', state: json, stateText, tags: ['live'] });
          return newRuns.sort((a, b) => a.name === 'live-update' ? 1 : b.name === 'live-update' ? -1 : parseInt(a.name.split('-')[1] || '0') - parseInt(b.name.split('-')[1] || '0'));
        });
      } catch (err) { 
        console.error("Error during live-poll:", err);
        // Don't clear the handle on error, just log it
      }
      
      // Schedule next poll only if still polling
      if (isPolling) {
        timeoutId = window.setTimeout(pollFile, LIVE_REFRESH_INTERVAL_MS);
      }
    };
    
    // Start initial poll
    pollFile();
    
    return () => { 
      isPolling = false; 
      if (timeoutId) {
        clearTimeout(timeoutId);
      }
    };
  }, [liveFileHandle]);

  const allProcessedRuns = useMemo(() => processRuns(runs, runColors), [runs, runColors]);

  const allProcessedRunsWithDisplayName = useMemo((): ProcessedRun[] => {
    return allProcessedRuns.map(run => ({
      ...run,
      displayName: runDisplayNames[run.name] || run.name
    }));
  }, [allProcessedRuns, runDisplayNames]);

  // --- Initialize/Update filter state when runs load ---
  useEffect(() => {
    if (runs.length > 0) {
      setFilterState(prev => {
        const loadedState = loadFilters(allProcessedRunsWithDisplayName);
        const visibilityMap = new Map(loadedState.visibility.runs.map(r => [r.id, r.visible]));
        const updatedVisibility = allProcessedRunsWithDisplayName.map(run => ({
            id: run.name,
            visible: visibilityMap.get(run.name) ?? true,
        }));
        
        // Calculate ranges directly here to avoid circular dependency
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
        
        const lrRange = { min: minLr === Infinity ? 0 : minLr, max: maxLr === -Infinity ? 0 : maxLr };
        const batchSizeRange = { min: minBatch === Infinity ? 0 : minBatch, max: maxBatch === -Infinity ? 0 : maxBatch };
        
        // Update ranges only if they are at default
        const learningRate = (loadedState.filters.learningRate.min === 0 && loadedState.filters.learningRate.max === 0) ? lrRange : loadedState.filters.learningRate;
        const batchSize = (loadedState.filters.batchSize.min === 0 && loadedState.filters.batchSize.max === 0) ? batchSizeRange : loadedState.filters.batchSize;

        return {
            ...loadedState,
            filters: { ...loadedState.filters, learningRate, batchSize },
            visibility: { runs: updatedVisibility },
        };
      });
    }
  }, [runs.length, allProcessedRuns]);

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
  
  // --- Actions ---
  const handleReset = useCallback(() => {
    setRuns([]);
    setError(null);
    setLiveFileHandle(null);
    setRunDisplayNames({});
    setFilterState(defaultFilterState);
    setRunColors({});
    localStorage.removeItem(STORAGE_KEY_NAMES);
    localStorage.removeItem(STORAGE_KEY_FILTERS);
    localStorage.removeItem(STORAGE_KEY_COLORS);
  }, []);
  
  const handleUpdateRunTags = useCallback((runName: string, newTags: string[]) => {
    setRuns(prevRuns => prevRuns.map(run => run.name === runName ? { ...run, tags: newTags } : run));
  }, []);

  const handleUpdateRunColor = useCallback((runName: string, newColor: string) => {
    setRunColors(prev => ({ ...prev, [runName]: newColor }));
  }, []);
  
  const handleGenerateReport = useCallback(() => {
    const html = dashboardRef.current?.generateReportHtml();
    if (html) {
      const reportWindow = window.open('', '_blank');
      if (!reportWindow) {
        alert('Could not open a new tab. Please disable your pop-up blocker for this site.');
        return;
      }
      reportWindow.document.write(html);
      reportWindow.document.close();
    }
  }, []);
  
  const handleExportFilters = useCallback(() => {
    const blob = new Blob([JSON.stringify(filterState, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `autotrain-filters-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [filterState]);

  const handleImportFilters = useCallback(async () => {
    if (!window.showOpenFilePicker) {
      alert("Your browser does not support the File System Access API.");
      return;
    }
    try {
      const [fileHandle] = await window.showOpenFilePicker({ types: [{ description: "Filter Preset", accept: { "application/json": [".json"] } }] });
      const file = await fileHandle.getFile();
      const text = await file.text();
      const json = JSON.parse(text);
      
      const schemaResponse = await fetch('/schemas/filter-state.schema.json');
      const schema = await schemaResponse.json();
      const ajv = new Ajv({ allErrors: true, strict: false });
      const validate = ajv.compile(schema);

      if (!validate(json)) {
        console.error("Schema validation failed:", validate.errors);
        alert("Invalid or corrupted filter preset file. See console for details.");
        return;
      }
      setFilterState(json as FilterState);
    } catch (err) {
      console.error("Failed to import filters:", err);
    }
  }, []);

  const handleBundleArtifact = useCallback(async () => {
    if (processedVisibleRuns.length === 0) {
        alert("Please select at least one visible run to bundle.");
        return;
    }

    // Pre-flight size check
    const totalSize = processedVisibleRuns.reduce((acc, run) => {
        const originalRun = runs.find(r => r.name === run.name);
        return acc + (originalRun?.stateText.length ?? 0) + (originalRun?.configText?.length ?? 0);
    }, 0);

    if (totalSize > BUNDLE_SIZE_WARNING_MB * 1024 * 1024) { // Convert MB to bytes
        if (!window.confirm(`The selected runs are over ${(totalSize / 1024 / 1024).toFixed(0)} MB. Bundling may be slow or cause browser instability. Do you want to continue?`)) {
            return;
        }
    }

    setIsBundling(true);
    setError(null); // Clear any previous errors
    
    try {
        const reportHtml = dashboardRef.current?.generateReportHtml() ?? "";
        const thumbnails = await dashboardRef.current?.generateThumbnails() ?? {};

        // Fetch all source files for the self-contained viewer
        const viewerFilePaths = [
            'ARTIFACT.md',
            'viewer-lite.html',
            'viewer-lite.tsx',
            'utils.ts',
            'types.ts',
            'components/SidebarLite.tsx',
            'components/Dashboard.tsx',
            'components/TrainingChart.tsx',
            'components/EvaluationChart.tsx',
            'components/ThroughputChart.tsx',
            'components/JsonViewer.tsx'
        ];
        
        const viewerFilesPromises = viewerFilePaths.map(async path => {
          try {
            const response = await fetch(new URL(path, window.location.origin).href);
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            return await response.text();
          } catch (error) {
            console.warn(`Failed to fetch viewer file: ${path}`, error);
            return ''; // Return empty string for missing files
          }
        });
        
        const viewerFilesContent = await Promise.all(viewerFilesPromises);
        const viewerFiles = viewerFilePaths.reduce((acc, path, index) => {
            if (viewerFilesContent[index]) { // Only include non-empty files
              acc[path] = viewerFilesContent[index];
            }
            return acc;
        }, {} as Record<string, string>);

        const worker = new Worker(new URL('./zip.worker.ts', import.meta.url), { type: 'module' });

        const cleanup = () => {
          setIsBundling(false);
          worker.terminate();
        };

        worker.onmessage = (e) => {
            try {
              const { blob, name } = e.data;
              const url = URL.createObjectURL(blob);
              const a = document.createElement("a");
              a.href = url;
              a.download = name;
              a.click();
              URL.revokeObjectURL(url);
              cleanup();
            } catch (error) {
              console.error("Error processing worker response:", error);
              setError("Failed to download the artifact bundle.");
              cleanup();
            }
        };
        
        worker.onerror = (e) => {
          console.error("Error from zip worker:", e);
          setError("Could not create the artifact bundle. See console for details.");
          cleanup();
        };

        const runsPayload = processedVisibleRuns.map(visibleRun => {
            const originalRun = runs.find(r => r.name === visibleRun.name)!;
            return {
                id: originalRun.name,
                displayName: visibleRun.displayName,
                tags: visibleRun.tags,
                hyperparameters: visibleRun.hyperparameters,
                stateText: originalRun.stateText,
                configText: originalRun.configText,
                bestEvalLoss: visibleRun.bestEvalLoss,
                bestEvalLossStep: visibleRun.bestEvalLossStep,
            };
        });

        worker.postMessage({
            runs: runsPayload,
            reportHtml,
            filterState,
            thumbnails,
            viewerFiles,
        });

    } catch (err) {
        console.error("Failed to bundle artifact:", err);
        setError("Could not create the artifact bundle. See console for details.");
        setIsBundling(false);
    }
  }, [processedVisibleRuns, filterState, runs]);

  return (
    <div className="min-h-screen bg-slate-900 text-slate-200 flex flex-col items-center">
      <header className="w-full py-4 px-4 sm:px-6 md:px-8 text-center border-b border-slate-700/50 sticky top-0 bg-slate-900/80 backdrop-blur-sm z-10">
        <h1 className="text-3xl sm:text-4xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-sky-400 to-blue-600">AutoTrain Companion</h1>
      </header>
      <div className="w-full flex-grow flex">
        {runs.length > 0 ? (
          <>
            <Sidebar
              allRuns={allProcessedRunsWithDisplayName}
              runDisplayNames={runDisplayNames}
              setRunDisplayNames={setRunDisplayNames}
              onUpdateRunTags={handleUpdateRunTags}
              onUpdateRunColor={handleUpdateRunColor}
              onReset={handleReset}
              onEnableLiveRefresh={handleEnableLiveRefresh}
              onGenerateReport={handleGenerateReport}
              onImportFilters={handleImportFilters}
              // FIX: The handler `handleExportFilters` was incorrectly passed as `onExportFilters`.
              onExportFilters={handleExportFilters}
              onBundleArtifact={handleBundleArtifact}
              isBundling={isBundling}
              liveRefreshFileName={liveFileHandle?.name ?? null}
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
          </>
        ) : (
          <main className="w-full flex-grow p-4 sm:p-6 md:p-8">
            <WelcomeScreen onDirectorySelect={handleFilesSelected} error={error} isLoading={isLoading} />
          </main>
        )}
      </div>
    </div>
  );
};

export default App;