import {nativeBind} from './native.mjs';
import {select,prepare,emit} from './compose.mjs';
import {createHost} from '../cli/lib/project/core/index.mjs';
import {plugins,workflows,describe} from './registry.mjs';
export {openGodot} from '../cli/lib/project/native/index.mjs';
export {openUnity} from '../cli/lib/project/unity/index.mjs';
export {openUnreal} from '../cli/lib/project/unreal/index.mjs';

export function projectHost(options = {}) {
  const host = createHost({ plugins, ...options });
  if (options.plugins) return host;
  return { ...host,
  bindNative(root,args={}){return nativeBind(root,{...args,dataDir:options.dataDir})},
  compose(request,{out}={}){
    const prepared=prepare(typeof request==='string'?select(request):request,host);
    if(out)emit(out,prepared);
    return {...prepared.summary,recipe:prepared.recipe};
  },
  discover() {
    const result = host.discover();
    result.creation=describe();
    result.nativeBinding={command:'project bind',engines:['godot','unity','unreal'],flags:['preview','brief','source','input','expect','undo']};
    const tools=workflows;
    for (const m of result.modules) if (tools[m.slot]) {
      m.commands = tools[m.slot].map(action => ({ command:'production ' + action, version:'1.0.0', trusted:!['balance','simulate'].includes(action) }));
    }
    return result;
  } };
}
