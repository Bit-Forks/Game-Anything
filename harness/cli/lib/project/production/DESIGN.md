# Design tools

Run `ga project capabilities --all --json` to see closed input schemas.
Each tool supports `ga project invoke --tool NAME --operation build --input input.json --out NEW`.
Start with the corresponding production/examples/NAME.json. In a standalone SDK,
import `invoke` and `writeBundle` from index.mjs and call
`writeBundle('new-dir',invoke('build',input))` using example.json as a starting point.
Always keep original inputs. Review changes in a fresh directory. Revert by selecting
the previous bundle. Composition and creation never execute an emitted script.

## Preproduction and tuning

* preflight runs an integer-resource loop with named actions. The first origin opens
  play. Enter each competitor observation with its source and the resulting decision.
  Label scripted tests honestly and increment revision whenever rules change.
  GDD, trials and cost share a design digest. Rates use whole currency units.
  Tasks are topologically ordered. Duration assumes independent work can overlap.
* graybox carves odd-sized dungeons, cuts rooms then applies ordered expected/value
  edits. Coordinates are zero-based x,y on the floor, corresponding to X,Z in
  layout.tscn. Hand anchors live in editable.json. Rebuild from that file.
  A blocked anchor or illegal recorded step fails the build. Steps exclude the start.
  navigate(layout,steps) returns visits and shortest path. Omit steps to plan a route.
* loadout migrates save IDs from each version to the next before applying jobs,
  growth, learned skills, gear and affixes. Points equal level. Use the emitted
  saves.json as saves on the next build. The portrait previews head, body and hand
  colors. Other attachment slots remain available in roster.json.
* balance tests full replacement rows on identical trial seeds for all pairs.
  Both attack each turn with ±25% spread before armor, minimum one damage.
  Simultaneous deaths and 100-turn timeouts score half. Lower is better on all
  four objectives. The frontier can contain expensive changes. Check draw rate
  before accepting a low score gap. Use duel(left,right,seed) on replays.json.

Link actual stats with `ga project compose --input plan.json --out NEW`.
Links replace the named field on every compose, including when rebuilding recipe.json.
Only JSON outputs of selected siblings are eligible. Remove the link to freeze a field.

```json
{"jobs":[{"tool":"loadout"},{"tool":"balance","from":{"fighters":"loadout/fighters.json"}}]}
```

Replace the example candidates with patches for the supplied fighter IDs.
The included comparisons, costs, players and matches are illustrative.
