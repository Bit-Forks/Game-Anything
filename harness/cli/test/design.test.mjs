import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {projectHost} from '../lib/project/index.mjs';
import {duel} from '../lib/project/production/duel.mjs';
const host=projectHost();
const sample=name=>JSON.parse(fs.readFileSync(new URL('../lib/project/production/examples/'+name+'.json',import.meta.url)));
function build(tool,input=sample(tool)){
  const result=host.invoke(tool,'build',input);
  return Object.fromEntries(result.files.map(({name,content})=>[name,name.endsWith('.json')?JSON.parse(content):content]));
}

test('loop evidence, costing and revisions travel together',()=>{
  const input=sample('preflight'),out=build('preflight',input);
  assert.equal(out['cost.json'].total,1875);
  assert.equal(out['cost.json'].version,out['trials.json'].version);
  assert.deepEqual(out['trials.json'].trials.map(t=>t.won),[true,false]);
  input.design.revision++;
  assert.throws(()=>build('preflight',input),/Stale/);
  input.design.revision--;
  input.tests[0].actions.shift();
  assert.throws(()=>build('preflight',input),/Illegal/);
});

test('player replay and compare-before-edit keep placed objects or reject',()=>{
  const input=sample('graybox'),out=build('graybox',input);
  const route=out['routes.json'];
  assert.equal(route.runs[0].visits['1,2'],2);
  input.routes.push({player:'runner',steps:route.shortest.slice(1)});
  input.edits.push({at:[4,1],expected:'#',value:'.'});
  const next=build('graybox',input);
  assert.deepEqual(next['layout.json'].objects,input.objects);
  assert.ok(next['routes.json'].runs[1].finished);
  assert.notEqual(next['routes.json'].layout,route.layout);
  input.edits.push({at:[2,2],expected:'.',value:'#'});
  assert.throws(()=>build('graybox',input),/hand placement/);
  input.edits.pop();
  input.edits.push(input.edits[0]);
  assert.throws(()=>build('graybox',input),/Stale/);
});

test('old gear upgrades once, skill dependencies and socket restrictions hold',()=>{
  const input=sample('loadout'),out=build('loadout',input);
  assert.equal(out['saves.json'][0].worn[0].item,'foil');
  assert.equal(out['fighters.json'][0].attack,24);
  assert.deepEqual(build('loadout',{...input,saves:out['saves.json']}),out);
  input.saves[0].learned.shift();
  assert.throws(()=>build('loadout',input),/Locked/);
  input.saves[0].learned=[];
  input.saves[0].worn[0].mods.push('ember');
  assert.throws(()=>build('loadout',input),/socket/);
});

test('loadout feeds paired trials, replay and non-dominated tradeoffs',()=>{
  const input=sample('loadout');
  const jobs=[{tool:'balance',from:{fighters:'loadout/fighters.json'}},{tool:'loadout',input}];
  const first=host.compose({jobs});
  assert.equal(host.compose(first.recipe).digest,first.digest);
  const report=build('balance',first.recipe.jobs[1].input);
  const {variants,battles}=report['comparison.json'];
  assert.equal(battles,4000);
  assert.ok(variants[0].metrics.worstGap>.45);
  assert.ok(variants[2].metrics.worstGap<.04&&variants[2].metrics.drawRate>.4);
  assert.deepEqual(variants[3].dominatedBy,['boost']);
  for(const r of report['replays.json'])assert.deepEqual(duel(r.left,r.right,r.seed),r.result);
  input.saves[0].worn=[];
  assert.equal(host.compose({jobs}).recipe.jobs[1].input.fighters[0].attack,14);
  jobs[1].from={saves:'balance/replays.json'};
  assert.throws(()=>host.compose({jobs}),/Cycle/);
  delete jobs[1].from;
  jobs[0].from.fighters='loadout/../saves.json';
  assert.throws(()=>host.compose({jobs}),/Invalid bundle link/);
});
