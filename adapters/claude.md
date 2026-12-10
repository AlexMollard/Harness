# Harness dialect: Claude Code

- Skills live in `~/.claude/skills/`. Invoke one with the `Skill` tool:
  `Skill(skill: "<name>")`. Slash form: `/<name>`.
- Commands (`/pressure-test`, `/sidenote`, `/squash`) live in `~/.claude/commands/`.
- When Axiom is installed, follow its shared memory contract for durable memory.
- Subagents: the `Agent` tool, per the delegation section — `lean-worker` for
  research, implementation and review (file, shell and web tools only, so it
  starts at about half the prompt of `general-purpose`), `Explore` for sweeps,
  `Plan` for structure questions. Use `general-purpose` only when the task needs
  the browser, artifacts or another MCP tool.
