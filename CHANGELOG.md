# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).
Every release has its own section: the CI refuses a version tag without one
(`scripts/check-changelog.sh`).

## [Unreleased]

## [1.0.0] - 2026-12-05

### Added

- First stable release of the AttackScout MCP server, as the `@attackscout/mcp` package, over stdio or Streamable HTTP (bound to 127.0.0.1 by default).
- Tools `check_domain` (overall grade, what to fix, deadlines), `check_ssl`, `check_dns` and `check_email` (SPF, DMARC, DKIM); each takes one argument, `domain`.
- The API key is read only from the `ATTACKSCOUT_API_KEY` environment variable; it is never logged or returned in an answer.
- MCP registry entry (`server.json`) describing the remote server (`https://attackscout.com/api/v1/mcp`), and a manual workflow that publishes it to the registry with OIDC, without any secret.
- Node.js 20 or later.

[Unreleased]: https://github.com/AttackScout/attackscout-mcp/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/AttackScout/attackscout-mcp/releases/tag/v1.0.0
