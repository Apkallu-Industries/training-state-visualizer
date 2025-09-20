import subprocess
import json
import time
import sys
from datetime import datetime, timezone

try:
    import psutil
except ImportError:
    print("psutil not found. CPU/Host RAM metrics will be skipped. Run 'pip install psutil'")
    psutil = None

def get_gpu_metrics():
    try:
        result = subprocess.run(
            [
                'nvidia-smi',
                '--query-gpu=utilization.gpu,temperature.gpu,memory.used',
                '--format=csv,noheader,nounits'
            ],
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            check=True
        )
        gpu_util, gpu_temp, mem_used_mb = result.stdout.strip().split(', ')
        return {
            "gpu_util": float(gpu_util),
            "gpu_temp": int(gpu_temp),
            "mem_used_mb": int(mem_used_mb),
        }
    except (FileNotFoundError, subprocess.CalledProcessError, ValueError) as e:
        # nvidia-smi not found or failed
        return {}

def get_host_metrics():
    if not psutil:
        return {}
    return {
        "cpu_percent": psutil.cpu_percent(),
        "host_mem_percent": psutil.virtual_memory().percent,
    }

def main(output_path):
    print(f"Logging GPU and host metrics to: {output_path}")
    print("Press Ctrl+C to stop.")
    while True:
        try:
            metrics = {
                "ts": datetime.now(timezone.utc).isoformat(),
                **get_gpu_metrics(),
                **get_host_metrics(),
            }
            with open(output_path, 'a') as f:
                f.write(json.dumps(metrics) + '\n')
            time.sleep(10)
        except KeyboardInterrupt:
            print("\nStopping logger.")
            break
        except Exception as e:
            print(f"An error occurred: {e}")
            time.sleep(30) # Wait longer after an error

if __name__ == "__main__":
    if len(sys.argv) != 2:
        print("Usage: python gpu_logger.py <output_path>")
        print("Example: python gpu_logger.py ./my_training_run/checkpoint-500/gpu_metrics.jsonl")
        sys.exit(1)
    main(sys.argv[1])