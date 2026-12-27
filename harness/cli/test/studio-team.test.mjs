import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {projectHost} from '../lib/project/index.mjs';
import {writeBundle,digest} from '../lib/project/production/common.mjs';
import {reimport} from '../lib/project/production/reimport.mjs';

const sample=name=>JSON.parse(fs.readFileSync(new URL('../lib/project/production/examples/'+name+'.json',import.meta.url)));
const host=projectHost();
function temp(t){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'ga-team-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  return file=>path.join(root,file);
}

test('reimport preserves independent artist property edits over two revisions and blocks divergence',t=>{
  const p=temp(t), input=sample('atelier');
  const build=name=>writeBundle(p(name),host.invoke('atelier','build',input));
  build('current');
  const name='actor_Finch.tscn';
  const file=p('current/'+name);
  const edited=fs.readFileSync(file,'utf8').replace('Vector2(-22,0)','Vector2(-25,0)');
  fs.writeFileSync(file,edited);
  for(let i=1;i<=2;i++){
    input.palette[0].color='#00000'+i;
    build('next'+i);
    execFileSync(process.execPath,[p('next'+i+'/reimport.mjs'),p(i===1?'current':'merge1'),p('next'+i),p('merge'+i)]);
    const output=fs.readFileSync(p('merge'+i+'/'+name),'utf8');
    assert.ok(output.includes('Vector2(-25,0)') && output.includes('Color(0,0,'+i/255));
    assert.equal(JSON.parse(fs.readFileSync(p('merge'+i+'/concepts.json'))).identities.Finch[0].sha256,digest(output));
  }
  input.actors[0].layers[0].points[0][0]=-23;
  build('conflict');
  assert.throws(()=>reimport(p('merge2'),p('conflict'),p('bad')),/Property conflict/);
  assert.ok(!fs.existsSync(p('bad')));
  assert.equal(fs.readFileSync(file,'utf8'),edited);
});

test('batch art validates polygons and preserves shared identities',()=>{
  const x=sample('atelier');
  x.actors=Array.from({length:100},(_,i)=>({...x.actors[0],name:'A'+i}));
  for(const s of x.scenes) s.cast=x.actors.map(({name},i)=>({actor:name,at:[i,0],scale:1}));
  const out=host.invoke('atelier','build',x);
  assert.equal(out.files.filter(f=>f.name.startsWith('actor_')).length,200);
  x.actors[0].layers[0].points=[[0,0],[12,12],[0,12],[12,0]];
  assert.throws(()=>host.invoke('atelier','build',x),/Crossed contour/);
});

import {checkout,integrate,vtt} from '../lib/project/production/translate.mjs';
test('translation deliveries survive unrelated edits and reject stale source and timing',()=>{
  const x=sample('languages'), es=checkout(x,'es');
  es.lines[1].text='Ya está.';
  x.locales[1].lines[1].text='已点亮。';
  const updated=integrate(x,es);
  assert.equal(updated.locales[1].lines[1].text,'已点亮。');
  assert.equal(updated.locales[2].lines[1].text,'Ya está.');
  assert.match(vtt(updated,'es',{name:'A<B'}),/00:00:00.000 --> 00:00:01.500\nA&lt;B/);
  assert.throws(()=>vtt(updated,'es',{}),/Missing variable/);
  x.cues[1].end=3;
  assert.throws(()=>integrate(x,es),/Stale/);
  x.cues[1].end=2.5;
  x.locales[0].lines[1].text='Revised';
  assert.throws(()=>integrate(x,es),/Stale/);
});
