# Contributing to Training State Visualizer

Thank you for your interest in contributing! 🎉

Training State Visualizer is a modern, browser-based tool for analyzing and comparing machine learning training experiments.
We welcome contributions that improve the tool, add features, fix bugs, or enhance the documentation.

## Ways to Contribute

- **Bug Reports**: If you find a bug, please open an issue with clear steps to reproduce and screenshots/logs where relevant.
- **Feature Requests**: Have an idea to improve the dashboard or functionality? Open a discussion or issue to propose it.
- **Code Contributions**: Fix a bug, add a feature, or improve performance.
- **Documentation**: Help refine the `README.md` or write guides/tutorials.
- **Testing & QA**: Run the app on different browsers/platforms and suggest improvements.

## Development Workflow

1.  Fork the repo and create your branch:
    ```bash
    git checkout -b feature/amazing-idea
    ```
2.  Install dependencies:
    ```bash
    npm install
    ```
3.  Run the dev server:
    ```bash
    npm run dev
    ```
    This launches the dashboard in your browser.
4.  Make changes (UI, bundler, `viewer-lite`, etc.).
    - For Python tools (`verify-artifact.py`), ensure compatibility with Python 3.9+.
    - For TypeScript code, run `npm run lint` before committing.
5.  Commit with a clear message:
    ```
    feat: add GPU filter to sidebar
    fix: handle missing eval_accuracy in viewer-lite
    docs: update ARTIFACT.md with v1.1 schema changes
    ```
6.  Push and open a PR against `main`.

## Coding Standards

- **JavaScript/TypeScript**: Follow existing style; use ESLint + Prettier.
- **Python**: Follow PEP8. Use type hints where possible.
- **Commits**: Use Conventional Commits (`feat`, `fix`, `docs`, `chore`, `refactor`, etc.).
- **Tests**: Add/extend tests where applicable. Run all tests before submitting a PR.

## Artifact Standard Contributions

This repo also defines and evolves the AutoTrain Artifact Standard.

- The spec lives in **`ARTIFACT.md`**.
- Proposed changes to the schema or artifact layout should open a dedicated **Artifact Proposal (AP)** issue.

Artifact proposals should include:
- **Motivation** (why the change is needed)
- **Specification** of changes
- **Migration strategy** (how old artifacts remain valid)
- **Backwards-compatibility** considerations

### Verification Tool

If you change the artifact format, you **must** update:
1.  `ARTIFACT.md` (spec)
2.  `verify-artifact.py` (validation logic)
3.  `viewer-lite.html` (replay logic)

All three must stay in sync.

## Community Conduct

We follow a simple rule: be respectful, constructive, and collaborative.
- Encourage learning and sharing.
- Credit others for their ideas.
- Debate ideas, not people.

## License

By contributing, you agree that your contributions will be licensed under the MIT License of this project.
See `LICENSE` for details.

---

✨ Thank you for helping make AutoTrain Companion and the ATC Artifact Standard a reliable, open, and community-driven project!
