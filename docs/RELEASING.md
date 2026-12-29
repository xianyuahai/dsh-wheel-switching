# Releasing

This checklist covers a public GitHub release and an npm publish. A release is
ready only when the checks below have been run against the tarball that will be
published. Local directory links do not replace these checks.

## Compatibility matrix

Add a row only after the real UI checks pass for that version. The declaration
in `engines.dsh` must agree with the supported range.

| DSH version | Surface | Status |
| --- | --- | --- |
| `0.3.0-rc.2` | DSH Web client | Supported for `0.1.0` |
| `0.4.0-rc.1` | DSH Web client | Supported for `0.1.2` |

Later `0.4.x` versions are accepted by `^0.4.0-rc.1` but are not supported until
they are listed above. Do not widen `engines.dsh` to the next minor version
without a row for it.

## Before the release

1. Update the version in `package.json`. Versions already published to npm are
   immutable; prepare a new version instead of replacing one.
2. Run the checks:

   ```sh
   npm run check
   npm test
   npm pack
   ```

   `npm run check` runs the unit tests, validates the manifest and plugin
   identity, and asks npm for the actual pack file list. The pack must not
   contain `test/`, `scripts/`, or `.github/`.
3. Install the generated tarball into a disposable DSH profile created from the
   Web template. Use a separate `$DSH_HOME` where possible, or create a clearly
   named check profile in the test environment. Install the tarball with
   `dsh plugin --profile <check-profile> add <path-to-tarball>`. Do not test
   only the linked checkout.
4. Launch that profile and complete the UI checks below. Use a provider and
   session that contain no sensitive data. Remove the test profile and its
   stored preferences afterwards.

Do not publish when a check is skipped; keep the version unreleased until the
check passes.

## UI checks

- The bundle installs from the tarball, the version check accepts the running
  DSH, and the plugin row is enabled.
- The README screenshots load from the installed package in the plugin details
  page and from the rendered README; no image is missing from the tarball.
- The plugin page shows the intended title, description, and icon in English
  and Chinese, with no metadata or missing-resource diagnostics.
- Scrolling over the model name opens the model drum; scrolling over the
  reasoning-effort caption opens the effort drum. The highlighted row matches
  the wheel direction and the drum does not wrap.
- Scrolling over the workspace, Agent-preset mode, and permission controls opens
  their drums with the host's current choices. Workspace switching carries the
  typed draft to the new workspace. Mode switching changes the displayed preset
  before a turn starts. Permission switching follows the host catalog.
- While a turn is running, a permission switch through the drum shows the
  plugin confirmation only when DSH's risk confirmation will not take over.
  Cancelling it leaves permission unchanged. With the plugin's skip setting
  enabled, the plugin confirmation takes over for Full access and Auto review;
  after the turn ends, no plugin confirmation appears. With the plugin
  confirmation switch off, running permission switches apply directly.
- Switching to Full access or Auto review through the permission drum opens the
  DSH risk confirmation by default. The plugin prompt must not appear at the
  same time. With the skip setting enabled, the plugin confirmation appears
  while a turn is running and the switch runs directly after it is confirmed.
- A new blank conversation applies the selection after the configured wait. A
  conversation with content shows the confirmation prompt when enabled, and
  **Switch**, **Cancel**, Escape, and an outside click behave as documented.
- Turning confirmation off applies the selection directly. Changing the wait
  time to its minimum and maximum limits works and is clamped to 0.2–10
  seconds.
- Model scope checkboxes, a provider select-all, and all-provider select-all
  persist after reload and append to the profile's `wheel-switching` config.
  A model outside the selection does not appear in the drum. The effort drum
  remains available.
- Changing the settings in one browser changes them in a second browser that
  opens the same profile. A valid hand-edit of the profile configuration is
  reflected after the configuration reloads.
- A successful change can be undone, including a change made through the
  official model menu. Sending a message, switching sessions or windows, losing
  focus, hiding the page, or reloading clears the undo affordance.
- Failed switching leaves the selection unchanged and shows a notice. When the
  session is in use elsewhere, the notice explains that condition.
- Refreshing the page and restarting DSH keeps the settings. Clearing browser
  site data does not reset them; editing the profile configuration does.
  Uninstalling or disabling the bundle stops both wheel targets from reacting.
- No unexpected network requests, console errors, or browser-storage writes
  appear. Tooltips, focus behavior, reduced-motion mode, light/dark themes, and
  both languages have been checked in the real UI.

If a real provider or session is unavailable, complete the checks a local
environment allows and explicitly leave the rest unverified. Do not write
"verified" for a version that was only unit-tested.

## Publish

1. Create the public repository under the owner named in `package.json`, then
   push `main`. Verify the repository URL, homepage, and issues URL actually
   resolve. The CI workflow must pass.
2. Create the annotated tag matching the package version, for example `v0.1.0`,
   and push it. For the first release, wait to create the GitHub release until
   after the manual npm publish in step 3: publishing a release triggers the
   workflow, which cannot publish the first version itself.
3. Publish the first version from a clean checkout at that tag. Trusted
   publishing cannot create a new package, so the first publish is manual. Run
   the checks again and publish as the package owner with two-factor
   authentication enabled:

   ```sh
   npm run check
   npm publish --access public
   ```

   Do not commit an npm token.
   If the first release is submitted with `npm stage publish`, npm creates a
   public `0.0.0-stage` placeholder and points `latest` at it until the staged
   version is approved. `npm view dsh-wheel-switching version` reports
   `0.0.0-stage` during that window. After approval, `latest` moves to the real
   version; the placeholder remains in the version list and can be ignored.
4. Create the GitHub release for that tag. The publish workflow runs the checks
   and skips `npm publish` because the version is already on npm.
5. Configure trusted publishing on npmjs.com before the next release:
   - Open the package settings, then **Trusted publishing**, and add a
     **GitHub Actions** publisher.
   - Use user or organization `xianyuahai`, repository `dsh-wheel-switching`,
     and workflow filename `publish.yml`.
   - Check **Allow npm publish**. Configurations created after 2026-09-03 allow
     only staged publishing by default.
   - A new trusted publisher must complete its first successful publish within
     two days, so add it when the next version is ready.
   - Optionally name a GitHub environment in both the trusted publisher and the
     workflow job to require manual approval before publishing.
6. For every later release, bump `package.json`, commit, create and push the
   annotated tag, then create the GitHub release. The release triggers
   `.github/workflows/publish.yml`, which validates the tag against the package
   version, runs `npm run check`, and publishes with
   `npm publish --access public` using OIDC. No npm token or secret is stored
   in the repository, and provenance is generated automatically for the public
   package. The workflow skips the publish step when the version already exists
   on npm.
7. In a fresh environment, install the published package by name with
   `dsh plugin --profile web add dsh-wheel-switching`, confirm the installed
   version, and repeat the smoke checks. The README install instructions are
   part of the release and must work from the registry package.

Listing in a third-party DSH plugin market is a separate submission with its
own index requirements. It is not required for an npm release.

## After an incompatible DSH change

1. Reproduce the failure on the new DSH version before changing the range.
2. Fix the plugin or narrow `engines.dsh` so the version check refuses the
   incompatible runtime. Update the README and compatibility matrix together.
3. Publish and verify a new version. Do not rely on unpublishing an old npm
   version as the rollback mechanism; deprecate it and publish a fix when
   needed.
