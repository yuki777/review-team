import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { chmod, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const runner = new URL('../skills/review-team/scripts/run-reviewers.mjs', import.meta.url).pathname;

async function setup({ cloneDelay = 0 } = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'review-team-test-'));
  const work = join(dir, 'work');
  const remote = join(dir, 'remote.git');
  const git = (...args) => execFileSync('git', ['-C', work, '-c', 'user.email=t@t', '-c', 'user.name=t', ...args], { encoding: 'utf8' }).trim();
  execFileSync('git', ['init', '-q', '-b', 'main', work]);
  await writeFile(join(work, 'lib.js'), 'base\n');
  git('add', '.');
  git('commit', '-qm', 'base');
  execFileSync('git', ['clone', '-q', '--bare', work, remote]);
  await writeFile(join(work, 'lib.js'), 'pr-head\n');
  git('commit', '-qam', 'change');
  const head = git('rev-parse', 'HEAD');
  git('push', '-q', remote, `HEAD:refs/pull/7/head`);
  const headFile = join(dir, 'head');
  await writeFile(headFile, head);

  const bin = join(dir, 'bin');
  await mkdir(bin);
  const ghLog = join(dir, 'gh.log');
  await writeFile(join(bin, 'gh'), `#!/bin/sh
echo "$*" >> "${ghLog}"
case "$*" in
  "pr view 7 "*) echo '{"number":7,"url":"https://example.test/acme/widget/pull/7","title":"PRのタイトル","body":"PRの本文","baseRefName":"main","headRefOid":"'"$(cat "${headFile}")"'"}' ;;
  "pr view https:"*) echo '{"headRefOid":"'"$(cat "${headFile}2" 2>/dev/null || cat "${headFile}")"'"}' ;;
  "pr diff "*) printf 'diff --git a/lib.js b/lib.js\\n-base\\n+pr-head\\n' ;;
  "repo clone "*) sleep ${cloneDelay}; git clone -q --no-checkout "${remote}" "$4" ;;
  *) exit 1 ;;
esac
`);
  await chmod(join(bin, 'gh'), 0o755);
  const report = join(dir, 'report');
  const cli = join(bin, 'claude');
  await writeFile(cli, `#!/bin/sh
[ "$1" = --version ] && { echo fake 1; exit 0; }
if [ "$*" = "auth status --json" ]; then
  echo auth >> "${dir}/calls"
  cat "${dir}/auth.json"
  exit $?
fi
while [ $# -gt 0 ]; do [ "$1" = --add-dir ] && clone="$2"; shift; done
if [ -f "$clone/prepared" ]; then
  [ ! -w "$clone/prepared" ] && cat "$clone/prepared" >> "${dir}/seen"
fi
cat "$clone/lib.js" > "${report}"
echo '{"type":"result","subtype":"success","is_error":false,"result":"指摘なし","modelUsage":{}}'
`);
  await chmod(cli, 0o755);

  const state = join(dir, 'state');
  const runWithLog = async (output, extraArgs = [], lead = cli) => {
    const child = spawn(process.execPath, [runner, '--pr', '7', '--output', join(dir, output), '--reviewer', 'claude:m', ...extraArgs], {
      stdio: ['ignore', 'ignore', 'pipe'], env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, HOME: dir, TMPDIR: dir, XDG_CONFIG_HOME: join(dir, 'config'), XDG_STATE_HOME: state,
        REVIEW_TEAM_CLAUDE_CLI: cli, REVIEW_TEAM_LEAD_CLI: lead },
    });
    let stderr = '';
    child.stderr.on('data', chunk => { stderr += chunk; });
    const code = await new Promise(resolve => child.on('close', resolve));
    return { code, stderr };
  };
  const run = async (...args) => (await runWithLog(...args)).code;
  const cache = join(state, 'review-team', 'repos', 'example.test', 'acme', 'widget');
  return { dir, head, headFile, git, remote, ghLog, report, cache, run, runWithLog };
}

test('PR 用に Claude の表示名だけを残し、認証状態を取得できなくてもレビューを続ける', async t => {
  const { dir, runWithLog } = await setup();
  t.after(() => rm(dir, { recursive: true, force: true }));
  for (const [name, auth, label] of [
    ['missing', null, null],
    ['invalid', '{', null],
    ...['free', 'pro', 'max'].map(subscriptionType =>
      [subscriptionType, JSON.stringify({ loggedIn: true, subscriptionType }), 'claude']),
    ['unknown', '{"loggedIn":true,"subscriptionType":"other"}', null],
    ['logged-out', '{"loggedIn":false,"subscriptionType":"team"}', null],
    ['team', '{"loggedIn":true,"subscriptionType":"team","email":"private@example.test"}', 'claude-team'],
  ]) {
    if (auth) await writeFile(join(dir, 'auth.json'), auth);
    const { code, stderr } = await runWithLog(name, ['--reviewer', 'claude:second']);
    assert.equal(code, 0, stderr);
    const raw = await readFile(join(dir, name, 'manifest.json'), 'utf8');
    assert.doesNotMatch(raw + stderr, /private@example/);
    const manifest = JSON.parse(raw);
    assert.deepEqual(manifest.claudeLabels, { lead: label, reviewer: label }, name);
    assert.deepEqual(manifest.reviewers.map(r => r.cli), ['claude', 'claude']);
  }
  assert.equal((await readFile(join(dir, 'calls'), 'utf8')).trim().split('\n').length, 8);
});

test('主担当とレビュアーが異なる Claude CLI を使う場合は表示名を分ける', async t => {
  const { dir, runWithLog } = await setup();
  t.after(() => rm(dir, { recursive: true, force: true }));
  const lead = join(dir, 'lead');
  await writeFile(lead, `#!/bin/sh
echo '{"loggedIn":true,"subscriptionType":"team"}'
`, { mode: 0o755 });
  await writeFile(join(dir, 'auth.json'), '{"loggedIn":true,"subscriptionType":"max"}');
  const { code, stderr } = await runWithLog('out', [], lead);
  assert.equal(code, 0, stderr);
  const manifest = JSON.parse(await readFile(join(dir, 'out', 'manifest.json'), 'utf8'));
  assert.deepEqual(manifest.claudeLabels, { lead: 'claude-team', reviewer: 'claude' });
});

test('--prはリポジトリをキャッシュにクローンし、PRのheadを読ませ、資料をPRから補う', async () => {
  const { dir, head, ghLog, report, cache, run } = await setup();
  assert.equal(await run('out1'), 0);
  assert.equal(await run('out2'), 0);
  assert.equal(await readFile(report, 'utf8'), 'pr-head\n');
  const manifest = JSON.parse(await readFile(join(dir, 'out2', 'manifest.json'), 'utf8'));
  assert.equal('hooks' in manifest, false);
  assert.deepEqual(manifest.repository, { path: cache, ref: 'pull/7/head', commit: head,
    pr: { url: 'https://example.test/acme/widget/pull/7', number: 7, base: 'main' } });
  const prompt = await readFile(join(dir, 'out2', 'prompt.md'), 'utf8');
  assert.match(prompt, /PRのタイトル\n\nPRの本文/);
  assert.match(prompt, /\+pr-head/);
  assert.equal(await readFile(join(dir, 'out2', 'reviewed.diff'), 'utf8'), 'diff --git a/lib.js b/lib.js\n-base\n+pr-head\n');
  assert.equal((await readFile(ghLog, 'utf8')).split('\n').filter(line => line.startsWith('repo clone')).length, 1);

  await writeFile(join(dir, 'packet.json'), JSON.stringify({ intent: '独自の意図', diff: 'diff --git a/own.js b/own.js\n+own\n' }));
  assert.equal(await run('out3', ['--packet', join(dir, 'packet.json')]), 0);
  assert.equal(await readFile(join(dir, 'out3', 'reviewed.diff'), 'utf8'), 'diff --git a/own.js b/own.js\n+own\n',
    'reviewed.diff records the diff the reviewers saw, not the one from gh pr diff');
  assert.match(await readFile(join(dir, 'out3', 'prompt.md'), 'utf8'), /\+own/);
  await rm(dir, { recursive: true, force: true });
});

test('--prと--repoは同時に指定できない', async () => {
  const child = spawn(process.execPath, [runner, '--pr', '1', '--repo', '.', '--output', join(tmpdir(), 'unused')],
    { stdio: 'ignore', env: { ...process.env, XDG_CONFIG_HOME: join(tmpdir(), 'review-team-no-config') } });
  assert.equal(await new Promise(resolve => child.on('exit', resolve)), 2);
});

test('--prは段階ごとの進捗をstderrに書く。クローンの行は初回だけ出る', async () => {
  const { dir, runWithLog } = await setup();
  const first = await runWithLog('out1');
  assert.equal(first.code, 0);
  const stages = ['PRを取得しています', 'リポジトリをキャッシュへクローンしています', 'PRのコミットを取得しています',
    'PRの差分を取得しています', 'レビュアーを起動しました: claude', 'claude が終わりました: ok'];
  const lines = first.stderr.trim().split('\n');
  const indexes = stages.map(stage => lines.findIndex(line => line.includes(stage)));
  assert.deepEqual(indexes, [...indexes].sort((a, b) => a - b), first.stderr);
  assert.ok(!indexes.includes(-1), first.stderr);
  assert.ok(lines.every(line => /^\[review-team \d{4}-\d\d-\d\dT[^\]]+\] /.test(line)), first.stderr);
  const second = await runWithLog('out2');
  assert.equal(second.code, 0);
  assert.doesNotMatch(second.stderr, /クローンしています/);
  await rm(dir, { recursive: true, force: true });
});

test('--prを同じリポジトリで並行して初回起動しても、両方が完成したキャッシュを使う', async () => {
  const { dir, cache, run } = await setup({ cloneDelay: 1 });
  assert.deepEqual(await Promise.all([run('out1'), run('out2')]), [0, 0]);
  assert.deepEqual((await readdir(dirname(cache))).filter(name => name !== 'widget'), [], 'クローン途中の一時ディレクトリが残っています');
  await rm(dir, { recursive: true, force: true });
});

test('--pr は初回とキャッシュ再利用時の fetch に限り対象ホストの認証を gh に切り替える', async t => {
  const { dir, runWithLog, cache } = await setup();
  t.after(() => rm(dir, { recursive: true, force: true }));
  const wrapper = join(dir, 'bin', 'git');
  await writeFile(wrapper, `#!/bin/sh
echo "$*" >> "${dir}/git.log"
PATH=\${PATH#*:}
exec git "$@"
`, { mode: 0o755 });
  for (const output of ['first', 'second']) {
    const { code, stderr } = await runWithLog(output);
    assert.equal(code, 0, stderr);
  }
  const commands = (await readFile(join(dir, 'git.log'), 'utf8')).trim().split('\n');
  const helper = 'credential.https://example.test.helper';
  const fetches = commands.filter(line => line.includes(' fetch '));
  assert.equal(fetches.length, 2);
  for (const line of fetches) {
    assert.ok(line.startsWith(`-C ${cache} -c ${helper}= -c ${helper}=!gh auth git-credential fetch `), line);
  }
  assert.deepEqual(commands.filter(line => line.includes('credential.')), fetches);
});

test('--prはrefs/pull/N/headがPRのheadより古ければ、headのコミットを直接取ってレビュアーに読ませる', async () => {
  const { dir, headFile, git, remote, report, run, runWithLog } = await setup();
  assert.equal(await run('out1'), 0);
  // The cache already exists, so the new commit can only reach it through the fetch, not through the initial clone.
  await writeFile(join(dir, 'work', 'lib.js'), 'pushed\n');
  git('commit', '-qam', 'push');
  const pushed = git('rev-parse', 'HEAD');
  git('push', '-q', remote, 'HEAD:refs/heads/feature');
  await writeFile(headFile, pushed);
  const { code, stderr } = await runWithLog('out2');
  assert.equal(code, 0, stderr);
  assert.match(stderr, /headのコミットを直接取得します/);
  assert.equal(await readFile(report, 'utf8'), 'pushed\n');
  const manifest = JSON.parse(await readFile(join(dir, 'out2', 'manifest.json'), 'utf8'));
  assert.equal(manifest.repository.commit, pushed);
  await rm(dir, { recursive: true, force: true });
});

test('--prはPRのheadのコミットを取れなければ、レビュアーを起動せずに終了コード2で終わる', async () => {
  const { dir, headFile, run } = await setup();
  await writeFile(headFile, '0123456789abcdef0123456789abcdef01234567');
  assert.equal(await run('out1'), 2);
  assert.deepEqual((await readdir(dir)).filter(name => name === 'out1' || name === 'report'), []);
  await rm(dir, { recursive: true, force: true });
});

test('--prは差分の取得までにPRのheadが変わったら、レビュアーを起動せずに終了コード2で終わる', async () => {
  const { dir, headFile, run } = await setup();
  await writeFile(`${headFile}2`, '0123456789abcdef0123456789abcdef01234567');
  assert.equal(await run('out1'), 2);
  assert.deepEqual((await readdir(dir)).filter(name => name === 'out1' || name === 'report'), []);
  await rm(dir, { recursive: true, force: true });
});

test('--pr は head のクローンで afterClone を一度だけ実行し、全員に読み取り専用で渡す', async t => {
  const { dir, cache, runWithLog } = await setup();
  t.after(() => rm(dir, { recursive: true, force: true }));
  const hook = join(dir, 'prepare ; $HOME');
  const config = join(dir, 'config', 'review-team');
  await mkdir(config, { recursive: true });
  await writeFile(join(config, 'config.json'), JSON.stringify({ hooks: { afterClone: hook } }));
  await writeFile(hook, `#!/bin/sh
pwd >> "${dir}/invocations"
cat lib.js > prepared
`, { mode: 0o700 });
  const { code, stderr } = await runWithLog('out', ['--reviewer', 'claude:n']);
  assert.equal(code, 0, stderr);
  assert.match(await readFile(join(dir, 'invocations'), 'utf8'), /\/runs\/run-[^/]+\/src\n$/);
  assert.equal((await readFile(join(dir, 'invocations'), 'utf8')).trim().split('\n').length, 1);
  assert.equal(await readFile(join(dir, 'seen'), 'utf8'), 'pr-head\npr-head\n');
  await assert.rejects(readFile(join(cache, 'prepared')), { code: 'ENOENT' });
  const { hooks } = JSON.parse(await readFile(join(dir, 'out', 'manifest.json'), 'utf8'));
  assert.equal(hooks.afterClone.status, 'ok');
  assert.equal(hooks.afterClone.exitCode, 0);
  assert.ok(hooks.afterClone.durationMs >= 0);
});

test('afterClone の起動失敗・異常終了を警告してレビューを続ける', async t => {
  const { dir, runWithLog } = await setup();
  t.after(() => rm(dir, { recursive: true, force: true }));
  const config = join(dir, 'config', 'review-team');
  await mkdir(config, { recursive: true });
  const hook = join(dir, 'prepare');
  await writeFile(join(config, 'config.json'), JSON.stringify({ hooks: { afterClone: hook } }));
  for (const [name, script, expected] of [
    ['missing', null, { error: 'ENOENT' }],
    ['failed', 'echo partial > prepared; exit 7', { exitCode: 7 }],
    ['signal', 'kill -TERM $$', { signal: 'SIGTERM' }],
  ]) {
    if (script) await writeFile(hook, `#!/bin/sh\n${script}\n`, { mode: 0o700 });
    const { code, stderr } = await runWithLog(name);
    assert.equal(code, 0, stderr);
    assert.match(stderr, /警告.*afterClone/);
    const { complete, hooks } = JSON.parse(await readFile(join(dir, name, 'manifest.json'), 'utf8'));
    assert.equal(complete, true);
    assert.equal(hooks.afterClone.status, 'error');
    for (const [key, value] of Object.entries(expected)) assert.equal(hooks.afterClone[key], value);
    assert.ok(hooks.afterClone.durationMs >= 0);
  }
  assert.equal(await readFile(join(dir, 'seen'), 'utf8'), 'partial\n');
});

test('afterClone は先頭の ~/・$HOME/・${HOME}/ だけを展開して実行する', async t => {
  const { dir, runWithLog } = await setup();
  t.after(() => rm(dir, { recursive: true, force: true }));
  const config = join(dir, 'config', 'review-team');
  await mkdir(config, { recursive: true });
  const name = 'prepare $HOME';
  await writeFile(join(dir, name), '#!/bin/sh\ncat lib.js > prepared\n', { mode: 0o700 });
  for (const [i, prefix] of ['~/', '$HOME/', '${HOME}/'].entries()) {
    await writeFile(join(config, 'config.json'), JSON.stringify({ hooks: { afterClone: prefix + name } }));
    const { code, stderr } = await runWithLog(`out${i}`);
    assert.equal(code, 0, stderr);
    assert.equal(await readFile(join(dir, 'seen'), 'utf8'), 'pr-head\n'.repeat(i + 1), prefix);
  }
});
