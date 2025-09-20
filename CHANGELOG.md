# Changelog

All notable changes to AutoTrain Companion and the AutoTrain Artifact Standard (ATC) will be documented in this file.
This project follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

Artifact Proposals (APs) drive most changes. Each accepted AP is listed here with a reference.

---

## [Unreleased]

Proposals under discussion and features in development will appear here until released.

---

## [1.0.0] – 2025-09-21
**Initial Release.**

This version establishes the **AutoTrain Companion** as the **reference implementation** of the **AutoTrain Artifact Standard v1.0**.  
It provides the foundational application, governance framework, and verification tooling for creating portable, verifiable ML experiment artifacts.

### Added
- **Artifact Bundling**
  - Create `.zip` artifacts containing training run data, reports, viewer-lite, manifest, and thumbnails.
  - Artifacts include SHA-256 hashes for all files, provenance metadata, and embedded context (filter presets).
  - Self-contained `viewer-lite.html` for offline replay of analysis.

- **Artifact Verification**
  - `verify-artifact.py`: a standalone CLI tool to validate artifact integrity.
  - Viewer-lite performs on-open spot-check integrity validation.

- **Governance Framework**
  - Documentation: `README.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `GOVERNANCE.md`.
  - Templates: `AP-TEMPLATE.md` for proposals.
  - `ARTIFACT.md` specification included in every artifact bundle.
  - `CHANGELOG.md` to track standard evolution.

### Proposals
- **AP-0001**: Optional Ed25519 Signing of Artifacts (status: Proposed)

---

### Template for Future Versions
## [X.Y.Z] – YYYY-MM-DD
### Added
- New features, tools, or workflow improvements.
- Reference to AP numbers (e.g., “AP-0003: Support for disk usage telemetry”).

### Changed
- Behavior or defaults modified.

### Fixed
- Bug fixes or corrections.

### Deprecated
- Features scheduled for removal.

### Removed
- Features or options removed.

### Security
- Security-related changes.