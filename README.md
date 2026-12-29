# Wheel switching

Scroll over the model, reasoning effort, workspace, mode, or permission controls in the DeepSeek Harness composer to switch them with a wheel picker. The official menus are not replaced.

English | [简体中文](README.zh-CN.md)

## Screenshots

Scrolling over a selector opens the wheel above the composer. The highlighted
row is submitted after the configured wait.

![The model wheel opened above the composer](docs/images/model-wheel-en.png)

The plugin page controls confirmation, the settle delay, which models the wheel
includes, and whether permission switches skip the DSH risk confirmation.

![Plugin settings for confirmation, wait, permission risk, and model scope](docs/images/settings-en.png)

## Compatibility

- **Tested with:** DSH `0.4.0-rc.1`, in the DSH Web client.
- **Declared range:** `engines.dsh` is `^0.4.0-rc.1`. The range also admits the `0.4.0` release and later `0.4.x` releases, but those have not been tested. DSH `0.5.x` is refused by the version check.
- The plugin uses DSH's client slots, session services, catalogs, and the current composer DOM to find the model/effort labels and the workspace, Agent-preset, and permission controls. These are not a stable public UI contract. A DSH update can stop some controls from responding until the plugin is updated.
- A model must be available through the current session's model catalog for model switching to be useful. Reasoning-effort switching appears only for models that expose effort levels.
- Workspace and mode switching are available before a session starts. Permission switching requires a session and follows the host's permission catalog (including experimental presets only when the host offers them).

Support is limited to what is actually verified. If you need a different DSH version, check the repository's issues before installing.

## Install

Install the published package into the profile you use:

```sh
dsh plugin --profile web add dsh-wheel-switching
```

Replace `web` with another profile name if needed. The package ships its browser code and has no install scripts or build step. Start DSH again or let the profile recompose, then confirm **Wheel switching** is enabled on the **Plugins** page.

To test a build that is not in the npm registry, create a tarball with `npm pack`, then install that file into a disposable or test profile:

```sh
dsh plugin --profile web add ./dsh-wheel-switching-0.1.2.tgz
```

## Use

1. Open a conversation or the new-session screen. The selected model/effort, workspace, mode, and permission controls appear in the composer when available.
2. Hover over one of those controls and scroll the wheel.
3. The drum shows the available choices, with the highlighted row in the center.
4. Stop scrolling and wait for the configured delay (one second by default). A new, blank conversation applies model/effort changes directly; other conversations ask first unless you turned confirmation off. A permission switch asks with the plugin confirmation only while a turn is running and DSH's risk confirmation will not take over.
5. Switching to Full access or Auto review (when offered by the host) still opens DSH's own risk confirmation by default. The optional setting below can skip that confirmation for wheel-driven permission switches; while a turn is running, the plugin confirmation then takes its place.
6. To revert a model or reasoning-effort change, click the undo button to the left of the model selector. Undo covers changes made through the drum and through the official model menu; it does not cover workspace, mode, or permission changes.

Open **Plugins** and select **Wheel switching** to change:

- whether a non-blank conversation asks before a model or reasoning-effort switch, and whether a running turn asks before a permission switch when DSH's risk confirmation does not take over;
- how long the plugin waits after scrolling stops, from 0.2 to 10 seconds (one second by default);
- which models appear in the model drum, with individual model checkboxes, per-provider select-all, and an all-providers select-all;
- whether wheel permission switches skip DSH's risk confirmation for Full access and Auto review (off by default; affects the plugin's wheel only).

The settings page also lists the current catalog. Models that are no longer offered by a loaded provider are removed from the wheel and their stored rules are cleaned up automatically. If a provider's catalog fails to load, its rules are kept because the plugin cannot know which models are still valid.

These settings are stored in the active profile's configuration patch under the plugin's `wheel-switching` row:

```yaml
- id: wheel-switching
  config:
    confirm: true
    settleMs: 1000
    skipPermissionRiskConfirmation: false
    modelWheel:
      default: true
      providers:
        openrouter-custom: false
      models:
        deepseek-account:
          deepseek-flash: false
```

`settleMs` is in milliseconds and must be between 200 and 10000. `skipPermissionRiskConfirmation` defaults to `false`; setting it to `true` affects only wheel-driven permission switches and lets `/permission` run directly for Full access and Auto review. `modelWheel` uses the same default, provider, and model override resolution as the settings page. The page writes through DSH's configuration service; you can also edit the file directly and reload the profile configuration. If a hand-edited value does not match the schema, the plugin's configuration row fails validation and the settings page stays unavailable until it is corrected.

## Behavior details

- **Wheel gestures.** One mouse-wheel notch moves one row. Trackpad scrolling accumulates until it reaches a notch-sized distance, and a single event advances at most one row. A direction with no further choice does not wrap. Before a gesture starts, a scroll that cannot move in that direction is left to the page; once the drum is active, scrolling over the source label or the drum is kept inside the picker until it closes.
- **Confirmation.** A conversation is non-blank when it has content, is running, or has an admitted first turn. With confirmation on, the model/effort prompt appears in the same position after the delay and names the target model or effort. **Switch** applies it; **Cancel**, Escape, or a click outside dismisses it. Scrolling over the model or effort label while the prompt is visible dismisses the prompt and starts adjusting again. Confirmation is on by default. Workspace and mode changes never use this plugin confirmation.
- **Permission confirmation.** While a turn is running, a permission switch uses the plugin confirmation only when DSH's risk confirmation will not handle the target. For Full access and Auto review, an enabled DSH risk confirmation takes precedence, so the plugin does not add a second prompt. If `skipPermissionRiskConfirmation` is enabled, the plugin confirmation takes over for those two presets. After the turn ends, the plugin does not ask. The confirmation decision uses the state and settings at the moment the wheel settles; a prompt that is already open stays until confirm or cancel.
- **Permission risk.** Switching permissions follows the host catalog. Full access and Auto review use DSH's risk dialog by default; the plugin opens that dialog through the official permission menu. With `skipPermissionRiskConfirmation` enabled, the plugin submits `/permission <preset>` instead, after its own confirmation when a turn is running.
- **Workspace and mode.** Workspace and mode choices come from the current host lists. Workspace commits use the official picker path, so a typed draft moves to the selected workspace. Mode commits use the official Agent-preset path, so staging and refusal behavior stay the same as the official chip. Both controls can be used before a session is started; permission switching needs a session.
- **Undo.** A successful change adds an entry to an in-memory history. Undo restores the previous model or effort one entry at a time, including changes made through the official model menu. Sending a message, switching sessions or windows, losing focus, hiding the window, or reloading clears the history. A target that is no longer available is reported and discarded. Changes synced from another window update the current selection but are not undoable in this window.
- **Model scope.** The model drum shows the current catalog filtered by your rules. A provider or all-provider select-all is persistent: models added later are included while that rule is active. The currently selected model remains a valid starting point even if it is not checked, and the first scroll moves to the nearest checked model in that direction. The reasoning-effort drum is not limited by the model rules.
- **Reasoning effort.** Choices follow the current model's catalog and the same rules as the official menu. DeepSeek Account and DeepSeek API hide `off` unless the model uses it as its default. Models without reasoning metadata have no effort drum.
- **Catalog cleanup.** Rules for deleted providers and models are removed when the catalog loads or refreshes, when the settings page opens, and when the wheel is used. A provider whose catalog failed to load is treated as unknown, so its rules and its models are not removed.
- **Failures.** A failed switch leaves the current selection unchanged and shows a notice. If the session is in use by another running DSH instance, the notice explains that case.

## Privacy

The plugin stores its settings in the active DSH profile's configuration patch, on the plugin's `wheel-switching` row (`confirm`, `settleMs`, `skipPermissionRiskConfirmation`, and `modelWheel`). The settings page writes them through DSH's configuration service. Because they belong to the profile, every browser that opens that profile sees the same settings.

Undo history exists only in page memory. The selected model and reasoning effort are saved by DSH as session state; the plugin does not store them in its configuration.

The plugin has no network requests of its own, no telemetry, and no external service integration beyond DSH's own client APIs. It reads the model catalog, workspace list, Agent-preset roster, permission catalog, and the session state needed to decide whether a conversation is blank. Model/effort changes use DSH's session model-selection path; workspace and mode changes use DSH's official selector actions; permission changes use DSH's permission command or official risk dialog. It does not copy prompt text into plugin storage.

## Known limitations

- The plugin is a browser-side UI extension for the DSH Web client. It does not add a Host tool or a model provider.
- Only wheel input is handled. Keyboard selection, touch dragging, and clicking a row in the drum are not supported.
- The drum displays the catalog's model and provider names and does not reproduce custom model-label extensions such as badges. For workspace, mode, and permission it shows the name plus the host's description or path.
- A provider that is absent from both the loaded catalog and the load-failure list is treated as removed and loses its rules.
- Settings belong to the profile rather than to a browser: changing them in one browser changes them for every browser using that profile, and clearing site data does not reset them.
- Hand-edited configuration must match the schema; otherwise the plugin's configuration row fails validation and the settings page is unavailable until the file is corrected.
- The composer labels are located through DSH's current DOM. A DSH upgrade may require a plugin update even within the declared version range.
- Workspace and mode commits are routed through the official menu items. If DSH changes that menu structure, the plugin reports an error instead of guessing a target.

## Troubleshooting

- **Scrolling does nothing.** Confirm the profile uses DSH `0.4.0-rc.1`, the bundle is enabled, the pointer is over the target control (not the surrounding composer), and that control is available. Model/effort needs a session with a model; permission needs a session and a loaded permission catalog; workspace and mode need their host catalogs to have loaded.
- **No model drum choices.** Check that the provider catalog has loaded and that at least one model is checked on the plugin page. Failed providers do not appear in the wheel.
- **The session is reported as in use.** Another DSH process may be using it. Quit other DSH windows or instances and try again.
- **A provider disappeared from the wheel.** If its catalog failed to load, it is not shown; after the catalog succeeds, check the provider again on the plugin page. If the provider was removed, its rules were cleaned up as documented.
- **The settings are not saved, or the page is read-only.** Check that the profile's `wheel-switching` configuration is valid and writable, and inspect DSH logs for configuration validation errors. A profile without the `settings` configuration service also leaves the page read-only.
- **A permission switch asks for confirmation.** This is DSH's risk dialog for Full access or Auto review. Enable "Skip the DSH risk confirmation for permission switching" on the plugin page if you want wheel-driven permission switches to run directly.
- **Two permission confirmations appear.** The plugin should not add its own prompt while DSH's risk dialog is enabled. Check that `skipPermissionRiskConfirmation` is off for Full access/Auto review; with it on, the plugin confirmation is the intended replacement.
- **A running permission switch did not ask.** The plugin confirmation switch must be on, the turn must still be running when the wheel settles, and—for Full access/Auto review—DSH's risk confirmation must be disabled (skip setting on) for the plugin to take over.

When reporting a problem, include the DSH version, browser, model provider, reproduction steps, and any browser-console error.

## Development

There is no build step. The browser half is plain JavaScript loaded by DSH's module loader; React and DSH's client packages are provided by the host. The host half imports DSH's `@deepseek-ai/schemastery` peer package to declare its Config schema. Node.js 24 is the tested development runtime.

```sh
npm test       # pure-logic and module-shape tests
npm run check  # tests, manifest checks, and the npm pack file list
npm pack       # build the installable tarball
```

The unit tests cover configuration conversion and normalization, the config-backed preference store, model/effort selection, workspace/mode/permission choice building, menu target matching, wheel debouncing, confirmation decisions, undo behavior, and the plugin's slot and configuration registrations. They do not launch DSH or a browser. Release verification therefore also installs the tarball into a disposable DSH profile and exercises the real UI. See the [release checklist](https://github.com/xianyuahai/dsh-wheel-switching/blob/main/docs/RELEASING.md) for the exact gates and compatibility matrix.

Issues and reproducible bug reports are welcome in the [issue tracker](https://github.com/xianyuahai/dsh-wheel-switching/issues).

## License

[MIT](LICENSE)
