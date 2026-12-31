# Installing the AttackScout MCP server

Ask the user for an AttackScout API key first. They create it at https://attackscout.com/espace/cles (free account, no card). It starts with `as_live_`. Never print it back or commit it.

## Option 1: remote server, nothing to install

For Cline, add to `cline_mcp_settings.json`:

```json
{
  "mcpServers": {
    "attackscout": {
      "type": "streamableHttp",
      "url": "https://attackscout.com/api/v1/mcp",
      "headers": { "Authorization": "Bearer as_live_YOUR_KEY" }
    }
  }
}
```

Use the tool `audit_domaine` with the argument `domain`.

## Option 2: local server, more detail

Needs Node.js 20 or later and git.

```json
{
  "mcpServers": {
    "attackscout": {
      "command": "npx",
      "args": ["-y", "github:AttackScout/attackscout-mcp"],
      "env": { "ATTACKSCOUT_API_KEY": "as_live_YOUR_KEY" }
    }
  }
}
```

There is no npm package: keep the `github:` prefix. Run `npx -y github:AttackScout/attackscout-mcp --version` once first, because the first download can take a minute.

Tools: `check_domain`, `check_ssl`, `check_dns`, `check_email`, each with the argument `domain`.

## Check that it works

Call `check_domain` (local) or `audit_domaine` (remote) on a domain the user owns. A grade, even partial, means it works. An error about the key means the key is missing, mistyped or revoked.
