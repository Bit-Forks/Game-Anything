---
name: ga-build
description: Implement a Game-Anything game as static web files on the template kernel with deterministic rules, world input, window.__GA__, headless agent support and playable layouts for the declared locales. Build the first real move for style, then complete the first owner-playable. Not for choosing the game concept or visual direction.
---

For console controls, persistence and package preflight, inspect
`ga project capabilities --all --brief "<request>" --json`. Follow the
[runtime guide](../../../harness/cli/lib/project/production/SERVICES.md)
to compose a fresh kit and exercise the selected modules. Keep server data
out of game/. Report local, simulated and device results separately.

# Build

Start with a playable transition in the chosen engine. Route player input and simulation through the same state change. Check reset, the visible result and the requested export before expanding the scene.

[Build](workflow.md)
