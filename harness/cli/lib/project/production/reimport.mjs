// Keep the generated baseline separate from the artist's version across revisions.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';

const hash=s=>createHash('sha256').update(s).digest('hex');
const read=(dir,file)=>{
  const src=path.join(dir,file);
  if(!fs.lstatSync(src).isFile()) throw Error('Expected regular file '+src);
  return fs.readFileSync(src,'utf8');
};
function split(text) {
  const map=new Map();
  let section='header', ordinal=0;
  for(const line of text.split('\n')){
    if(line.startsWith('[')){section=line;ordinal=0;}
    const prop=line.match(/^([\w/]+) = /);
    const key=section+' '+(prop?.[1]??'#'+ordinal++);
    if(map.has(key)) throw Error('Ambiguous property '+key);
    map.set(key,line);
  }
  return map;
}

function merge(file,base,local,next,edits){
  if(local===base || local===next) return next;
  edits.push(file);
  if(next===base) return local;
  if(!base || !next || !local) throw Error('Add/delete conflict '+file);
  const [a,b,c]=[base,local,next].map(split);
  // A node reorder can change painter's order. Require explicit reconciliation.
  if(JSON.stringify([...a.keys()])!==JSON.stringify([...b.keys()]) ||
     JSON.stringify([...a.keys()])!==JSON.stringify([...c.keys()])) throw Error('Structure conflict '+file);
  return [...c].map(([key,value])=>{
    if(a.get(key)===b.get(key)) return value;
    if(a.get(key)!==value && value!==b.get(key)) throw Error('Property conflict '+file+' '+key);
    return b.get(key);
  }).join('\n');
}

export function reimport(current,generated,out){
  const baseline=dir=>{
    const table=JSON.parse(read(dir,'baseline.json'));
    for(const [name,value] of Object.entries(table)){
      if(!/^(actor|stage)_[A-Za-z0-9_-]+\.tscn$/.test(name) || typeof value!=='string')
        throw Error('Invalid baseline');
    }
    return table;
  };
  const a=baseline(current), b=baseline(generated), edits=[], files=new Map();
  for(const name of new Set([...Object.keys(a),...Object.keys(b)])){
    if(b[name]!==undefined && read(generated,name)!==b[name]) throw Error('Edited candidate '+name);
    const local=fs.existsSync(path.join(current,name))?read(current,name):undefined;
    if(local===undefined && a[name]!==undefined && b[name]!==undefined) throw Error('Deleted locally '+name);
    const merged=merge(name,a[name],local,b[name],edits);
    if(merged!==undefined) files.set(name,merged);
  }
  const concepts=JSON.parse(read(generated,'concepts.json'));
  for(const variants of Object.values(concepts.identities))
    for(const v of variants) v.sha256=hash(files.get(v.file));
  files.set('concepts.json',JSON.stringify(concepts,null,2));
  files.set('baseline.json',JSON.stringify(b));
  files.set('reimport.mjs',fs.readFileSync(fileURLToPath(import.meta.url),'utf8'));
  const report={edits,removed:Object.keys(a).filter(k=>!Object.hasOwn(b,k)),scenes:files.size-3};
  files.set('merge.json',JSON.stringify(report,null,2));
  fs.mkdirSync(out);
  for(const [name,value] of files) fs.writeFileSync(path.join(out,name),value,{flag:'wx'});
  return report;
}
if(process.argv[1] && fs.existsSync(process.argv[1]) && fs.realpathSync(process.argv[1])===fileURLToPath(import.meta.url))
  console.log(JSON.stringify(reimport(...process.argv.slice(2))));
