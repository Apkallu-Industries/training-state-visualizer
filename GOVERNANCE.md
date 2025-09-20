# Governance

This document defines the governance model for AutoTrain Companion and the AutoTrain Artifact Standard (ATC).
It explains how proposals are created, reviewed, approved, and maintained.

## Roles

- **Contributors**: Anyone who submits issues, pull requests, or Artifact Proposals (APs).
- **Maintainers**: Individuals with write access to the repository. Responsible for reviewing contributions, managing releases, and enforcing the Code of Conduct.
- **Community**: All users of the project. Community input is critical during proposal discussions and reviews.

## Artifact Proposals (APs)

### Purpose

Artifact Proposals (APs) are the mechanism for introducing significant changes to:

- The AutoTrain Artifact Standard (schema, manifest, directory structure)
- Verification tools (`verify-artifact.py`)
- Replay environments (`viewer-lite.html`)
- Governance itself

Minor bug fixes or small feature changes do not require an AP.

### Lifecycle of an AP

1.  **Draft**
    - A contributor copies `AP-TEMPLATE.md` and creates a new file: `proposals/AP-XXXX-short-title.md`.
    - Status is set to `Draft`.
    - A GitHub issue is opened linking to the draft for initial feedback.

2.  **Proposed**
    - Once ready for broader discussion, the AP is submitted as a pull request.
    - Status is changed to `Proposed`.
    - The AP is added to the `📄 Proposed / RFC` column on the governance board.

3.  **Discussion & Review**
    - Community members provide feedback via comments.
    - Maintainers ensure the proposal is clear, technically sound, and considers alternatives.
    - Proposals must remain open for at least **1 week** to allow for community input.

4.  **Decision**
    - After the discussion period, maintainers determine whether to:
        - **Accept**: The proposal is merged into `main`, status updated to `Accepted`.
        - **Reject**: The proposal is closed, status updated to `Rejected`.
        - **Require Revisions**: Contributor is asked to update the proposal before reconsideration.
    - Approval requires at least **1 maintainer review** and community consensus (no unresolved major objections).

5.  **Implementation**
    - Accepted proposals move to `✅ Ready for Development` on the project board.
    - Linked issues/PRs implement the changes.
    - Once merged, the AP is updated with implementation details and a reference to the release version.

6.  **Maintenance**
    - Over time, an AP may be superseded by a newer one.
    - In that case, its status is updated to `Superseded` with a link to the replacement AP.

### AP Status Values

- `Draft` – Work in progress, not yet submitted for review
- `Proposed` – Under active discussion and review
- `Accepted` – Approved and ready to be implemented
- `Rejected` – Closed without approval
- `Superseded` – Replaced by a newer AP

## Decision-Making Principles

- **Transparency**: All discussions and decisions happen publicly via GitHub issues, PRs, and project boards.
- **Consensus Seeking**: Aim for broad community agreement.
- **Maintainer Stewardship**: Maintainers have final say but must justify decisions in writing.
- **Backward Compatibility First**: The standard should evolve without breaking existing artifacts unless absolutely necessary.

## Releases

- Artifact Standard changes are versioned (v1.0, v1.1, etc.).
- Each release includes:
    - Updated `ARTIFACT.md` specification
    - Updates to reference tools (`verify-artifact.py`, `viewer-lite.html`)
    - Changelog summarizing APs included in the release

## Code of Conduct

All contributors must follow the [Code of Conduct](CODE_OF_CONDUCT.md).
Maintainers are responsible for enforcing it consistently.