import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { loadEnv } from '../lib/env.mjs';
import { execute as knowledge } from '../lib/workshop/knowledge.mjs';
import { execute as team } from '../lib/workshop/collab.mjs';
import { execute as ops } from '../lib/workshop/liveops.mjs';
import { serve } from '../lib/workshop/backend.mjs';
import { client } from '../lib/workshop/client.mjs';
import { choose, playGame, replayGame, execute as npc } from '../lib/workshop/npc.mjs';

const titles = {
  bridge: ['Brace each panel before you test the truck.', '先给每一格加上斜撑，再发车试桥。'],
  glider: ['Climb in rising air. Bring the glider home before dusk.', '借上升气流爬高，在日落前飞回机场。'],
  sorter: ['Save enough charge for the last truck.', '为最后一车留足电量。'],
  traffic: ['Time the lights to keep the morning queues moving.', '调整绿灯时长，让早高峰的车队动起来。'],
};
const read = (p) => JSON.parse(fs.readFileSync(p));
const write = (p, obj) => fs.writeFileSync(p, JSON.stringify(obj, null, 2) + '\n');
const copy = (src, dst) => {
  fs.mkdirSync(dst);
  for (const p of ['ga.json', 'game', 'LICENSE'])
    fs.cpSync(path.join(src, p), path.join(dst, p), { recursive: true });
};

function handoff(id, src, root) {
  const a = root + '/writer',
    b = root + '/developer';
  copy(src, a);
  copy(src, b);
  const assets = team('manifest', {}, a);
  const base = team('snapshot', assets, a);
  const en = 'game/i18n/en.json',
    zh = 'game/i18n/zh-CN.json';
  const change = (dir, file, subtitle) => write(dir + '/' + file, { ...read(dir + '/' + file), subtitle });
  const first = team('build', assets, b);
  change(a, en, titles[id][0]);
  const packet = team('send', assets, a, base);
  change(b, zh, titles[id][1]);
  assert.deepEqual(team('check', assets, b, packet).conflicts, []);
  assert.deepEqual(team('apply', assets, b, packet).written, [en]);
  const built = team('build', assets, b);
  assert.deepEqual(built.rebuilt.sort(), ['game/index.html', en, zh].sort());
  for (const [i, p] of [en, zh].entries())
    assert.equal(read(built.directory + '/' + p).subtitle, titles[id][i]);
  change(b, en, 'Manual edit');
  assert.throws(() => team('undo', assets, b, packet), /Conflict/);
  assert.equal(read(b + '/' + en).subtitle, 'Manual edit');
  fs.writeFileSync(b + '/' + en, '{');
  assert.throws(() => team('build', assets, b), /Invalid JSON/);
  assert.equal(read(b + '/.ga-workspace/latest.json').release, built.release);
  fs.copyFileSync(a + '/' + en, b + '/' + en);
  const recovered = team('build', assets, b);
  assert.equal(recovered.rebuilt.length, 0);
  write(root + '/manifest.json', assets);
  return {
    directory: recovered.directory,
    total: first.rebuilt.length,
    rebuilt: built.rebuilt,
    reused: built.reused.length,
  };
}
test('illegal advisor suggestions fall through without selecting hidden actions', () => {
  const tree = { selector: [{ advisor: true }, { idle: true }] };
  assert.equal(choose(tree, { legal: [{ id: 'wait', idle: true }] }, 'unlisted').action, 'wait');
  assert.throws(() => choose(tree, { legal: [] }, 'unlisted'), /No legal/);
});

for (const id of Object.keys(titles))
  test(
    id + ' production handoff, game actions, cloud resume, telemetry and paired control',
    { timeout: 90000 },
    async (t) => {
      const keep = process.env.GA_WORKSHOP_RESULTS;
      const root = keep ? path.resolve(keep, id) : fs.mkdtempSync(path.join(os.tmpdir(), 'ga-field-'));
      if (keep) fs.mkdirSync(root, { mode: 0o700 });
      else t.after(() => fs.rmSync(root, { recursive: true, force: true }));
      const src = fileURLToPath(new URL('../../../games/' + id + '/', import.meta.url));
      const build = handoff(id, src, root);
      const [card] = knowledge('find', { type: read(src + 'ga.json').genre, stage: 'playtest' }, src);
      assert.equal(card.id, id + '-session');
      write(root + '/recipe.json', card);
      const policy = await import(new URL('../../../games/' + id + '/agents/informed.mjs', import.meta.url));
      const env = await loadEnv(build.directory);
      t.after(() => env.close());
      const original = await loadEnv(src);
      t.after(() => original.close());
      assert.deepEqual(env.identity, original.identity);
      const db = root + '/private';
      const server = await serve(db);
      t.after(() => server.close());
      const credentials = { user: 'player', password: randomUUID() };
      const a = client(server.url),
        b = client(server.url);
      await a.call('register', credentials);
      await b.call('login', credentials);
      const rounds = [],
        seeds = keep ? [400000, 400001, 400002, 400003, 400004] : [400001];
      for (const seed of seeds) {
        const profile = knowledge('recipe', { id: card.id, seed }, build.directory);
        const variant = profile.tree;
        const options = {
          advisor: policy.act,
          at: '2026-12-25T13:00:00Z',
          id: id + '-' + seed,
          user: 'player-' + seed,
        };
        policy.reset?.();
        const control = playGame(original, { ...profile, tree: { advisor: true } }, options);
        policy.reset?.();
        const complete = playGame(env, profile, options);
        assert.ok(complete.verdict);
        policy.reset?.();
        const checkpoint = playGame(env, profile, {
          ...options,
          pauseAt: Math.max(1, Math.floor(complete.trace.length / 2)),
        });
        const slot = id + '-' + seed;
        assert.equal(checkpoint.schema, 'ga.checkpoint/1');
        await a.call('save', { slot, base: 0, data: checkpoint });
        await assert.rejects(b.call('save', { slot, base: 0, data: checkpoint }), /conflict/);
        const { data } = await b.call('load', { slot });
        policy.reset?.();
        const resumed = playGame(original, profile, { resume: data, advisor: policy.act });
        assert.deepEqual(resumed, complete);
        assert.equal(replayGame(env, JSON.parse(JSON.stringify(resumed))).verified, true);
        const board = id + '-' + seed;
        const leaders = await b.call('submit', { board, score: resumed.verdict.score });
        assert.equal(leaders.entries[0].best, resumed.verdict.score);
        const added = ops('ingest', resumed, db);
        assert.equal(added.added, resumed.events.length);
        assert.equal(ops('ingest', resumed, db).duplicates, added.added);
        if (seed === 400001) {
          write(root + '/controller.json', profile);
          write(root + '/session.json', resumed);
          await assert.rejects(npc('play', profile, src), /trusted-package/);
          const solo = playGame(env, profile);
          assert.equal(replayGame(env, solo).decisions, solo.trace.length);
          const partial = playGame(env, profile, { pauseAt: 1 });
          const mixed = playGame(original, profile, { resume: partial, advisor: policy.act });
          assert.equal(replayGame(env, mixed).decisions, mixed.trace.length);
          const wrongTask = structuredClone(partial);
          wrongTask.snapshot.task.seed++;
          assert.throws(() => playGame(env, profile, { resume: wrongTask }), /task mismatch/);
          const edited = knowledge('recipe', { id: card.id, seed }, build.directory);
          edited.tree.selector[0].sequence.length = 0;
          assert.deepEqual(knowledge('recipe', { id: card.id, seed }, build.directory), profile);
          assert.ok(profile.tree.selector[0].sequence.length);
          const altered = structuredClone(resumed);
          altered.trace[1].hash = 'changed';
          assert.throws(() => replayGame(env, altered), /decision 2/);
          assert.throws(
            () => playGame(env, { ...profile, tree: variant.selector[0] }, { resume: data }),
            /changed/,
          );
        }
        rounds.push({
          seed,
          control: control.verdict,
          result: resumed.verdict,
          decisions: resumed.trace.length,
          treeActions: resumed.trace.filter((row) => row.source !== 'advisor').length,
          changes: resumed.trace.filter((row) => row.action !== row.suggested).length,
          events: added.added,
          resume: data.trace.length,
        });
      }
      const session = read(root + '/session.json');
      const analytics = ops('report', { ...session, asOf: '2027-01-10T00:00:00Z' }, db);
      const funnel = analytics.segments[0].funnel;
      assert.equal(funnel[0].count, seeds.length);
      const summary = { id, build, rounds, analytics };
      write(root + '/result.json', summary);
      assert.equal(funnel.at(-1).count, rounds.filter((r) => r.result.success).length);
    },
  );
