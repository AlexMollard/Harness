#!/usr/bin/env node
// Token and cache usage from Claude Code's own session logs (~/.claude/projects).
// Usage: node tools/token-usage.mjs [--days 30] [--by week|day] [--project <substring>] [--self-test]
// Cost is the Anthropic API list-price equivalent, not a subscription bill.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import assert from 'node:assert/strict';

// $/MTok: input, 5m write, 1h write, cache read, output. Source: platform.claude.com/docs/en/about-claude/pricing, read 2026-12-10.
// First matching prefix wins; keep more specific ids above general ones.
const PRICES = [
  ['claude-fable-5', [8, 10, 16, 0.2, 40]],
  ['claude-mythos-5', [8, 10, 16, 0.2, 40]],
  ['claude-opus-5-5', [4, 5, 8, 0.2, 20]],
  ['claude-opus-5', [5, 6.25, 10, 0.5, 25]],
  ['claude-opus-4', [5, 6.25, 10, 0.5, 25]],
  ['claude-sonnet-5-5', [2, 2.5, 4, 0.1, 10]],
  ['claude-sonnet-5', [2, 2.5, 4, 0.2, 10]],
  ['claude-sonnet-4-6', [3, 3.75, 6, 0.3, 15]],
  ['claude-haiku-5-5', [0.1, 0.125, 0.2, 0.01, 0.5]],
  ['claude-haiku-4-5', [1, 1.25, 2, 0.1, 5]],
];
const HAIKU55_LONG = [0.5, 0.625, 1, 0.05, 2.5]; // prompts over 100K tokens

// Returns $ split as { input, write, read, out }, or null for an unknown model.
export function cost(model, u) {
  const promptTokens = u.input + u.w5 + u.w1 + u.read;
  let p = PRICES.find(([prefix]) => model.startsWith(prefix))?.[1];
  if (!p) return null;
  if (model.startsWith('claude-haiku-5-5') && promptTokens > 100_000) p = HAIKU55_LONG;
  return { input: (u.input * p[0]) / 1e6, write: (u.w5 * p[1] + u.w1 * p[2]) / 1e6, read: (u.read * p[3]) / 1e6, out: (u.out * p[4]) / 1e6 };
}
const sum = (c) => c.input + c.write + c.read + c.out;

function selfTest() {
  const u = { input: 1e6, w5: 1e6, w1: 1e6, read: 1e6, out: 1e6 };
  assert.deepEqual(cost('claude-opus-5-5', u), { input: 4, write: 13, read: 0.2, out: 20 });
  assert.equal(sum(cost('claude-opus-5-20261001', u)), 5 + 6.25 + 10 + 0.5 + 25);
  assert.equal(sum(cost('claude-haiku-5-5', { input: 1000, w5: 0, w1: 0, read: 0, out: 0 })), 0.0001);
  assert.equal(sum(cost('claude-haiku-5-5', { input: 200_000, w5: 0, w1: 0, read: 0, out: 0 })), 0.1);
  assert.equal(cost('gpt-unknown', u), null);
  console.log('self-test ok');
}

function args() {
  const a = process.argv.slice(2);
  const get = (k, d) => (a.includes(k) ? a[a.indexOf(k) + 1] : d);
  return { days: Number(get('--days', 30)), by: get('--by', 'week'), project: get('--project', ''), selfTest: a.includes('--self-test') };
}

function* jsonlFiles(dir, sinceMs) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) yield* jsonlFiles(p, sinceMs);
    else if (e.name.endsWith('.jsonl') && fs.statSync(p).mtimeMs >= sinceMs) yield p;
  }
}

const blank = () => ({ req: 0, input: 0, w5: 0, w1: 0, read: 0, out: 0, cost: 0, $write: 0, $read: 0, $out: 0, unpriced: 0 });
function add(map, key, u, c) {
  const b = map.get(key) ?? map.set(key, blank()).get(key);
  b.req++;
  for (const k of ['input', 'w5', 'w1', 'read', 'out']) b[k] += u[k];
  if (c === null) return void b.unpriced++;
  b.cost += sum(c);
  b.$write += c.write;
  b.$read += c.read;
  b.$out += c.out;
}

function periodKey(ts, by) {
  const d = new Date(ts);
  if (by === 'day') return d.toISOString().slice(0, 10);
  const monday = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - ((d.getUTCDay() + 6) % 7)));
  return 'wk ' + monday.toISOString().slice(0, 10);
}

const M = (n) => (n / 1e6).toFixed(1) + 'M';
const pct = (n, d) => (d ? ((100 * n) / d).toFixed(1) + '%' : '-');
function table(title, map, sortByKey = false) {
  const rows = [...map.entries()].sort(sortByKey ? (a, b) => a[0].localeCompare(b[0]) : (a, b) => b[1].cost - a[1].cost);
  console.log(`\n## ${title}\n`);
  console.log('| | requests | avg prompt | cache hit | write share | output | list $ | $ on writes | $ on reads | $ on output |');
  console.log('|---|---|---|---|---|---|---|---|---|---|');
  for (const [k, b] of rows) {
    const prompt = b.input + b.w5 + b.w1 + b.read;
    const avg = Math.round(prompt / b.req / 1000) + 'K';
    console.log(`| ${k} | ${b.req} | ${avg} | ${pct(b.read, prompt)} | ${pct(b.w5 + b.w1, prompt)} | ${M(b.out)} | ${b.cost.toFixed(2)}${b.unpriced ? ` (+${b.unpriced} unpriced)` : ''} | ${pct(b.$write, b.cost)} | ${pct(b.$read, b.cost)} | ${pct(b.$out, b.cost)} |`);
  }
}

async function main() {
  const o = args();
  if (o.selfTest) return selfTest();
  const sinceMs = Date.now() - o.days * 864e5;
  const root = path.join(os.homedir(), '.claude', 'projects');
  const seen = new Set();
  const byPeriod = new Map(), byModel = new Map(), byKind = new Map(), byEffort = new Map(), byAgent = new Map(), total = new Map();
  const sessions = new Set(), agents = new Set();
  for (const file of jsonlFiles(root, sinceMs)) {
    if (o.project && !file.toLowerCase().includes(o.project.toLowerCase())) continue;
    const rl = readline.createInterface({ input: fs.createReadStream(file), crlfDelay: Infinity });
    for await (const line of rl) {
      if (!line.includes('"usage"')) continue;
      let r;
      try { r = JSON.parse(line); } catch { continue; }
      const m = r.message, us = m?.usage;
      if (!us || !m.model || m.model === '<synthetic>' || !r.timestamp || Date.parse(r.timestamp) < sinceMs) continue;
      // Streaming writes one record per content block with identical usage; count each request once.
      const key = `${m.id}:${r.requestId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const cc = us.cache_creation;
      const u = {
        input: us.input_tokens ?? 0,
        w5: cc ? cc.ephemeral_5m_input_tokens ?? 0 : us.cache_creation_input_tokens ?? 0,
        w1: cc ? cc.ephemeral_1h_input_tokens ?? 0 : 0,
        read: us.cache_read_input_tokens ?? 0,
        out: us.output_tokens ?? 0,
      };
      const c = cost(m.model, u);
      sessions.add(r.sessionId);
      if (r.agentId) agents.add(r.agentId);
      add(total, 'all', u, c);
      add(byPeriod, periodKey(r.timestamp, o.by), u, c);
      add(byModel, m.model, u, c);
      const kind = r.isSidechain || file.includes(`${path.sep}subagents${path.sep}`) ? 'subagent' : 'main';
      add(byKind, kind, u, c);
      add(byKind, `${kind} · ${m.model}`, u, c);
      if (kind === 'subagent') add(byAgent, `${typeof r.attributionAgent === 'string' ? r.attributionAgent : 'unknown'} · ${m.model}`, u, c);
      add(byEffort, String(r.effort ?? 'unset'), u, c);
      // Advisor calls run as a separate iteration whose tokens are not in the top-level usage.
      for (const it of us.iterations ?? []) {
        if (it.type !== 'advisor_message') continue;
        const ua = { input: it.input_tokens ?? 0, w5: it.cache_creation?.ephemeral_5m_input_tokens ?? 0, w1: it.cache_creation?.ephemeral_1h_input_tokens ?? 0, read: it.cache_read_input_tokens ?? 0, out: it.output_tokens ?? 0 };
        const ca = cost(it.model, ua);
        add(total, 'all', ua, ca);
        add(byPeriod, periodKey(r.timestamp, o.by), ua, ca);
        add(byModel, `${it.model} (advisor)`, ua, ca);
        add(byKind, `advisor · ${kind} · ${it.model}`, ua, ca);
      }
    }
  }
  console.log(`# Claude Code token usage, last ${o.days} days${o.project ? `, projects matching "${o.project}"` : ''}`);
  console.log(`\nGenerated ${new Date().toISOString().slice(0, 16)}Z from ${root}. ${sessions.size} sessions, ${agents.size} subagent runs. "list $" is the API list-price equivalent, not a subscription bill.`);
  table('Total', total);
  table('By model', byModel);
  table('Main conversation vs subagents', byKind);
  table('Subagents by agent type', byAgent);
  table('By effort', byEffort);
  table(`By ${o.by}`, byPeriod, true);
}

await main();
