import { spawnSync } from 'node:child_process';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { grok } from '../skills/review-team/scripts/grok.mjs';

test('Grok は packet だけなら全ツールを拒否し、クローンがあるときだけ読み取りを許可する', async t => {
  for (const repo of [null, '/tmp/review/src']) {
    const workDir = await mkdtemp(join(tmpdir(), 'grok-test-'));
    t.after(() => rm(workDir, { recursive: true, force: true }));
    const { args, cwd } = await grok.prepare({ model: 'grok-4.7', effort: 'xhigh', workDir, prompt: '資料', repo });
    const value = flag => args[args.indexOf(flag) + 1];
    assert.equal(cwd, workDir);
    assert.equal(value('--prompt-file'), join(cwd, 'prompt.md'));
    assert.equal(await readFile(value('--prompt-file'), 'utf8'), '資料');
    const profile = value('--sandbox');
    if (repo) {
      assert.match(profile, /^review-team-[a-f0-9-]+$/);
      assert.equal(await readFile(join(cwd, '.grok', 'sandbox.toml'), 'utf8'),
        `[profiles.${profile}]\nextends = "minimal"\nread_only = ["${repo}"]\n`);
    } else assert.equal(profile, 'minimal');
    assert.equal(value('--model'), 'grok-4.7');
    assert.equal(value('--reasoning-effort'), 'xhigh');
    assert.equal(value('--permission-mode'), 'dontAsk');
    assert.equal(value('--tools'), repo ? 'Read,Grep,Glob' : 'Read');
    for (const flag of ['--no-memory', '--no-subagents', '--disable-web-search']) assert.ok(args.includes(flag));
    const rules = flag => args.filter((_, i) => args[i - 1] === flag);
    assert.deepEqual(rules('--allow'), repo ? [`Read(${repo}/**)`, `Grep(${repo}/**)`] : []);
    assert.deepEqual(rules('--deny'), repo ? ['Bash', 'Edit', 'Write', 'WebFetch', 'WebSearch', 'MCPTool'] : ['*']);
  }
});

test('macOS の Grok だけがクローンの有無を問わずシステムの git を呼ばない', async t => {
  const originalPath = process.env.PATH;
  for (const platform of ['darwin', 'linux']) {
    for (const repo of [null, '/tmp/review/src']) {
      const workDir = await mkdtemp(join(tmpdir(), 'grok path-'));
      t.after(() => rm(workDir, { recursive: true, force: true }));
      const { env } = await grok.prepare({ workDir, prompt: '資料', repo }, platform);
      assert.equal(process.env.PATH, originalPath);
      if (platform === 'linux') {
        assert.deepEqual(env, {});
        continue;
      }
      assert.equal(env.PATH, `${join(workDir, 'bin')}:${originalPath}`);
      const probe = spawnSync('git', ['--version'], { cwd: workDir, env, encoding: 'utf8' });
      assert.ifError(probe.error);
      assert.equal(probe.status, 1);
      assert.equal(probe.stdout + probe.stderr, '');
    }
  }
});

const init = { type: 'system', subtype: 'init', model: 'requested', permissionMode: 'dontAsk', tools: ['read_file', 'search_tool', 'use_tool'] };
const result = { type: 'result', subtype: 'success', is_error: false, stop_reason: 'end_turn', result: 'レビュー本文' };
function parse(events, exitCode = 0, repo = null) {
  return grok.parse({ stdout: events.map(event => JSON.stringify(event)).join('\n'), stderr: '', exitCode }, repo);
}

test('Grok の実行モデルは init の要求値を除き、応答のメタデータから記録する', () => {
  assert.deepEqual(parse([init,
    { type: 'assistant', message: { model: 'grok-4.7' } }, { ...result, modelUsage: { 'grok-4.7': {} } }]),
  { text: result.result, actualModels: ['grok-4.7'], error: null });
});

test('Grok が中断・失敗したときや結果が壊れているときは本文を採用しない', () => {
  for (const events of [[], [null], [result, {}], [{ ...result, stop_reason: 'max_tokens' }], [{ ...result, result: ' ' }]]) {
    assert.equal(parse(events).error.kind, 'error');
  }
  assert.equal(parse([result], 1).error.kind, 'error');
  assert.equal(parse([{ ...result, is_error: true, errors: ['Please run grok login first'] }]).error.kind, 'auth_error');
});

test('Grok の権限やツールが想定外なら正常終了しても本文を破棄する', () => {
  const repoInit = { ...init, tools: [...init.tools, 'grep', 'list_dir', 'glob'] };
  assert.equal(parse([repoInit, result], 0, '/repo').error, null);
  for (const events of [[], [repoInit], [{ ...init, tools: null }], [{ ...init, permissionMode: 'auto' }],
    [init, { ...init, tools: ['run_terminal_command'] }]]) {
    const parsed = parse([...events, result]);
    assert.equal(parsed.error.kind, 'sandbox_error');
    assert.equal(parsed.text, '');
  }
});

test('Grok のエラーイベントを分類して理由を残す', () => {
  const message = 'Please run grok login first';
  assert.deepEqual(parse([{ type: 'error', message }], 1).error, { kind: 'auth_error', message });
});
