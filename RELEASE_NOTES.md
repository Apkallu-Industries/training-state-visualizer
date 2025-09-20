# 🎉 AutoTrain Companion v1.0.0 — First Official Release

We’re proud to announce the first official release of AutoTrain Companion, the reference implementation of the AutoTrain Artifact Standard (ATC) v1.0.

This milestone establishes the foundation for portable, verifiable, and reproducible machine learning experiment artifacts.

## 🚀 Highlights
### 📦 Artifact Bundling

Bundle complete training runs into portable `.zip` artifacts.

Includes:

- `manifest.json` with provenance and SHA-256 integrity hashes
- `report.html` static snapshot
- `viewer-lite.html` interactive replay (offline-ready)
- `filter-preset.json` context for reproducibility
- `README.txt` captain’s logbook summary
- `ARTIFACT.md` standard specification
- Thumbnails for quick preview

### 🛡 Artifact Verification

New CLI tool: `verify-artifact.py`

- Recomputes hashes and checks against `manifest.json`
- Detects missing files or tampering
- CI/CD friendly (exit code 0 on success, 2 on failure)
- Viewer-lite performs on-open integrity checks for instant trust.

### 📊 Dashboard & Companion App

- Compare multiple runs side-by-side.
- Highlight best checkpoints automatically.
- Filter by node, GPU, learning rate, batch size, and tags.
- Toggle between steps and wall-clock time views.
- Live refresh for ongoing training.

### 📑 Governance & Standardization

- ATC Artifact Standard v1.0 formalized in `ARTIFACT.md`.
- Governance documented in `GOVERNANCE.md`.
- Contribution process in `CONTRIBUTING.md`.
- Community standards set by `CODE_OF_CONDUCT.md`.
- Proposal system established with `AP-TEMPLATE.md` and first proposal:
  - **AP-0001**: Optional Ed25519 Signing of Artifacts (status: Proposed).

## 🔍 Verification Example
```bash
python verify-artifact.py path/to/artifact/
```

Output:
```
✅ PASS: filter-preset.json
✅ PASS: report.html
✅ PASS: runs/checkpoint-900/trainer_state.json
...
✅ Artifact Verified Successfully.
```

## 📖 Changelog

See `CHANGELOG.md` for the full record.
Key entry for this release: `[1.0.0] – 2025-09-21`.

## 🗺️ What’s Next

- **AP-0001**: Optional Ed25519 signing of artifacts (under discussion).
- Artifact registry + query support.
- Multi-artifact comparison.
- Optional telemetry capture (GPU, disk, runtime).

## 🙌 Thanks

This release is the result of months of groundwork.
It marks the start of a transparent, community-driven effort to define a new open standard for ML experiment reproducibility.

Join us by opening issues, submitting Artifact Proposals (APs), or contributing code.
Together, we’ll make experiment tracking local-first, verifiable, and future-proof.
