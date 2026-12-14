# devicefarmer.github.io

Source for [https://devicefarmer.github.io](https://devicefarmer.github.io) — the public site and documentation portal for [DeviceFarmer](https://github.com/DeviceFarmer) ([STF](https://github.com/DeviceFarmer/stf)).

Built with [Astro](https://astro.build/) and [Starlight](https://starlight.astro.build/). Documentation under `/docs/` is synced at build time from [`DeviceFarmer/stf`](https://github.com/DeviceFarmer/stf) so docs have a single source of truth.

## Local development

Requires Node.js 24+ and `git`.

```bash
npm ci
npm run dev
```

## Production build & verification

```bash
npm run build
npm run verify
```

### Environment variables

- `STF_DOCS_REF` — Git ref (`master` or release tag such as `v3.12.0`) of `DeviceFarmer/stf` to sparse-checkout `doc/` and `docker/compose/` from (defaults to `master`).
- `BASE_PATH` — Optional base path prefix (defaults to `/`; set automatically to `/pr-preview/pr-<N>/` in PR preview builds).
- `GITHUB_TOKEN` — Optional GitHub token used by `scripts/sync-metadata.mjs` for higher API rate limits when fetching `DeviceFarmer/stf` releases and non-archived `DeviceFarmer` repositories.

## Pull request previews

Every pull request from a `DeviceFarmer/devicefarmer.github.io` branch builds with `BASE_PATH=/pr-preview/pr-<N>/` and publishes a live preview to `https://devicefarmer.github.io/pr-preview/pr-<N>/` (automatically removed when the PR closes).

## License

[Apache-2.0](LICENSE), the same as [DeviceFarmer/stf](https://github.com/DeviceFarmer/stf/blob/master/LICENSE), whose synced documentation the site renders.
