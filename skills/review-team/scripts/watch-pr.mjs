#!/usr/bin/env node
import { execFile, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { realpathSync } from 'node:fs';
import { link, mkdir, open, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const script = fileURLToPath(import.meta.url);
// A new head is reviewed once a later tick still sees it after this quiet time, so pushes in a row are reviewed once.
// Each re-review overtaken by a push doubles it, up to four times the base (5, 10, then 20 minutes).
const quietMs = (state = {}) => Number(process.env.REVIEW_TEAM_QUIET ?? 300) * 1000 * 2 ** Math.min(state.supersededRuns ?? 0, 2);
const intervalSeconds = 60;
const leadTimeoutMs = () => Number(process.env.REVIEW_TEAM_LEAD_TIMEOUT || 5400) * 1000;
const headPollMs = () => Number(process.env.REVIEW_TEAM_HEAD_POLL || 60) * 1000;
const maxFailures = 2;
const label = 'io.github.yuki777.review-team.watch';
const help = `review-team watch: 投稿したPRに新しいpushがあれば、定期的に再レビューして投稿します。

node watch-pr.mjs record --output <runnerの出力先> --act-on <件数> [--effort <effort>] [--with-consider] [--max-rereviews 5] [--ttl-hours 12]
    投稿に成功したレビューを記録する。未登録のPRなら登録し、tick の定期実行が未登録なら登録する
    --act-on はそのレビューの Act On の件数。0 なら、Approve できる状態になったときの通知の対象にする
    --with-consider は登録するときだけ記録し、再レビューでも Consider を投稿する
node watch-pr.mjs defer --output <runnerの出力先> [--effort <effort>] [--with-consider] [--max-rereviews 5] [--ttl-hours 12]
    レビュー中にheadが進み続けて投稿できなかったPRを、レビュー済みのcommitなしで登録し、最初の投稿をtickに任せる
node watch-pr.mjs tick       ウォッチ中のPRを確かめ、必要なものだけ再レビューを起動する（定期実行の本体）
node watch-pr.mjs list       ウォッチ中と、失敗で停止したPRを表示する
node watch-pr.mjs remove <PR-URL>
                             ウォッチと通知をやめる
node watch-pr.mjs wait <PR-URL>
                             ウォッチが解除されるか失敗で停止するまで待ち、理由を1行のJSONで出す（状態ファイルだけを見る）
node watch-pr.mjs install    launchd に1分ごとの tick を登録する（macOS）。Linux では crontab の行を表示する
node watch-pr.mjs uninstall  launchd の登録を外す

解除する条件: PRがマージ・クローズされた、登録から ttl を過ぎた、再レビューが上限に達した（上限の回を投稿した次の tick で解除する）。状態ファイルを消すので list に出なくなる。理由は tick.log に remove (merged) のように残る
停止する条件: 失敗が${maxFailures}回続いた。list に停止(failed)として残る。remove で消すか、--watch で登録し直す
見送る条件: headがレビュー済み、差分がレビュー済みと同じ、draft、新しいheadを見つけてから静穏時間（5分）が過ぎるまで（push が続いていないかを見る）、同じPRのレビュー（rt か再レビュー）が実行中
制限時間: 再レビューは record または defer で登録した最初のレビューの --timeout（秒）を引き継ぐ。記録が無ければ runner の既定値を使う
アカウント: record と defer は、登録するときの環境変数 CLAUDE_CONFIG_DIR（Claude Code の設定ディレクトリ。ログインするアカウントもディレクトリごとに分かれる）をPRごとに記録し、再レビューを同じ値で起動する
      無ければ tick の環境のまま起動する。登録済みのPRでは変わらない。定期実行（launchd・cron）の登録は全PRで共通なので、そこには入れない
通知: Act On が0件のレビューを投稿したPRが Approve できる状態になったら、tick が terminal-notifier で通知する
      条件: open で draft でない、headがレビューしたcommitのまま（差分が同じpushは同じとみなす）、CI が通っている（無ければ通っているとみなす）、
            コンフリクトが無い、未解決のレビュースレッドが無い、そのheadに自分の Approve も Request changes も無い。自分が作成したPRは通知しない
      以後、最初の通知から 1・2・4・8…時間の時点で、条件を確かめ直してリマインドする（条件が欠けた回は見送る）
      本文は2種類。ふつうは Approve できること（リマインダーは Approve 忘れ）を伝える。自分の Approve / Request changes のうち
            いちばん新しいものが、レビューしたcommitより前のcommitへの Approve なら、push 後の変更を確認してもう一度 Approve するよう伝える
            （push で取り消された Approve は数えない）。通知する条件と終わる条件は、どちらの本文でも同じ
      マージかクローズ、そのheadへの自分の Approve か Request changes、remove で終わる。条件がそろわないまま7日たっても終わる
      terminal-notifier.app は /Applications と $(brew --prefix terminal-notifier) の2か所だけを探し、無ければ通知しない
追い越し: 再レビュー中にheadが進んで投稿しなかった回は、失敗にも再レビューの回数にも数えず、新しいheadを次の tick に任せる。続くたびに静穏時間を10分、20分と延ばす（以後は20分）。再レビュー中も1分ごとにheadを確かめ、投稿を始める前に進めば、その場で止める
`;

export function stateRoot() {
  return join(process.env.XDG_STATE_HOME || join(homedir(), '.local', 'state'), 'review-team');
}

const watchDir = () => join(stateRoot(), 'watch');

export function parsePrUrl(url) {
  const [, host, owner, repo, number] = String(url).match(/^https:\/\/([^/]+)\/([^/]+)\/([^/]+)\/pull\/(\d+)$/) ?? [];
  if (!host) throw new Error(`PRのURLを解釈できません: ${url}`);
  return { host, owner, repo, number };
}

export function statePath(url) {
  const { host, owner, repo, number } = parsePrUrl(url);
  return join(watchDir(), 'prs', host, owner, repo, `${number}.json`);
}

export async function readState(file) {
  return JSON.parse(await readFile(file, 'utf8'));
}

export async function writeState(file, state) {
  await mkdir(dirname(file), { recursive: true, mode: 0o700 });
  const tmp = `${file}.${process.pid}.tmp`;
  await writeFile(tmp, JSON.stringify(state, null, 2) + '\n', { mode: 0o600 });
  await rename(tmp, file);
}

// Merges into the state as it is now. A watch removed while tick was asking GitHub stays removed.
async function updateState(file, patch) {
  const current = await readState(file).catch(() => null);
  if (current) await writeState(file, { ...current, ...patch });
}

async function listStateFiles(suffix = '.json', dir = join(watchDir(), 'prs')) {
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
  const files = await Promise.all(entries.map(entry => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return listStateFiles(suffix, path);
    return entry.name.endsWith(suffix) ? [path] : [];
  }));
  return files.flat().sort();
}

function alive(pid) {
  try { process.kill(pid, 0); return true; } catch (error) { return error.code === 'EPERM'; }
}

// A lock is a file holding the owner's pid. The file is linked in with its content already written,
// so a reader never sees an empty lock. A lock whose owner has exited is taken over.
export async function acquireLock(path, pid = process.pid) {
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  const tmp = `${path}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
  await writeFile(tmp, String(pid), { mode: 0o600 });
  try {
    for (let i = 0; i < 3; i++) {
      try {
        await link(tmp, path);
        return true;
      } catch (error) {
        if (error.code !== 'EEXIST') throw error;
      }
      const owner = await lockOwner(path);
      if (!owner) {
        // An empty or broken lock, left by an older version killed while writing it, is taken over after a minute.
        const found = await stat(path).catch(() => null);
        if (!found) continue;
        if (Date.now() - found.mtimeMs < 60000) return false;
      } else if (alive(owner)) {
        return false;
      }
      if (!await reclaim(path, owner)) return false;
    }
    return false;
  } finally {
    await rm(tmp, { force: true });
  }
}

const lockOwner = async path => Number(await readFile(path, 'utf8').catch(() => '')) || 0;

// Only the process that creates the claim for this dead owner removes the lock, and only while it still holds
// that owner, so two processes that saw the same stale lock cannot remove a lock the other has just taken.
// A claim left by a process killed in these few milliseconds is cleared after a minute.
async function reclaim(path, owner) {
  const claim = `${path}.reclaim-${owner}`;
  const old = await stat(claim).catch(() => null);
  if (old && Date.now() - old.mtimeMs > 60000) await rm(claim, { force: true });
  try {
    await writeFile(claim, String(process.pid), { flag: 'wx', mode: 0o600 });
  } catch (error) {
    if (error.code === 'EEXIST') return false;
    throw error;
  }
  try {
    if (await lockOwner(path) === owner) await rm(path, { force: true });
    return true;
  } finally {
    await rm(claim, { force: true });
  }
}

// Removes the lock only while it is still held by pid.
export async function releaseLock(path, pid = process.pid) {
  if (await lockOwner(path) === pid) await rm(path, { force: true });
}

export async function locked(path) {
  const pid = await lockOwner(path);
  return Boolean(pid) && alive(pid);
}

// The lock of a PR is held from the start of a review until its post is recorded, by whichever of rt and
// a watch re-review started it, so the same PR is never reviewed twice at once.
export const prLockPath = url => `${statePath(url)}.lock`;

// What happened to the reviews rt started for a PR: the last commit whose post was recorded, and how many
// times rt started a review of attemptHead. Kept beside the watch state, so it outlives the watch.
export const reviewedPath = url => `${statePath(url)}.reviewed`;
export const readReviewed = url => readState(reviewedPath(url)).catch(() => ({}));

// A post with no Act On leaves this record: the PR is ready for the viewer's approval once its other conditions hold.
// It is a file of its own because reminders go on for days after the watch has ended. heads holds the reviewed
// commit and the later heads with the same diff; the last one is the head the notifications are about.
const notifyPath = url => `${statePath(url)}.notify`;

// Why tick or remove ended a watch, kept beside the state file for wait. Registering the PR again clears it.
const removedPath = file => `${file}.removed`;

const sha256 = text => createHash('sha256').update(text).digest('hex');

// Called first by record and defer, so a post is recorded as reviewed even when the watch was removed meanwhile.
// Returns the PR, whose lock taken by rt is released once the watch state is written (releaseReview).
async function markReviewed(values, posted) {
  if (!values.output) throw new Error('--outputが必要です。');
  const manifest = JSON.parse(await readFile(join(resolve(values.output), 'manifest.json'), 'utf8'));
  const url = manifest.repository?.pr?.url;
  if (!url) throw new Error('--prで実行したレビューではありません。');
  if (posted) {
    await writeState(reviewedPath(url), { ...await readReviewed(url),
      completedHead: manifest.repository.commit, completedAt: new Date().toISOString(), attempts: 0 });
  }
  return url;
}

// The review is over, so a watch re-review of a later push may start. The watch state is already written,
// so a tick that sees the lock gone also sees the commit as reviewed.
async function releaseReview(url) {
  const token = Number(process.env.REVIEW_TEAM_PR_LOCK);
  if (token) await releaseLock(prLockPath(url), token);
}

// Reads the watch for the PR of a runner output, and the state a new watch would start from.
async function load(values) {
  const output = resolve(values.output);
  const manifest = JSON.parse(await readFile(join(output, 'manifest.json'), 'utf8'));
  const url = manifest.repository?.pr?.url;
  if (!url) throw new Error('--prで実行したレビューではありません。');
  const file = statePath(url);
  const maxRereviews = Number(values['max-rereviews'] ?? 5);
  const ttlHours = Number(values['ttl-hours'] ?? 12);
  if (!Number.isInteger(maxRereviews) || maxRereviews < 0) throw new Error('--max-rereviewsは0以上の整数にしてください。');
  if (!Number.isFinite(ttlHours) || ttlHours < 0) throw new Error('--ttl-hoursは0以上の数値にしてください。');
  const now = new Date();
  const found = await readState(file).catch(error => { if (error.code === 'ENOENT') return null; throw error; });
  // A stopped watch is registered afresh, so --watch on a PR whose watch failed starts a new one.
  const previous = found?.stoppedReason ? null : found;
  // In a re-review, a missing or stopped watch was removed or stopped meanwhile; its post must not bring it back.
  if (!previous && process.env.REVIEW_TEAM_WATCH_POSTING) {
    console.log(JSON.stringify({ registered: false, state: file, reason: 'ウォッチは再レビュー中に解除または停止されたので、登録し直しません。' }, null, 2));
    return null;
  }
  // Re-reviews use the reviewers of the first review, so a reviewer the user left out stays out.
  const reviewers = (manifest.reviewers ?? []).map(r => `${r.cli}:${r.requestedModel}:${r.requestedEffort}`);
  const state = previous ?? {
    timeoutSeconds: manifest.timeoutSeconds,
    pr: url, effort: values.effort ?? 'xhigh', reviewers, withConsider: values['with-consider'] ?? false,
    // Claude Code keeps a login for each config directory, so re-reviews run on the account of the first review.
    claudeConfigDir: process.env.CLAUDE_CONFIG_DIR || null,
    maxRereviews, registeredAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + ttlHours * 3600 * 1000).toISOString(),
    rereviews: 0, failures: 0, supersededRuns: 0, stoppedReason: null,
  };
  return { output, manifest, file, previous, state, now };
}

async function record(values) {
  // Required, so a lead that forgets it gets an error instead of a PR that is silently never notified.
  if (!/^\d+$/.test(values['act-on'] ?? '')) throw new Error('--act-onに、このレビューの Act On の件数を指定してください。');
  const url = await markReviewed(values, true);
  try {
    await recordWatch(values);
  } finally {
    await releaseReview(url);
  }
}

async function recordWatch(values) {
  const loaded = await load(values);
  if (!loaded) return;
  const { output, manifest, file, previous, state, now } = loaded;
  const diff = await readFile(join(output, 'reviewed.diff'), 'utf8');
  Object.assign(state, { lastReviewedCommit: manifest.repository.commit, lastReviewedDiffSha256: sha256(diff),
    lastPostedAt: now.toISOString(), failures: 0, supersededRuns: 0 });
  await writeState(file, state);
  if (!previous) await rm(removedPath(file), { force: true });
  // rt --force can find Act On in a head that had none, so the notify record is removed as well as written.
  if (Number(values['act-on']) === 0) {
    await writeState(notifyPath(state.pr), { pr: state.pr, heads: [manifest.repository.commit], recordedAt: now.toISOString() });
  } else {
    await rm(notifyPath(state.pr), { force: true });
  }
  const schedule = await ensureInstalled();
  console.log(JSON.stringify({ registered: !previous, state: file, schedule, ...state }, null, 2));
}

// Registers a PR whose head kept moving during the first review, so nothing was posted.
// With no reviewed commit, tick reviews the head once it settles and makes the first post.
async function defer(values) {
  const url = await markReviewed(values, false);
  try {
    await deferWatch(values);
  } finally {
    await releaseReview(url);
  }
}

async function deferWatch(values) {
  const loaded = await load(values);
  if (!loaded) return;
  const { file, previous, state } = loaded;
  if (!previous) Object.assign(state, { lastReviewedCommit: null, lastReviewedDiffSha256: null, lastPostedAt: null });
  await writeState(file, state);
  if (!previous) await rm(removedPath(file), { force: true });
  const schedule = await ensureInstalled();
  console.log(JSON.stringify({ registered: !previous, deferred: true, state: file, schedule, ...state }, null, 2));
}

export async function gh(args) {
  // A stalled gh would keep tick.lock held and stop every later tick, so each call gets a time limit.
  return (await execFileAsync('gh', args, { maxBuffer: 64 * 1024 * 1024, timeout: 120000 })).stdout;
}

export async function fetchPr(url) {
  const query = 'query($url: URI!) { resource(url: $url) { ... on PullRequest { url state isDraft headRefOid } } }';
  const out = JSON.parse(await gh(['api', 'graphql', '--hostname', parsePrUrl(url).host, '-f', `query=${query}`, '-f', `url=${url}`]));
  const pr = out.data?.resource;
  if (!pr?.state) throw new Error(`PRを取得できません: ${url}`);
  return { url: pr.url, state: pr.state, isDraft: pr.isDraft, head: pr.headRefOid };
}

// Returns what tick should do with one watched PR. Only the gh queries and the state file decide it.
async function decide(state, file, now = Date.now()) {
  if (state.stoppedReason === 'failed') return { action: 'stopped' };
  // Earlier versions kept watches stopped for other reasons; they are removed now.
  if (state.stoppedReason) return { action: 'remove', reason: state.stoppedReason };
  // run() counts the re-review when it starts, so the limit is checked only after this, never during the last re-review.
  if (await locked(prLockPath(state.pr))) return { action: 'skip', reason: 'running' };
  // Conditions that need only the state come first, so an expired watch ends even while GitHub is unreachable.
  if (now >= Date.parse(state.expiresAt)) return { action: 'remove', reason: 'expired' };
  if (state.failures >= maxFailures) return { action: 'stop', reason: 'failed' };
  // A deferred watch has not posted yet; its first post is not a re-review and does not use the allowance.
  if (state.lastReviewedCommit != null && state.rereviews >= state.maxRereviews) return { action: 'remove', reason: 'limit' };
  const pr = await fetchPr(state.pr);
  if (pr.state !== 'OPEN') return { action: 'remove', reason: pr.state.toLowerCase() };
  if (pr.head === state.lastReviewedCommit) return { action: 'skip', reason: 'reviewed' };
  if (pr.isDraft) return { action: 'skip', reason: 'draft' };
  // Commit dates can be old or skewed after a rebase or cherry-pick, so the quiet time counts from when tick first saw the head.
  if (state.pendingHead !== pr.head) return { action: 'observe', reason: 'settling', head: pr.head };
  if (now - Date.parse(state.pendingSince) < quietMs(state)) return { action: 'skip', reason: 'settling' };
  if (sha256(await gh(['pr', 'diff', state.pr])) === state.lastReviewedDiffSha256) {
    return { action: 'same-diff', head: pr.head };
  }
  return { action: 'review', head: pr.head };
}

async function tick() {
  const tickLock = join(watchDir(), 'tick.lock');
  if (!await acquireLock(tickLock)) { console.log('前回の tick が実行中なので終わります。'); return; }
  try {
    for (const file of await listStateFiles()) {
      const state = await readState(file).catch(() => null);
      if (!state) continue;
      let decision;
      try {
        decision = await decide(state, file);
      } catch (error) {
        console.error(`${state.pr} ${error.message}`);
        continue;
      }
      if (decision.action !== 'stopped') console.log(`${state.pr} ${decision.action}${decision.reason ? ` (${decision.reason})` : ''}`);
      if (decision.action === 'remove') {
        await deleteWatch(file, state, decision.reason);
      } else if (decision.action === 'stop') {
        await updateState(file, { stoppedReason: decision.reason, stoppedAt: new Date().toISOString() });
      } else if (decision.action === 'observe') {
        await updateState(file, { pendingHead: decision.head, pendingSince: new Date().toISOString() });
      } else if (decision.action === 'same-diff') {
        // The pushes settled without needing a review, so the next push waits only the base quiet time.
        await updateState(file, { lastReviewedCommit: decision.head, supersededRuns: 0 });
        // The same changes keep their verdict, so the notifications go on for this head.
        const notify = await readState(notifyPath(state.pr)).catch(() => null);
        if (notify) await writeState(notifyPath(state.pr), { ...notify, heads: [...notify.heads, decision.head] });
      } else if (decision.action === 'review') {
        const child = spawn(process.execPath, [script, 'run', file], { detached: true, stdio: 'ignore' });
        child.unref();
      }
    }
    await notifyReady();
  } finally {
    await releaseLock(tickLock);
  }
}

const hourMs = 3600 * 1000;
// A PR whose conditions never hold is asked about every minute, so that ends after a week.
const notifyWaitMs = 7 * 24 * hourMs;

const notifyQuery = `query($url: URI!) { resource(url: $url) { ... on PullRequest {
  state isDraft headRefOid mergeable viewerDidAuthor
  commits(last: 1) { nodes { commit { statusCheckRollup { state } } } }
  reviewThreads(first: 100) { totalCount nodes { isResolved } }
  reviews(last: 100, states: [APPROVED, CHANGES_REQUESTED]) { totalCount nodes { state viewerDidAuthor commit { oid } } } } } }`;

// The latest reminder mark (1, 2, 4, 8... hours after the first notification) that has passed, or 0 before the first.
function passedMark(hours) {
  let mark = 0;
  for (let next = 1; next <= hours; next *= 2) mark = next;
  return mark;
}

// Only these two places are looked at. Without the app nothing is notified, which is how notifications are left off.
async function notifierApp() {
  const brewed = () => execFileAsync('brew', ['--prefix', 'terminal-notifier'], { timeout: 30000 })
    .then(({ stdout }) => join(stdout.trim(), 'terminal-notifier.app'), () => null);
  for (const find of [() => '/Applications/terminal-notifier.app', brewed]) {
    const app = await find();
    if (app && await stat(app).catch(() => null)) return app;
  }
  return null;
}

// The app is started through open: the Homebrew build is refused permission to notify when its binary is run directly.
// A click opens the PR, and a later notification of the same PR replaces this one.
// reapprove: the viewer approved an earlier commit, so the message asks them to look at the push and approve again.
async function sendNotification(app, url, mark, reapprove) {
  const { repo, number } = parsePrUrl(url);
  const [first, reminder] = reapprove
    ? ['Approve 後に push がありました。変更を確認して、もう一度 Approve してください', 'Approve 後の push が未承認です。変更を確認して、もう一度 Approve してください']
    : ['Act On なし、CI 成功。Approve できます', 'Approve 忘れがあります'];
  await execFileAsync('open', ['-n', app, '--args', '-title', `Review Team (${mark}h)`, '-subtitle', `${repo}#${number}`,
    '-message', mark ? reminder : first, '-sound', 'default', '-open', url, '-group', url], { timeout: 30000 });
}

// Handles one notify record, and returns what it did for the tick log. findApp looks for the app once per tick.
async function notifyOne(file, record, findApp) {
  const now = Date.now();
  const mark = record.notifiedAt ? passedMark((now - Date.parse(record.notifiedAt)) / hourMs) : 0;
  // Between reminders GitHub is not asked at all.
  if (record.notifiedAt && mark === record.lastMark) return null;
  if (!record.notifiedAt && now - Date.parse(record.recordedAt) > notifyWaitMs) {
    await rm(file, { force: true });
    return 'notify remove (expired)';
  }
  // A review in progress (rt --force, say) may change the verdict, and its record decides.
  if (await locked(prLockPath(record.pr)) || !await findApp()) return null;
  const args = ['api', 'graphql', '--hostname', parsePrUrl(record.pr).host, '-f', `query=${notifyQuery}`, '-f', `url=${record.pr}`];
  // For a PR that cannot be seen any more (deleted, or access lost), gh fails but still prints GitHub's answer.
  // Without this, a notified record of such a PR would ask GitHub every minute for ever.
  const pr = await gh(args).then(out => JSON.parse(out).data?.resource, error => {
    if (error.stdout && JSON.parse(error.stdout).data?.resource === null) return null;
    throw error;
  });
  // A review that began after the lock check may have replaced or removed the record while GitHub answered,
  // and this answer is about the old record.
  if ((await readState(file).catch(() => null))?.recordedAt !== record.recordedAt) return null;
  // Nothing is left to ask of the viewer: the PR is gone or over, is their own, or has their verdict on these changes.
  const answered = pr?.reviews.nodes.some(review => review.viewerDidAuthor && record.heads.includes(review.commit?.oid));
  if (pr?.state !== 'OPEN' || pr.viewerDidAuthor || answered) {
    await rm(file, { force: true });
    return `notify remove (${!pr ? 'gone' : pr.state !== 'OPEN' ? pr.state.toLowerCase() : answered ? 'answered' : 'own'})`;
  }
  // GitHub is still working out the conflicts, so the next tick asks again.
  if (pr.mergeable === 'UNKNOWN') return null;
  // Past 100, some threads and some verdicts cannot be seen, so the PR does not count as ready.
  const ready = pr.headRefOid === record.heads.at(-1) && !pr.isDraft && pr.mergeable === 'MERGEABLE'
    && (pr.commits.nodes[0]?.commit.statusCheckRollup?.state ?? 'SUCCESS') === 'SUCCESS'
    && pr.reviewThreads.totalCount <= 100 && pr.reviewThreads.nodes.every(thread => thread.isResolved)
    && pr.reviews.totalCount <= 100;
  // The verdicts come oldest first, and none of the viewer's is on these changes. When their latest is an approval,
  // it is of an earlier commit and still stands (a dismissed one is not among them), and a push came after it.
  const reapprove = pr.reviews.nodes.findLast(review => review.viewerDidAuthor)?.state === 'APPROVED';
  if (ready) await sendNotification(await findApp(), record.pr, mark, reapprove);
  // The first notification waits until the conditions hold; a reminder whose conditions do not hold is skipped.
  if (ready || record.notifiedAt) {
    await updateState(file, { notifiedAt: record.notifiedAt ?? new Date(now).toISOString(), lastMark: mark });
  }
  return ready ? `notify (${mark}h)` : null;
}

// Notifies the viewer of the PRs that are ready for their approval, and reminds them later.
async function notifyReady() {
  let app;
  const findApp = () => app ??= notifierApp();
  for (const file of await listStateFiles('.notify')) {
    const record = await readState(file).catch(() => null);
    if (!record) continue;
    try {
      const done = await notifyOne(file, record, findApp);
      if (done) console.log(`${record.pr} ${done}`);
    } catch (error) {
      console.error(`${record.pr} ${error.message}`);
    }
  }
}

// Hands a head that moved past the one being reviewed to the next tick, without counting a failure or a re-review.
// Only a review that actually ran lengthens the quiet time.
async function supersede(file, head, ranReview, refund = ranReview) {
  const current = await readState(file).catch(() => null);
  if (!current) return;
  await writeState(file, { ...current, rereviews: current.rereviews - (refund ? 1 : 0),
    supersededRuns: (current.supersededRuns ?? 0) + (ranReview ? 1 : 0), pendingHead: head, pendingSince: new Date().toISOString() });
}

// Runs one re-review for a watched PR. The lead records a successful post with `record`,
// so a run that ends without moving lastPostedAt counts as a failure, unless the head moved meanwhile.
async function run(file) {
  const lock = `${file}.lock`;
  if (!await acquireLock(lock)) return;
  // Whoever creates this file first decides: the lead before it starts a review on GitHub, or run()
  // before it stops the lead. A run stopped while posting would leave a draft that blocks the next post.
  const posting = `${file}.posting`;
  try {
    const before = await readState(file);
    // A push between tick and here would make the lead review a head that is not settled yet.
    const startHead = await fetchPr(before.pr).then(pr => pr.head, () => before.pendingHead);
    // remove may have deleted the watch while GitHub answered; leave it deleted.
    const state = await readState(file).catch(() => null);
    if (!state || state.stoppedReason) return;
    if (startHead !== state.pendingHead) {
      await supersede(file, startHead, false);
      return;
    }
    // The first post of a deferred watch runs as re-review 0, which the lead does not count.
    const initial = state.lastReviewedCommit == null;
    const n = initial ? 0 : state.rereviews + 1;
    const startedAt = new Date().toISOString();
    await writeState(file, { ...state, rereviews: initial ? state.rereviews : n, lastAttemptAt: startedAt });
    const logs = join(watchDir(), 'logs');
    await mkdir(logs, { recursive: true, mode: 0o700 });
    const log = await open(join(logs, `${startedAt.replace(/[:.]/g, '-')}-${parsePrUrl(state.pr).number}.log`), 'w', 0o600);
    // Watches registered before reviewers were recorded have none, so the re-review uses the default reviewers.
    const reviewerArgs = (state.reviewers ?? []).map(spec => `--reviewer ${spec} `).join('');
    const withConsider = state.withConsider ? '--with-consider ' : '';
    const timeout = Number.isFinite(state.timeoutSeconds) ? `--timeout ${state.timeoutSeconds} ` : '';
    const prompt = `/review-team --comment ${withConsider}--rereview ${n}/${state.maxRereviews} ${timeout}${reviewerArgs}${state.pr}`;
    const lead = process.env.REVIEW_TEAM_LEAD_CLI || 'claude';
    await rm(posting, { force: true });
    let movedTo = null;
    const code = await new Promise(done => {
      // The lead runs in its own process group so a hung run can be stopped with its reviewers,
      // which releases the lock and counts the attempt as a failure.
      // A watch registered under a CLAUDE_CONFIG_DIR is re-reviewed under it; the reviewers get it from the lead.
      const child = spawn(lead, ['-p', '--model', 'claude-opus-5-5', '--effort', state.effort, '--permission-mode', 'auto', prompt],
        { cwd: stateRoot(), stdio: ['ignore', log.fd, log.fd], detached: true,
          env: { ...process.env, REVIEW_TEAM_WATCH_POSTING: posting,
            ...(state.claudeConfigDir && { CLAUDE_CONFIG_DIR: state.claudeConfigDir }) } });
      const kill = signal => { try { process.kill(-child.pid, signal); } catch {} };
      let stopping = false;
      let exited = false;
      let force;
      let poll;
      const stop = () => {
        if (stopping) return;
        stopping = true;
        kill('SIGTERM');
        force = setTimeout(() => kill('SIGKILL'), 30000);
      };
      const timer = setTimeout(stop, leadTimeoutMs());
      // A push during the review makes its post useless, so the lead is stopped as soon as the head moves.
      const watchHead = () => {
        poll = setTimeout(async () => {
          const head = await fetchPr(state.pr).then(pr => pr.head, () => null);
          if (exited || stopping) return;
          if (!head || head === startHead) return watchHead();
          const claimed = await writeFile(posting, 'watch\n', { flag: 'wx' }).then(() => true, () => false);
          if (claimed && !exited) { movedTo = head; stop(); }
        }, headPollMs());
      };
      watchHead();
      const finish = result => {
        exited = true;
        clearTimeout(timer);
        clearTimeout(poll);
        clearTimeout(force);
        done(result);
      };
      child.on('error', () => finish(-1));
      child.on('exit', (exitCode, signal) => {
        // Reviewers that ignored SIGTERM may outlive the lead; kill the group before the lock is released.
        if (stopping) kill('SIGKILL');
        finish(exitCode ?? signal);
      });
    });
    await log.close();
    // remove may have deleted the watch while the lead ran; leave it deleted.
    const after = await readState(file).catch(() => null);
    if (after) {
      const posted = after.lastPostedAt && after.lastPostedAt >= startedAt;
      // The lead does not post on a head that moved past the reviewed one; that run is overtaken, not failed.
      // A run stopped for a moved head stays overtaken even if GitHub cannot be asked again.
      const endHead = posted ? null : await fetchPr(state.pr).then(pr => pr.head, () => movedTo);
      if (endHead && (endHead !== startHead || movedTo)) {
        await updateState(file, { lastExitCode: code });
        await supersede(file, endHead, true, !initial);
      } else {
        await updateState(file, { lastExitCode: code, failures: posted ? 0 : after.failures + 1 });
      }
    }
  } finally {
    await rm(posting, { force: true });
    await releaseLock(lock);
  }
}

async function list() {
  for (const file of await listStateFiles()) {
    const s = await readState(file).catch(() => null);
    if (!s) continue;
    const status = s.stoppedReason ? `停止(${s.stoppedReason})` : await locked(prLockPath(s.pr)) ? 'レビュー中' : 'ウォッチ中';
    console.log(`${s.pr}\t${status}\t再レビュー ${s.rereviews}/${s.maxRereviews}\t失敗 ${s.failures}\t期限 ${s.expiresAt}\tレビュー済み ${s.lastReviewedCommit?.slice(0, 12)}`);
  }
}

// The record is written before the state file goes, so wait never sees a watch gone without its reason.
async function deleteWatch(file, { pr, expiresAt, maxRereviews }, reason) {
  await writeState(removedPath(file), { pr, reason, removedAt: new Date().toISOString(), expiresAt, maxRereviews });
  await rm(file, { force: true });
}

async function remove(url) {
  const file = statePath(url);
  const state = await readState(file).catch(() => null);
  // A state file that cannot be read is still removed, so it cannot be left behind out of list's sight.
  if (state) await deleteWatch(file, state, 'removed');
  else await rm(file, { force: true });
  await rm(notifyPath(url), { force: true });
  console.log(`ウォッチをやめました: ${url}`);
}

// Waits until the watch is removed or stopped by a failure. A wait started after the removal reports it at once,
// so a wait stopped by its host can simply be started again.
async function wait(url) {
  const file = statePath(url);
  const pollMs = Number(process.env.REVIEW_TEAM_WAIT_POLL || 30) * 1000;
  for (;;) {
    const state = await readState(file).catch(() => null);
    if (state?.stoppedReason === 'failed') {
      console.log(JSON.stringify({ pr: url, reason: 'failed', stoppedAt: state.stoppedAt }));
      return;
    }
    if (!state) {
      const removed = await readState(removedPath(file)).catch(() => null);
      if (!removed) throw new Error(`ウォッチに登録されていません: ${url}`);
      console.log(JSON.stringify(removed));
      return;
    }
    await new Promise(done => setTimeout(done, pollMs));
  }
}

const plistPath = () => join(homedir(), 'Library', 'LaunchAgents', `${label}.plist`);
export const escapeXml = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// launchd and cron start jobs with a minimal environment, so the current PATH, state and config directories and CLI overrides are copied in.
// CLAUDE_CONFIG_DIR is not: one schedule serves every watch and is rewritten to match the latest rt, so each watch keeps its own (see load).
export const scheduleEnv = () => Object.entries(process.env)
  .filter(([key]) => ['PATH', 'XDG_STATE_HOME', 'XDG_CONFIG_HOME'].includes(key) || (key.startsWith('REVIEW_TEAM_') && !['REVIEW_TEAM_DEPTH', 'REVIEW_TEAM_WATCH_POSTING', 'REVIEW_TEAM_PR_LOCK'].includes(key)));

function plist() {
  const env = scheduleEnv();
  const logs = join(watchDir(), 'logs');
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>${label}</string>
  <key>ProgramArguments</key>
  <array><string>${escapeXml(process.execPath)}</string><string>${escapeXml(script)}</string><string>tick</string></array>
  <key>StartInterval</key><integer>${intervalSeconds}</integer>
  <key>EnvironmentVariables</key>
  <dict>
${env.map(([key, value]) => `    <key>${escapeXml(key)}</key><string>${escapeXml(value)}</string>`).join('\n')}
  </dict>
  <key>StandardOutPath</key><string>${escapeXml(join(logs, 'tick.log'))}</string>
  <key>StandardErrorPath</key><string>${escapeXml(join(logs, 'tick.log'))}</string>
</dict>
</plist>
`;
}

const shellQuote = text => `'${text.replace(/'/g, `'\\''`)}'`;
const cronLine = () => {
  const env = scheduleEnv().map(([key, value]) => `${key}=${shellQuote(value)}`).join(' ');
  return `* * * * * ${env} ${shellQuote(process.execPath)} ${shellQuote(script)} tick >> ${shellQuote(join(watchDir(), 'logs', 'tick.log'))} 2>&1`;
};

async function install() {
  await mkdir(join(watchDir(), 'logs'), { recursive: true, mode: 0o700 });
  if (process.platform !== 'darwin') return { installed: false, cron: cronLine() };
  const domain = `gui/${process.getuid()}`;
  await mkdir(dirname(plistPath()), { recursive: true });
  await execFileAsync('launchctl', ['bootout', `${domain}/${label}`]).catch(() => {});
  await writeFile(plistPath(), plist());
  // ensureInstalled trusts an existing plist, so one that never loaded must not be left behind.
  await execFileAsync('launchctl', ['bootstrap', domain, plistPath()])
    .catch(async error => { await rm(plistPath(), { force: true }); throw error; });
  return { installed: true, plist: plistPath() };
}

// Installs the schedule only when it is missing, so record can call this on every post.
// Linux has no per-user scheduler to write safely, so the crontab line is returned for the lead to report.
async function ensureInstalled() {
  if (process.platform !== 'darwin') return install();
  // A plist written with another PATH or state directory would tick the wrong place, so it is rewritten when it differs.
  if (await readFile(plistPath(), 'utf8').catch(() => null) === plist()) return { installed: false, plist: plistPath() };
  return install();
}

async function uninstall() {
  if (process.platform !== 'darwin') { console.log('crontab -e で tick の行を消してください。'); return; }
  await execFileAsync('launchctl', ['bootout', `gui/${process.getuid()}/${label}`]).catch(() => {});
  await rm(plistPath(), { force: true });
  console.log('tick の登録を外しました。');
}

async function main() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: {
    output: { type: 'string' }, effort: { type: 'string' }, 'with-consider': { type: 'boolean' }, 'act-on': { type: 'string' },
    'max-rereviews': { type: 'string' }, 'ttl-hours': { type: 'string' }, help: { type: 'boolean' },
  } });
  const [command, arg] = positionals;
  if (values.help || !command) { console.log(help); return; }
  if (process.env.REVIEW_TEAM_DEPTH) throw new Error('子レビューからのウォッチ操作は禁止です。');
  if (command === 'record') return record(values);
  if (command === 'defer') return defer(values);
  if (command === 'tick') return tick();
  if (command === 'run') return run(arg);
  if (command === 'list') return list();
  if (command === 'remove') return remove(arg);
  if (command === 'wait') return wait(arg);
  if (command === 'install') {
    const result = await install();
    console.log(result.installed ? `1分ごとの tick を登録しました: ${result.plist}`
      : `launchd が無いので、crontab -e で次の行を足してください:\n${result.cron}`);
    return;
  }
  if (command === 'uninstall') return uninstall();
  throw new Error(`未対応のコマンドです: ${command}`);
}

// Node resolves symlinks for the entry module, so compare real paths (the skill dir is often a symlink).
if (process.argv[1] && realpathSync(process.argv[1]) === script) {
  await main().catch(error => { console.error(error.message); process.exitCode = 2; });
}
