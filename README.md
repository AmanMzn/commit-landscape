# Commit Landscape

Turn a git repository's commit history into an evolving, low-poly 3D dusk landscape.

**Live:** https://amanmzn.github.io/commit-landscape/

| Repo concept | Landscape |
|---|---|
| Files (grouped by directory) | Hills |
| Code churn (additions + deletions) | Hill height |
| Authors | Colors of hills and forests (see legend) |
| Bug-fix commits (message matches `fix`, `bug`, `regress`, `revert`) | Storm clouds with lightning over the affected hill |
| Long-stable files | Old, dense, deep-green forests |
| Time | Bottom timeline scrubber with play/pause — replay the repo growing |

## Use it

- Loads a bundled synthetic demo (`demo.json`, 6 authors, ~100 days) by default — works offline.
- Enter `owner/repo` and press **Load** to fetch recent commits from the GitHub REST API
  (latest 40 commits, 30 fetched in detail without a token; 60 with one).
  The optional token is sent only to `api.github.com` and is never stored.
- Drag to orbit, wheel/pinch to zoom, `Space` to play/pause.
- **Download PNG** exports a poster of the current frame with legend, stats, labels and timeline.

## Run locally

No build step. Serve the folder with any static server (ES modules need http):

```sh
python3 -m http.server 8000
```

`tools/gen_demo.py` regenerates `demo.json`. Three.js r160 is vendored in `vendor/` (MIT).

## License

MIT
