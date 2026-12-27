// Exercise the generated spatial opening unchanged, apart from test input and observation.
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {patch,runBrowser} from './browser.mjs';
const [destination,pkg='.']=process.argv.slice(2);
const root=path.resolve(destination),game=path.join(root,'game');
const status=JSON.parse(execFileSync(process.execPath,[path.resolve(pkg,'harness/cli/ga.mjs'),
  'start',root,'3D physics heavy rain palette mobile touch 60 fps audio','--mode','native','--again','--opening','spatial','--offline','--json']));
assert.equal(status.creationKit.state,'installed');
assert.ok(fs.readFileSync(path.join(game,'physics.mjs'),'utf8').includes('ga-tools/space.mjs'));
patch(game,'index.html','</html>',`<script type="module">
import {mobile,light} from './ga-tools/index.mjs';
const canvas=document.querySelector('canvas'),output=document.querySelector('output');
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
while(!canvas.dataset.motion)await pause(30);
const initial=canvas.dataset.motion;
const trace=[];
new MutationObserver(()=>trace.push(output.textContent)).observe(output,{childList:true});
canvas.dispatchEvent(new PointerEvent('pointerdown',{pointerId:8,pointerType:'touch',clientX:innerWidth/2,clientY:innerHeight*.34}));
for(let i=0;i<160&&!trace.includes('Out');i++)await pause(50);
const final=canvas.dataset.motion;
document.querySelector('#reset').click();
await window.report({initial,final,trace:trace.slice(0,6),reset:output.textContent,fps:mobile.fps,rain:light.rain});
</script></html>`);
const report=await runBrowser(game,'index.html',640,360,path.join(root,'check'));
assert.equal(report.fps,60);assert.equal(report.rain,1);
assert.notEqual(report.initial,report.final);
assert.ok(report.trace.some(s=>s.startsWith('Contact')));
assert.equal(report.reset,'Ready');
console.log(report);
