# Launchpad integration

Reference points checked on GitHub: main 2427fca, Phase 25 235d290, Phase 26 0b59652. The integration branch includes both phases and the previously local simulation changes.

## Acceptance checklist

- [x] Audit GitHub branch history and local changes.
- [ ] Separate packaging from deployment events. Never imply a simulated build.
- [ ] Add explicit repair selection, undo and safety checks.
- [ ] Extend deployment support for additional project types.
- [ ] Improve settings, storage guidance and verification reporting.
- [ ] Test the real public todo-app import, local repairs, language switching, download and simulation.
- [ ] Record per-provider and project coverage and remaining release gates.
- [ ] Open an integration PR without merging or deploying.

## External gates

- [ ] A disposable isolated build runner is unavailable here. Never run uploaded code locally.
- [ ] Real provider mutations require separate consent, authorized credentials, a reviewed target and a cost decision.
- [ ] Keep the app on loopback until authentication and tenant separation are independently verified.
