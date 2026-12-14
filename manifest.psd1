# Which core files each harness loads, in order.
# Edit this, then run build.ps1. Composition is decided here and nowhere else.
@{
  # claude omits 70-shared-memory: Axiom's SessionStart hook injects the contract summary and a pointer to the full text.
  # 80-docket is Claude-only: the docket MCP server and its activity hook are registered for Claude Code alone.
  claude   = @('00-identity','10-commit-style','20-principles','30-gatekeeper','50-rtk','60-github-billing','80-docket')
  omp      = @('00-identity','10-commit-style','20-principles','30-gatekeeper','50-rtk','60-github-billing','70-shared-memory')
  hermes   = @('00-identity','10-commit-style','20-principles','30-gatekeeper','50-rtk','60-github-billing','70-shared-memory')
  agy      = @('00-identity','10-commit-style','20-principles','30-gatekeeper','50-rtk','60-github-billing','70-shared-memory')
  codex    = @('00-identity','10-commit-style','20-principles','30-gatekeeper','50-rtk','60-github-billing')
}
