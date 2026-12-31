# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).
Every release has its own section: the CI refuses a version tag without one
(`scripts/check-changelog.sh`).

## [Unreleased]

## [1.0.1] - 2026-12-31

### Fixed

- `check_ssl` looked for a family of checks that the API does not use and always answered "Nothing to fix". It now reports the certificate, TLS, HTTPS and basic security header checks.
- A theme without any check in the result now says that nothing can be concluded, instead of "Nothing to fix".
- README: the remote server comes first, the local server starts from GitHub (`npx -y github:AttackScout/attackscout-mcp`). The `@attackscout/mcp` package it named was never published on npm.
- README and quota message: the real quotas of a free key (5 audit requests per day per key, 10 per account, 60 requests per hour).

### Changed

- Command-line help and start-up messages in English.
- `llms-install.md` added, for assistants that install the server themselves.

### Security

- Dependency lock file updated: cross-spawn 7.1.2 and hono 4.13.28.

## [1.0.0] - 2026-12-05

### Added

- First stable release of the AttackScout MCP server, as the `@attackscout/mcp` package, over stdio or Streamable HTTP (bound to 127.0.0.1 by default).
- Tools `check_domain` (overall grade, what to fix, deadlines), `check_ssl`, `check_dns` and `check_email` (SPF, DMARC, DKIM); each takes one argument, `domain`.
- The API key is read only from the `ATTACKSCOUT_API_KEY` environment variable; it is never logged or returned in an answer.
- MCP registry entry (`server.json`) describing the remote server (`https://attackscout.com/api/v1/mcp`), and a manual workflow that publishes it to the registry with OIDC, without any secret.
- Node.js 20 or later.

[Unreleased]: https://github.com/AttackScout/attackscout-mcp/compare/v1.0.1...HEAD
[1.0.1]: https://github.com/AttackScout/attackscout-mcp/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/AttackScout/attackscout-mcp/releases/tag/v1.0.0
