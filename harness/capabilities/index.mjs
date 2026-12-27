import {createHost} from '../cli/lib/project/core/index.mjs';
import {plugins,workflows,describe} from './registry.mjs';
export {openGodot} from '../cli/lib/project/native/index.mjs';
export {openUnity} from '../cli/lib/project/unity/index.mjs';
export {openUnreal} from '../cli/lib/project/unreal/index.mjs';

export function projectHost(options = {}) {
  const host = createHost({ plugins, ...options });
  if (options.plugins) return host;
  return { ...host, discover() {
    const result = host.discover();
    result.creation=describe();
    const tools=workflows;
    for (const m of result.modules) if (tools[m.slot]) {
      m.commands = tools[m.slot].map(action => ({ command:'production ' + action, version:'1.0.0', trusted:!['balance','simulate'].includes(action) }));
    }
    return result;
  } };
}
