# Publishing Notease updates

Notease uses Neutralinojs' resource updater. It can replace `resources.neu` and restart the app; it does not replace the native Windows executable. New Neutralino runtime changes therefore still require users to download and replace the portable package.

## One-time public update host

The app source repository can remain private, but the update manifest and downloadable app files must be publicly reachable without GitHub authentication. Create a public repository named `nadith-real/notease-updates` (or change `UPDATE_MANIFEST_URL` and the workflow asset URL if choosing another host). Enable GitHub Pages for that repository from the `main` branch and root folder. The app reads the manifest from:

`https://nadith-real.github.io/notease-updates/update_manifest.json`

GitHub Pages serves `.json` with a JSON content type, which Neutralino's updater requires. The update repository should contain only the public manifest and release assets; it does not need the Notease source. The current workspace's GitHub integration did not have permission to create that repository automatically.

## First install and later releases

1. Set `version` in `neutralino.config.json` and `APP_VERSION` in `resources/js/app-store.js` to the same new version. Tag the source commit `v<version>` and push it.
2. The **Build Notease for Windows** workflow produces a `Notease-Windows-x64-<run>` artifact containing:
   - `Notease-Windows-x64.zip`: the executable, `resources.neu`, and `neutralino.config.json` for initial installs or runtime upgrades.
   - `resources.neu`: the resource bundle the in-app updater installs.
   - `update_manifest.json`: manifest with the public release resource URL.
3. Download those artifacts. In the public `nadith-real/notease-updates` repository, create a GitHub Release tagged `v<version>` and attach `resources.neu` and `Notease-Windows-x64.zip`.
4. Copy the generated `update_manifest.json` to the root of the public update repository's `main` branch. Raw GitHub serves that JSON with the correct content type. Verify the manifest and resource URL open without signing in before announcing the release.

The first updater-enabled release must be installed manually because older embedded builds do not contain updater UI or a sibling `resources.neu`. Users should unzip the portable package and keep the `.exe`, `resources.neu`, and config file together. Future UI/resource updates can then be accepted from the in-app prompt or Settings → Updates. Notes remain in the separate OS application-data folder.
