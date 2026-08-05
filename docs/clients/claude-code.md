# Claude Code

```bash
npx context-firewall init
npx context-firewall enroll "claude-code"
```

Copy the printed token, then add an MCP server entry to Claude Code's
config (`.claude/mcp.json` or via `claude mcp add`) with the token in the
env block:

```json
{
  "mcpServers": {
    "context-firewall": {
      "command": "npx",
      "args": ["context-firewall", "serve"],
      "env": {
        "CONTEXT_FIREWALL_TOKEN": "cf_...paste-the-printed-token-here..."
      }
    }
  }
}
```

Restart Claude Code (or reload MCP servers) and it will have access to
`get_context`, `list_available`, and `request_access` — governed entirely
by what's in `policy.yaml` for the `claude-code` client.

## Verifying it's working

Ask Claude Code to call `list_available` — it should see only the
namespaces marked `discoverable` in `policy.yaml` (`identity` and
`preferences` out of the box from `init`). Ask it to read something not
yet granted (e.g. `health.allergies`) and it should report that it needs
to request access, not silently fail or return nothing.
