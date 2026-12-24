# Wheel model switching

Switch the model and reasoning effort of a DeepSeek Harness conversation by scrolling over their labels in the composer. A small drum opens above the input: scrolling moves the highlighted row, and the selection is submitted after a short wait. The official model menu is not replaced.

English | [简体中文](README.zh-CN.md)

## Screenshots

Scrolling over the model name opens the wheel above the composer. The
highlighted row is submitted after the configured wait.

![The model wheel opened above the composer](docs/images/model-wheel-en.png)

The plugin page controls confirmation, the settle delay, and which models the
wheel includes.

![Plugin settings for confirmation, wait, and model scope](docs/images/settings-en.png)

## Compatibility

- **Tested with:** DSH `0.3.0-rc.2`, in the DSH Web client.
- **Declared range:** `engines.dsh` is `^0.3.0-rc.2`. The range also admits later `0.3.x` releases, but those have not been tested. DSH `0.4.x` is refused by the version check.
- The plugin uses DSH's client slots, session services, and the current composer DOM to find the model and reasoning-effort labels. These are not a stable public UI contract. A DSH update can stop the labels from responding until the plugin is updated.
- A model must be available through the current session's model catalog for model switching to be useful. Reasoning-effort switching appears only for models that expose effort levels.

Support is limited to what is actually verified. If you need a different DSH version, check the repository's issues before installing.

## Install

Install the published package into the profile you use:

```sh
dsh plugin --profile web add dsh-wheel-switching
```

Replace `web` with another profile name if needed. The package ships its browser code and has no install scripts or build step. Start DSH again or let the profile recompose, then confirm **Wheel model switching** is enabled on the **Plugins** page.

To test a build that is not in the npm registry, create a tarball with `npm pack`, then install that file into a disposable or test profile:

```sh
dsh plugin --profile web add ./dsh-wheel-switching-0.1.0.tgz
```

## Use

1. Open a conversation that has a model selected.
2. Hover over the model name or the reasoning-effort caption in the composer.
3. Scroll the wheel. The drum shows the available choices, with the highlighted row in the center.
4. Stop scrolling and wait for the configured delay (one second by default). A new, blank conversation applies the highlighted choice; other conversations show a confirmation first unless you turned confirmation off.
5. To revert a successful change, click the undo button to the left of the model selector. The undo button covers changes made through the drum and through the official model menu.

Open **Plugins** and select **Wheel model switching** to change:

- whether a non-blank conversation asks for confirmation before switching;
- how long the plugin waits after scrolling stops, from 0.2 to 10 seconds (one second by default);
- which models appear in the model drum, with individual model checkboxes, per-provider select-all, and an all-providers select-all.

The settings page also lists the current catalog. Models that are no longer offered by a loaded provider are removed from the wheel and their stored rules are cleaned up automatically. If a provider's catalog fails to load, its rules are kept because the plugin cannot know which models are still valid.

These settings are stored in the active profile's configuration patch under the plugin's `wheel-switching` row:

```yaml
- id: wheel-switching
  config:
    confirm: true
    settleMs: 1000
    modelWheel:
      default: true
      providers:
        openrouter-custom: false
      models:
        deepseek-account:
          deepseek-flash: false
```

`settleMs` is in milliseconds and must be between 200 and 10000. `modelWheel` uses the same default, provider, and model override resolution as the settings page. The page writes through DSH's configuration service; you can also edit the file directly and reload the profile configuration. If a hand-edited value does not match the schema, the plugin's configuration row fails validation and the settings page stays unavailable until it is corrected.

## Behavior details

- **Wheel gestures.** One mouse-wheel notch moves one row. Trackpad scrolling accumulates until it reaches a notch-sized distance, and a single event advances at most one row. A direction with no further choice does not wrap. Before a gesture starts, a scroll that cannot move in that direction is left to the page; once the drum is active, scrolling over the source label or the drum is kept inside the picker until it closes.
- **Confirmation.** A conversation is non-blank when it has content, is running, or has an admitted first turn. With confirmation on, the prompt appears in the same position after the delay and names the target model or effort. **Switch** applies it; **Cancel**, Escape, or a click outside dismisses it. Scrolling over the model or effort label while the prompt is visible dismisses the prompt and starts adjusting again. Confirmation is on by default.
- **Undo.** A successful change adds an entry to an in-memory history. Undo restores the previous model or effort one entry at a time, including changes made through the official model menu. Sending a message, switching sessions or windows, losing focus, hiding the window, or reloading clears the history. A target that is no longer available is reported and discarded. Changes synced from another window update the current selection but are not undoable in this window.
- **Model scope.** The model drum shows the current catalog filtered by your rules. A provider or all-provider select-all is persistent: models added later are included while that rule is active. The currently selected model remains a valid starting point even if it is not checked, and the first scroll moves to the nearest checked model in that direction. The reasoning-effort drum is not limited by the model rules.
- **Reasoning effort.** Choices follow the current model's catalog and the same rules as the official menu. DeepSeek Account and DeepSeek API hide `off` unless the model uses it as its default. Models without reasoning metadata have no effort drum.
- **Catalog cleanup.** Rules for deleted providers and models are removed when the catalog loads or refreshes, when the settings page opens, and when the wheel is used. A provider whose catalog failed to load is treated as unknown, so its rules and its models are not removed.
- **Failures.** A failed switch leaves the current selection unchanged and shows a notice. If the session is in use by another running DSH instance, the notice explains that case.

## Privacy

The plugin stores its settings in the active DSH profile's configuration patch, on the plugin's `wheel-switching` row (`confirm`, `settleMs`, and `modelWheel`). The settings page writes them through DSH's configuration service. Because they belong to the profile, every browser that opens that profile sees the same settings.

Undo history exists only in page memory. The selected model and reasoning effort are saved by DSH as session state; the plugin does not store them in its configuration.

The plugin has no network requests of its own, no telemetry, and no external service integration. It reads the model catalog and the session state needed to decide whether a conversation is blank, and it applies model or effort changes through DSH's session model-selection path. It does not copy prompt text into plugin storage.

## Known limitations

- The plugin is a browser-side UI extension for the DSH Web client. It does not add a Host tool or a model provider.
- Only wheel input is handled. Keyboard selection, touch dragging, and clicking a row in the drum are not supported.
- The drum displays the catalog's model and provider names and does not reproduce custom model-label extensions such as badges.
- A provider that is absent from both the loaded catalog and the load-failure list is treated as removed and loses its rules.
- Settings belong to the profile rather than to a browser: changing them in one browser changes them for every browser using that profile, and clearing site data does not reset them.
- Hand-edited configuration must match the schema; otherwise the plugin's configuration row fails validation and the settings page is unavailable until the file is corrected.
- The composer labels are located through DSH's current DOM. A DSH upgrade may require a plugin update even within the declared version range.

## Troubleshooting

- **Scrolling does nothing.** Confirm the profile uses DSH `0.3.0-rc.2`, the bundle is enabled, the pointer is over the model name or reasoning-effort caption (not the surrounding composer), and the conversation has a model selected.
- **No model drum choices.** Check that the provider catalog has loaded and that at least one model is checked on the plugin page. Failed providers do not appear in the wheel.
- **The session is reported as in use.** Another DSH process may be using it. Quit other DSH windows or instances and try again.
- **A provider disappeared from the wheel.** If its catalog failed to load, it is not shown; after the catalog succeeds, check the provider again on the plugin page. If the provider was removed, its rules were cleaned up as documented.
- **The settings are not saved, or the page is read-only.** Check that the profile's `wheel-switching` configuration is valid and writable, and inspect DSH logs for configuration validation errors. A profile without the `settings` configuration service also leaves the page read-only.

When reporting a problem, include the DSH version, browser, model provider, reproduction steps, and any browser-console error.

## Development

There is no build step. The browser half is plain JavaScript loaded by DSH's module loader; React and DSH's client packages are provided by the host. The host half imports DSH's `@deepseek-ai/schemastery` peer package to declare its Config schema. Node.js 24 is the tested development runtime.

```sh
npm test       # pure-logic and module-shape tests
npm run check  # tests, manifest checks, and the npm pack file list
npm pack       # build the installable tarball
```

The unit tests cover configuration conversion and normalization, the config-backed preference store, model and effort selection, wheel debouncing, confirmation decisions, undo behavior, and the plugin's slot and configuration registrations. They do not launch DSH or a browser. Release verification therefore also installs the tarball into a disposable DSH profile and exercises the real UI. See the [release checklist](https://github.com/xianyuahai/dsh-wheel-switching/blob/main/docs/RELEASING.md) for the exact gates and compatibility matrix.

Issues and reproducible bug reports are welcome in the [issue tracker](https://github.com/xianyuahai/dsh-wheel-switching/issues).

## License

[MIT](LICENSE)
