# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).
Every release has its own section: the CI refuses a version tag without one
(`scripts/check-changelog.sh`).

## [Unreleased]

### Added

- Initial code of the AttackScout MCP server (`bin/`, `src/`, tests).
- MCP registry entry (`server.json`) with the remote server (streamable HTTP), and a manual workflow that publishes it to the registry (OIDC, no secret).

[Unreleased]: https://github.com/AttackScout/attackscout-mcp/commits/main
