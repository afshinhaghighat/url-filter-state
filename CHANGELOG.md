# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Changed

- Demo: refreshed color palette and typography.
- Demo: icons now come from Lucide.

## [1.0.0] - 2026-12-03

### Added

- `createUrlState(shape, options)`: a codec from a Zod 4 shape to typed state and back.
  - Per-key fallback to defaults, with `safeParse()` reporting `fallback` and `dropped` issues.
  - Repeated parameters for `z.array(...)` keys; invalid items are dropped, valid ones kept.
  - Canonical serialization: defaults omitted, shape order, de-duplicated repeats, foreign parameters preserved.
  - `pageKey` / `resetPageOn` pagination reset, `prefix` for several lists in one URL, per-key `serialize`.
  - Helpers: `toSearch`, `canonicalize`, `update`, `equals`, `isDefault`, `defaults`, `params`.
- `createUrlStateController(codec, adapter)` with `push`, `replace` and `draft` history modes, `commit()` and `reset()`.
- Adapters: `browserHistoryAdapter()` (SSR-safe) and `memoryHistoryAdapter()` with back/forward.
- React hook `useUrlState(codec, { adapter, serverSearch })` from `url-filter-state/react`, including `hrefFor()` for
  real links.
- Live demo, API reference, router adapter recipes, install smoke test and browser acceptance tests.

[Unreleased]: https://github.com/afshinhaghighat/url-filter-state/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/afshinhaghighat/url-filter-state/releases/tag/v1.0.0
