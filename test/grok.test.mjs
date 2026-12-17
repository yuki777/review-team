import test from 'node:test';
import assert from 'node:assert/strict';
import { grok } from '../skills/review-team/scripts/grok.mjs';

test('Grok は packet だけなら全ツールを拒否し、クローンがあるときだけ読み取りを許可する', async () => {
  for (const repo of [null, '/tmp/review/src']) {
    const { args, cwd } = await grok.prepare({ model: 'grok-4.7', effort: 'xhigh', workDir: '/work', promptPath: '/prompt', repo });
    const value = flag => args[args.indexOf(flag) + 1];
    assert.equal(cwd, '/work');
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

const result = { type: 'result', subtype: 'success', is_error: false, stop_reason: 'end_turn', result: 'レビュー本文' };
function parse(events, exitCode = 0) {
  return grok.parse({ stdout: events.map(event => JSON.stringify(event)).join('\n'), stderr: '', exitCode });
}

test('Grok の実行モデルは init の要求値を除き、応答のメタデータから記録する', () => {
  assert.deepEqual(parse([{ type: 'system', subtype: 'init', model: 'requested' },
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
