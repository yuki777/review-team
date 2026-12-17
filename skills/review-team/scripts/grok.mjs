import { classifyError } from './errors.mjs';

export const grok = {
  command: 'grok',
  async prepare({ model, effort, workDir, promptPath, repo }) {
    // Grok 2.0.21 exposes all built-ins for an empty --tools value. For a packet
    // without a snapshot, give it a non-empty list and deny every tool.
    const permissions = repo
      ? ['--tools', 'Read,Grep,Glob', '--allow', `Read(${repo}/**)`, '--allow', `Grep(${repo}/**)`,
        ...['Bash', 'Edit', 'Write', 'WebFetch', 'WebSearch', 'MCPTool'].flatMap(rule => ['--deny', rule])]
      : ['--tools', 'Read', '--deny', '*'];
    return {
      args: [
        '--prompt-file', promptPath, '--verbatim', '--model', model, '--reasoning-effort', effort,
        '--permission-mode', 'dontAsk', ...permissions, '--no-memory',
        '--no-plan', '--no-subagents', '--disable-web-search', '--output-format', 'streaming-messages-json',
      ],
      cwd: workDir,
      env: {},
    };
  },

  parse({ stdout, stderr, exitCode }) {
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
    if (exitCode !== 0 || result?.is_error
      || typeof result?.subtype === 'string' && result.subtype.startsWith('error_')) {
      const kind = classifyError([...reportedErrors, stderr].join('\n'));
      return fail(kind, 'Grokのレビュー実行が失敗しました。');
    }
    if (!result || result !== events.at(-1) || result.subtype !== 'success'
      || result.is_error !== false || result.stop_reason !== 'end_turn'
      || typeof result.result !== 'string' || !result.result.trim()) {
      return fail('error', 'Grokのレビューが正常完了していないか、本文が空です。');
    }
    return { text: result.result, actualModels, error: null };
  },
};
