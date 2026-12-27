// A shape-and-paint manifest for procedural or imported Three.js actors.
// Persistent keys use hierarchy order, not volatile Object3D UUIDs.
function fingerprint(attribute){
  if(!attribute)return null;
  let h=2166136261;
  for(const n of attribute.array){
    if(!Number.isFinite(n))throw Error('Nonfinite vertex');
    h=Math.imul(h^Math.round(n*1e5),16777619);
  }
  return (h>>>0).toString(16);
}

// Keep an exact snapshot while the preview owns this clone. Small sculpt edits
// can be below the tolerance of the cross-import identity fingerprint.
function geometryGuard(g){
  const attributes=()=>[g.index,...Object.values(g.attributes),...Object.values(g.morphAttributes).flat()];
  const layout=()=>JSON.stringify([Object.keys(g.attributes),Object.keys(g.morphAttributes),g.groups,g.drawRange,g.userData,g.morphTargetsRelative]);
  const before=layout(),attrs=attributes();
  const snapshots=attrs.map(a=>a&&[a.array.slice(),a.itemSize,a.normalized]);
  return ()=>{
    const current=attributes();
    return layout()===before && current.length===attrs.length && attrs.every((a,i)=>{
      if(a!==current[i])return false;
      if(!a)return true;
      const [values,size,normalized]=snapshots[i];
      return size===a.itemSize && normalized===a.normalized && values.length===a.array.length &&
        values.every((n,j)=>Object.is(n,a.array[j]));
    });
  };
}

function bindings(root){
  const meshes=new Map();
  function visit(node,key){
    if(node.isMesh){
      const g=node.geometry;
      const materials=[].concat(node.material);
      meshes.set(key,{node,record:{name:node.name,vertices:g.attributes.position.count,
        shape:fingerprint(g.attributes.position),indices:fingerprint(g.index),paint:fingerprint(g.attributes.color),
        materials:materials.map(m=>[m.type,m.color?.getHexString()??null,m.map?.name??null])}});
    }
    node.children.forEach((child,i)=>visit(child,key+'/'+i));
  }
  visit(root,'root');
  return meshes;
}

export function inspectCast(root){
  return Object.fromEntries([...bindings(root)].map(([key,{record}])=>[key,record]));
}

export function applyLook(T,root,approved,rules){
  const entries=bindings(root);
  const drift=Object.keys(approved).filter(k=>JSON.stringify(approved[k])!==JSON.stringify(entries.get(k)?.record));
  if(drift.length || entries.size!==Object.keys(approved).length)throw Error('Changed actor: '+drift.join(','));
  const palette=rules.map(({from,to,tolerance=.035})=>{
    if(![from,to].every(c=>/^#[0-9a-f]{6}$/i.test(c)) || !(tolerance>=0 && tolerance<.5))throw Error('Invalid palette rule');
    const a=new T.Color(from),b=new T.Color(to);
    return {a,b,tolerance,norm:a.r*a.r+a.g*a.g+a.b*a.b};
  });
  const swaps=[];
  let vertices=0;
  for(const [key,{node}] of entries){
    const original=node.geometry, colors=original.attributes.color;
    if(!colors)continue;
    let edit;
    for(let i=0;i<colors.count;i++){
      const x=colors.getX(i),y=colors.getY(i),z=colors.getZ(i);
      for(const {a,b,norm,tolerance} of palette){
        const shade=norm?(a.r*x+a.g*y+a.b*z)/norm:1;
        if(shade<.1 || shade>1.6 || Math.hypot(x-a.r*shade,y-a.g*shade,z-a.b*shade)>tolerance)continue;
        edit??=original.clone();
        edit.attributes.color.setXYZ(i,b.r*shade,b.g*shade,b.b*shade);
        vertices++;
        break;
      }
    }
    if(edit)swaps.push({key,node,original,edit,unchanged:geometryGuard(edit)});
  }
  if(!vertices)throw Error('No matching vertex paint');
  for(const s of swaps)s.node.geometry=s.edit;
  return {vertices,changed:swaps.map(s=>s.key),restore(){
    const conflicts=swaps.filter(s=>s.node.geometry!==s.edit || !s.unchanged());
    if(conflicts.length)throw Error('Artist changes: '+conflicts.map(s=>s.key).join(','));
    for(const s of swaps){s.node.geometry=s.original;s.edit.dispose();}
  }};
}
