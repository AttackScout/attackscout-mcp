# AttackScout MCP server

[![AttackScout MCP server on Glama](https://glama.ai/mcp/servers/AttackScout/attackscout-mcp/badges/score.svg)](https://glama.ai/mcp/servers/AttackScout/attackscout-mcp)
[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-attackscout-attackscout-mcp-1f0b1f87/badge.svg)](https://www.tensorblock.co/mcp/servers/github-attackscout-attackscout-mcp-1f0b1f87)


Ask your AI assistant what a stranger on the Internet can see of a domain: a grade from A to F, SSL/TLS, DNS and registration, email authentication (SPF, DKIM, DMARC) and dated deadlines. Read only: it looks at what is already public and changes nothing.

There are two ways to use it. Both need the same free API key.

| | Remote server | Local server |
|---|---|---|
| Install | Nothing, one URL | Node.js 20 or later |
| Best for | A quick grade and the list of failed checks | The full detail: what to fix by theme, deadlines, DNS records to paste when possible |
| Tools | 1 (name and answers in French) | 4 (English or French) |

## 1. Get a free API key

Create it at [attackscout.com/espace/cles](https://attackscout.com/espace/cles?utm_source=mcp&utm_medium=agent&utm_campaign=mcp-cle) (free account with a verified email address, no card). The key starts with `as_live_` and is shown only once. In the examples below, replace `as_live_YOUR_KEY` with it. Do not commit it to a repository.

## 2a. Remote server

Endpoint: `https://attackscout.com/api/v1/mcp` (Streamable HTTP). Your client sends the key in the `Authorization: Bearer` header.

**Claude Code**

```sh
claude mcp add --scope user --transport http attackscout https://attackscout.com/api/v1/mcp --header "Authorization: Bearer as_live_YOUR_KEY"
```

**Claude Desktop and claude.ai**: add a custom connector with the URL above, choose the **API key** sign-in method, paste the key and send it as **Authorization: Bearer**.

**Cursor**, in `~/.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "attackscout": {
      "url": "https://attackscout.com/api/v1/mcp",
      "headers": { "Authorization": "Bearer as_live_YOUR_KEY" }
    }
  }
}
```

**VS Code**, in `.vscode/mcp.json` (VS Code asks for the key and stores it, it is not in the file):

```json
{
  "inputs": [
    { "type": "promptString", "id": "attackscout-key", "description": "AttackScout API key", "password": true }
  ],
  "servers": {
    "attackscout": {
      "type": "http",
      "url": "https://attackscout.com/api/v1/mcp",
      "headers": { "Authorization": "Bearer ${input:attackscout-key}" }
    }
  }
}
```

**ChatGPT**: not supported today. ChatGPT accepts MCP servers with OAuth or without authentication, not with an API key.

| Tool | Argument | What it returns |
|---|---|---|
| `audit_domaine` | `domain` | Grade A to F, codes and severity of the failed checks, number of deadlines, result `id` |

The server also lists `lire_resultat` and `lister_echeances`. They do not work today (31 December 2026): they answer with an empty error. A fix is on its way. For the details of a finding and for deadlines, use the local server.

## 2b. Local server

It runs from this repository; there is no npm package. The first start takes up to a minute while npx downloads it.

**Claude Code**

```sh
claude mcp add --scope user attackscout --env ATTACKSCOUT_API_KEY=as_live_YOUR_KEY -- npx -y github:AttackScout/attackscout-mcp
```

**Claude Desktop** (`claude_desktop_config.json`) and **Cursor** (`~/.cursor/mcp.json`):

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

**VS Code** uses the same `command`, `args` and `env`, under `servers` instead of `mcpServers`.

npx needs `git` for this. If your client gives up on the first start, run `npx -y github:AttackScout/attackscout-mcp --version` once in a terminal, then restart the client.

| Tool | What it returns |
|---|---|
| `check_domain` | Overall grade, everything to fix, deadlines |
| `check_ssl` | Certificate, TLS, HTTPS and basic security headers |
| `check_dns` | DNS and domain registration, with the DNS record to paste when one can be computed |
| `check_email` | SPF, DKIM, DMARC and related records, with the DNS record to paste when one can be computed |

Each tool takes one argument, `domain`. Answers are in English; set `ATTACKSCOUT_LANG=fr` for French. For a local HTTP server on `127.0.0.1`: `npx -y github:AttackScout/attackscout-mcp --http --port 3333`.

## 3. Try it

> Check yourdomain.com with AttackScout and tell me what to fix first.

Without a valid key, every audit answers with an error that says so; nothing is audited.

## Limits

With a free account: 60 requests per hour and 5 audit requests per day per key, 10 per day for the whole account, 2 active keys. A result less than 24 hours old comes from the cache and still counts, so four `check_*` calls on one domain use four audit requests. The quotas shown in your account are the ones that apply. A domain whose owner asked not to be audited is refused.

## Privacy

- **Sent:** the domain name you ask about and your API key, to `https://attackscout.com`. The local server sends nothing else, has no telemetry and writes no file.
- **Kept by AttackScout:** the audit result for 30 days, and for your key its last use and the number of requests and audits per day. The key itself is stored only as a hash. See the [privacy policy](https://attackscout.com/en/privacy).
- **Seen by the audited domain:** ordinary public requests from our probe, which identifies itself as `AttackScout-Probe`.

## On Glama

The [Glama listing](https://glama.ai/mcp/servers/AttackScout/attackscout-mcp) lets you browse the tools and see the quality score before you install anything.

## Development

```sh
npm ci
npm test
```

Part of [AttackScout](https://attackscout.com/en?utm_source=github&utm_medium=repo&utm_campaign=attackscout-mcp), who maintain this server. Security reports: see [SECURITY.md](SECURITY.md). License: MIT.
