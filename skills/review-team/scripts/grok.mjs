import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { classifyError } from './errors.mjs';

export const grok = {
  command: 'grok',
  async prepare({ model, effort, workDir, prompt, repo }, platform = process.platform) {
    // dontAsk permits local reads by default. Keep the prompt inside the private
    // working directory so the profile need not grant the shared output directory.
    const promptPath = join(workDir, 'prompt.md');
    await writeFile(promptPath, prompt, { mode: 0o600, flag: 'wx' });
    let profile = 'minimal';
    if (repo) {
      // A user profile takes precedence over a project profile with the same name.
      profile = `review-team-${randomUUID()}`;
      const dir = join(workDir, '.grok');
      await mkdir(dir, { mode: 0o700 });
      await writeFile(join(dir, 'sandbox.toml'),
        `[profiles.${profile}]\nextends = "minimal"\nread_only = ${JSON.stringify([repo])}\n`,
        { mode: 0o600, flag: 'wx' });
    }

    // Grok 2.0.21 exposes all built-ins for an empty --tools value. For a packet
    // without a snapshot, give it a non-empty list and deny every tool.
    const permissions = repo
      ? ['--tools', 'Read,Grep,Glob', '--allow', `Read(${repo}/**)`, '--allow', `Grep(${repo}/**)`,
        ...['Bash', 'Edit', 'Write', 'WebFetch', 'WebSearch', 'MCPTool'].flatMap(rule => ['--deny', rule])]
      : ['--tools', 'Read', '--deny', '*'];
    const env = {};
    if (platform === 'darwin') {
      // Grok probes Git internally even with Bash denied. Apple's git shim can
      // request Command Line Tools when minimal blocks developer_dir lookups.
      const bin = join(workDir, 'bin');
      if (bin.includes(':')) throw new Error('Grok の作業パスに「:」は使用できません。');
      await mkdir(bin, { mode: 0o700 });
      await writeFile(join(bin, 'git'), '#!/bin/sh\nexit 1\n', { mode: 0o700, flag: 'wx' });
      env.PATH = process.env.PATH ? `${bin}:${process.env.PATH}` : bin;
    }
    return {
      args: [
        '--prompt-file', promptPath, '--verbatim', '--model', model, '--reasoning-effort', effort,
        '--sandbox', profile, '--permission-mode', 'dontAsk', ...permissions, '--no-memory',
        '--no-plan', '--no-subagents', '--disable-web-search', '--output-format', 'streaming-messages-json',
      ],
      cwd: workDir,
      env,
    };
  },

  parse({ stdout, stderr, exitCode }, repo) {
    const actualModels = [];
    const fail = (kind, message) => ({ text: '', actualModels, error: { kind, message } });
    let events;
    try {
      events = stdout.split(/\r?\n/).filter(line => line.trim()).map(line => JSON.parse(line));
      if (events.some(event => !event || typeof event !== 'object' || Array.isArray(event))) throw new Error();
    } catch {
      const kind = exitCode === 0 ? 'error' : classifyError(stderr);
      return fail(kind, 'Grokから有効な機械可読レビュー結果を取得できませんでした。');
    }
    for (const event of events) {
      // These are CLI execution metadata, not server attestation. Grok may fill
      // missing response IDs from the selected model; never use init.model.
      const usage = event.modelUsage;
      const models = event.type === 'assistant' ? [event.message?.model]
        : event.type === 'result' && usage && typeof usage === 'object' && !Array.isArray(usage)
          ? Object.keys(usage) : [];
      for (const model of models) {
        if (typeof model === 'string' && model.trim() && model !== 'unknown' && !actualModels.includes(model)) actualModels.push(model);
      }
    }
    const result = events.findLast(event => event.type === 'result');
    const reportedErrors = Array.isArray(result?.errors)
      ? result.errors.filter(message => typeof message === 'string') : [];
    const cliError = events.findLast(event => event.type === 'error');
    if (cliError || exitCode !== 0 || result?.is_error
      || typeof result?.subtype === 'string' && result.subtype.startsWith('error_')) {
      const details = [...reportedErrors, cliError?.message, stderr].filter(value => typeof value === 'string' && value.trim());
      return fail(classifyError(details.join('\n')), details[0]?.trim() || 'Grokのレビュー実行が失敗しました。');
    }
    if (!result || result !== events.at(-1) || result.subtype !== 'success'
      || result.is_error !== false || result.stop_reason !== 'end_turn'
      || typeof result.result !== 'string' || !result.result.trim()) {
      return fail('error', 'Grokのレビューが正常完了していないか、本文が空です。');
    }
    const allowed = new Set(['read_file', 'search_tool', 'use_tool', ...(repo ? ['list_dir', 'grep', 'glob'] : [])]);
    const inits = events.filter(event => event.type === 'system' && event.subtype === 'init');
    if (!inits.length || inits.some(init => init.permissionMode !== 'dontAsk'
      || !Array.isArray(init.tools) || init.tools.some(tool => !allowed.has(tool)))) {
      return fail('sandbox_error', 'Grokのツール制限または権限モードを確認できません。');
    }
    return { text: result.result, actualModels, error: null };
  },
};
