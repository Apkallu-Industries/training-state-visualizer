// --- Data Processing Logic ---
import { type Run, type ProcessedRun, type LogHistoryItem, type GpuMetric } from './types';

export const getStepFromCheckpoint = (checkpoint: string | null): number | null => {
  if (!checkpoint) return null;
  const match = checkpoint.match(/checkpoint-(\d+)/);
  return match ? parseInt(match[1], 10) : null;
};

export const getBestEval = (logHistory: LogHistoryItem[]): { step: number | null; loss: number | null } => {
  let bestLoss = Infinity;
  let bestStep: number | null = null;
  for (const log of logHistory) {
    if (log['eval_loss'] !== undefined && log['eval_loss'] < bestLoss) {
      bestLoss = log['eval_loss'];
      bestStep = log.step;
    }
  }
  return { step: bestStep, loss: bestLoss === Infinity ? null : bestLoss };
};

export const COLORS = ['#8884d8', '#82ca9d', '#ffc658', '#ff8042', '#00C49F', '#FFBB28', '#FF8042', '#0088FE'];
export const SECONDARY_COLORS = ['#d884c3', '#ca9d82', '#58aeff', '#42ff80', '#c49f00', '#bb28ff', '#8042ff', '#88fe00'];

export const getColor = (index: number) => COLORS[index % COLORS.length];
export const getSecondaryColor = (index: number) => SECONDARY_COLORS[index % SECONDARY_COLORS.length];

export const processRuns = (runs: Run[], runColors: Record<string, string>): Omit<ProcessedRun, 'displayName'>[] => {
  return runs.map((run, index) => {
    const bestEval = getBestEval(run.state.log_history);
    const finalLog = run.state.log_history.length > 0 ? run.state.log_history[run.state.log_history.length - 1] : null;
    const trainRuntimeSeconds = finalLog?.train_runtime ?? null;
    const trainRuntimeFormatted = trainRuntimeSeconds
      ? `${(trainRuntimeSeconds / 60 / 60).toFixed(2)} hours`
      : 'N/A';

    const args = (run.state as any).args || {};
    
    let node: string | undefined;
    let gpu: string | undefined;
    const remainingTags: string[] = [];
    run.tags.forEach(tag => {
      const nodeMatch = tag.match(/^node:(.+)/);
      const gpuMatch = tag.match(/^gpu:(.+)/);
      if (nodeMatch) {
        node = nodeMatch[1];
      } else if (gpuMatch) {
        gpu = gpuMatch[1];
      } else {
        remainingTags.push(tag);
      }
    });
    
    const color = run.name === 'live-update' ? '#34d399' : runColors[run.name] ?? getColor(index);
    const secondaryColor = run.name === 'live-update' ? '#6ee7b7' : getSecondaryColor(index);

    return {
      ...run,
      tags: remainingTags,
      logHistory: run.state.log_history,
      color: color,
      secondaryColor: secondaryColor,
      bestModelCheckpointStep: getStepFromCheckpoint(run.state.best_model_checkpoint),
      bestEvalLossStep: bestEval.step,
      bestEvalLoss: bestEval.loss,
      trainRuntime: trainRuntimeFormatted,
      hyperparameters: {
        model: (args.model_name_or_path as string)?.split('/').pop() ?? 'N/A',
        batchSize: args.per_device_train_batch_size ?? 0,
        learningRate: args.learning_rate ?? 0,
        lrScheduler: args.lr_scheduler_type ?? 'N/A',
        node,
        gpu,
      },
    };
  });
};