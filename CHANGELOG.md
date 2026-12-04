# Changelog

This changelog follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Server versions follow [Semantic Versioning](https://semver.org/).

## Unreleased

## [0.1.0] - 2026-12-04

### Added

- Read-only remote MCP server for Polish pay data and payroll calculations. Clients connect over Streamable HTTP without credentials.
- `szukaj_zawodu` and `sprawdz_zarobki_zawodu`: find an occupation, then retrieve observed GUS pay, indexed estimates or statutory rates.
- `policz_netto` and `porownaj_umowy`: calculate monthly take-home pay or compare employment, B2B and mandate contracts.
- Source links, checked dates and the applicable rate year (or `null`) with tool results and errors. A public health endpoint reports the version and available tools.

[0.1.0]: https://github.com/renatachmiel/widelki-mcp/releases/tag/v0.1.0
