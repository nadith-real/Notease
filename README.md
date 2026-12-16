# Notease

Notease is a lightweight notes app built with plain HTML, CSS, and JavaScript. There is no Node.js runtime, npm install, frontend framework, bundler, or build step in the app. The desktop shell uses Neutralinojs and the operating system's webview.

## Build a Windows executable in GitHub Actions

The repository includes a Windows x64 build workflow. Pull requests, pushes to `main`, manual runs, and `v*.*.*` tags build a portable package using Neutralino's resource bundle format. Download the **Notease-Windows-x64-…** artifact; it contains the install ZIP, `resources.neu`, and update manifest. See [UPDATES.md](docs/UPDATES.md) for publishing releases and enabling the in-app updater.

Node/npm are build-time tools on GitHub's runner only; they are not bundled with Notease. This private repository's GitHub-hosted runner usage draws on the account's included compute allowance and may be billed if that allowance is exceeded.

## Run the desktop app without npm

Neutralinojs needs a small, platform-specific native framework executable; HTML files alone cannot create a desktop window. Download the matching Neutralinojs **v6.11.0** framework binary from the official [Neutralinojs releases](https://github.com/neutralinojs/neutralinojs/releases), place it in `bin/`, and run it from this repository root with directory resources enabled:

```sh
# Linux example; use the executable name supplied for your OS/architecture
./bin/neutralino-linux_x64 --path=. --res-mode=directory
```

On Windows or macOS, run the matching executable with the same `--path=.` and `--res-mode=directory` arguments. Keep `neutralino.config.json` beside the executable's working directory and include the `resources/` directory. For a simple portable release, distribute the framework executable, config, and resources together in a per-platform folder/zip. No compilation is involved.

To view the UI in a browser, serve the `resources/` folder with any static-file server and open its `index.html`. Browser mode uses localStorage for preview/testing; desktop mode uses Neutralino's system storage.

## Data and export

- Desktop notes are saved locally to `notes.json` in the OS application-data area (`NL_DATAPATH`) using Neutralino's filesystem API; data is not uploaded.
- Notes are kept in an app-managed database so editing, tags, archive, and trash work without a separate server.
- **Settings → Markdown backup → Export Markdown** writes one `.md` file per note into a folder you choose. Notes in the archive are included; notes in trash are excluded. Each file includes basic YAML frontmatter for dates, tags, and archive status.
- Images pasted into a note are stored as data URLs in its Markdown content, so they stay with the note and export.

## Project layout

- `neutralino.config.json` — window, data location, and narrowly allow-listed native APIs.
- `resources/index.html` — app UI and styles.
- `resources/js/app-store.js` — no-dependency data and Markdown export adapter.
- `resources/js/neutralino.js` — the official Neutralinojs 6.11.0 browser client, vendored as a small static file (about 18 KB), not installed or executed through npm.

Neutralinojs docs: [first app](https://neutralino.js.org/docs/getting-started/your-first-neutralinojs-app), [project structure](https://neutralino.js.org/docs/configuration/project-structure), [configuration](https://neutralino.js.org/docs/configuration/neutralino.config.json), [native APIs](https://neutralino.js.org/docs/api/overview).
