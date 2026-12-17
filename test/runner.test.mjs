import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { chmod, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const runner = new URL('../skills/review-team/scripts/run-reviewers.mjs', import.meta.url).pathname;

const allClis = ['--reviewer', 'claude:m', '--reviewer', 'codex:m', '--reviewer', 'agy:m', '--reviewer', 'grok:m'];

async function startWithHangingClis(extraArgs = allClis) {
  const dir = await mkdtemp(join(tmpdir(), 'review-team-test-'));
  const pids = join(dir, 'pids');
  const cli = join(dir, 'hang');
  await writeFile(cli, `#!/bin/sh\n[ "$1" = --version ] && { echo fake 1; exit 0; }\necho $$ >> "${pids}"\nexec sleep 60\n`);
  await chmod(cli, 0o755);
  await writeFile(join(dir, 'packet.json'), JSON.stringify({ intent: '意図', diff: '差分' }));
  const child = spawn(process.execPath, [runner, '--packet', join(dir, 'packet.json'),
    '--output', join(dir, 'out'), ...extraArgs], {
    stdio: 'ignore',
    env: { ...process.env, TMPDIR: dir, XDG_CONFIG_HOME: join(dir, 'config'), REVIEW_TEAM_CLAUDE_CLI: cli,
      REVIEW_TEAM_CODEX_CLI: cli, REVIEW_TEAM_AGY_CLI: cli, REVIEW_TEAM_GROK_CLI: cli },
  });
  const exited = new Promise(resolve => child.on('exit', code => resolve(code)));
  return { dir, pids, child, exited };
}

async function readPids(file, expected) {
  for (let i = 0; i < 100; i++) {
    const pids = (await readFile(file, 'utf8').catch(() => '')).trim().split('\n').filter(Boolean).map(Number);
    if (pids.length >= expected) return pids;
    await sleep(50);
  }
  throw new Error('偽CLIが起動しませんでした。');
}

function alive(pid) {
  try { process.kill(pid, 0); return true; } catch { return false; }
}

async function assertCleanStop({ dir, pids, exited }, expectedStatus, timeoutSeconds) {
  assert.equal(await exited, 1);
  const manifest = JSON.parse(await readFile(join(dir, 'out', 'manifest.json'), 'utf8'));
  assert.equal(manifest.timeoutSeconds, timeoutSeconds);
  assert.equal(manifest.complete, false);
  assert.deepEqual(manifest.reviewers.map(r => [r.id, r.status]),
    [['claude', expectedStatus], ['codex', expectedStatus], ['agy', expectedStatus], ['grok', expectedStatus]]);
  assert.deepEqual((await readPids(pids, 0)).filter(alive), []);
  assert.deepEqual((await readdir(dir)).filter(name => /^review-team-/.test(name)), []);
  await rm(dir, { recursive: true, force: true });
}

test('端末終了（SIGHUP）で子CLIを残さず中断を記録する', async () => {
  const run = await startWithHangingClis();
  await readPids(run.pids, 4);
  run.child.kill('SIGHUP');
  await assertCleanStop(run, 'error', 1200);
});

test('制限時間を超えた子CLIを停止してtimeoutと記録する', async () => {
  const run = await startWithHangingClis([...allClis, '--timeout', '1']);
  await assertCleanStop(run, 'timeout', 1);
});

test('レビュアーを指定しなければ、ClaudeとCodexの2人でレビューする', async () => {
  const run = await startWithHangingClis(['--timeout', '1']);
  assert.equal(await run.exited, 1);
  const manifest = JSON.parse(await readFile(join(run.dir, 'out', 'manifest.json'), 'utf8'));
  assert.deepEqual(manifest.reviewers.map(r => r.id), ['claude', 'codex']);
  await rm(run.dir, { recursive: true, force: true });
});

for (const signal of ['SIGHUP', 'SIGTERM', 'SIGINT']) {
  test(`afterClone 中の ${signal} でフックと子プロセスを停止し、クローンを削除する`, async t => {
    const dir = await mkdtemp(join(tmpdir(), 'review-team-test-'));
    t.after(() => rm(dir, { recursive: true, force: true }));
    const repo = join(dir, 'repo');
    execFileSync('git', ['init', '-q', repo]);
    execFileSync('git', ['-C', repo, '-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '--allow-empty', '-qm', 'test']);
    const hook = join(dir, 'hook');
    const pids = join(dir, 'pids');
    await writeFile(hook, `#!/bin/sh
sleep 60 &
printf '%s\\n' $$ $! > "${pids}"
wait
`, { mode: 0o700 });
    await mkdir(join(dir, 'review-team'));
    await writeFile(join(dir, 'review-team', 'config.json'), JSON.stringify({ hooks: { afterClone: hook } }));
    await writeFile(join(dir, 'packet.json'), JSON.stringify({ intent: '意図', diff: '差分' }));
    const child = spawn(process.execPath, [runner, '--packet', join(dir, 'packet.json'),
      '--output', join(dir, 'out'), '--repo', repo, '--reviewer', 'claude:m'], {
      stdio: 'ignore', env: { ...process.env, XDG_CONFIG_HOME: dir, XDG_STATE_HOME: dir, REVIEW_TEAM_CLAUDE_CLI: '/nonexistent' },
    });
    const exited = new Promise(resolve => child.on('exit', resolve));
    const running = await readPids(pids, 2);
    t.after(() => {
      for (const pid of running) if (alive(pid)) process.kill(pid, 'SIGKILL');
    });
    child.kill(signal);
    assert.equal(await exited, 1);
    assert.deepEqual(running.filter(alive), []);
    assert.deepEqual(await readdir(join(dir, 'review-team', 'runs')), []);
    assert.deepEqual(await readdir(join(dir, 'out')), []);
  });
}
