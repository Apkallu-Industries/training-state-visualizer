# AutoTrain Companion Artifact Specification v1.0

## Overview

An AutoTrain Companion (ATC) Artifact is a portable, verifiable, and self-contained snapshot of a machine learning training run or set of runs. It is designed to be a reliable "logbook" that contains:

*   The raw training logs (`trainer_state.json`, `config.json`).
*   A master `manifest.json` with provenance and integrity-check hashes.
*   A reproducible `filter-preset.json` representing the original analysis context.
*   A self-contained, offline-first interactive viewer (`viewer-lite.html`).
*   A static, printable HTML report and chart thumbnails for quick previews.

Artifacts are designed for:

*   **Archival:** Stable, long-term reproducibility of results.
*   **Collaboration:** Easy and safe sharing of run data with teammates.
*   **Verification:** Built-in integrity checks and provenance information.

## Directory Layout

```
autotrain-artifact-YYYY-MM-DD-HH-MM-SS.zip
├─ ARTIFACT.md              # This specification document
├─ README.txt               # Human-readable summary (captain’s log)
├─ manifest.json            # The artifact's source of truth: metadata and file hashes
├─ report.html              # A static, self-contained HTML report
├─ viewer-lite.html         # An interactive, offline-first viewer application
├─ filter-preset.json       # The filter/UI state needed to reproduce the analysis
├─ thumbnails/              # PNG previews of charts for quick-look purposes
│  ├─ training.png
│  ├─ evaluation.png
│  ├─ throughput.png
│  └─ telemetry.png
└─ runs/                    # Directory containing all raw log data per run
   ├─ checkpoint-500/
   │  ├─ trainer_state.json
   │  └─ config.json        # Optional
   └─ checkpoint-1000/
      └─ trainer_state.json
```

## `manifest.json` Schema

The manifest is a JSON file that acts as the index for the entire artifact.

```json
{
  "version": "1.0",
  "app": {
    "name": "AutoTrain Companion",
    "appVersion": "1.2.0"
  },
  "schema": {
    "filterState": "1.0"
  },
  "generatedAt": "2025-09-21T10:30:00Z",
  "runs": [
    {
      "id": "checkpoint-500",
      "name": "lr2e-5_bs12",
      "hasConfig": true,
      "path": "runs/checkpoint-500/"
    }
  ],
  "hashes": {
    "ARTIFACT.md": "sha256-of-artifact.md",
    "filter-preset.json": "sha256-of-preset.json",
    "report.html": "sha256-of-report.html",
    "runs/checkpoint-500/trainer_state.json": "sha256-of-trainer-state",
    "runs/checkpoint-500/config.json": "sha256-of-config"
  }
}
```

*   **`hashes`**: A key-value map where the key is the relative file path from the archive root and the value is the file's SHA-256 hash.

## Verification Procedure

To programmatically verify an artifact's integrity:
1.  Extract the `.zip` archive.
2.  Parse `manifest.json`.
3.  For each file path listed as a key in the `hashes` object, compute the SHA-256 hash of the corresponding file on disk.
4.  Compare the computed hash against the value in the manifest.
5.  If all hashes match, the artifact is verified. If any mismatch, the artifact is considered corrupt or tampered.

A `verify-artifact.py` script is provided for this purpose.

## Security & Safety

The artifact format includes several features to ensure it is safe to open and share:
*   **Content-Security-Policy (CSP):** `viewer-lite.html` includes a strict CSP meta tag, preventing it from making unwanted network requests and making it safe to open locally.
*   **Version Compatibility Check:** The viewer compares the artifact’s `filterState` schema version to its own supported version and displays a prominent warning if they are mismatched.
*   **On-Open Integrity Spot Check:** On load, `viewer-lite.html` automatically recalculates the hashes for key files (`filter-preset.json` and the first `trainer_state.json`) and alerts the user if they do not match the manifest, indicating potential corruption.

## `viewer-lite.html`

*   **Interactive Replay:** Reproduces the original charts and filters from the included `filter-preset.json`.
*   **Read-Only:** All editing actions (e.g., adding tags, generating new reports) are disabled to preserve the artifact's integrity.
*   **Offline-First:** Requires only a modern web browser to run, with no internet connection or server required.
