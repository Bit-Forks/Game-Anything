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

import os from 'node:os';
import path from 'node:path';
import {sync} from '../lib/project/production/sync.mjs';
import {verify} from '../lib/project/production/ugc-check.mjs';
import {replay} from '../lib/project/production/spectate.mjs';
import {recall} from '../lib/project/production/evolve.mjs';

test('moderated remix, rollback, tamper detection and withdrawal',()=>{
  const input=sample('ugc');
  const linked=host.compose({jobs:[{tool:'ugc',from:{layout:'graybox/layout.json'}},{tool:'graybox'}]});
  assert.deepEqual(linked.recipe.jobs[1].input.layout,input.layout);
  const out=build('ugc',input),release=out['release.json'],manifest=out['manifest.json'];
  assert.equal(release.version,2);
  assert.deepEqual(release.credits,['Lee','Sam']);
  assert.equal(verify(manifest,release).tiles[1][4],'.');
  release.credits.pop();
  assert.throws(()=>verify(manifest,release),/mismatch/);
  input.events.push({action:'withdraw',actor:'Kai',version:2,note:'Author request',changes:[]});
  assert.ok(!build('ugc',input)['release.json']);
  input.events[5].actor='Sam';
  assert.throws(()=>build('ugc',input),/Independent/);
  input.events.splice(5,1);
  assert.throws(()=>build('ugc',input),/approval/);
});

test('ranked queue, season resets and spectator stream match tournament replays',()=>{
  const input=sample('league'),out=build('league',input);
  const archive=out['seasons.json'].archive;
  assert.deepEqual(archive.map(s=>s.champion),['Ash','Bea']);
  assert.ok(archive[1].opening[0].rating<archive[0].standings[0].rating);
  for(const [i,game] of out['matches.json'].entries())
    assert.deepEqual(replay(game),out['spectators.json'][i].frames);
  input.seasons[1].games.pop();
  assert.deepEqual(build('league',input)['seasons.json'].pending.pair,['Ash','Bea']);
  input.seasons[0].games[0].events[1].tick=1;
  assert.throws(()=>build('league',input),/score event/);
});

test('incomplete follow-up and nonrandom arms stay descriptive',()=>{
  const input=sample('study'),report=build('study',input)['study.json'];
  assert.equal(report.overall.difference,.5);
  assert.ok(Math.abs(report.inference.twoSidedP-0.0697785187)<1e-9);
  assert.equal(report.segments.length,4);
  input.outcomes[0].days=4;
  assert.equal(build('study',input)['study.json'].inference,null);
  input.outcomes[0].days=7;
  input.outcomes[0].arm='B';
  assert.throws(()=>build('study',input),/drift/);
  input.mode='observational';
  assert.equal(build('study',input)['study.json'].inference,null);
});

test('save and resume reproduce long-term decisions with no duplicate event',()=>{
  const input=sample('society');
  const expected=build('society',input)['snapshot.json'];
  for(const until of [2,5,10]){
    const snapshot=build('society',{...input,until})['snapshot.json'];
    assert.deepEqual(build('society',{...input,snapshot,events:[]})['snapshot.json'],expected);
    assert.throws(()=>build('society',{...input,snapshot,events:[{...input.events[0],tick:11}]}),/duplicate/);
  }
  const memory=recall(expected,'Eddy','Piper');
  assert.equal(memory.trust,55);
  assert.equal(memory.memories[0].kind,'rescue');
  assert.equal(build('society',{...input,events:[]})['snapshot.json'].world.stock,0);
});

test('typed exports, cross-directory update, rollback, and edit conflicts',t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'ga-tables-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const out=path.join(root,'out'),dirs=['web','unity','godot'].map(id=>path.join(root,id));
  for(const dir of dirs)fs.mkdirSync(dir);
  host.compose({jobs:[{tool:'tables'}]},{out});
  const folder=path.join(out,'tables');
  const files=dirs.map(d=>path.join(d,'ga-config.json'));
  sync(folder,0,1,dirs,true);
  assert.ok(!files.some(f=>fs.existsSync(f)));
  for(const [from,to] of [[0,1],[1,2],[2,1]]){
    sync(folder,from,to,dirs);
    for(const file of files)assert.equal(JSON.parse(fs.readFileSync(file)).tables[1].data[0].attack,to+5);
  }
  fs.writeFileSync(files[2],'hand edit');
  assert.throws(()=>sync(folder,1,2,dirs),/Conflict/);
  assert.equal(JSON.parse(fs.readFileSync(files[0])).revision,1);
  assert.equal(fs.readFileSync(files[2],'utf8'),'hand edit');
  const input=sample('tables');
  input.history[0].sheets[1].rows[0][1]='missing';
  assert.throws(()=>build('tables',input),/Gear!R2C2/);
});
