export interface GpuMetric {
  ts: string; // ISO timestamp
  gpu_util?: number;
  gpu_temp?: number;
  mem_used_mb?: number;
  cpu_percent?: number;
}

export interface LogHistoryItem {
  epoch: number;
  learning_rate?: number;
  loss?: number;
  step: number;
  'eval_loss'?: number;
  'eval_accuracy'?: number;
  [key:string]: any; // Allow for other metrics
}

export interface TrainerState {
  best_metric: number | null;
  best_model_checkpoint: string | null;
  epoch: number;
  global_step: number;
  is_local_process_zero: boolean;
  is_world_process_zero: boolean;
  log_history: LogHistoryItem[];
  max_steps: number;
  num_train_epochs: number;
  total_flos: number;
  [key:string]: any; // Allow other properties
}

export interface Run {
  name: string;
  state: TrainerState;
  stateText: string; // Raw JSON string for trainer_state.json
  configText?: string; // Raw JSON string for config.json
  gpuMetrics?: GpuMetric[];
  tags: string[];
}

// Represents a run after processing (colors, best metrics, etc. are added)
export interface ProcessedRun extends Run {
    displayName: string;
    logHistory: LogHistoryItem[];
    color: string;
    secondaryColor: string;
    bestModelCheckpointStep: number | null;
    bestEvalLossStep: number | null;
    bestEvalLoss: number | null;
    trainRuntime: string;
    hyperparameters: {
        model: string;
        batchSize: number;
        learningRate: number;
        lrScheduler: string;
        node?: string; // Added for advanced filtering
        gpu?: string; // Added for advanced filtering
    };
}


// --- Formal Filter State Schema Types ---

export type AxisMode = "steps" | "time";
export type ThroughputView = "raw" | "smoothed" | "both";

export interface FilterRangeNum { min: number; max: number; }
export interface FilterRangeInt { min: number; max: number; }

export interface FilterState {
  version: string;               // "1.x"
  ui: {
    axisMode: AxisMode;
    throughputSmoothing: number;
    throughputView: ThroughputView;
    sidebar: { expanded: Record<string, boolean>; };
  };
  filters: {
    search: string;
    nodes: string[];
    gpus: string[];
    tags: string[];
    learningRate: FilterRangeNum;
    batchSize: FilterRangeInt;
  };
  visibility: { runs: { id: string; visible: boolean; }[]; };
  meta?: { createdAt?: string; createdBy?: string; notes?: string; };
}