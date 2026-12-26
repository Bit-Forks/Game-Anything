import fs from 'node:fs';
import { modules } from './catalog.mjs';

export async function command({ _: [tool, action], input, dir, out, json, packet }) {
  try {
    if (!Object.hasOwn(modules, tool) || !modules[tool][0].split(' ').includes(action))
      throw Error('Unknown action for ' + tool);
    if (tool === 'backend' && out) throw Error('Read the foreground service URL from stdout');
    if (out && fs.existsSync(out)) throw Error('Choose an unused --out file');
    const data = input ? JSON.parse(fs.readFileSync(input, 'utf8')) : {};
    const { execute } = await import('./' + tool + '.mjs');
    const result = await execute(
      action,
      data,
      dir,
      packet ? JSON.parse(fs.readFileSync(packet, 'utf8')) : undefined,
    );
    const body = JSON.stringify(result, null, json ? 0 : 2) + '\n';
    if (out) fs.writeFileSync(out, body, { flag: 'wx', mode: 0o600 });
    else process.stdout.write(body);
    return 0;
  } catch (error) {
    console.error(JSON.stringify({ status: 'failed', message: error.message }));
    return 2;
  }
}
