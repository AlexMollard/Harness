import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const gate = fileURLToPath(new URL('../claude/hooks/github-billing-gate', import.meta.url));
const bash = [process.env.ProgramFiles, process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'Programs'), process.env['ProgramFiles(x86)']]
  .filter(Boolean).map(root => join(root, 'Git/bin/bash.exe')).find(existsSync) ?? 'bash';
const allow = { decision: 'allow' };
const deny = reason => ({ decision: 'deny', reason });

function check({ name, args }) {
  let payload;
  if (name === 'run_command') {
    if (typeof args.CommandLine !== 'string') throw new Error('Missing CommandLine');
    payload = { tool_name: 'Bash', tool_input: { command: args.CommandLine } };
  } else {
    if (typeof args.TargetFile !== 'string') throw new Error('Missing TargetFile');
    const file = args.TargetFile.replaceAll('\\', '/');
    if (!/(?:^|\/)\.github\/workflows\/[^/]+\.ya?ml$/i.test(file)) return allow;
    if (name !== 'write_to_file' || typeof args.CodeContent !== 'string') {
      return deny('Use write_to_file with the full workflow so agent-core can check every trigger.');
    }
    // The shared gate matches these specific path components case-sensitively.
    const file_path = file.replace(/\.github\/workflows\//i, '.github/workflows/').replace(/\.ya?ml$/i, ext => ext.toLowerCase());
    payload = { tool_name: 'Write', tool_input: { file_path, content: args.CodeContent } };
  }
  const result = spawnSync(bash, [gate], { input: JSON.stringify(payload), encoding: 'utf8', timeout: 8000, windowsHide: true });
  if (result.status !== 0 || result.stderr) throw new Error('Shared billing gate failed');
  if (!result.stdout.trim()) return allow;
  const hook = JSON.parse(result.stdout).hookSpecificOutput;
  if (hook?.permissionDecision !== 'deny') throw new Error('Unexpected billing gate output');
  return deny(hook.permissionDecisionReason);
}

let decision;
try {
  decision = check(JSON.parse(readFileSync(0, 'utf8')).toolCall);
} catch {
  decision = deny('Cannot verify this action: the agent-core billing hook or its runtime failed.');
}
process.stdout.write(JSON.stringify(decision));
