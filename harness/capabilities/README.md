# Harness production capabilities

Start with the player's brief. Both creation modes and existing projects use
the same builders. Installing separate SDKs is optional.

~~~sh
ga project capabilities --all --brief "3D racing in heavy rain, mobile touch at 90 fps" --json
ga start race "3D racing in heavy rain, mobile touch at 90 fps" --offline --json
ga next race --offline --json
~~~

Look at creationKit.directory, tools, defaults, browser and state. This brief
runs dynamics.space, weather.build and handheld.build. Defaults identify
editable starter data. Replace starter characters, dialogue, budgets and
rules with the project's own material. The heavy rain setting and 90 fps cap
come from the request. The cap is a target, not a measurement.

## Start and revise

* The bilingual matcher uses explicit Chinese and English terms. It can miss
  paraphrases. Use --recipe none for an empty start or pass --recipe plan.json
  to set the complete tool list and exact inputs. With no match the ordinary
  creation flow stays intact. The original request and approval gates remain.
* A new game starts with a versioned production/kit-* directory. Each tool has
  its own subdirectory. Keep recipe.json and build.json for review. Do not
  ship production/ as part of the game. ga start does not choose a template.
* With --opening spatial the generated Three.js scene uses selected 3D contacts,
  touch steering, a prop palette, fog and impact sounds. Turn-based openings
  use selected labels, touch sizing and sound feedback. The opening remains
  an editable interaction, not a completed game.
* Template adoption or the next active creation turn can install the selected
  browser modules in game/ga-tools once game/ exists. An existing game in a
  polish round initially receives staged outputs. The Agent should run
  `ga project bind <dir> --json` when callbacks are ready. See below.
  Native scripts and build tools remain in the kit. See the
  [engine and browser bindings](../cli/lib/project/production/STUDIO.md).
* A conflict or edited state preserves the existing version. Compare with a
  fresh build, carry over intentional changes, and re-run the original game
  tests. Use the [artist handoff](../cli/lib/project/production/STUDIO.md#artist-handoff)
  for generated Godot scenes. Keep engine execution on its reviewed command path.

## Automatic gameplay callbacks

For an existing Web game with a ga.json entry, start a change using the
player request. On a fresh creation, adoption or the next active creation
turn links compatible controls automatically.

~~~sh
ga start ./my-game "Add touch controls, sound effects and bilingual subtitles" --offline --json
ga project bind ./my-game --preview --json
ga project bind ./my-game --json
ga next ./my-game --offline --json
~~~

The binder reads local HTML and scripts without running them. It adds one
external module tag and a content-addressed adapter under game/ga-tools.
It recognizes window.__GA__, window.game or window.Game with state().
Use --api GameSession for another public global. Compatible actions come
from legalActions() and step(id), or from detected arrow, number, Enter,
Space and Backspace handlers. Reset uses reset(). Action labels reuse native
controls when possible. Open Controls to use the additional touch panel.
The original inputs stay available. The adapter follows changes in turn,
pours, attempts, level, flight mode, aim and terminal state. Sound feedback
uses the selected mixer after interaction. English and Chinese captions
follow the document language. Game-specific translations remain in the game.

Check creationKit.callbacks. A linked tag still needs a live test. Verify an
actual action, its visible result, reset and the report property of
`document.querySelector('[data-ga-controls]')`. The host emits ga:gameplay.
Inspect pending for tools requiring a specific world, character or camera.
Do not infer collision rules or change private game state to force a match.
For missing-api, inspect the public API or add a narrow state/action adapter
in the game's source. Resolve conflicts against the author's edits first.
Use `ga project bind ./my-game --undo` to detach the managed tag and disable
automatic reattachment. Generated files are retained for review.

Run `node harness/cli/test/studio/field/callbacks.mjs .ga-bind .` with
GA_HEADLESS_SHELL as described below. On Apple Silicon, set GA_TEST_METAL=1
to use the local GPU in headless Chromium. This exercises normal served entries
using touch input, without injecting test hooks into game files.

## Existing project or explicit inputs

Preview without --out. The same preview works through
projectHost().compose(briefOrRecipe, {out}). For a single operation keep
using projectHost().invoke or ga project invoke. Only local bundle operations
can be combined. No project script, provider, editor or deployment is run.

~~~sh
ga project compose --brief "3D racing with mobile touch and rendering" --out first --json
ga project compose --input first/recipe.json --out revised --json
~~~

A minimal plan.json can contain the following. Omitted inputs use the registered
starter for that operation. Other operations require full input from the
schema in ga project capabilities. An omitted pipeline input derives the
asset manifest from sibling outputs. Supply exact dependency paths for external
assets, and review dynamic dependencies before compilation.

~~~json
{"jobs":[
  {"tool":"dynamics","operation":"space"},
  {"tool":"handheld","input":{"fps":90,"eco":30,"idle":15,"battery":20}},
  {"tool":"pipeline"}
]}
~~~

## Where to extend the harness

| Responsibility | Owner |
| --- | --- |
| Builder identity, domain, operation, Skill and browser file | [registry.mjs](registry.mjs) and the implementation in each domain folder |
| Request matching, validated execution and fresh output | [compose.mjs](compose.mjs) |
| Creation lifecycle, drift checks and installation | [creation.mjs](creation.mjs) |
| CLI, skills and reusable component inventories | [catalog.mjs](catalog.mjs) and [routes.mjs](routes.mjs) |
| Engine adapters, transactions and compatibility imports | [project](../cli/lib/project/README.md) |
| Trusted QA, profiling and release commands | [production](../cli/lib/production/README.md) |
| Per-tool SDK resources and legacy runtime templates | [resources.mjs](resources.mjs) and [templates](../cli/lib/project/production/) |

Run node --test harness/cli/test/unified.test.mjs for host and SDK parity.
From the checkout, set GA_HEADLESS_SHELL to an absolute path to a local Chrome
Headless Shell. Run these tests in fresh paths. Replace the final dot with an
installed game-anything directory to test the package.

~~~sh
node harness/cli/test/studio/field/opening.mjs .ga-open .
GA_CREATION_TRIALS=1 node harness/cli/test/studio/field/trials.mjs .ga-games .
node harness/cli/test/studio/field/run.mjs .ga-legacy .
~~~

The adoption trials retain the original game rules. Test hooks bind actions
in disposable copies to the installed modules. The legacy runner uses the
original single-tool CLI and requires the pinned Apple Silicon Godot runner.

For a migration check, run the original single-tool path against an earlier
local package. Compare it with the creation-enabled .ga-games run above.
Keep the checkout, browser and game sources fixed across both runs.

~~~sh
node harness/cli/test/studio/field/trials.mjs .ga-before /path/to/earlier/game-anything
node harness/cli/test/studio/field/migration.mjs .ga-before .ga-games
~~~

The comparison checks the puzzle solutions in both orientations, the traffic
replay and the flight state, geometry, culling counts and hit decisions.
Each browser trial independently checks rendering error. Timing is excluded
from equality checks.
