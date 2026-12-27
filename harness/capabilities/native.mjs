import fs from 'node:fs';
import path from 'node:path';
import {atomic,file,snapshot,store} from '../cli/lib/project/core/files.mjs';
import {digest,requireThat} from '../cli/lib/project/core/contracts.mjs';
import {select,positiveBrief} from './compose.mjs';
import {godot,unity,unrealTypes} from './native-runtime.mjs';

const tools=['dynamics','director','weather','atelier'];
const engines={godot:['','.gd'],unity:['Assets','.cs'],unreal:['Source','.cpp']};
function* walk(root,dir,ext){
  const here=path.join(root,dir);
  if(!fs.existsSync(here)||!fs.lstatSync(here).isDirectory())return;
  for(const item of fs.readdirSync(here,{withFileTypes:true})){
    if(/^(?:\.|Editor$|Tests?$|addons$|Plugins$|ThirdParty$|node_modules$|Intermediate$)/i.test(item.name))continue;
    const name=path.posix.join(dir,item.name);
    if(item.isDirectory())yield* walk(root,name,ext);
    if(item.isFile()&&name.endsWith(ext))yield name;
  }
}
function mask(text,gd=false){
  const pattern=gd?/"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|#[^\n]*/g:
    /\/\/[^\n]*|\/\*[\s\S]*?\*\/|@"(?:""|[^"])*"|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g;
  return text.replace(pattern,s=>s.replace(/[^\n\r]/g,' '));
}
function gdPlan(text,jobs){
  const src=mask(text,true);
  const actor=src.match(/^extends[ \t]+(CharacterBody3D|RigidBody3D|Node3D)\b/m)?.[1];
  if(!actor||src.includes('_ga_native_apply'))return;
  const ready=/^func _ready\([ \t]*\)[ \t]*(?:->[ \t]*void)?[ \t]*:[ \t]*\r?\n/m.exec(src);
  if(!ready&&(!/^func _physics_process\(/m.test(src)||/^func _ready\(/m.test(src)))return;
  const at=ready?.index+ready?.[0].length;
  const indent=(ready?src.slice(at):src).match(/^([ \t]+)\S/m)?.[1];
  if(!indent)return;
  const active=jobs.filter(j=>actor!=='Node3D'||!['dynamics','atelier'].includes(j));
  if(!active.length)return;
  const {call,tail}=godot(actor,active,indent,!!ready);
  return {hook:'_ready',sites:active.map(tool=>({tool,ref:{director:'viewport',weather:'current_scene',atelier:'child meshes'}[tool]||actor})),
    edits:[...(ready?[[at,call]]:[]),[text.length,tail]]};
}
function closing(src,start){
  let depth=1;
  for(let i=start;i<src.length;i++){
    if(src[i]==='{')depth++;
    if(src[i]==='}'&&!--depth)return i;
  }
  return -1;
}
const csTypes={Camera:'director',Rigidbody:'dynamics',Light:'weather',MeshRenderer:'atelier',SkinnedMeshRenderer:'atelier',SpriteRenderer:'atelier'};
function csPlan(src,jobs){
  const classes=[...src.matchAll(/\bclass\s+\w+\s*:\s*(?:UnityEngine\.)?MonoBehaviour\b[^{}]*\{/g)];
  if(classes.length!==1)return;
  const start=classes[0].index+classes[0][0].length;
  const end=closing(src,start);
  const scope=src.slice(start,end);
  const method=/\b(?:void|IEnumerator)\s+Start\s*\(\s*\)\s*\{/.exec(scope)||
    /\bvoid\s+Awake\s*\(\s*\)\s*\{/.exec(scope);
  if(!method||end<0)return;
  const begin=start+method.index+method[0].length;
  const stop=closing(src,begin);
  if(stop<0||stop>=end)return;
  const body=src.slice(begin,stop);
  const at=begin+(body.search(/^[ \t]*(?:while\s*\(true\)|yield\b)/m)<0?body.length:
    body.search(/^[ \t]*(?:while\s*\(true\)|yield\b)/m));
  const prefix=src.slice(begin,at);
  if((prefix.match(/{/g)||[]).length!==(prefix.match(/}/g)||[]).length||/\b(?:return|yield)\b/.test(prefix))return;
  const sites=[];
  for(const [type,tool] of Object.entries(csTypes)){
    if(!jobs.includes(tool)||sites.some(s=>s.tool===tool))continue;
    const field=new RegExp('(?:^|[;{}\\n])\\s*(?:\\[[^\\n]+?\\]\\s*)?(?:(?:private|protected|public|internal|readonly)\\s+)*(?:UnityEngine\\.)?'+type+'\\s+(\\w+)\\s*[;=,]','g');
    const refs=[...scope.matchAll(field)].filter(m=>{
      const prior=scope.slice(0,m.index+1);
      return (prior.match(/{/g)||[]).length===(prior.match(/}/g)||[]).length;
    });
    const local=new RegExp('\\bvar\\s+(\\w+)\\s*=\\s*[^;{}]*\\b(?:AddComponent|GetComponent)<'+type+'>\\s*\\(').exec(prefix);
    const ref=refs.length===1?'this.'+refs[0][1]:!refs.length&&local&&!prefix.slice(0,local.index).includes('{')?local[1]:null;
    if(ref)sites.push({tool,ref});
  }
  if(sites.length)return {hook:method[0].includes('Start')?'Start':'Awake',sites,
    edits:[[at,'\n    '+sites.map(s=>unity(s.tool,s.ref)).join('\n    ')+'\n    ']]};
}
function uePlan(src,header,jobs){
  const matches=[...src.matchAll(/\bvoid\s+(A\w+)::BeginPlay\s*\(\s*\)\s*\{/g)];
  if(matches.length!==1)return;
  const m=matches[0], begin=m.index+m[0].length, at=closing(src,begin);
  const body=src.slice(begin,at);
  if(at<0||!body.includes('Super::BeginPlay(')||/\breturn\b/.test(body))return;
  const decl=new RegExp('class\\s+(?:\\w+_API\\s+)?'+m[1]+'\\b[^;{}]*\\{').exec(header);
  if(!decl)return;
  const start=decl.index+decl[0].length;
  const fields=header.slice(start,closing(header,start));
  const sites=[],includes=new Set(),lines=[];
  for(const [type,[tool,include,call]] of Object.entries(unrealTypes)){
    if(!jobs.includes(tool))continue;
    const refs=[...fields.matchAll(new RegExp('(?:TObjectPtr\\s*<\\s*(?:class\\s+)?'+type+'\\s*>|\\b'+type+'\\s*\\*)\\s*(\\w+)\\s*[;=]','g'))];
    if(refs.length!==1)continue;
    const ref='this->'+refs[0][1];
    sites.push({tool,ref});
    includes.add('#include "'+include+'"');
    lines.push('if (IsValid('+ref+')) { '+ref+'->'+call+'; }');
  }
  if(sites.length)return {hook:m[1]+'::BeginPlay',sites,edits:[[at,'\n    '+lines.join('\n    ')+'\n'],
    [src.indexOf('\n',src.search(/^\s*#include/m))+1,[...includes].join('\n')+'\n']]};
}

export function nativeBind(root,args={}){
  const entries=fs.readdirSync(root);
  const kinds=[entries.includes('project.godot')&&'godot',
    entries.includes('Assets')&&entries.includes('ProjectSettings')&&'unity',
    entries.some(n=>n.endsWith('.uproject'))&&'unreal'].filter(Boolean);
  if(!kinds.length)return null;
  requireThat(kinds.length===1&&!args.api,'Choose one native project root without --api');
  const engine=kinds[0];
  const db=store(root,process.env.GA_PROJECT_DATA);
  const record=path.join(db.folder,'native-binding.json');
  return db.locked(()=>{
    if(fs.existsSync(record)){
      const saved=JSON.parse(fs.readFileSync(record,'utf8'));
      const {name,before,after,report}=saved;
      const now=snapshot(root,name);
      requireThat(now.digest===after||now.digest===digest(before),'Source changed, preserving edits in '+name,4);
      if(args.undo){
        if(now.digest===after)atomic(file(root,name),before,now.mode,()=>check(root,name,now.digest));
        fs.unlinkSync(record);
        return {...report,state:'disabled'};
      }
      if(now.digest===after){
        requireThat((!args.source||args.source===name)&&(!args.brief||args.brief===saved.brief),'Undo previous binding first');
        return {...report,state:'linked'};
      }
    }
    requireThat(!args.undo,'No native binding to undo');
    const wanted=args.brief?select(args.brief).jobs.map(j=>j.tool):tools.slice();
    if(args.brief&&/镜头|camera/i.test(positiveBrief(args.brief)))wanted.push('director');
    const jobs=tools.filter(t=>wanted.includes(t));
    requireThat(jobs.length,'Specify 3D physics, camera, lighting or palette');
    const [dir,ext]=engines[engine];
    const paths=[...walk(root,dir,ext)].sort();
    const headers=engine==='unreal'?[...walk(root,dir,'.h')]:[];
    const choices=[];
    for(const name of paths){
      if(args.source&&args.source!==name)continue;
      if(fs.statSync(file(root,name)).size>2097152)continue;
      const src=snapshot(root,name),text=src.bytes.toString();
      if(!Buffer.from(text).equals(src.bytes)||text.includes('GA_NATIVE'))continue;
      let plan,dependency;
      if(engine==='godot')plan=gdPlan(text,jobs);
      if(engine==='unity')plan=csPlan(mask(text),jobs);
      if(engine==='unreal'){
        const matches=headers.filter(h=>path.basename(h)===path.basename(name,'.cpp')+'.h');
        if(matches.length!==1)continue;
        dependency=snapshot(root,matches[0]);
        plan=uePlan(mask(text),mask(dependency.bytes.toString()),jobs);
      }
      if(plan)choices.push({name,plan,dependency,hash:src.digest});
    }
    const candidates=choices.map(({name,plan,dependency})=>({source:name,hook:plan.hook,sites:plan.sites,header:dependency?.path,
      unmatched:jobs.filter(tool=>!plan.sites.some(s=>s.tool===tool))}));
    if(choices.length!==1){
      const action=choices.length?'Choose --source from '+choices.map(c=>c.name).join(', '):'No supported native lifecycle and component pair';
      requireThat(args.preview,action);
      return {engine,state:'pending',candidates,action};
    }
    const {name,plan,dependency,hash}=choices[0];
    const src=snapshot(root,name),before=src.bytes.toString();
    requireThat(src.digest===hash,'Source changed during discovery');
    let output=before;
    for(const [at,value] of plan.edits.sort((a,b)=>b[0]-a[0])){
      output=output.slice(0,at)+value.replaceAll('\n',before.includes('\r\n')?'\r\n':'\n')+output.slice(at);
    }
    const report={engine,...candidates[0],verification:'source-only'};
    if(args.preview)return {...report,state:'preview',insertions:plan.edits.map(([at,code])=>({line:before.slice(0,at).split('\n').length,code}))};
    atomic(record,JSON.stringify({name,before,after:digest(output),brief:args.brief,report}));
    atomic(file(root,name),output,src.mode,()=>{
      check(root,name,hash);
      if(dependency)check(root,dependency.path,dependency.digest);
    });
    return {...report,state:'linked'};
  });
}
function check(root,name,hash){
  requireThat(snapshot(root,name).digest===hash,'Source changed: '+name,4);
}
