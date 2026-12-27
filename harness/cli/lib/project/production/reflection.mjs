// Reuse the last planar reflection only while the camera, target and view agree.
export function reflectionBudget(renderer,{stride=3,positionTolerance=.08,angleTolerance=.012}={}){
  if(!Number.isInteger(stride)||stride<1||positionTolerance<0||angleTolerance<0)throw Error('Invalid reflection budget');
  const stats={draws:0,reused:0,calls:0};
  let last,age=0,low=false;
  return {stats,
    quality(reduced){low=!!reduced;last=null;},
    invalidate(){last=null;},
    draw(camera,key,render){
      const gl=renderer.getContext();
      const signature=[key,gl.drawingBufferWidth,gl.drawingBufferHeight,...camera.projectionMatrix.elements].join('/');
      if(low && last && age<stride-1 && last.signature===signature &&
         camera.position.distanceTo(last.position)<positionTolerance &&
         camera.quaternion.angleTo(last.q)<angleTolerance){
        age++;stats.reused++;return 0;
      }
      const target=renderer.getRenderTarget();
      let calls;
      try{calls=render();}catch(e){last=null;throw e;}
      finally{renderer.setRenderTarget(target);}
      last={signature,position:camera.position.clone(),q:camera.quaternion.clone()};
      stats.draws++;stats.calls+=calls||0;age=0;
      return calls;
    }
  };
}

// Patch a dedicated Three.js shader before compilation, retaining the original for rollback.
export function atmosphere(T,mesh,{color='#617888',density=.01}={}){
  if(!Number.isFinite(density)||density<0 || !/^#[0-9a-f]{6}$/i.test(color))throw Error('Invalid atmosphere');
  const original=mesh.material,marker='#include <colorspace_fragment>';
  if(!original?.isShaderMaterial || !original.fragmentShader.includes(marker) ||
     !/varying\s+vec3\s+wp\s*;/.test(original.fragmentShader))throw Error('Expected world position wp and output transform');
  // ShaderMaterial.copy clones render-target textures. Keep the live sampler instead.
  const next=new T.ShaderMaterial();
  T.Material.prototype.copy.call(next,original);
  next.vertexShader=original.vertexShader;
  next.defines={...original.defines};
  for(const key of ['glslVersion','lights','fog','clipping','uniformsGroups','extensions','defaultAttributeValues'])
    next[key]=original[key];
  next.uniforms={...original.uniforms,gaFog:{value:new T.Color(color)},gaDensity:{value:density}};
  next.fragmentShader='uniform vec3 gaFog; uniform float gaDensity;\n'+original.fragmentShader.replace(marker,`
    float gaDistance = length(cameraPosition-wp);
    float gaHaze = (1.0-exp(-gaDistance*gaDensity))*exp(-max(wp.y,0.)*.08);
    gl_FragColor.rgb = mix(gl_FragColor.rgb,gaFog,gaHaze);
    ${marker}`);
  mesh.material=next;
  return {density(value){
    if(!(Number.isFinite(value)&&value>=0))throw Error('Invalid density');
    next.uniforms.gaDensity.value=value;
  },restore(){
    if(mesh.material!==next)throw Error('Material replaced externally');
    mesh.material=original;next.dispose();
  }};
}
