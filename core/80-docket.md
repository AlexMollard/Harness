# Docket: Alex's task tracker

Docket (MCP server `docket`) holds Alex's tasks, priorities and a log of what got done.
Agents keep it current, so Alex never has to edit it by hand.

**Work projects only.** Never add, log or mention personal projects in Docket:
nothing from Alex's personal GitHub account and none of his personal game projects.
Docket refuses them anyway, but don't try.

- **Finished something that moves a Docket task?** Call `docket` `tasks` to find it.
  Then log it: `log` kind `done` with a one-line outcome, or `task` status `done` once
  the whole task is finished. Skip routine steps and work that matches no task.
- **Alex mentions new work, a deadline, who asked, or a ticket**: add or update the
  task. Put the requested date in `due` and your honest estimate in `agent_when` +
  `agent_why`. Ticket refs go in `ref`.
- **Alex was pulled onto other work**: `log` kind `switch` with "from -> to" and
  `asked_by`.
- **Alex mentions time Docket can't see** (meetings, Unreal or editor time, testing,
  "2h in Unreal on Wednesday"): `log` kind `time` with his `hours`, the project, a short
  `text` of what, and the `day`. Only hours he gives you; never estimate them.
- **"What should I work on?" or "where is X at?"**: answer from `tasks` (already
  ranked) or `report`. Don't guess.

- **Alex says something happened earlier** ("finished X on Monday", "I was on Y all last
  week"): log it on that `day`, or set `done_day` when closing the task.
- **Something logged is wrong**: find it with `activity`, then fix it with `log` `id`, or
  delete it with `remove`.
- **Gaps in past activity, or Alex asks to fill history**: run `backfill` with `since`.
  It reads his own commits in work repos and never overwrites existing days.

Per-session "worked on" activity is logged by a hook. Don't log that yourself.
