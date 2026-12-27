import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';

const hash = data => createHash('sha256').update(data).digest('hex');
const read = file => JSON.parse(fs.readFileSync(file,'utf8'));
const write = (file,text) => fs.writeFileSync(file,text,{flag:'wx'});
const valid = (condition,message) => { if(!condition) throw Error(message); };
const safe = value => typeof value==='string' && /^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(value);

export function order(assets) {
  valid(Array.isArray(assets) && assets.length>0,'Empty graph');
  const pending = new Map(), consumers = new Map(), queue = [], names = new Set();
  for(const a of assets) {
    valid(safe(a.name) && !names.has(a.name.toLowerCase()),'Invalid or duplicate name '+a.name);
    names.add(a.name.toLowerCase());
    valid(typeof a.path==='string' && a.path.split('/').every(p=>p && !/^\.|[\\:\0]/.test(p)),'Unsafe source path');
    valid(Array.isArray(a.deps) && new Set(a.deps).size===a.deps.length,'Invalid dependencies');
    pending.set(a,a.deps.length);
    consumers.set(a.name,[]);
    if(!a.deps.length) queue.push(a);
  }
  for(const a of assets) for(const d of a.deps) {
    valid(consumers.has(d),'Missing dependency '+d);
    consumers.get(d).push(a);
  }
  for(const a of queue) for(const b of consumers.get(a.name)) {
    pending.set(b,pending.get(b)-1);
    if(!pending.get(b)) queue.push(b);
  }
  valid(queue.length===assets.length,'Dependency cycle');
  return queue;
}

function source(root,relative) {
  for(const part of relative.split('/')) {
    root=path.join(root,part);
    valid(!fs.lstatSync(root).isSymbolicLink(),'Symlink '+relative);
  }
  valid(fs.statSync(root).isFile(),'Expected regular asset');
  return fs.readFileSync(root);
}

export function compile(manifest,root,out,previous) {
  const {version,targets,assets}=manifest;
  valid(version===2 && Array.isArray(targets) && targets.length && new Set(targets).size===targets.length &&
    targets.every(t=>['web','godot'].includes(t)),'Invalid version or target');
  const sorted=order(assets);
  const cache=previous ? read(path.join(previous,'cache.json')) : {};
  const next=Object.create(null), changed=[], reused=[], parts=[];
  fs.mkdirSync(out);
  for(const a of sorted) {
    const bytes=source(root,a.path);
    const deps=a.deps.map(d=>[d,next[d].key]);
    const key=hash(JSON.stringify([2,a.name,a.path,hash(bytes),deps]));
    let part;
    if(Object.hasOwn(cache,a.name) && cache[a.name].key===key) {
      part=source(previous,a.name+'.part').toString('utf8');
      valid(hash(part)===cache[a.name].digest,'Damaged cache '+a.name);
      reused.push(a.name);
    } else {
      const isJson=a.path.endsWith('.json');
      const data=isJson ? JSON.parse(bytes.toString('utf8')) : bytes.toString('base64');
      part=JSON.stringify({name:a.name,path:a.path,deps,key,encoding:isJson?'json':'base64',data});
      changed.push(a.name);
    }
    next[a.name]={key,digest:hash(part)};
    write(path.join(out,a.name+'.part'),part);
    parts.push(part);
  }
  const payload='['+parts.join(',')+']';
  if(targets.includes('web')) write(path.join(out,'assets.mjs'),'export default JSON.parse('+JSON.stringify(payload)+');\n');
  if(targets.includes('godot')) {
    write(path.join(out,'assets.json'),payload);
    write(path.join(out,'assets.gd'),`extends RefCounted
static func unpack():
	var table = {}
	var file = load_asset_path()
	for item in JSON.parse_string(FileAccess.get_file_as_string(file)):
		table[item.name] = item.data if item.encoding=="json" else Marshalls.base64_to_raw(item.data)
	return table
static func load_asset_path():
	return (new().get_script().resource_path.get_base_dir()+"/assets.json")
`);
  }
  write(path.join(out,'cache.json'),JSON.stringify(next));
  const report={changed,reused,removed:Object.keys(cache).filter(k=>!Object.hasOwn(next,k)),digest:hash(payload)};
  write(path.join(out,'report.json'),JSON.stringify(report));
  return report;
}

// Migration always targets a new file. The original bytes stay available for rollback.
export function migrate(from,to) {
  const bytes=fs.readFileSync(from), old=JSON.parse(bytes);
  valid(old.version===1 && Array.isArray(old.files),'Expected v1 files');
  const assets=old.files.map(({id,file,requires})=>({name:id,path:file,deps:requires}));
  order(assets);
  const upgraded=JSON.stringify({version:2,targets:['web','godot'],assets},null,2);
  write(to+'.rollback',JSON.stringify({before:bytes.toString('base64'),after:hash(upgraded),original:hash(bytes)}));
  write(to,upgraded);
}
export function rollback(from,to) {
  const receipt=read(from+'.rollback'), bytes=Buffer.from(receipt.before,'base64');
  valid(hash(fs.readFileSync(from))===receipt.after && hash(bytes)===receipt.original,'Migration edited');
  write(to,bytes);
}

if(process.argv[1] && fs.existsSync(process.argv[1]) && fs.realpathSync(process.argv[1])===fileURLToPath(import.meta.url)){
  const [op,file,out,previous]=process.argv.slice(2);
  if(op==='migrate') migrate(file,out);
  else if(op==='rollback') rollback(file,out);
  else if(op==='build') {
    const result=compile(read(new URL('./manifest.json',import.meta.url)),file,out,previous);
    console.log(JSON.stringify(result));
  } else throw Error('Use build ROOT OUT [PREVIOUS], migrate V1 NEW or rollback NEW RESTORED');
}
