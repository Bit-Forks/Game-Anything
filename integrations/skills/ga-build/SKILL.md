---
name: ga-build
description: Implement a Game-Anything game as static web files on the template kernel with deterministic rules, world input, window.__GA__, headless agent support and playable layouts for the declared locales. Build the first real move for style, then complete the first owner-playable. Not for choosing the game concept or visual direction.
---

# Build

Start with a playable transition in the chosen engine. Route player input and simulation through the same state change. Check reset, the visible result and the requested export before expanding the scene.

[Build](workflow.md)

## tables production bundle

Use `ga project invoke --tool tables --operation build --input input.json --out NEW --json`. Convert typed Excel sheets using workbook.py. Preview sync and test rollback. See `harness/cli/lib/project/production/DESIGN.md` and `examples/tables.json`.
