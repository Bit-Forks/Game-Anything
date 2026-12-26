# Game development tools

Use any command independently in an existing game. Inputs and outputs are JSON. CLI paths are relative to your shell. Choose private directories outside the game, use only pseudonymous test data and review packets before sharing. Nothing here requires a model, a browser, an account with an external service or a scheduler.

## Installation

Use Node 24. The two SQLite modules need Node 22.13 or later. In a source checkout run `npm ci`, then use `node harness/cli/ga.mjs` as `ga`. Alternatively, install a local archive from the checkout.

~~~sh
scratch=$(mktemp -d)
node scripts/pack-npm.mjs --pack-destination "$scratch"
npm install --prefix "$scratch/app" --ignore-scripts "$scratch"/game-anything-*.tgz
GA="$scratch/app/node_modules/game-anything"
W="$GA/harness/cli/lib/workshop"
ga() { "$scratch/app/node_modules/.bin/ga" "$@"; }
ga knowledge --help
node "$W/examples/combine.mjs" "$scratch/combined"
~~~

The combined example uses a fresh directory. It runs a grid scenario, saves via a temporary loopback service, resumes and buys fuel. It reverses the price calendar, retries the purchase, checks inventory and writes a simulation report and static build. The server shuts down in the same process.

For one local SDK, export only the tool you use. Replace npc with knowledge, backend, liveops or collab. Each has a standalone binary and ES module exports. No plugin installation or network access is needed for these packages.

~~~sh
node "$W/pack.mjs" npc "$scratch/sdk"
npm pack --ignore-scripts --pack-destination "$scratch" "$scratch/sdk"
npm install --offline --ignore-scripts --prefix "$scratch/consumer" "$scratch"/game-anything-npc-*.tgz
"$scratch/consumer/node_modules/.bin/ga-npc" run --input "$W/examples/squad.json"
npm uninstall --offline --prefix "$scratch/consumer" @game-anything/npc
~~~

Use `import {run} from '@game-anything/npc'` in that consumer. The full package exposes the same code at `game-anything/harness/cli/lib/workshop/npc.mjs`. Each standalone command replaces the space after ga with a hyphen. Its examples are in the installed package's `harness/cli/lib/workshop/examples`. The knowledge package generates inputs for other tools. Install the corresponding executor separately. Uninstalling leaves your projects, databases and handoff receipts in place.

## Find and use a recipe

~~~sh
ga knowledge find --input "$W/examples/search.json"
ga knowledge recipe --input "$W/examples/request.json" --out "$scratch/map.json"
ga npc run --input "$scratch/map.json" --out "$scratch/trace.json"
ga npc replay --input "$scratch/trace.json"
~~~

Omit the find input to list the library. Filter by type, stage, constraint, fault and free text (`text`). All terms must match. Results include paths relative to the package root, source hashes, a diagnostic note, applicability constraint, method, command and acceptance check. Use the matching id as recipe input. For balance recipes, supply your own `rules` object and zero-based `tier` for the same template schema. Grid tactics accepts an alternative opening. Playtest recipes produce funnel queries, so ingest corresponding events first. Keep production inputs and generated drafts separate. Tool output files use exclusive creation.

For example, write `{"id":"room-management-balance"}` to request.json. Run `ga knowledge recipe --input request.json --out recipe.json`, then `ga project invoke --tool economy --operation audit --input recipe.json --out audit`. Read audit/audit.json and ledger.csv. Time lost to one early mistake can change the ability to complete later orders even when opening budgets look similar. Verify the route in play. The Godot recipe targets the supplied Harbor anchors only. Follow the project README for apply, trusted headless traversal and revert.

## Run a controller on an existing game

From the checkout, choose a reviewed game directory. The full package includes a subset of game files. Use a separate source checkout for project agents. Discovery reads files without executing them. Review the game before passing `--trusted-package`. Adding `--informed` imports the project's declared `agents/informed.mjs` **as host code with your permissions**. Omit that option to run just the authored tree.

~~~sh
game=games/glider
trial=$(mktemp -d)
ga knowledge find --dir "$game"
printf '%s\n' '{"id":"glider-session","seed":400001}' > "$trial/request.json"
ga knowledge recipe --dir "$game" --input "$trial/request.json" --out "$trial/controller.json"
ga npc play --dir "$game" --trusted-package --informed --input "$trial/controller.json" --out "$trial/session.json"
ga npc replay --dir "$game" --trusted-package --input "$trial/session.json"
ga liveops ingest --dir "$trial/ops" --input "$trial/session.json"
ga liveops report --dir "$trial/ops" --input "$trial/session.json"
ga collab manifest --dir "$game" --out "$trial/assets.json"
~~~

Discovery targets single-seat v1 games with parameterless actions and a held-out seed range. Set `split`, `seed` and `difficulty` in the request. Four observation and action signatures cover bridge construction, soaring, crate sorting and signal timing. Other compatible games get a smoke test in manifest order. Expect losses or loops with a generic tree. To tune a strategy, change one decision, rerun the same task with a new output file and compare the first changed action and final verifier metrics.

Edit the `ga.controller/1` tree before play. A selector tries branches in order. Put tests before the terminal action in a sequence. For example, `{"sequence":[{"test":["arrival","gt",120]},{"action":"faster"}]}` accelerates only with a positive arrival margin and a legal action. Tests support `eq`, `lt`, `gt`, dotted paths and field operands such as `{"field":"keys.-1"}` for the last key. An unavailable action or missing advisor falls through. Keep a legal fallback. Beats fire once after an action. Edit `steps` to track them in a funnel.

Replay uses recorded suggestions without importing the project agent. It checks the game digest, each decision and state hash, outcome and event log. Keep the matching project revision. A null verdict indicates a cutoff. Re-ingest the same file to test deduplication. Runs produce synthetic timestamps and simulation events. The default simulated user groups repeated attempts at a given seed and difficulty. Set a distinct SDK user or directory for independent cohorts.

For host integration, install the standalone NPC package and use an authenticated backend client. This example assumes the slot is new and the game lasts more than one step. Replace `client` with a second authenticated client for cross-device resume.

~~~js
import {loadEnv} from '@game-anything/npc/env'
import {playGame, replayGame} from '@game-anything/npc'

async function saveAndResume(project, profile, client, reader = client) {
  const env = await loadEnv(project)
  try {
    const slot = profile.project + '-' + profile.task.seed
    const data = playGame(env, profile, {pauseAt: 1})
    if (data.schema !== 'ga.checkpoint/1') return data
    await client.call('save', {slot, base: 0, data})
    const {data: resume} = await reader.call('load', {slot})
    const session = playGame(env, profile, {resume})
    replayGame(env, session)
    return session
  } finally {
    env.close()
  }
}
~~~

For a custom advisor pass `advisor({observation,legal})` in the options. Return a synchronous action ID. Save any private advisor memory separately and restore it before continuing. The checkpoint covers game and controller state. On a conflict, load and reconcile the current revision before writing. A changed task or tree requires a fresh run.

Reproduce the source integration test with disposable work copies. The five paired projects use their reviewed agents. The extended sweep adds thirteen games without agent imports. Set `GA_WORKSHOP_BROWSER=1` for optional headless Chromium subtitle and per-step hash checks in both languages on the five paired builds. Use an existing local browser installation compatible with the harness.

~~~sh
out=$(mktemp -d)
GA_WORKSHOP_RESULTS="$out" GA_WORKSHOP_SWEEP=1 node --test harness/cli/test/workshop-games.test.mjs
~~~

Each game's result.json includes rebuilds, scores, reports and a simulated host campaign. It offers a tradable challenge badge to test pricing, guilds, settlement and rollback while preserving the original rules. The private directories also contain local account stores. Share only reviewed artifacts.

## NPCs

Edit examples/squad.json or import `start(world)`, `step(world, state, frame)` and `run({world, initial, frames})`. Grids use dots for free cells, # for walls and [x,y] from the top left. A tree node has one operation. A sequence stops on failure or running. A selector takes the first running or successful child. Boolean `when` reads shared facts, `set` publishes them, `move` targets goal or home and `wait:true` succeeds in place. Each move consumes one tick. Trees restart at the root. Facts set by earlier actors are visible in the same tick.

Frame `blocked` replaces the dynamic obstacle list. Omit it to retain obstacles. `goals` maps actor IDs to cells. An order such as `{"orders":[{"group":"escort","anchor":[4,1],"offsets":[[0,-1],[0,1]]}]}` assigns formation slots in world order. Explicit goals win. Four-way shortest paths replan with rotating priority and occupied cells excluded. Use a selector for unreachable or occupied fallback. Narrow passages can deadlock, so check decisions and route traces.

Story beats run in array order after movement, once per ID, when facts match and every optional group member is at its goal. Save the returned state and pair it with the same world revision as `initial`. Replay expects the original complete run output. Inspect the first divergent tick when a regression fails.

## LiveOps

~~~sh
ops() { ga liveops "$1" --dir "$scratch/ops" --input "$2" --out "$3"; }
ops ingest "$W/examples/events.json" "$scratch/ingest.json"
ops report "$W/examples/report.json" "$scratch/report.json"
ops preview "$W/examples/sale.json" "$scratch/quote.json"
ops apply "$scratch/quote.json" "$scratch/applied.json"
ga liveops active --dir "$scratch/ops" --input "$W/examples/sale.json"
ops preview "$W/examples/restore.json" "$scratch/revert.json"
ops rollback "$scratch/revert.json" "$scratch/restored.json"
ga liveops history --dir "$scratch/ops"
~~~

SDK `execute(action,input,dir)` uses the same private store. Send batches with origin simulation, playtest or live. Each event has a stable id, pseudonymous user, event name, optional segment and ISO timestamp with explicit offset. An id conflict within the same project and origin rejects the whole batch. Repeat identical events after uncertain delivery. Sort order is instant then lexical id. Use ordered IDs for simultaneous actions. Supply the same optional `project` on ingest and report. Event streams are separate by project and origin. Calendars and account databases are per directory, so use a private directory per project.

Conversion counts unique users reaching ordered steps, allowing intermediate events. The first denominator is all observed users in that segment. Each later denominator is the previous step count. Segment and cohort come from first observation. Retention is any return on calendar day N in the selected zone, divided by cohort size. Unfinished days are null. Pin asOf for repeatability. Label origin at collection. Simulation cannot establish player response.

Activity intervals include start and exclude end. Price overrides use nonnegative integer units. The host resolves activities on each call at the supplied time or now. Overlapping prices on the same audience and item are rejected. Preview compares a basket at a selected instant. Apply consumes the unchanged preview. On conflict read history, update base and preview again. Restore a previous version by previewing `{base,restore,at}` then rolling back that preview. This appends a revision. Prior purchases stay recorded.

## Local backend

Run `ga backend serve --dir "$scratch/accounts" --json` in a foreground terminal. Stop with Ctrl-C and reuse the directory for recovery. Optional JSON input supplies port and integer starter inventory. The service accepts only local host clients at its printed IPv4 loopback URL. Keep the database outside served directories and use a private OS account. HTTP is local and unencrypted. Test credentials only.

~~~js
import {client} from '@game-anything/backend/client'
const {call} = client(process.env.GAME_URL)
await call('register', {user:'player1',password:process.env.GAME_PASSWORD})
const old = await call('load', {slot:'world'})
await call('save', {slot:'world',base:old.latest,data:{chapter:2}})
await call('logout')
~~~

Use login on later runs. Both calls accept a 12–256 character password. The client holds a bearer in memory for up to 24 hours. Reauthenticate after expiry. Use one client per account. Other engine hosts can POST JSON to /v1 with op and the same fields, content type application/json and Authorization Bearer after authentication. Keep credentials out of game assets and logs.

| Operations | Request and recovery |
| --- | --- |
| load, save | Load a slot with an optional revision. On 409 reload and reconcile. To restore an old revision save its data against the latest revision. |
| submit, leaders | Supply board and a finite score within the safe numeric range, including fractional scores and penalties for submit. The top 100 retain each player's best self-reported value. Use trusted results for competitive scoring. |
| found, invite, join, roster, remove | Supply guild. Owners supply member for invite and remove. A player must accept by joining before reading the roster. |
| offer, trades, accept, cancel, inventory | Offer takes request, recipient, give and want. Each asset is an object with item and positive qty. Accept by id as recipient, cancel by id as maker. Transfers settle together on acceptance. No reservations. Retry the same offer key or trade id after a lost response. |
| shop, buy | Optional SDK catalog callback only. Buy takes request, item, version and price from the current quote. Retry the same purchase key after uncertain delivery. Refresh on stale price. |

To attach trusted game logic use `serve(dir,{game,catalog})` from the backend SDK. Pass the existing online game adapter, then use Player from `@game-anything/backend/online` and an authenticated client instance. Retain that same instance when constructing Player, for example `const c = client(url)` followed by `await c.call('login', credentials)` and `new Player(c.online, game.version)`. The host binds seat tokens to accounts. Room state remains transient. A synchronous catalog(user) returns the active LiveOps quote for the host-selected segment. See examples/combine.mjs in the full package. Call `await server.close()` when done.

## Asset exchange and local CI

For a game package, start with `ga collab manifest --dir PROJECT --out assets.json`. Review the inventory before snapshotting. It includes ga.json, a regular LICENSE if present and visible game/ files, excluding dependency and cache directories. It excludes host agents. The declared entry depends on the other game files. Two translations can change independently. Editing the shared entry or the same translation can cause a conflict. Add finer dependencies and validators as needed.

Use a local manifest of existing files, dependencies and validators. Only project-relative regular files are allowed. Validators are copy for binary or text, json for checked compact JSON and module for syntax-checked JavaScript. Paths ending in .json default to json. Keep the workspace and the base snapshot private. Base64 payloads contain full source bytes. A digest checks consistency, not identity. Inspect the sender and diff before applying.

~~~sh
cp -R "$GA/games/garden/game" "$scratch/artist"
cp -R "$GA/games/garden/game" "$scratch/builder"
manifest="$W/examples/garden.json"
ga collab snapshot --dir "$scratch/artist" --input "$manifest" --out "$scratch/base.json"
printf '\ncanvas { cursor: pointer }\n' >> "$scratch/artist/game.css"
ga collab send --dir "$scratch/artist" --input "$manifest" --packet "$scratch/base.json" --out "$scratch/edit.json"
handoff() { ga collab "$1" --dir "$scratch/builder" --input "$manifest" --packet "$scratch/edit.json"; }
handoff check
handoff apply
node "$W/ci.mjs" "$scratch/builder" "$manifest"
handoff undo
~~~

Use `execute(action,manifest,project,packet)` in the SDK. Resolve conflicts in a separate copy, then take a fresh baseline and regenerate. Preserve manual changes. Stop concurrent editors during application. Undo checks hashes and changes only files written locally. After a process interruption verify no writer is active before removing a stale .ga-workspace/writer.lock. Inspect adjacent .bak files and recover missing originals before retrying check and apply.

Run ci.mjs or `ga collab build` at each local integration. Nonzero exit fails the job. Inputs and dependency fingerprints select affected files. Each success creates a fresh static release in .ga-workspace and atomically switches latest.json. Fix errors and rerun after a failed build. Keep the prior release until consumers finish. The manifest defines the dependency graph. This step does not infer imports, execute game scripts, run native exporters or deploy.
