# RF SpecLab in Codex Cloud

This bundle contains the RF Lab source, StrictDoc evidence and exported pages, and consistent SQLite snapshots for the local specification catalog. Source standard PDFs and the Windows virtual environment stay on the original machine. Standards browsing works from the snapshots.

In a Codex Cloud Linux workspace, unpack the bundle, enter the RF-SpecLab directory, and run:

```sh
bash cloud/bootstrap.sh
RF_SPECLAB_HOST=0.0.0.0 PORT=3000 node cloud/serve.cjs
```

The first command needs the fixed upstream GitHub release and PyPI. The workspace needs Node.js 18 or newer, Python 3 with venv, curl, tar, and sha256sum. After verifying the installation, check `/lab/` on port 3000 and open it through the environment's authenticated HTTP preview for that port. The standard catalog runs on the same preview origin and its internal listener stays on loopback.

For work across separate Cloud tasks, keep project changes in a connected private repository or export them from the task. The two SQLite snapshots can be imported from this bundle when initializing a fresh workspace.
