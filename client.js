/**
 * Browser half of dsh-wheel-switching.
 *
 * Hover the model label or the reasoning effort caption in the composer and
 * scroll to switch. Both targets show a date-picker style drum; scrolling
 * moves the highlighted row and only the row reached when the gesture settles
 * is submitted through the same per-session ModelDirectory the official menu
 * uses. Model choices are constrained by rules edited on the plugin's page
 * and stored in the DSH profile configuration; effort choices always follow
 * the current model's catalog. The selected model and effort are saved by DSH
 * as session state, not by this plugin.
 */
window.__ModuleLoader__.load({
  id: 'dsh-wheel-switching',
  factory(require) {
    const {
      createElement: h,
      Fragment,
      useEffect,
      useId,
      useLayoutEffect,
      useRef,
      useState,
      useSyncExternalStore,
    } = require('react')

    const NS = 'wheelSwitching'
    const CONFIG_ENTRY_ID = 'wheel-switching'
    const zh = {
      'settings.switchTitle': '切换确认与等待时间',
      'settings.confirmLabel': '切换前显示确认提示',
      'settings.confirmHint': '非空白会话指已有内容、正在生成，或首轮尚未开始的对话。模型和推理等级在非空白会话切换前提示；权限在当前轮运行中切换、且 DSH 风险确认不会接管时提示。关闭后这些切换都直接执行。',
      'settings.permissionTitle': '权限切换',
      'settings.skipPermissionRiskLabel': '跳过权限切换时的 DSH 风险确认',
      'settings.skipPermissionRiskHint': '仅影响滚轮切换。默认关闭：切到完全权限或自动审查时显示 DSH 的风险确认；开启后直接执行 /permission，不再显示该确认。若当前轮正在运行，改由插件的确认提示补位。',
      'settings.settleLabel': '停手后等待时间',
      'settings.settleUnit': '秒',
      'settings.settleHint': '范围 0.2–10 秒，默认 1 秒；停手达到该时间后提交，或显示确认提示。',
      'settings.modelsTitle': '模型滚动范围',
      'settings.modelsHint': '只有勾选的模型会出现在模型轮盘中；推理等级轮盘不受此设置影响。',
      'settings.allProviders': '全部 provider',
      'settings.loading': '正在加载模型列表…',
      'settings.loadError': '模型列表加载失败：{message}',
      'settings.retry': '重试',
      'settings.empty': '暂无可用模型',
      'settings.failure': '{name} 的模型列表加载失败：{message}。已保留现有配置。',
      'settings.pruned': '已自动移除 {count} 项不再可用的配置。',
      'settings.noReasoning': '无推理等级',
      'settings.configLoading': '正在加载配置…',
      'settings.unavailable': '当前 profile 未提供该插件的配置，设置无法保存。',
      'settings.readOnly': '当前配置不可在页面上修改。',
      'settings.saveFailed': '保存配置失败，已恢复为当前配置。',
      'provider.account': 'DeepSeek 账号',
      'error.sessionInUse': '当前会话已被占用，可能是其他正在运行的 DSH 导致的（如其他 dsh web、桌面端），请退出其他正在运行的 DSH 后重试。',
      'error.effort': '切换推理等级失败：{message}',
      'error.model': '切换模型失败：{message}',
      'error.workspace': '切换工作区失败：{message}',
      'error.agentPreset': '切换模式失败：{message}',
      'error.permission': '切换权限失败：{message}',
      'error.menuUnavailable': '无法通过官方选择菜单完成切换，请重试。',
      'error.permissionUnavailable': '当前会话无法执行权限切换命令。',
      'picker.modelLabel': '选择模型',
      'picker.effortLabel': '选择推理等级',
      'picker.workspaceLabel': '选择工作区',
      'picker.agentPresetLabel': '选择模式',
      'picker.permissionLabel': '选择访问权限',
      'picker.defaultEffort': '默认',
      'confirm.title.model': '确认切换模型？',
      'confirm.title.effort': '确认切换推理等级？',
      'confirm.title.permission': '确认切换权限？',
      'confirm.target': '切换到 {target}',
      'confirm.hint': '当前对话已有内容或正在生成，切换将在下一次请求生效。',
      'confirm.hint.permission': '当前轮次仍在运行，权限切换会影响后续的工具调用或模型步骤。',
      'confirm.confirm': '确认切换',
      'confirm.cancel': '取消',
      'undo.aria': '撤回上次模型或推理等级切换',
      'undo.failed': '撤回失败：{message}',
      'undo.unavailable': '无法撤回：上次使用的模型或推理等级已不可用。',
    }
    const en = {
      'settings.switchTitle': 'Switch confirmation and wait',
      'settings.confirmLabel': 'Ask before switching',
      'settings.confirmHint': 'Non-blank conversations have content, a running turn, or an admitted first turn. Model and effort switches ask in non-blank conversations; permission switches ask while a turn is running and the DSH risk confirmation does not take over. When off, these switches apply directly.',
      'settings.permissionTitle': 'Permission switching',
      'settings.skipPermissionRiskLabel': 'Skip the DSH risk confirmation for permission switching',
      'settings.skipPermissionRiskHint': 'Affects wheel switching only. Off by default: switching to Full access or Auto review shows the DSH risk confirmation. When on, the command runs directly through /permission with no system confirmation. While a turn is running, the plugin confirmation takes its place.',
      'settings.settleLabel': 'Wait after scrolling stops',
      'settings.settleUnit': 'seconds',
      'settings.settleHint': 'Between 0.2 and 10 seconds; defaults to 1 second. After this wait the selection is submitted or the prompt shown.',
      'settings.modelsTitle': 'Models included in wheel switching',
      'settings.modelsHint': 'Only checked models appear in the model wheel. Reasoning effort switching is not limited by these choices.',
      'settings.allProviders': 'All providers',
      'settings.loading': 'Loading models…',
      'settings.loadError': 'Failed to load models: {message}',
      'settings.retry': 'Retry',
      'settings.empty': 'No models available',
      'settings.failure': 'The model list for {name} failed to load: {message}. Existing configuration was kept.',
      'settings.pruned': 'Removed {count} configuration entries that are no longer available.',
      'settings.noReasoning': 'No reasoning effort',
      'settings.configLoading': 'Loading settings…',
      'settings.unavailable': 'This profile does not expose the plugin configuration, so settings cannot be saved.',
      'settings.readOnly': 'These settings cannot be changed from this page right now.',
      'settings.saveFailed': 'Failed to save the settings; the current configuration was restored.',
      'provider.account': 'DeepSeek Account',
      'error.sessionInUse': 'This session is already in use, possibly by another running DSH instance (such as dsh web or the desktop app). Quit other running DSH instances and try again.',
      'error.effort': 'Failed to change reasoning effort: {message}',
      'error.model': 'Failed to change model: {message}',
      'error.workspace': 'Failed to change workspace: {message}',
      'error.agentPreset': 'Failed to change mode: {message}',
      'error.permission': 'Failed to change permissions: {message}',
      'error.menuUnavailable': 'Could not complete the switch through the official menu. Try again.',
      'error.permissionUnavailable': 'This session cannot run the permission switching command.',
      'picker.modelLabel': 'Choose model',
      'picker.effortLabel': 'Choose reasoning effort',
      'picker.workspaceLabel': 'Choose workspace',
      'picker.agentPresetLabel': 'Choose mode',
      'picker.permissionLabel': 'Choose access permissions',
      'picker.defaultEffort': 'Default',
      'confirm.title.model': 'Switch model?',
      'confirm.title.effort': 'Switch reasoning effort?',
      'confirm.title.permission': 'Switch permissions?',
      'confirm.target': 'Switch to {target}',
      'confirm.hint': 'This conversation has content or is still running. The switch applies to the next request.',
      'confirm.hint.permission': 'A turn is still running; the permission change applies to subsequent tool calls or model steps.',
      'confirm.confirm': 'Switch',
      'confirm.cancel': 'Cancel',
      'undo.aria': 'Undo the last model or reasoning effort switch',
      'undo.failed': 'Failed to undo: {message}',
      'undo.unavailable': 'Cannot undo: the previous model or reasoning effort is no longer available.',
    }

    // #region wheel-switching.pure
    const WHEEL_LINE_PX = 20
    const WHEEL_PAGE_PX = 100
    const WHEEL_STEP_PX = 60
    const WHEEL_IDLE_MS = 250
    const DEFAULT_SETTLE_MS = 1000
    const MIN_SETTLE_MS = 200
    const MAX_SETTLE_MS = 10000
    const MODEL_KEY_SEPARATOR = '\u0000'

    function modelKey(provider, model) {
      return `${provider}${MODEL_KEY_SEPARATOR}${model}`
    }

    function splitModelKey(key) {
      const index = key.indexOf(MODEL_KEY_SEPARATOR)
      return index === -1 ? [key, ''] : [key.slice(0, index), key.slice(index + 1)]
    }

    /** Validate persisted model-wheel rules and return the in-memory form. */
    function normalizeModelRules(raw) {
      const source = raw !== null && typeof raw === 'object' ? raw : {}
      const defaultEnabled = typeof source.default === 'boolean' ? source.default : true
      const providers = new Map()
      const models = new Map()
      if (Array.isArray(source.providers)) {
        for (const entry of source.providers) {
          if (!Array.isArray(entry)) continue
          const [provider, enabled] = entry
          if (typeof provider !== 'string' || provider === '' || typeof enabled !== 'boolean') continue
          providers.set(provider, enabled)
        }
      }
      if (Array.isArray(source.models)) {
        for (const entry of source.models) {
          if (!Array.isArray(entry)) continue
          const [provider, model, enabled] = entry
          if (typeof provider !== 'string' || provider === '' || typeof model !== 'string' || model === '' || typeof enabled !== 'boolean') continue
          models.set(modelKey(provider, model), enabled)
        }
      }
      return { default: defaultEnabled, providers, models }
    }

    function cloneModelRules(rules) {
      return {
        default: rules.default,
        providers: new Map(rules.providers),
        models: new Map(rules.models),
      }
    }

    function modelRulesEqual(left, right) {
      if (left.default !== right.default) return false
      if (left.providers.size !== right.providers.size || left.models.size !== right.models.size) return false
      for (const [key, value] of left.providers) {
        if (!right.providers.has(key) || right.providers.get(key) !== value) return false
      }
      for (const [key, value] of left.models) {
        if (!right.models.has(key) || right.models.get(key) !== value) return false
      }
      return true
    }

    function inheritedModelEnabled(rules, provider) {
      return rules.providers.has(provider) ? rules.providers.get(provider) : rules.default
    }

    function modelEnabled(rules, provider, model) {
      const key = modelKey(provider, model)
      if (rules.models.has(key)) return rules.models.get(key)
      return inheritedModelEnabled(rules, provider)
    }

    /** Toggle one model; an override equal to the inherited value is dropped. */
    function setModelEnabled(rules, provider, model, enabled) {
      const next = cloneModelRules(rules)
      const key = modelKey(provider, model)
      if (enabled === inheritedModelEnabled(next, provider)) next.models.delete(key)
      else next.models.set(key, enabled)
      return next
    }

    /** Toggle every model of a provider; clears its per-model overrides. */
    function setProviderEnabled(rules, provider, enabled) {
      const next = cloneModelRules(rules)
      const prefix = `${provider}${MODEL_KEY_SEPARATOR}`
      for (const key of [...next.models.keys()]) {
        if (key.startsWith(prefix)) next.models.delete(key)
      }
      if (enabled === next.default) next.providers.delete(provider)
      else next.providers.set(provider, enabled)
      return next
    }

    /** Toggle every provider; resets all narrower rules. */
    function setAllEnabled(rules, enabled) {
      return { default: enabled, providers: new Map(), models: new Map() }
    }

    /** 'all', 'none', or 'some' for a list of { provider, model } routes. */
    function selectionState(rules, routes) {
      if (routes.length === 0) return 'none'
      let enabled = 0
      for (const route of routes) {
        if (modelEnabled(rules, route.provider, route.model)) enabled += 1
      }
      if (enabled === 0) return 'none'
      return enabled === routes.length ? 'all' : 'some'
    }

    /**
     * Drop rules for providers and models the catalog no longer offers. A
     * provider with a load failure keeps its rules because its model list is
     * unknown. Redundant overrides are normalized away.
     */
    function pruneModelRules(rules, groups, failures) {
      const next = cloneModelRules(rules)
      const loaded = new Map()
      for (const group of groups ?? []) {
        const ids = new Set()
        for (const model of group.models ?? []) ids.add(model.id)
        loaded.set(group.id, ids)
      }
      const failed = new Set((failures ?? []).map(failure => failure.id))
      const known = provider => loaded.has(provider) || failed.has(provider)
      for (const provider of [...next.providers.keys()]) {
        if (!known(provider)) next.providers.delete(provider)
      }
      for (const key of [...next.models.keys()]) {
        const [provider, model] = splitModelKey(key)
        if (!known(provider)) next.models.delete(key)
        else if (loaded.has(provider) && !loaded.get(provider).has(model)) next.models.delete(key)
      }
      for (const provider of [...next.providers.keys()]) {
        if (next.providers.get(provider) === next.default) next.providers.delete(provider)
      }
      for (const [key, value] of [...next.models.entries()]) {
        const [provider] = splitModelKey(key)
        if (value === inheritedModelEnabled(next, provider)) next.models.delete(key)
      }
      return next
    }

    function modelRuleCount(rules) {
      return rules.providers.size + rules.models.size
    }

    /** Settle delay in milliseconds, rounded to a tenth of a second and clamped. */
    function normalizeSettleMs(value) {
      if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_SETTLE_MS
      const clamped = Math.min(MAX_SETTLE_MS, Math.max(MIN_SETTLE_MS, value))
      return Math.round(clamped / 100) * 100
    }

    /** Confirmation is on unless the stored value is explicitly false. */
    function normalizeConfirm(value) {
      return typeof value === 'boolean' ? value : true
    }

    /** Skipping the host risk confirmation is opt-in. */
    function normalizeSkipPermissionRiskConfirmation(value) {
      return value === true
    }

    function formatSettleSeconds(settleMs) {
      return String(settleMs / 1000)
    }

    function defaultPreferences() {
      return {
        modelWheel: normalizeModelRules(undefined),
        confirm: true,
        settleMs: DEFAULT_SETTLE_MS,
        skipPermissionRiskConfirmation: false,
      }
    }

    function isPlainRecord(value) {
      return value !== null && typeof value === 'object' && !Array.isArray(value)
    }

    /**
     * Convert internal model rules to the profile-config shape:
     * { default, providers: { [provider]: boolean }, models: { [provider]: { [model]: boolean } } }.
     * Keys are sorted so an unchanged rule set produces the same config value.
     */
    function modelRulesToConfig(rules) {
      const providers = [...rules.providers.entries()]
        .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
      const modelsByProvider = new Map()
      for (const key of [...rules.models.keys()].sort()) {
        const [provider, model] = splitModelKey(key)
        const entries = modelsByProvider.get(provider)
        const entry = [model, rules.models.get(key)]
        if (entries === undefined) modelsByProvider.set(provider, [entry])
        else entries.push(entry)
      }
      const models = [...modelsByProvider.entries()]
        .map(([provider, entries]) => [provider, Object.fromEntries(entries)])
      return {
        default: rules.default,
        providers: Object.fromEntries(providers),
        models: Object.fromEntries(models),
      }
    }

    /** Read the profile-config modelWheel section into internal rules. */
    function modelRulesFromConfig(raw) {
      const source = isPlainRecord(raw) ? raw : {}
      const providers = []
      if (isPlainRecord(source.providers)) {
        for (const [provider, enabled] of Object.entries(source.providers)) {
          if (typeof enabled === 'boolean') providers.push([provider, enabled])
        }
      }
      const models = []
      if (isPlainRecord(source.models)) {
        for (const [provider, perModel] of Object.entries(source.models)) {
          if (!isPlainRecord(perModel)) continue
          for (const [model, enabled] of Object.entries(perModel)) {
            if (typeof enabled === 'boolean') models.push([provider, model, enabled])
          }
        }
      }
      return normalizeModelRules({ default: source.default, providers, models })
    }

    /** Normalize the resolved settings section into the in-memory preference shape. */
    function preferencesFromConfig(section) {
      const source = isPlainRecord(section) ? section : {}
      return {
        modelWheel: modelRulesFromConfig(source.modelWheel),
        confirm: normalizeConfirm(source.confirm),
        settleMs: normalizeSettleMs(source.settleMs),
        skipPermissionRiskConfirmation: normalizeSkipPermissionRiskConfirmation(source.skipPermissionRiskConfirmation),
      }
    }

    /**
     * Preference store over a DSH config form (`ctx.configForms.get(entryId)`).
     * The form exposes accepted values and serialized writes: writes update the
     * local snapshot optimistically, then realign with the Host after they
     * settle. Failed writes restore the accepted Host values and set saveError.
     */
    function createPreferencesStore(configForm) {
      const formSnapshot = () => {
        const snapshot = configForm.getSnapshot()
        return isPlainRecord(snapshot) ? snapshot : {}
      }
      const formStatus = (snapshot) => (
        snapshot.status === 'ready' || snapshot.status === 'unavailable' ? snapshot.status : 'loading'
      )
      const initial = formSnapshot()
      let preferences = preferencesFromConfig(initial.value)
      let status = formStatus(initial)
      let writable = initial.writable === true
      let saveError = false
      let pendingWrites = 0
      const listeners = new Set()
      let snapshot = { ...preferences, status, writable, saveError }
      const publish = () => {
        if (preferences.confirm === snapshot.confirm &&
            preferences.settleMs === snapshot.settleMs &&
            preferences.skipPermissionRiskConfirmation === snapshot.skipPermissionRiskConfirmation &&
            status === snapshot.status &&
            writable === snapshot.writable &&
            saveError === snapshot.saveError &&
            modelRulesEqual(preferences.modelWheel, snapshot.modelWheel)) return
        snapshot = { ...preferences, status, writable, saveError }
        for (const listener of listeners) listener()
      }
      const applyHost = () => {
        const form = formSnapshot()
        status = formStatus(form)
        writable = form.writable === true
        if (pendingWrites === 0) preferences = preferencesFromConfig(form.value)
        publish()
      }
      const unsubscribe = typeof configForm.subscribe === 'function'
        ? configForm.subscribe(applyHost)
        : () => {}
      const write = (field, value, next) => {
        if (status !== 'ready' || !writable) return Promise.resolve(false)
        preferences = next
        saveError = false
        pendingWrites += 1
        publish()
        let request
        try {
          request = Promise.resolve(configForm.set(field, value))
        } catch (error) {
          request = Promise.reject(error)
        }
        return request.then(
          (accepted) => accepted === true,
          () => false,
        ).then((ok) => {
          pendingWrites -= 1
          if (!ok) saveError = true
          applyHost()
          return ok
        })
      }
      return {
        getSnapshot: () => snapshot,
        subscribe: (listener) => {
          listeners.add(listener)
          return () => { listeners.delete(listener) }
        },
        setModelWheel: (rules) => {
          if (modelRulesEqual(preferences.modelWheel, rules)) return Promise.resolve(false)
          return write('modelWheel', modelRulesToConfig(rules), { ...preferences, modelWheel: rules })
        },
        setConfirm: (confirm) => {
          const value = normalizeConfirm(confirm)
          if (value === preferences.confirm) return Promise.resolve(false)
          return write('confirm', value, { ...preferences, confirm: value })
        },
        setSettleMs: (settleMs) => {
          const value = normalizeSettleMs(settleMs)
          if (value === preferences.settleMs) return Promise.resolve(false)
          return write('settleMs', value, { ...preferences, settleMs: value })
        },
        setSkipPermissionRiskConfirmation: (skip) => {
          const value = normalizeSkipPermissionRiskConfirmation(skip)
          if (value === preferences.skipPermissionRiskConfirmation) return Promise.resolve(false)
          return write('skipPermissionRiskConfirmation', value, {
            ...preferences,
            skipPermissionRiskConfirmation: value,
          })
        },
        prune: (groups, failures) => {
          if (status !== 'ready' || !writable) return 0
          const next = pruneModelRules(preferences.modelWheel, groups, failures)
          if (modelRulesEqual(preferences.modelWheel, next)) return 0
          const removed = Math.max(0, modelRuleCount(preferences.modelWheel) - modelRuleCount(next))
          void write('modelWheel', modelRulesToConfig(next), { ...preferences, modelWheel: next })
          return removed
        },
        dispose: () => { unsubscribe() },
      }
    }

    /**
     * Build the effort values the model menu offers, including the implicit
     * provider default when the model has no default effort.
     */
    function buildEffortChoices(reasoning, providerId) {
      const efforts = reasoning.efforts ?? []
      const hidesOff = providerId === 'deepseek-account' || providerId === 'deepseek-official'
      const offered = hidesOff
        ? efforts.filter(effort => effort.id !== 'off' || effort.id === reasoning.defaultEffort)
        : efforts
      const choices = []
      if (reasoning.defaultEffort === undefined) choices.push({ id: undefined, name: undefined })
      for (const effort of offered) choices.push({ id: effort.id, name: effort.name })
      return choices
    }

    /**
     * Return the next effort in the offered list. When the saved effort is
     * hidden from the menu (for example a preserved `off`), walk the full
     * adapter list until reaching an offered value.
     */
    function stepReasoningEffort(choices, current, direction, reasoning) {
      if (choices.length === 0) return { hasNext: false }
      const currentIndex = choices.findIndex(choice => choice.id === current)
      if (currentIndex !== -1) {
        const nextIndex = currentIndex + direction
        if (nextIndex < 0 || nextIndex >= choices.length) return { hasNext: false }
        return { hasNext: true, effort: choices[nextIndex].id }
      }
      const efforts = reasoning.efforts ?? []
      const fullIndex = efforts.findIndex(effort => effort.id === current)
      if (fullIndex === -1) return { hasNext: false }
      for (let index = fullIndex + direction; index >= 0 && index < efforts.length; index += direction) {
        const effort = efforts[index]
        if (choices.some(choice => choice.id === effort.id)) return { hasNext: true, effort: effort.id }
      }
      return { hasNext: false }
    }

    /** Index of the first effort row reached by one step, or -1 at the ends. */
    function firstEffortTarget(choices, current, direction, reasoning) {
      const step = stepReasoningEffort(choices, current, direction, reasoning)
      if (!step.hasNext) return -1
      return choices.findIndex(choice => choice.id === step.effort)
    }

    function providerRank(group) {
      if (group.id === 'deepseek-account') return 0
      if (group.id === 'deepseek-official') return 1
      return 2
    }

    /** Official provider order: DeepSeek Account, DeepSeek API, then catalog order. */
    function orderModelGroups(groups) {
      return groups
        .map((group, index) => ({ group, index }))
        .sort((left, right) => providerRank(left.group) - providerRank(right.group) || left.index - right.index)
        .map(entry => entry.group)
    }

    function orderedAvailableModels(groups) {
      const routes = []
      for (const group of orderModelGroups(groups)) {
        for (const model of group.models) routes.push({ provider: group.id, model: model.id })
      }
      return routes
    }

    /** Model rows filtered by the persistent rules, in display order. */
    function buildModelChoices(groups, rules) {
      const choices = []
      for (const group of orderModelGroups(groups)) {
        for (const model of group.models) {
          if (!modelEnabled(rules, group.id, model.id)) continue
          const defaultEffort = model.reasoning?.defaultEffort
          choices.push({
            key: modelKey(group.id, model.id),
            provider: group.id,
            providerName: group.name,
            model: model.id,
            modelName: model.name,
            selection: {
              provider: group.id,
              model: model.id,
              ...(defaultEffort === undefined ? {} : { reasoningEffort: defaultEffort }),
            },
          })
        }
      }
      return choices
    }

    /** Move an index within bounds; with clamp=false report -1 past an end. */
    function moveChoiceIndex(index, direction, length, clamp = true) {
      if (index < 0 || index >= length) return index
      const next = index + direction
      if (next < 0 || next >= length) return clamp ? index : -1
      return next
    }

    /**
     * First model row reached by one step. The current model may be excluded
     * from the choices; its position in the full catalog still decides which
     * direction reaches which enabled row.
     */
    function initialModelTarget(choices, groups, current, direction) {
      if (choices.length === 0 || current === null) return -1
      const currentKey = modelKey(current.provider, current.model)
      const directIndex = choices.findIndex(choice => choice.key === currentKey)
      if (directIndex !== -1) return moveChoiceIndex(directIndex, direction, choices.length, false)
      const full = orderedAvailableModels(groups)
      const fullIndex = full.findIndex(route => modelKey(route.provider, route.model) === currentKey)
      if (fullIndex === -1) return direction > 0 ? 0 : choices.length - 1
      const positions = new Map(full.map((route, index) => [modelKey(route.provider, route.model), index]))
      if (direction > 0) {
        return choices.findIndex(choice => {
          const position = positions.get(choice.key)
          return position !== undefined && position > fullIndex
        })
      }
      for (let index = choices.length - 1; index >= 0; index -= 1) {
        const position = positions.get(choices[index].key)
        if (position !== undefined && position < fullIndex) return index
      }
      return -1
    }

    /** Convert a wheel delta in pixels, lines, or pages to comparable pixels. */
    function normalizeWheelDelta(deltaY, deltaMode) {
      if (!Number.isFinite(deltaY) || deltaY === 0) return 0
      if (deltaMode === 1) return deltaY * WHEEL_LINE_PX
      if (deltaMode === 2) return deltaY * WHEEL_PAGE_PX
      return deltaY
    }

    /**
     * Accumulate one wheel delta and report whether it completed a step.
     * One physical mouse notch (or three lines in line mode) lands on the
     * threshold; smooth trackpad input accumulates until it reaches a step.
     * A single event can complete at most one step: the remainder above the
     * threshold is discarded rather than carried into immediate rows.
     */
    function consumeWheelDelta(previous, delta, threshold = WHEEL_STEP_PX) {
      const sign = delta < 0 ? -1 : 1
      const carried = previous.sign === sign ? previous.carry : 0
      const total = carried + Math.abs(delta)
      const step = total >= threshold
      return {
        step,
        next: {
          sign,
          carry: step ? Math.min(total - threshold, threshold - 1) : total,
        },
      }
    }

    /** Debounced single commit: every reset restarts the settle timer. */
    function createCommitGate(options) {
      const { delay, onCommit, schedule, cancel } = options
      let handle = null
      const clear = () => {
        if (handle === null) return
        const current = handle
        handle = null
        cancel(current)
      }
      const reset = () => {
        clear()
        handle = schedule(() => {
          handle = null
          onCommit()
        }, delay)
      }
      return { reset, clear, isPending: () => handle !== null }
    }

    function selectionForEffort(current, choice) {
      return {
        provider: current.provider,
        model: current.model,
        ...(choice.id === undefined ? {} : { reasoningEffort: choice.id }),
      }
    }

    function selectionForModel(choice) {
      return choice.selection
    }

    /** Compare a directory's saved selection across external updates. */
    function currentSignature(current) {
      if (current === null || current === undefined) return ''
      return `${modelKey(current.provider, current.model)}${MODEL_KEY_SEPARATOR}${
        current.reasoningEffort === undefined ? '' : current.reasoningEffort
      }`
    }

    /**
     * A switch needs explicit confirmation once the conversation is no longer
     * a fresh blank Session, or while a turn is running or being admitted.
     * An unknown Session is treated as needing confirmation.
     */
    function needsSwitchConfirmation(snapshot) {
      if (snapshot === null || snapshot === undefined) return true
      if (snapshot.blank !== true) return true
      if (snapshot.running === true) return true
      if (snapshot.awaitingFirstTurn === true) return true
      return Array.isArray(snapshot.pendingSubmissions) && snapshot.pendingSubmissions.length > 0
    }

    /**
     * The plugin's own confirmation belongs to model/effort switching only.
     * Workspace, Agent-preset and permission selection follow the official
     * selector path; permission risk is handled by the host dialog unless the
     * user explicitly opted out.
     */
    function needsPluginSwitchConfirmation(kind, snapshot, confirmEnabled) {
      if (kind !== 'model' && kind !== 'effort') return false
      return confirmEnabled === true && needsSwitchConfirmation(snapshot)
    }

    /** The host gates these two permission presets behind a risk acknowledgement. */
    function permissionNeedsRiskConfirmation(value) {
      return value === 'danger-full-access' || value === 'auto'
    }

    /**
     * A running turn needs the plugin's permission confirmation only when no
     * host risk confirmation will cover the target. The plugin confirmation
     * switch applies to this fallback as well.
     */
    function needsPermissionSwitchConfirmation(targetValue, snapshot, confirmEnabled, skipPermissionRiskConfirmation) {
      if (confirmEnabled !== true) return false
      if (snapshot === null || snapshot === undefined || snapshot.running !== true) return false
      if (permissionNeedsRiskConfirmation(targetValue) && skipPermissionRiskConfirmation !== true) return false
      return true
    }

    const PERMISSION_PRESET_LABEL_KEYS = {
      'read-only': 'preset.readOnly',
      'workspace-write': 'preset.workspaceWrite',
      'danger-full-access': 'preset.fullAccess',
    }
    const PERMISSION_DEFAULT_LABELS = {
      'read-only': 'Read Only',
      'workspace-write': 'Workspace Write',
      'danger-full-access': 'Full access',
    }
    const AGENT_PRESET_COPY = {
      standard: ['presetStandardName', 'presetStandardDescription'],
      chat: ['presetChatName', 'presetChatDescription'],
      ptc: ['presetPtcName', 'presetPtcDescription'],
      minimal: ['presetMinimalName', 'presetMinimalDescription'],
      cordis: ['presetCordisName', 'presetCordisDescription'],
    }

    function translateOr(translate, key, fallback) {
      if (typeof translate !== 'function') return fallback
      try {
        const value = translate(key)
        return typeof value === 'string' && value !== '' && value !== key ? value : fallback
      } catch {
        return fallback
      }
    }

    function displayPresetName(name) {
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name)) return name
      return name.split('-').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ')
    }

    /** Mirror the official permission label resolution, with a host-locale lookup. */
    function displayPermissionName(value, name, translate) {
      if (value === 'auto') return translateOr(translate, 'auto.label', 'Auto review')
      const key = Object.prototype.hasOwnProperty.call(PERMISSION_PRESET_LABEL_KEYS, value)
        ? PERMISSION_PRESET_LABEL_KEYS[value]
        : undefined
      const supplied = typeof name === 'string' && name !== '' ? name : value
      if (key !== undefined && (supplied === value || supplied === PERMISSION_DEFAULT_LABELS[value])) {
        return translateOr(translate, key, PERMISSION_DEFAULT_LABELS[value])
      }
      return displayPresetName(supplied)
    }

    /**
     * Build one choice per listed workspace. The official picker title rule is
     * a stored title, otherwise the localized default-workspace name.
     */
    function buildWorkspaceChoices(items, defaultName) {
      if (!Array.isArray(items)) return []
      return items.map((item) => {
        const title = typeof item.title === 'string' && item.title !== '' ? item.title : defaultName
        const detail = typeof item.path === 'string' && item.path !== '' ? item.path : undefined
        return {
          key: item.workspaceId,
          label: title || item.path || item.workspaceId,
          ...(detail === undefined ? {} : { detail }),
        }
      })
    }

    /**
     * Build the same healthy roster the official chips show, including the
     * developer-tools filter for the shipped PTC/minimal presets.
     */
    function buildAgentPresetChoices(presets, developerTools, translate) {
      if (!Array.isArray(presets)) return []
      const choices = []
      for (const preset of presets) {
        if (preset === null || preset === undefined || preset.broken !== undefined) continue
        const copy = preset.name === undefined && Object.prototype.hasOwnProperty.call(AGENT_PRESET_COPY, preset.id)
          ? AGENT_PRESET_COPY[preset.id]
          : undefined
        const builtIn = copy !== undefined
        if ((preset.id === 'ptc' || preset.id === 'minimal') && builtIn && developerTools === false) continue
        const fallbackName = preset.name ?? preset.id
        const label = copy === undefined
          ? fallbackName
          : translateOr(translate, copy[0], fallbackName)
        const detail = copy === undefined
          ? (typeof preset.description === 'string' ? preset.description : undefined)
          : translateOr(translate, copy[1], preset.description)
        choices.push({ key: preset.id, label, ...(detail === undefined ? {} : { detail }) })
      }
      return choices
    }

    /** Build one choice per host permission preset, preserving official copy and badges. */
    function buildPermissionChoices(options, translate) {
      if (!Array.isArray(options)) return []
      return options.map((option) => {
        const value = option.value
        const label = displayPermissionName(value, option.name, translate)
        let detail = typeof option.description === 'string' && option.description !== '' ? option.description : undefined
        let badge
        if (value === 'auto') {
          detail = translateOr(translate, 'auto.description', detail)
          badge = translateOr(translate, 'auto.badge', 'EXP')
        }
        return { key: value, label, ...(detail === undefined ? {} : { detail }), ...(badge === undefined ? {} : { badge }) }
      })
    }

    /** One step from the current row; an absent current row starts at the near end. */
    function initialChoiceIndex(choices, currentKey, direction) {
      if (!Array.isArray(choices) || choices.length === 0) return -1
      const current = choices.findIndex(choice => choice.key === currentKey)
      if (current === -1) return direction > 0 ? 0 : choices.length - 1
      return moveChoiceIndex(current, direction, choices.length, false)
    }

    /** Resolve the current row from the visible trigger label when it is unambiguous. */
    function choiceKeyFromLabel(choices, label) {
      if (!Array.isArray(choices) || typeof label !== 'string') return undefined
      const normalized = label.trim()
      if (normalized === '') return undefined
      const matches = choices.filter(choice => choice.label === normalized)
      return matches.length === 1 ? matches[0].key : undefined
    }

    /**
     * Choose an official menu item by label, falling back to the expected
     * index only when that item's label confirms the target. This prevents a
     * reordered menu from applying the wrong option.
     */
    function matchMenuItemIndex(items, expectedIndex, expectedLabel) {
      if (!Array.isArray(items)) return -1
      const labels = items.map(item => {
        if (typeof item === 'string') return item.trim()
        return typeof item?.label === 'string' ? item.label.trim() : ''
      })
      const target = typeof expectedLabel === 'string' ? expectedLabel.trim() : ''
      if (target !== '') {
        const matches = []
        labels.forEach((label, index) => { if (label.startsWith(target)) matches.push(index) })
        if (matches.length === 1) return matches[0]
        if (matches.includes(expectedIndex)) return expectedIndex
        return -1
      }
      return expectedIndex >= 0 && expectedIndex < items.length ? expectedIndex : -1
    }

    /** Build a reversible record for a completed selection change, or null when nothing changed. */
    function undoEntryForChange(before, after) {
      if (before === null || before === undefined) return null
      if (after === null || after === undefined) return null
      if (currentSignature(before) === currentSignature(after)) return null
      return { before: { ...before }, after: currentSignature(after) }
    }

    /**
     * A prompt submission starts a new exchange, so switches made before it are
     * no longer offered as undoable. Only the transition that begins a send
     * clears the history; a steady running state or a model switch does not.
     */
    function shouldClearUndoForSend(previous, next) {
      if (previous === null || previous === undefined) return false
      if (next === null || next === undefined) return false
      const previousPending = Array.isArray(previous.pendingSubmissions) ? previous.pendingSubmissions.length : 0
      const nextPending = Array.isArray(next.pendingSubmissions) ? next.pendingSubmissions.length : 0
      if (nextPending > previousPending) return true
      if (previous.running !== true && next.running === true) return true
      if (previous.awaitingFirstTurn !== true && next.awaitingFirstTurn === true) return true
      if (previous.promptAttempted !== true && next.promptAttempted === true) return true
      if (previous.blank === true && next.blank === false) return true
      return false
    }

    /** Check that a saved selection can still be applied against the live catalog. */
    function selectionAvailableInCatalog(groups, selection) {
      if (selection === null || selection === undefined) return false
      if (!Array.isArray(groups)) return false
      const group = groups.find(candidate => candidate.id === selection.provider)
      const model = group?.models.find(candidate => candidate.id === selection.model)
      if (model === undefined) return false
      if (selection.reasoningEffort === undefined) return true
      const reasoning = model.reasoning
      if (reasoning === undefined || reasoning === null) return false
      const efforts = reasoning.efforts ?? []
      return efforts.some(effort => effort.id === selection.reasoningEffort)
    }

    /** Linear undo stack of completed model/effort changes. */
    function createUndoHistory() {
      let entries = []
      return {
        push(entry) {
          if (entry === null || entry === undefined) return
          entries = [...entries, entry]
        },
        peek() {
          return entries.length === 0 ? null : entries[entries.length - 1]
        },
        pop() {
          if (entries.length === 0) return null
          const entry = entries[entries.length - 1]
          entries = entries.slice(0, -1)
          return entry
        },
        clear() {
          if (entries.length > 0) entries = []
        },
        size: () => entries.length,
      }
    }

    /**
     * Undo controller for one Session. It records completed selections from a
     * model directory store and reverts the most recent one through the same
     * select path. The directory and session are plain faces so the controller
     * can run without React or browser globals.
     */
    function createUndoController({ directory, session, onChange, notify, closePicker }) {
      if (directory === undefined || directory === null) return null
      const history = createUndoHistory()
      let last = null
      let inFlight = null
      let undoing = null
      let busy = false
      let epoch = 0
      let disposed = false
      let publishedKey = ''
      let previousSnapshot = null

      const sessionSnapshot = () => {
        if (session === null || session === undefined || typeof session.getSnapshot !== 'function') return null
        try {
          return session.getSnapshot()
        } catch {
          return null
        }
      }

      previousSnapshot = sessionSnapshot()
      const initial = directory.store.getSnapshot()
      if (initial.status === 'ready' && initial.current !== null && initial.current !== undefined) {
        last = initial.current
      }

      const view = () => {
        let selecting = false
        try {
          selecting = directory.store.getSnapshot().status === 'selecting'
        } catch {
          selecting = false
        }
        return { count: history.size(), busy: busy || selecting }
      }

      const publish = () => {
        if (disposed) return
        const next = view()
        const key = `${next.count}|${next.busy ? 1 : 0}`
        if (key === publishedKey) return
        publishedKey = key
        onChange(next)
      }

      const isUndoTarget = (pending) => undoing !== null &&
        currentSignature(pending) === currentSignature(undoing.before)

      const startFlight = (state, undo) => {
        inFlight = {
          before: state.current ?? last,
          requested: state.pending,
          undo,
          entry: undo ? undoing : null,
          epoch,
        }
      }

      const onDirectoryChange = () => {
        if (disposed) return
        const state = directory.store.getSnapshot()
        if (inFlight !== null) {
          if (state.status === 'ready') {
            const finished = inFlight
            inFlight = null
            last = finished.requested
            if (finished.undo) {
              if (history.peek() === finished.entry) history.pop()
            } else if (finished.epoch === epoch) {
              const entry = undoEntryForChange(finished.before, finished.requested)
              if (entry !== null) history.push(entry)
            }
          } else if (state.status === 'error' || state.status === 'idle' || state.status === 'loading') {
            inFlight = null
          } else if (state.status === 'selecting' && state.pending !== null &&
              currentSignature(state.pending) !== currentSignature(inFlight.requested)) {
            startFlight(state, isUndoTarget(state.pending))
          }
        } else if (state.status === 'selecting' && state.pending !== null) {
          startFlight(state, isUndoTarget(state.pending))
        } else if (state.status === 'ready' && state.current !== null && state.current !== undefined) {
          // Selection changes from another window and catalog defaults only
          // reset the baseline; they are not undoable from this composer.
          last = state.current
        }
        publish()
      }

      const onSessionChange = () => {
        if (disposed) return
        const next = sessionSnapshot()
        if (next === null) return
        if (shouldClearUndoForSend(previousSnapshot, next)) {
          history.clear()
          epoch += 1
        }
        previousSnapshot = next
        publish()
      }

      const clear = () => {
        const hadEntries = history.size() > 0
        if (hadEntries) history.clear()
        epoch += 1
        if (hadEntries) publish()
      }

      const undo = async () => {
        if (disposed || busy) return
        let state
        try {
          state = directory.store.getSnapshot()
        } catch {
          return
        }
        if (state.status === 'selecting') return
        const entry = history.peek()
        if (entry === null) return
        if (typeof closePicker === 'function') closePicker()
        if (state.status === 'ready' && !selectionAvailableInCatalog(state.groups, entry.before)) {
          if (history.peek() === entry) history.pop()
          notify('undo.unavailable')
          publish()
          return
        }
        busy = true
        undoing = entry
        publish()
        let result
        try {
          result = await directory.select(entry.before)
        } catch (error) {
          undoing = null
          busy = false
          notify('undo.failed', { message: error instanceof Error ? error.message : String(error) })
          publish()
          return
        }
        undoing = null
        busy = false
        if (!result.ok) {
          if (result.error.code === 'session/writer-held') notify('error.sessionInUse')
          else notify('undo.failed', { message: `${result.error.code}: ${result.error.message}` })
        }
        publish()
      }

      const unsubscribeDirectory = directory.store.subscribe(onDirectoryChange)
      let unsubscribeSession = null
      if (session !== null && session !== undefined && typeof session.subscribe === 'function') {
        try {
          unsubscribeSession = session.subscribe(onSessionChange)
        } catch {
          unsubscribeSession = null
        }
      }

      const dispose = () => {
        if (disposed) return
        disposed = true
        history.clear()
        unsubscribeDirectory()
        if (unsubscribeSession !== null) unsubscribeSession()
      }

      onDirectoryChange()
      return { undo, clear, dispose }
    }
    // #endregion wheel-switching.pure

    const PICKER_ROW_HEIGHT = 36
    const PICKER_VISIBLE_ROWS = 5
    const PICKER_CENTER_OFFSET = Math.floor(PICKER_VISIBLE_ROWS / 2) * PICKER_ROW_HEIGHT
    const CATALOG_REFRESH_EVENTS = [
      'llm/adapters-updated',
      'llm/models-updated',
      'settings/document-updated',
      'credentials/record-updated',
      'credentials/reference-updated',
    ]

    const STYLE_TEXT = `
html[data-dsw-wheel-menu-hidden="true"] [role="menu"] {
  visibility: hidden !important;
}
.dsh-wheel-switching__settings {
  box-sizing: border-box;
  display: grid;
  gap: 8px;
  min-width: 0;
  margin: 0;
  padding: 12px 0;
  border: 0;
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  line-height: 1.5;
}
.dsh-wheel-switching__legend {
  margin: 0;
  padding: 0;
  color: var(--dsw-alias-label-primary);
  font-size: 14px;
  font-weight: 500;
  line-height: 1.5;
}
.dsh-wheel-switching__hint {
  margin: 0;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 1.5;
}
.dsh-wheel-switching__hint[data-tone="warn"] {
  color: var(--dsw-alias-state-warn-label);
}
.dsh-wheel-switching__section {
  display: grid;
  gap: 8px;
  margin-top: 4px;
  padding-top: 12px;
  border-top: 1px solid var(--dsw-alias-border-l2);
}
.dsh-wheel-switching__check-row {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  line-height: 20px;
  cursor: pointer;
}
.dsh-wheel-switching__checkbox {
  flex: 0 0 auto;
  width: 16px;
  height: 16px;
  margin: 0;
  accent-color: var(--dsw-alias-brand-primary);
  cursor: pointer;
}
.dsh-wheel-switching__check-row:has(.dsh-wheel-switching__checkbox:focus-visible) {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 1px;
  border-radius: 6px;
}
.dsh-wheel-switching__settle-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  line-height: 20px;
}
.dsh-wheel-switching__number-input {
  box-sizing: border-box;
  width: 80px;
  padding: 4px 8px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 8px;
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  line-height: 20px;
}
.dsh-wheel-switching__number-input:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 1px;
}
.dsh-wheel-switching__models {
  display: grid;
  gap: 6px;
}
.dsh-wheel-switching__provider {
  display: grid;
  gap: 2px;
  min-width: 0;
  padding: 6px 8px 8px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 10px;
}
.dsh-wheel-switching__provider-title {
  font-weight: 500;
}
.dsh-wheel-switching__provider-models {
  display: grid;
  gap: 2px;
  min-width: 0;
  padding-left: 24px;
}
.dsh-wheel-switching__model-row {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  padding: 2px 0;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
  cursor: pointer;
}
.dsh-wheel-switching__model-row[data-enabled="true"] {
  color: var(--dsw-alias-label-primary);
}
.dsh-wheel-switching__model-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dsh-wheel-switching__model-note {
  flex: none;
  color: var(--dsw-alias-label-tertiary);
  font-size: 11px;
  line-height: 16px;
}
.dsh-wheel-switching__status-row {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.dsh-wheel-switching__status {
  margin: 0;
  color: var(--dsw-alias-label-tertiary);
  font-size: 12px;
  line-height: 1.5;
}
.dsh-wheel-switching__status[data-tone="error"] {
  color: var(--dsw-alias-state-error-primary);
}
.dsh-wheel-switching__status[data-tone="warn"] {
  color: var(--dsw-alias-state-warn-label);
}
.dsh-wheel-switching__retry {
  flex: none;
  padding: 2px 8px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 6px;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-size: 12px;
  line-height: 18px;
  cursor: pointer;
}
@media (hover: hover) {
  .dsh-wheel-switching__retry:hover {
    background: var(--dsw-alias-interactive-bg-hover);
  }
}
.dsh-wheel-switching__picker {
  position: fixed;
  z-index: 1090;
  box-sizing: border-box;
  width: min(260px, calc(100vw - 24px));
  padding: 8px;
  border: 1px solid var(--dsw-alias-border-l1, var(--dsw-alias-border-l2));
  border-radius: var(--dsw-radius-lg, 12px);
  background: var(--dsw-menu-surface-fill, var(--dsw-alias-bg-module-platform));
  backdrop-filter: var(--dsw-menu-backdrop-filter, none);
  color: var(--dsw-alias-label-primary);
  box-shadow: var(--dsw-elevation-prominent, var(--dsw-shadow-lv3));
  font-size: 13px;
  line-height: 18px;
  pointer-events: auto;
  overflow: hidden;
  user-select: none;
}
.dsh-wheel-switching__picker-viewport {
  position: relative;
  height: calc(var(--dsh-wheel-switching-row) * 5);
  overflow: hidden;
  -webkit-mask-image: linear-gradient(to bottom, transparent 0, #000 22%, #000 78%, transparent 100%);
  mask-image: linear-gradient(to bottom, transparent 0, #000 22%, #000 78%, transparent 100%);
}
.dsh-wheel-switching__picker-band {
  position: absolute;
  top: var(--dsh-wheel-switching-center);
  left: 0;
  right: 0;
  height: var(--dsh-wheel-switching-row);
  border-radius: var(--dsw-radius-md, 8px);
  background: var(--dsw-alias-interactive-bg-hover);
  pointer-events: none;
}
.dsh-wheel-switching__picker-track {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  transition: transform 130ms cubic-bezier(.2, .7, .2, 1);
  will-change: transform;
}
.dsh-wheel-switching__picker-row {
  position: absolute;
  left: 0;
  right: 0;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 1px;
  height: var(--dsh-wheel-switching-row);
  padding: 0 10px;
  overflow: hidden;
  color: var(--dsw-alias-label-secondary);
  text-align: center;
  transition: opacity 120ms ease, color 120ms ease;
}
.dsh-wheel-switching__picker-row[data-active="true"] {
  color: var(--dsw-alias-label-primary);
  font-weight: 500;
}
.dsh-wheel-switching__picker-line {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-width: 0;
}
.dsh-wheel-switching__picker-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dsh-wheel-switching__picker-badge {
  flex: none;
  padding: 0 5px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 999px;
  color: var(--dsw-alias-label-secondary);
  font-size: 10px;
  font-weight: 500;
  line-height: 14px;
}
.dsh-wheel-switching__picker-sub {
  overflow: hidden;
  color: var(--dsw-alias-label-tertiary);
  font-size: 11px;
  line-height: 14px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dsh-wheel-switching__confirm {
  position: fixed;
  z-index: 1090;
  box-sizing: border-box;
  display: grid;
  gap: 8px;
  width: min(300px, calc(100vw - 24px));
  padding: 12px 14px;
  border: 1px solid var(--dsw-alias-border-l1, var(--dsw-alias-border-l2));
  border-radius: var(--dsw-radius-lg, 12px);
  background: var(--dsw-menu-surface-fill, var(--dsw-alias-bg-module-platform));
  backdrop-filter: var(--dsw-menu-backdrop-filter, none);
  color: var(--dsw-alias-label-primary);
  box-shadow: var(--dsw-elevation-prominent, var(--dsw-shadow-lv3));
  font-size: 13px;
  line-height: 1.5;
  pointer-events: auto;
  user-select: none;
}
.dsh-wheel-switching__confirm-title {
  margin: 0;
  font-size: 13px;
  font-weight: 500;
  line-height: 20px;
}
.dsh-wheel-switching__confirm-target {
  margin: 0;
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  line-height: 20px;
  overflow-wrap: anywhere;
}
.dsh-wheel-switching__confirm-hint {
  margin: 0;
  color: var(--dsw-alias-label-tertiary);
  font-size: 12px;
  line-height: 1.5;
}
.dsh-wheel-switching__confirm-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 2px;
}
.dsh-wheel-switching__confirm-button {
  padding: 4px 10px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 8px;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-size: 12px;
  line-height: 18px;
  cursor: pointer;
}
.dsh-wheel-switching__confirm-button[data-primary="true"] {
  border-color: var(--dsw-alias-brand-primary);
  color: var(--dsw-alias-label-primary);
}
@media (hover: hover) {
  .dsh-wheel-switching__confirm-button:hover {
    background: var(--dsw-alias-interactive-bg-hover);
  }
}
.dsh-wheel-switching__confirm-button:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 1px;
}
.dsh-wheel-switching__picker-spinner {
  position: absolute;
  top: 8px;
  right: 8px;
  width: 12px;
  height: 12px;
  border: 2px solid var(--dsw-alias-border-l2);
  border-top-color: var(--dsw-alias-brand-primary);
  border-radius: 50%;
  animation: dsh-wheel-switching-spin .8s linear infinite;
  pointer-events: none;
}
@keyframes dsh-wheel-switching-spin {
  to { transform: rotate(360deg); }
}
.dsh-wheel-switching__undo {
  box-sizing: border-box;
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
}
@media (hover: hover) {
  .dsh-wheel-switching__undo:hover {
    background: var(--dsw-alias-interactive-bg-hover);
    color: var(--dsw-alias-label-primary);
  }
}
.dsh-wheel-switching__undo:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 1px;
}
.dsh-wheel-switching__undo:disabled {
  cursor: default;
  opacity: 0.5;
}
.dsh-wheel-switching__undo svg {
  display: block;
}
@media (prefers-reduced-motion: reduce) {
  .dsh-wheel-switching__picker-track,
  .dsh-wheel-switching__picker-row {
    transition: none;
  }
  .dsh-wheel-switching__picker-spinner {
    animation-duration: 2.4s;
  }
}
`

    const FAILURE_NOTICE_STYLE = {
      position: 'fixed',
      top: '40px',
      left: '50%',
      transform: 'translateX(-50%)',
      zIndex: 1100,
      display: 'flex',
      alignItems: 'center',
      gap: '10px',
      width: 'max-content',
      maxWidth: 'min(640px, calc(100vw - 48px))',
      padding: '12px 16px',
      borderRadius: 'var(--dsw-radius-lg, 12px)',
      background: 'var(--dsw-alias-toast-bg)',
      color: 'var(--dsw-alias-toast-label)',
      boxShadow: 'var(--dsw-shadow-lv3)',
      fontSize: '14px',
      lineHeight: '22px',
      pointerEvents: 'none',
    }

    const FAILURE_NOTICE_ICON_STYLE = {
      display: 'grid',
      placeItems: 'center',
      flex: 'none',
      color: 'var(--dsw-alias-state-warn-label)',
    }

    function createCatalogStore(loadCatalog, prune) {
      let state = { status: 'idle', groups: [], failures: [], error: null, pruned: 0 }
      let generation = 0
      let inflight = null
      const listeners = new Set()
      const emit = () => {
        for (const listener of listeners) listener()
      }
      const set = (next) => {
        state = next
        emit()
      }
      const load = () => {
        const current = ++generation
        set({ ...state, status: 'loading', error: null })
        inflight = Promise.resolve()
          .then(() => loadCatalog())
          .then((result) => {
            if (current !== generation) return
            if (result === null || typeof result !== 'object') throw new Error('unexpected catalog response')
            if (result.ok !== true) {
              const error = result.error ?? {}
              throw new Error(`${error.code ?? 'error'}: ${error.message ?? 'unknown'}`)
            }
            const value = result.value ?? {}
            const groups = Array.isArray(value.groups) ? value.groups : []
            const failures = Array.isArray(value.failures) ? value.failures : []
            const pruned = typeof prune === 'function' ? prune(groups, failures) : 0
            if (current !== generation) return
            set({ status: 'ready', groups, failures, error: null, pruned: state.pruned + pruned })
          })
          .catch((error) => {
            if (current !== generation) return
            set({ ...state, status: 'error', error: error instanceof Error ? error.message : String(error) })
          })
          .finally(() => {
            if (current === generation) inflight = null
          })
        return inflight
      }
      return {
        getSnapshot: () => state,
        subscribe: (listener) => {
          listeners.add(listener)
          return () => { listeners.delete(listener) }
        },
        ensureLoaded: () => {
          if (state.status === 'idle') load()
        },
        load,
        refresh: () => {
          if (state.status === 'idle') return
          load()
        },
        dispose: () => {
          generation += 1
        },
      }
    }

    function createPickerStore() {
      const closed = { phase: 'closed' }
      let snapshot = closed
      const listeners = new Set()
      return {
        closed,
        getSnapshot: () => snapshot,
        subscribe: (listener) => {
          listeners.add(listener)
          return () => { listeners.delete(listener) }
        },
        set: (next) => {
          snapshot = next
          for (const listener of listeners) listener()
        },
      }
    }

    function createNoticeStore() {
      let notice = null
      let sequence = 0
      const listeners = new Set()
      const emit = () => {
        for (const listener of listeners) listener()
      }
      return {
        getSnapshot: () => notice,
        subscribe: (listener) => {
          listeners.add(listener)
          return () => { listeners.delete(listener) }
        },
        push: (message) => {
          notice = { id: ++sequence, message }
          emit()
        },
        clear: (id) => {
          if (notice === null || (id !== undefined && notice.id !== id)) return
          notice = null
          emit()
        },
      }
    }

    /**
     * Find the composer model trigger's model or effort label under the wheel
     * target. The model label carries provider/model data; the effort is the
     * next label after its wrapper, matching the public model-menu DOM.
     */
    function locateWheelTarget(target) {
      if (!(target instanceof Element)) return null
      const model = locateModelTarget(target)
      if (model !== null) return model
      return locateSelectorTarget(target)
    }

    function locateModelTarget(target) {
      const trigger = target.closest('button[aria-haspopup="menu"]')
      if (trigger === null) return null
      const label = trigger.querySelector('[data-provider-id][data-model-id]')
      if (label === null) return null
      let labelWrapper = label
      while (labelWrapper.parentElement !== null && labelWrapper.parentElement !== trigger) {
        labelWrapper = labelWrapper.parentElement
      }
      if (labelWrapper.parentElement !== trigger) return null
      const scope = trigger.closest('[data-conversation-session]')
      const sessionId = scope === null ? '' : (scope.getAttribute('data-conversation-session') ?? '')
      if (sessionId === '') return null
      if (labelWrapper.contains(target)) return { trigger, sessionId, kind: 'model' }
      const effort = labelWrapper.nextElementSibling
      if (effort === null || effort.tagName !== 'SPAN' || effort.textContent.trim() === '') return null
      if (!effort.contains(target)) return null
      return { trigger, sessionId, kind: 'effort' }
    }

    /**
     * Locate the workspace, Agent-preset and permission triggers through their
     * slot markers and icons. Workspace and mode can be present before a
     * Session exists; permission is scoped to a Session like the model seat.
     */
    function locateSelectorTarget(target) {
      const permissionSlot = target.closest('[data-slot="conversation.input.permission"]')
      if (permissionSlot !== null) {
        const trigger = target.closest('button')
        if (trigger === null || !permissionSlot.contains(trigger)) return null
        const scope = trigger.closest('[data-conversation-session]')
        const sessionId = scope === null ? '' : (scope.getAttribute('data-conversation-session') ?? '')
        if (sessionId === '') return null
        return { trigger, sessionId, kind: 'permission' }
      }
      const composer = target.closest('[data-composer-seat]')
        ?? target.closest('[data-slot="conversation.composer"]')
      if (composer === null) return null
      const trigger = target.closest('button[aria-haspopup="menu"]')
      if (trigger === null || !trigger.contains(target)) return null
      const scope = trigger.closest('[data-conversation-session]')
      const sessionId = scope === null ? '' : (scope.getAttribute('data-conversation-session') ?? '')
      if (trigger.querySelector('svg[data-icon="dsw-icon-folder-open-regular"]') !== null) {
        return { trigger, sessionId, kind: 'workspace' }
      }
      if (trigger.querySelector('svg[data-icon="dsw-icon-agent-preset-outline-regular"]') !== null) {
        return { trigger, sessionId, kind: 'agentPreset' }
      }
      return null
    }

    function providerLabel(group, translate) {
      return group.id === 'deepseek-account' ? translate('provider.account') : (group.name || group.id)
    }

    return {
      inject: ['locale', 'modelDirectories', 'slots', 'remote', 'remote.models', 'sessions', 'configForms'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'wheel-switching: dictionaries')
        const t = ctx.locale.bind(NS)
        const configForm = ctx.configForms.get(CONFIG_ENTRY_ID)
        const preferences = createPreferencesStore(configForm)
        ctx.effect(() => () => { preferences.dispose() }, 'wheel-switching: configuration form')
        const notices = createNoticeStore()
        const pickerStore = createPickerStore()
        const modelDirectories = ctx.modelDirectories
        const catalogStore = createCatalogStore(
          () => ctx.remote.models.catalog(),
          (groups, failures) => preferences.prune(groups, failures),
        )
        catalogStore.load()
        let agentPresetState = { status: 'idle', presets: [] }
        let permissionCatalogState = { status: 'idle', options: [] }
        let agentPresetLoad = 0
        let permissionCatalogLoad = 0

        const remoteAgentPresets = () => {
          try {
            return (typeof ctx.get === 'function' ? ctx.get('remote.agentPresets') : undefined)
              ?? ctx.remote?.agentPresets
          } catch {
            return undefined
          }
        }
        const remotePermissionPresets = () => {
          try {
            return (typeof ctx.get === 'function' ? ctx.get('remote.permissionPresets') : undefined)
              ?? ctx.remote?.permissionPresets
          } catch {
            return undefined
          }
        }
        const workspaceService = () => {
          try {
            return typeof ctx.get === 'function' ? ctx.get('workspaces') : undefined
          } catch {
            return undefined
          }
        }
        const hostTranslator = namespace => (key) => {
          try {
            return ctx.locale.bind(namespace)(key)
          } catch {
            return ''
          }
        }

        const loadAgentPresets = async () => {
          const remote = remoteAgentPresets()
          if (remote === undefined || typeof remote.list !== 'function') {
            agentPresetState = { status: 'unavailable', presets: [] }
            return
          }
          const request = ++agentPresetLoad
          agentPresetState = { ...agentPresetState, status: 'loading' }
          try {
            const result = await remote.list()
            if (request !== agentPresetLoad) return
            if (result?.ok !== true) {
              agentPresetState = { status: 'error', presets: agentPresetState.presets }
              return
            }
            agentPresetState = {
              status: 'ready',
              presets: Array.isArray(result.value?.presets) ? result.value.presets : [],
            }
          } catch {
            if (request !== agentPresetLoad) return
            agentPresetState = { status: 'error', presets: agentPresetState.presets }
          }
        }

        const loadPermissionCatalog = async () => {
          const remote = remotePermissionPresets()
          if (remote === undefined || typeof remote.catalog !== 'function') {
            permissionCatalogState = { status: 'unavailable', options: [] }
            return
          }
          const request = ++permissionCatalogLoad
          permissionCatalogState = { ...permissionCatalogState, status: 'loading' }
          try {
            const result = await remote.catalog()
            if (request !== permissionCatalogLoad) return
            if (result?.ok !== true) {
              permissionCatalogState = { status: 'error', options: permissionCatalogState.options }
              return
            }
            permissionCatalogState = {
              status: 'ready',
              options: Array.isArray(result.value?.options) ? result.value.options : [],
            }
          } catch {
            if (request !== permissionCatalogLoad) return
            permissionCatalogState = { status: 'error', options: permissionCatalogState.options }
          }
        }

        ctx.inject(['remote.agentPresets'], () => {
          void loadAgentPresets()
          return () => { agentPresetLoad += 1 }
        })
        ctx.inject(['remote.permissionPresets'], () => {
          void loadPermissionCatalog()
          return () => { permissionCatalogLoad += 1 }
        })

        ctx.effect(() => {
          const disposers = []
          const listen = (event, listener) => {
            try {
              const off = ctx.remote.$on(event, listener)
              if (typeof off === 'function') disposers.push(off)
            } catch {
              // Forwarded events are optional; an explicit wheel gesture still retries the catalog.
            }
          }
          listen('settings/document-updated', () => { void loadAgentPresets() })
          listen('permission-presets/catalog-changed', () => { void loadPermissionCatalog() })
          try {
            const off = ctx.on('connection/reset', () => {
              void loadAgentPresets()
              void loadPermissionCatalog()
            })
            if (typeof off === 'function') disposers.push(off)
          } catch {
            // Connection reset is optional.
          }
          void loadAgentPresets()
          void loadPermissionCatalog()
          return () => {
            agentPresetLoad += 1
            permissionCatalogLoad += 1
            for (const dispose of disposers) dispose()
          }
        }, 'wheel-switching: selector catalogs')

        ctx.effect(() => {
          let pruned = false
          const unsubscribe = preferences.subscribe(() => {
            if (pruned || preferences.getSnapshot().status !== 'ready') return
            const catalog = catalogStore.getSnapshot()
            if (catalog.status !== 'ready') return
            pruned = true
            preferences.prune(catalog.groups, catalog.failures)
          })
          return unsubscribe
        }, 'wheel-switching: prune once settings load')
        ctx.effect(() => {
          const disposers = []
          for (const event of CATALOG_REFRESH_EVENTS) {
            try {
              const off = ctx.remote.$on(event, () => { catalogStore.refresh() })
              if (typeof off === 'function') disposers.push(off)
            } catch {
              // A connection without forwarded events keeps the initial catalog load only.
            }
          }
          try {
            const off = ctx.on('connection/reset', () => { catalogStore.refresh() })
            if (typeof off === 'function') disposers.push(off)
          } catch {
            // Connection reset is optional; the next explicit load still refreshes.
          }
          return () => {
            catalogStore.dispose()
            for (const dispose of disposers) dispose()
          }
        }, 'wheel-switching: catalog refresh')

        let wheelState = { sign: 0, carry: 0 }
        let lastWheelAt = 0
        let lastWheelKey = ''
        const wheelKey = (kind, sessionId) => `${kind}${MODEL_KEY_SEPARATOR}${sessionId}`
        const picker = {
          phase: 'closed',
          kind: null,
          sessionId: '',
          trigger: null,
          directory: null,
          choices: [],
          index: -1,
          baselineSignature: '',
          pendingTarget: '',
          generation: 0,
          unsubscribeDirectory: null,
          commitGate: null,
          simple: null,
        }

        const publishPicker = () => {
          if (picker.phase === 'closed') {
            pickerStore.set(pickerStore.closed)
            return
          }
          if (picker.phase === 'confirm') {
            pickerStore.set({
              phase: 'confirm',
              kind: picker.kind,
              anchor: picker.trigger,
              target: picker.pendingTarget,
            })
            return
          }
          pickerStore.set({
            phase: picker.phase,
            kind: picker.kind,
            options: picker.choices,
            index: picker.index,
            anchor: picker.trigger,
          })
        }

        const endPicker = () => {
          if (picker.commitGate !== null) {
            picker.commitGate.clear()
            picker.commitGate = null
          }
          if (picker.unsubscribeDirectory !== null) {
            picker.unsubscribeDirectory()
            picker.unsubscribeDirectory = null
          }
          picker.generation += 1
          picker.phase = 'closed'
          picker.kind = null
          picker.sessionId = ''
          picker.trigger = null
          picker.directory = null
          picker.choices = []
          picker.index = -1
          picker.baselineSignature = ''
          picker.pendingTarget = ''
          picker.simple = null
          wheelState = { sign: 0, carry: 0 }
          lastWheelKey = ''
          publishPicker()
        }

        const validateAnchor = () => {
          const trigger = picker.trigger
          if (trigger === null || !trigger.isConnected) return false
          if (trigger.disabled || trigger.getAttribute('aria-busy') === 'true') return false
          if (trigger.getAttribute('aria-expanded') === 'true') return false
          if (document.querySelector('[role="menu"]') !== null) return false
          const scope = trigger.closest('[data-conversation-session]')
          const sessionId = scope === null ? '' : (scope.getAttribute('data-conversation-session') ?? '')
          return sessionId === picker.sessionId
        }

        const optionAvailable = (state, kind, option) => {
          if (option === undefined) return false
          if (kind === 'model') {
            return state.groups.some(group =>
              group.id === option.provider && group.models.some(model => model.id === option.model))
          }
          const current = state.current
          if (current === null) return false
          const group = state.groups.find(candidate => candidate.id === current.provider)
          const model = group?.models.find(candidate => candidate.id === current.model)
          if (model?.reasoning === undefined || model.reasoning === null) return false
          return buildEffortChoices(model.reasoning, current.provider).some(choice => choice.id === option.id)
        }

        const pushFailure = (kind, message) => {
          const keys = {
            model: 'error.model',
            effort: 'error.effort',
            workspace: 'error.workspace',
            agentPreset: 'error.agentPreset',
            permission: 'error.permission',
          }
          notices.push(t(keys[kind] ?? 'error.permission', { message }))
        }

        const onDirectoryChange = () => {
          if ((picker.phase !== 'open' && picker.phase !== 'confirm') || picker.directory === null) return
          const state = picker.directory.store.getSnapshot()
          if (state.pending !== null || state.status === 'selecting') {
            endPicker()
            return
          }
          if (currentSignature(state.current) !== picker.baselineSignature) {
            endPicker()
            return
          }
          if (!optionAvailable(state, picker.kind, picker.choices[picker.index])) endPicker()
        }

        const readSessionSnapshot = (sessionId) => {
          try {
            return ctx.sessions.binding(sessionId)?.session.getSnapshot()
          } catch {
            return undefined
          }
        }

        const permissionCurrentValue = (sessionId) => {
          if (sessionId === '') return undefined
          try {
            const session = ctx.sessions.binding(sessionId)?.session
            const value = session?.projections?.faceOf?.('permissions')?.getSnapshot?.()
            return typeof value?.currentValue === 'string' ? value.currentValue : undefined
          } catch {
            return undefined
          }
        }

        const developerToolsEnabled = () => {
          try {
            const form = ctx.configForms.get('ui-settings')
            return form?.getSnapshot?.()?.value?.enabled !== false
          } catch {
            return true
          }
        }

        const readWorkspaceSnapshot = (trigger, sessionId) => {
          const service = workspaceService()
          if (service === undefined || service.list === undefined) return null
          let snapshot
          try {
            snapshot = service.list.getSnapshot()
          } catch {
            return null
          }
          if (snapshot?.phase !== 'ready' || !Array.isArray(snapshot.items)) return null
          const defaultName = translateOr(
            hostTranslator('workspace'),
            'workspace.defaultName',
            'Default workspace',
          )
          const choices = buildWorkspaceChoices(snapshot.items, defaultName)
          if (choices.length === 0) return null
          let currentKey = choiceKeyFromLabel(choices, trigger.textContent)
          if (currentKey === undefined && sessionId !== '') {
            const member = snapshot.items.find(item =>
              Array.isArray(item.sessionIds) && item.sessionIds.includes(sessionId))
            if (member !== undefined) currentKey = member.workspaceId
          }
          return { choices, currentKey }
        }

        const readAgentPresetSnapshot = (trigger, sessionId) => {
          if (agentPresetState.status !== 'ready') return null
          const choices = buildAgentPresetChoices(
            agentPresetState.presets,
            developerToolsEnabled(),
            hostTranslator('settings.agentPreset'),
          )
          if (choices.length === 0) return null
          let currentKey = choiceKeyFromLabel(choices, trigger.textContent)
          if (currentKey === undefined && sessionId !== '') {
            try {
              const summary = ctx.sessions.list.getSnapshot().byId[sessionId]
              if (typeof summary?.projectionValues?.agentPreset === 'string') {
                currentKey = summary.projectionValues.agentPreset
              }
            } catch {
              // The visible label and the roster default remain the fallbacks.
            }
          }
          if (currentKey === undefined) {
            const fallback = agentPresetState.presets.find(preset =>
              preset?.isDefault === true && preset?.broken === undefined)
            if (fallback !== undefined) currentKey = fallback.id
          }
          return { choices, currentKey }
        }

        const readPermissionSnapshot = (_trigger, sessionId) => {
          if (permissionCatalogState.status !== 'ready' || permissionCatalogState.options.length === 0) return null
          const currentKey = permissionCurrentValue(sessionId)
          if (currentKey === undefined) return null
          return {
            choices: buildPermissionChoices(
              permissionCatalogState.options,
              hostTranslator('permission.access'),
            ),
            currentKey,
          }
        }

        const readSelectorSnapshot = (kind, trigger, sessionId) => {
          if (kind === 'workspace') return readWorkspaceSnapshot(trigger, sessionId)
          if (kind === 'agentPreset') return readAgentPresetSnapshot(trigger, sessionId)
          if (kind === 'permission') return readPermissionSnapshot(trigger, sessionId)
          return null
        }

        const runPermissionCommand = async (sessionId, value) => {
          const session = sessionId === '' ? undefined : ctx.sessions.binding(sessionId)?.session
          if (session === undefined || typeof session.command !== 'function') {
            throw new Error(t('error.permissionUnavailable'))
          }
          const result = await session.command(`/permission ${value}`)
          if (result?.ok !== true) {
            throw new Error(`${result?.error?.code ?? 'error'}: ${result?.error?.message ?? 'unknown'}`)
          }
          if (result.value?.matched !== true) throw new Error(t('error.permissionUnavailable'))
        }

        const sleep = ms => new Promise(resolve => globalThis.setTimeout(resolve, ms))
        const waitFor = async (predicate, timeout) => {
          const deadline = Date.now() + timeout
          for (;;) {
            const value = predicate()
            if (value) return value
            if (Date.now() >= deadline) return null
            await sleep(10)
          }
        }

        /**
         * Apply one target by clicking the official menu item. The menu stays
         * hidden and is used only as the product's own action channel, so its
         * draft adoption, staging and risk confirmation remain authoritative.
         */
        const activateOfficialMenuItem = async (trigger, expectedIndex, expectedLabel) => {
          if (!(trigger instanceof HTMLElement) || !trigger.isConnected) return { ok: false, reason: 'missing' }
          if (trigger.disabled || trigger.getAttribute('aria-busy') === 'true') return { ok: false, reason: 'disabled' }
          if (trigger.getAttribute('aria-expanded') === 'true') return { ok: false, reason: 'expanded' }
          if (document.querySelector('[role="menu"]') !== null) return { ok: false, reason: 'menu-open' }
          const root = document.documentElement
          const marker = 'data-dsw-wheel-menu-hidden'
          root.setAttribute(marker, 'true')
          let menu = null
          let closeMenu = false
          try {
            trigger.click()
            menu = await waitFor(() => document.querySelector('[role="menu"]'), 800)
            if (menu === null) return { ok: false, reason: 'no-menu' }
            const items = Array.from(menu.querySelectorAll('[role="menuitem"]'))
            if (items.length === 0) return { ok: false, reason: 'no-items' }
            const labels = items.map(item => item.textContent.trim())
            const index = matchMenuItemIndex(labels, expectedIndex, expectedLabel)
            if (index < 0) {
              closeMenu = true
              return { ok: false, reason: 'target-mismatch' }
            }
            const item = items[index]
            if (item.disabled === true || item.getAttribute('aria-disabled') === 'true') {
              closeMenu = true
              return { ok: false, reason: 'target-disabled' }
            }
            item.click()
            const settled = await waitFor(() => !menu.isConnected, 800)
            if (!settled) {
              closeMenu = true
              return { ok: false, reason: 'not-applied' }
            }
            return { ok: true }
          } catch (error) {
            closeMenu = true
            return {
              ok: false,
              reason: 'exception',
              message: error instanceof Error ? error.message : String(error),
            }
          } finally {
            root.removeAttribute(marker)
            if (closeMenu && menu !== null && menu.isConnected) {
              try { trigger.click() } catch {
                // Best-effort cleanup of the hidden menu.
              }
            }
          }
        }

        const submitSimplePicker = async (target, targetIndex, skipPermissionRiskConfirmation) => {
          const token = picker.generation
          const kind = picker.kind
          const trigger = picker.trigger
          const sessionId = picker.sessionId
          if (picker.commitGate !== null) {
            picker.commitGate.clear()
            picker.commitGate = null
          }
          picker.phase = 'committing'
          publishPicker()
          const directPermission = kind === 'permission'
            && (!permissionNeedsRiskConfirmation(target.key)
              || skipPermissionRiskConfirmation === true)
          if (directPermission) {
            try {
              await runPermissionCommand(sessionId, target.key)
            } catch (error) {
              if (token !== picker.generation) return
              pushFailure(kind, error instanceof Error ? error.message : String(error))
              endPicker()
              return
            }
            if (token !== picker.generation) return
            endPicker()
            return
          }
          const result = await activateOfficialMenuItem(trigger, targetIndex, target.label)
          if (token !== picker.generation) return
          if (!result.ok) {
            const message = result.reason === 'exception' && typeof result.message === 'string'
              ? result.message
              : t('error.menuUnavailable')
            pushFailure(kind, message)
          }
          endPicker()
        }

        const settleSimplePicker = async () => {
          if (picker.phase !== 'open' || picker.simple === null) return
          if (!validateAnchor()) {
            endPicker()
            return
          }
          const fresh = picker.simple.read()
          if (fresh === null || fresh.currentKey !== picker.simple.currentKey) {
            endPicker()
            return
          }
          const highlighted = picker.choices[picker.index]
          if (highlighted === undefined) {
            endPicker()
            return
          }
          const freshIndex = fresh.choices.findIndex(choice => choice.key === highlighted.key)
          if (freshIndex < 0) {
            endPicker()
            return
          }
          const target = fresh.choices[freshIndex]
          if (target.key === fresh.currentKey) {
            endPicker()
            return
          }
          const settings = preferences.getSnapshot()
          const skipPermissionRiskConfirmation = settings.skipPermissionRiskConfirmation === true
          picker.simple.skipPermissionRiskConfirmation = skipPermissionRiskConfirmation
          if (picker.kind === 'permission'
              && needsPermissionSwitchConfirmation(
                target.key,
                readSessionSnapshot(picker.sessionId),
                settings.confirm,
                skipPermissionRiskConfirmation,
              )) {
            picker.pendingTarget = target.label
            picker.simple.pendingKey = target.key
            picker.choices = fresh.choices
            picker.index = freshIndex
            picker.phase = 'confirm'
            publishPicker()
            return
          }
          picker.choices = fresh.choices
          picker.index = freshIndex
          publishPicker()
          await submitSimplePicker(target, freshIndex, skipPermissionRiskConfirmation)
        }

        // The selection the highlighted row would submit, or null when the
        // gesture no longer applies or would be a no-op.
        const selectionForHighlight = (state) => {
          const kind = picker.kind
          const option = picker.choices[picker.index]
          if (!optionAvailable(state, kind, option)) return null
          if (kind === 'model') {
            if (state.current !== null && state.current.provider === option.provider && state.current.model === option.model) {
              return null
            }
            return selectionForModel(option)
          }
          const current = state.current
          if (current === null) return null
          const group = state.groups.find(candidate => candidate.id === current.provider)
          const model = group?.models.find(candidate => candidate.id === current.model)
          const reasoning = model?.reasoning
          if (reasoning === undefined || reasoning === null) return null
          const effective = current.reasoningEffort ?? reasoning.defaultEffort
          if (effective === option.id) return null
          return selectionForEffort(current, option)
        }

        const confirmTargetOf = (kind, option) => {
          if (kind === 'effort') {
            return option.id === undefined ? t('picker.defaultEffort') : (option.name || option.id)
          }
          const provider = option.provider === 'deepseek-account'
            ? t('provider.account')
            : (option.providerName || option.provider)
          return `${option.modelName || option.model} · ${provider}`
        }

        const submitSelection = async (selection, kind) => {
          if (picker.directory === null) return
          const token = picker.generation
          const directory = picker.directory
          if (picker.commitGate !== null) {
            picker.commitGate.clear()
            picker.commitGate = null
          }
          if (picker.unsubscribeDirectory !== null) {
            picker.unsubscribeDirectory()
            picker.unsubscribeDirectory = null
          }
          picker.phase = 'committing'
          publishPicker()
          let result
          try {
            result = await directory.select(selection)
          } catch (error) {
            if (token !== picker.generation) return
            pushFailure(kind, error instanceof Error ? error.message : String(error))
            endPicker()
            return
          }
          if (token !== picker.generation) return
          if (!result.ok) {
            if (result.error.code === 'session/writer-held') notices.push(t('error.sessionInUse'))
            else pushFailure(kind, `${result.error.code}: ${result.error.message}`)
          }
          endPicker()
        }

        // Runs after the settle delay; decides between an automatic commit
        // and an explicit confirmation for conversations that are not new.
        const settleHighlight = () => {
          if (picker.phase !== 'open') return
          if (picker.simple !== null) {
            void settleSimplePicker()
            return
          }
          if (picker.directory === null) return
          if (!validateAnchor()) {
            endPicker()
            return
          }
          const state = picker.directory.store.getSnapshot()
          if (state.pending !== null || state.status === 'selecting' ||
              currentSignature(state.current) !== picker.baselineSignature) {
            endPicker()
            return
          }
          const selection = selectionForHighlight(state)
          if (selection === null) {
            endPicker()
            return
          }
          const kind = picker.kind
          const snapshot = readSessionSnapshot(picker.sessionId)
          if (!needsPluginSwitchConfirmation(kind, snapshot, preferences.getSnapshot().confirm)) {
            void submitSelection(selection, kind)
            return
          }
          picker.pendingTarget = confirmTargetOf(kind, picker.choices[picker.index])
          picker.phase = 'confirm'
          publishPicker()
        }

        const confirmPending = () => {
          if (picker.phase !== 'confirm') return
          if (picker.simple !== null) {
            if (!validateAnchor()) {
              endPicker()
              return
            }
            const fresh = picker.simple.read()
            if (fresh === null || fresh.currentKey !== picker.simple.currentKey) {
              endPicker()
              return
            }
            const key = picker.simple.pendingKey
            const freshIndex = fresh.choices.findIndex(choice => choice.key === key)
            if (freshIndex < 0) {
              endPicker()
              return
            }
            const target = fresh.choices[freshIndex]
            if (target.key === fresh.currentKey) {
              endPicker()
              return
            }
            const skipPermissionRiskConfirmation = picker.simple.skipPermissionRiskConfirmation === true
            picker.pendingTarget = ''
            picker.simple.pendingKey = ''
            picker.choices = fresh.choices
            picker.index = freshIndex
            publishPicker()
            void submitSimplePicker(target, freshIndex, skipPermissionRiskConfirmation)
            return
          }
          if (picker.directory === null) return
          if (!validateAnchor()) {
            endPicker()
            return
          }
          const state = picker.directory.store.getSnapshot()
          if (state.pending !== null || state.status === 'selecting' ||
              currentSignature(state.current) !== picker.baselineSignature) {
            endPicker()
            return
          }
          const selection = selectionForHighlight(state)
          if (selection === null) {
            endPicker()
            return
          }
          picker.pendingTarget = ''
          void submitSelection(selection, picker.kind)
        }

        const openPicker = (hit, directory, state, choices, index) => {
          if (picker.commitGate !== null) picker.commitGate.clear()
          if (picker.unsubscribeDirectory !== null) {
            picker.unsubscribeDirectory()
            picker.unsubscribeDirectory = null
          }
          picker.generation += 1
          picker.phase = 'open'
          picker.kind = hit.kind
          picker.sessionId = hit.sessionId
          picker.trigger = hit.trigger
          picker.directory = directory
          picker.choices = choices
          picker.index = index
          picker.baselineSignature = currentSignature(state.current)
          picker.pendingTarget = ''
          picker.unsubscribeDirectory = directory.store.subscribe(onDirectoryChange)
          picker.commitGate = createCommitGate({
            delay: preferences.getSnapshot().settleMs,
            schedule: (fn, ms) => globalThis.setTimeout(fn, ms),
            cancel: (handle) => globalThis.clearTimeout(handle),
            onCommit: () => { settleHighlight() },
          })
          picker.commitGate.reset()
          wheelState = { sign: 0, carry: 0 }
          publishPicker()
        }

        const openSimplePicker = (hit, snapshot, choices, index) => {
          if (picker.commitGate !== null) picker.commitGate.clear()
          if (picker.unsubscribeDirectory !== null) {
            picker.unsubscribeDirectory()
            picker.unsubscribeDirectory = null
          }
          picker.generation += 1
          picker.phase = 'open'
          picker.kind = hit.kind
          picker.sessionId = hit.sessionId
          picker.trigger = hit.trigger
          picker.directory = null
          picker.choices = choices
          picker.index = index
          picker.baselineSignature = ''
          picker.pendingTarget = ''
          picker.simple = {
            currentKey: snapshot.currentKey,
            read: () => readSelectorSnapshot(hit.kind, hit.trigger, hit.sessionId),
            pendingKey: '',
            skipPermissionRiskConfirmation: false,
          }
          picker.commitGate = createCommitGate({
            delay: preferences.getSnapshot().settleMs,
            schedule: (fn, ms) => globalThis.setTimeout(fn, ms),
            cancel: (handle) => globalThis.clearTimeout(handle),
            onCommit: () => { settleHighlight() },
          })
          picker.commitGate.reset()
          wheelState = { sign: 0, carry: 0 }
          publishPicker()
        }

        const onWheel = (event) => {
          if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey) return
          const delta = normalizeWheelDelta(event.deltaY, event.deltaMode)
          if (delta === 0) return
          const target = event.target

          if (picker.phase === 'confirm') {
            const onCard = target instanceof Element && target.closest('[data-wheel-confirm]') !== null
            if (onCard) {
              event.preventDefault()
              return
            }
            const hit = locateWheelTarget(target)
            const onSource = hit !== null && hit.trigger === picker.trigger &&
              hit.sessionId === picker.sessionId && hit.kind === picker.kind
            if (!onSource) return
            // Scrolling again while the prompt is visible discards it and
            // starts a fresh gesture from the current selection.
            endPicker()
          } else if (picker.phase !== 'closed') {
            const onPanel = target instanceof Element && target.closest('[data-wheel-picker]') !== null
            const hit = onPanel ? null : locateWheelTarget(target)
            const onSource = hit !== null && hit.trigger === picker.trigger &&
              hit.sessionId === picker.sessionId && hit.kind === picker.kind
            if (!onPanel && !onSource) return
            event.preventDefault()
            if (picker.phase === 'committing') return
            if (!validateAnchor()) {
              endPicker()
              return
            }
            const direction = Math.sign(delta)
            const now = Date.now()
            const key = wheelKey(picker.kind, picker.sessionId)
            if (now - lastWheelAt > WHEEL_IDLE_MS || lastWheelKey !== key) {
              wheelState = { sign: 0, carry: 0 }
            }
            lastWheelAt = now
            lastWheelKey = key
            const deltaSign = delta < 0 ? -1 : 1
            if (wheelState.sign !== deltaSign) wheelState = { sign: deltaSign, carry: 0 }
            const consumed = consumeWheelDelta(wheelState, delta)
            wheelState = consumed.next
            picker.commitGate.reset()
            if (!consumed.step) return
            const nextIndex = moveChoiceIndex(picker.index, direction, picker.choices.length, true)
            if (nextIndex !== picker.index) {
              picker.index = nextIndex
              publishPicker()
            }
            return
          }

          const hit = locateWheelTarget(target)
          if (hit === null) return
          if (hit.trigger.getAttribute('aria-expanded') === 'true') return
          if (hit.trigger.disabled || hit.trigger.getAttribute('aria-busy') === 'true') return
          if (document.querySelector('[role="menu"]') !== null) return
          const now = Date.now()
          const key = wheelKey(hit.kind, hit.sessionId)
          if (key !== lastWheelKey || now - lastWheelAt > WHEEL_IDLE_MS) {
            wheelState = { sign: 0, carry: 0 }
          }
          const deltaSign = delta < 0 ? -1 : 1
          if (wheelState.sign !== deltaSign) wheelState = { sign: deltaSign, carry: 0 }
          lastWheelKey = key
          lastWheelAt = now
          const direction = Math.sign(delta)
          if (hit.kind === 'workspace' || hit.kind === 'agentPreset' || hit.kind === 'permission') {
            const snapshot = readSelectorSnapshot(hit.kind, hit.trigger, hit.sessionId)
            if (snapshot === null) return
            const targetIndex = initialChoiceIndex(snapshot.choices, snapshot.currentKey, direction)
            if (targetIndex < 0) return
            // Only swallow the page scroll when this wheel can start a switch.
            event.preventDefault()
            const consumed = consumeWheelDelta(wheelState, delta)
            wheelState = consumed.next
            if (!consumed.step) return
            openSimplePicker(hit, snapshot, snapshot.choices, targetIndex)
            return
          }
          let directory
          try {
            directory = modelDirectories.directoryFor(hit.sessionId)
          } catch {
            return
          }
          const state = directory.store.getSnapshot()
          if (state.pending !== null || state.status === 'selecting') return
          if (state.current === null) return
          let choices
          let targetIndex
          if (hit.kind === 'model') {
            if (state.status === 'ready') preferences.prune(state.groups, state.failures)
            choices = buildModelChoices(state.groups, preferences.getSnapshot().modelWheel)
            targetIndex = initialModelTarget(choices, state.groups, state.current, direction)
          } else {
            const group = state.groups.find(candidate => candidate.id === state.current.provider)
            const model = group?.models.find(candidate => candidate.id === state.current.model)
            const reasoning = model?.reasoning
            if (reasoning === undefined || reasoning === null) return
            choices = buildEffortChoices(reasoning, state.current.provider)
            const effective = state.current.reasoningEffort ?? reasoning.defaultEffort
            targetIndex = firstEffortTarget(choices, effective, direction, reasoning)
          }
          if (targetIndex < 0) return
          // Only swallow the page scroll when this wheel can start a switch.
          event.preventDefault()
          const consumed = consumeWheelDelta(wheelState, delta)
          wheelState = consumed.next
          if (!consumed.step) return
          openPicker(hit, directory, state, choices, targetIndex)
        }

        ctx.effect(() => {
          window.addEventListener('wheel', onWheel, { capture: true, passive: false })
          return () => {
            window.removeEventListener('wheel', onWheel, { capture: true })
            if (picker.phase !== 'closed') endPicker()
            if (picker.commitGate !== null) picker.commitGate.clear()
          }
        }, 'wheel-switching: wheel listener')

        /**
         * Resolve one Session's model directory and session face, then hand them
         * to the undo controller. The history lives only while the composer is
         * mounted and is cleared by prompt submission or leaving the window.
         */
        const createSessionUndo = (sessionId, onChange, notify) => {
          let directory
          try {
            directory = modelDirectories.directoryFor(sessionId)
          } catch {
            return null
          }
          if (directory === undefined || directory === null) return null
          let session = null
          try {
            session = ctx.sessions.binding(sessionId)?.session ?? null
          } catch {
            session = null
          }
          return createUndoController({
            directory,
            session,
            onChange,
            notify,
            closePicker: () => {
              if (picker.phase !== 'closed') endPicker()
            },
          })
        }

        function TriCheckbox({ state, label, onToggle, disabled = false }) {
          const ref = useRef(null)
          useEffect(() => {
            if (ref.current !== null) ref.current.indeterminate = state === 'some'
          }, [state])
          return h('input', {
            ref,
            type: 'checkbox',
            className: 'dsh-wheel-switching__checkbox',
            checked: state === 'all',
            disabled,
            'aria-label': label,
            'aria-checked': state === 'some' ? 'mixed' : state === 'all',
            onChange: onToggle,
          })
        }

        function WheelEffortSettings({ t: translate }) {
          const current = useSyncExternalStore(preferences.subscribe, preferences.getSnapshot)
          const catalog = useSyncExternalStore(catalogStore.subscribe, catalogStore.getSnapshot)
          const modelsTitleId = useId()
          const modelsHintId = useId()
          const switchTitleId = useId()
          const confirmHintId = useId()
          const settleHintId = useId()
          const permissionTitleId = useId()
          const skipPermissionRiskHintId = useId()
          const settleInputRef = useRef(null)
          const [settleDraft, setSettleDraft] = useState(formatSettleSeconds(current.settleMs))
          useEffect(() => { catalogStore.ensureLoaded() }, [])
          useEffect(() => {
            if (settleInputRef.current !== null && document.activeElement === settleInputRef.current) return
            setSettleDraft(formatSettleSeconds(current.settleMs))
          }, [current.settleMs])
          const rules = current.modelWheel
          const groups = orderModelGroups(catalog.groups)
          const allRoutes = groups.flatMap(group => group.models.map(model => ({ provider: group.id, model: model.id })))
          const globalState = selectionState(rules, allRoutes)
          const loading = catalog.status === 'loading'
          const failed = catalog.status === 'error'
          const editable = current.status === 'ready' && current.writable === true
          const configNotice = current.status === 'loading'
            ? translate('settings.configLoading')
            : current.status === 'unavailable'
              ? translate('settings.unavailable')
              : current.status === 'ready' && !current.writable
                ? translate('settings.readOnly')
                : null
          const configNoticeTone = current.status === 'unavailable'
            ? 'error'
            : current.status === 'ready' && !current.writable ? 'warn' : undefined
          return h(Fragment, null,
            h('style', null, STYLE_TEXT),
            h('div', { className: 'dsh-wheel-switching__settings' },
              configNotice === null
                ? null
                : h('p', {
                  className: 'dsh-wheel-switching__status',
                  role: 'status',
                  'data-tone': configNoticeTone,
                }, configNotice),
              current.saveError
                ? h('p', {
                  className: 'dsh-wheel-switching__status',
                  role: 'status',
                  'data-tone': 'error',
                }, translate('settings.saveFailed'))
                : null,
              h('div', {
                className: 'dsh-wheel-switching__section',
                role: 'group',
                'aria-labelledby': switchTitleId,
              },
                h('h4', { id: switchTitleId, className: 'dsh-wheel-switching__legend' }, translate('settings.switchTitle')),
                h('label', { className: 'dsh-wheel-switching__check-row' },
                  h('input', {
                    type: 'checkbox',
                    className: 'dsh-wheel-switching__checkbox',
                    checked: current.confirm,
                    disabled: !editable,
                    'aria-describedby': confirmHintId,
                    onChange: () => { preferences.setConfirm(!preferences.getSnapshot().confirm) },
                  }),
                  h('span', { className: 'dsh-wheel-switching__provider-title' }, translate('settings.confirmLabel'))
                ),
                h('p', { id: confirmHintId, className: 'dsh-wheel-switching__hint' }, translate('settings.confirmHint')),
                h('label', { className: 'dsh-wheel-switching__settle-row' },
                  h('span', null, translate('settings.settleLabel')),
                  h('input', {
                    ref: settleInputRef,
                    type: 'number',
                    className: 'dsh-wheel-switching__number-input',
                    min: MIN_SETTLE_MS / 1000,
                    max: MAX_SETTLE_MS / 1000,
                    step: 0.1,
                    inputMode: 'decimal',
                    value: settleDraft,
                    disabled: !editable,
                    'aria-describedby': settleHintId,
                    onChange: (event) => {
                      const value = event.target.value
                      setSettleDraft(value)
                      if (!editable) return
                      const seconds = Number(value)
                      if (value.trim() === '' || !Number.isFinite(seconds)) return
                      preferences.setSettleMs(seconds * 1000)
                    },
                    onBlur: () => {
                      if (!editable) return
                      const seconds = Number(settleDraft)
                      if (settleDraft.trim() !== '' && Number.isFinite(seconds)) {
                        preferences.setSettleMs(seconds * 1000)
                      }
                      setSettleDraft(formatSettleSeconds(preferences.getSnapshot().settleMs))
                    },
                    onKeyDown: (event) => {
                      if (event.key === 'Enter') event.currentTarget.blur()
                    },
                  }),
                  h('span', null, translate('settings.settleUnit'))
                ),
                h('p', { id: settleHintId, className: 'dsh-wheel-switching__hint' }, translate('settings.settleHint'))
              ),
              h('div', {
                className: 'dsh-wheel-switching__section',
                role: 'group',
                'aria-labelledby': permissionTitleId,
              },
                h('h4', { id: permissionTitleId, className: 'dsh-wheel-switching__legend' }, translate('settings.permissionTitle')),
                h('label', { className: 'dsh-wheel-switching__check-row' },
                  h('input', {
                    type: 'checkbox',
                    className: 'dsh-wheel-switching__checkbox',
                    checked: current.skipPermissionRiskConfirmation,
                    disabled: !editable,
                    'aria-describedby': skipPermissionRiskHintId,
                    onChange: () => {
                      preferences.setSkipPermissionRiskConfirmation(!preferences.getSnapshot().skipPermissionRiskConfirmation)
                    },
                  }),
                  h('span', { className: 'dsh-wheel-switching__provider-title' }, translate('settings.skipPermissionRiskLabel'))
                ),
                h('p', {
                  id: skipPermissionRiskHintId,
                  className: 'dsh-wheel-switching__hint',
                  'data-tone': 'warn',
                }, translate('settings.skipPermissionRiskHint'))
              ),
              h('div', { className: 'dsh-wheel-switching__section' },
                h('h4', { id: modelsTitleId, className: 'dsh-wheel-switching__legend' }, translate('settings.modelsTitle')),
                h('p', { id: modelsHintId, className: 'dsh-wheel-switching__hint' }, translate('settings.modelsHint')),
                loading && groups.length === 0
                  ? h('p', { className: 'dsh-wheel-switching__status', role: 'status' }, translate('settings.loading'))
                  : null,
                failed
                  ? h('div', { className: 'dsh-wheel-switching__status-row' },
                    h('p', { className: 'dsh-wheel-switching__status', 'data-tone': 'error', role: 'status' },
                      translate('settings.loadError', { message: catalog.error ?? '' })),
                    h('button', {
                      type: 'button',
                      className: 'dsh-wheel-switching__retry',
                      onClick: () => { catalogStore.load() },
                    }, translate('settings.retry'))
                  )
                  : null,
                catalog.failures.map(failure => h('p', {
                  key: failure.id,
                  className: 'dsh-wheel-switching__status',
                  'data-tone': 'warn',
                }, translate('settings.failure', {
                  name: failure.id === 'deepseek-account' ? translate('provider.account') : (failure.name || failure.id),
                  message: failure.message,
                }))),
                catalog.pruned > 0
                  ? h('p', { className: 'dsh-wheel-switching__status', role: 'status' },
                    translate('settings.pruned', { count: String(catalog.pruned) }))
                  : null,
                catalog.status === 'ready' && groups.length === 0
                  ? h('p', { className: 'dsh-wheel-switching__status', role: 'status' }, translate('settings.empty'))
                  : null,
                groups.length === 0
                  ? null
                  : h(Fragment, null,
                    h('label', { className: 'dsh-wheel-switching__check-row' },
                      h(TriCheckbox, {
                        state: globalState,
                        label: translate('settings.allProviders'),
                        disabled: !editable,
                        onToggle: () => {
                          const latest = preferences.getSnapshot().modelWheel
                          const state = selectionState(latest, allRoutes)
                          preferences.setModelWheel(setAllEnabled(latest, state !== 'all'))
                        },
                      }),
                      h('span', { className: 'dsh-wheel-switching__provider-title' }, translate('settings.allProviders'))
                    ),
                    h('div', { className: 'dsh-wheel-switching__models' },
                      groups.map(group => {
                        const routes = group.models.map(model => ({ provider: group.id, model: model.id }))
                        const providerState = selectionState(rules, routes)
                        return h('div', { key: group.id, className: 'dsh-wheel-switching__provider' },
                          h('label', { className: 'dsh-wheel-switching__check-row' },
                            h(TriCheckbox, {
                              state: providerState,
                              label: providerLabel(group, translate),
                              disabled: !editable,
                              onToggle: () => {
                                const latest = preferences.getSnapshot().modelWheel
                                const state = selectionState(latest, routes)
                                preferences.setModelWheel(setProviderEnabled(latest, group.id, state !== 'all'))
                              },
                            }),
                            h('span', { className: 'dsh-wheel-switching__provider-title' }, providerLabel(group, translate))
                          ),
                          h('div', { className: 'dsh-wheel-switching__provider-models' },
                            group.models.map(model => {
                              const enabled = modelEnabled(rules, group.id, model.id)
                              return h('label', {
                                key: model.id,
                                className: 'dsh-wheel-switching__model-row',
                                'data-enabled': enabled ? 'true' : undefined,
                              },
                              h('input', {
                                type: 'checkbox',
                                className: 'dsh-wheel-switching__checkbox',
                                checked: enabled,
                                disabled: !editable,
                                onChange: () => {
                                  const latest = preferences.getSnapshot().modelWheel
                                  preferences.setModelWheel(setModelEnabled(latest, group.id, model.id, !modelEnabled(latest, group.id, model.id)))
                                },
                              }),
                              h('span', { className: 'dsh-wheel-switching__model-name' }, model.name || model.id),
                              model.reasoning === undefined || model.reasoning === null
                                ? h('span', { className: 'dsh-wheel-switching__model-note' }, translate('settings.noReasoning'))
                                : null
                              )
                            })
                          )
                        )
                      })
                    )
                  )
              )
            )
          )
        }

        function PickerPanel({ snapshot, translate }) {
          const panelRef = useRef(null)
          const [placement, setPlacement] = useState(null)
          useLayoutEffect(() => {
            const anchor = snapshot.anchor
            if (anchor === null || anchor === undefined || !anchor.isConnected) return undefined
            const update = () => {
              const rect = anchor.getBoundingClientRect()
              const panel = panelRef.current
              const width = panel === null ? 260 : panel.offsetWidth
              const height = panel === null ? PICKER_ROW_HEIGHT * PICKER_VISIBLE_ROWS + 16 : panel.offsetHeight
              const gap = 8
              const margin = 12
              const center = rect.left + rect.width / 2
              const left = Math.min(
                Math.max(center - width / 2, margin),
                Math.max(margin, window.innerWidth - width - margin),
              )
              const above = rect.top - gap - height >= margin
              const top = above
                ? rect.top - gap - height
                : Math.min(rect.bottom + gap, Math.max(margin, window.innerHeight - height - margin))
              setPlacement({ left, top })
            }
            update()
            window.addEventListener('resize', update)
            window.addEventListener('scroll', update, true)
            return () => {
              window.removeEventListener('resize', update)
              window.removeEventListener('scroll', update, true)
            }
          }, [snapshot.anchor, snapshot.phase, snapshot.index, snapshot.options])

          const titleKeys = {
            model: 'picker.modelLabel',
            effort: 'picker.effortLabel',
            workspace: 'picker.workspaceLabel',
            agentPreset: 'picker.agentPresetLabel',
            permission: 'picker.permissionLabel',
          }
          const title = translate(titleKeys[snapshot.kind] ?? 'picker.modelLabel')
          const rows = snapshot.options.map((option, index) => {
            const distance = Math.abs(index - snapshot.index)
            const active = index === snapshot.index
            const key = snapshot.kind === 'model'
              ? option.key
              : snapshot.kind === 'effort'
                ? (option.id === undefined ? '\u0000default' : option.id)
                : option.key
            const label = snapshot.kind === 'model'
              ? (option.modelName || option.model)
              : snapshot.kind === 'effort'
                ? (option.id === undefined ? translate('picker.defaultEffort') : (option.name || option.id))
                : (option.label || option.key)
            const sublabel = snapshot.kind === 'model'
              ? (option.provider === 'deepseek-account' ? translate('provider.account') : (option.providerName || option.provider))
              : snapshot.kind === 'effort'
                ? null
                : (option.detail || null)
            const badge = snapshot.kind === 'workspace' || snapshot.kind === 'agentPreset' || snapshot.kind === 'permission'
              ? option.badge
              : undefined
            return h('div', {
              key,
              id: `dsh-wheel-switching-option-${index}`,
              className: 'dsh-wheel-switching__picker-row',
              role: 'option',
              'aria-selected': active ? 'true' : undefined,
              'data-active': active ? 'true' : undefined,
              style: {
                top: `${index * PICKER_ROW_HEIGHT}px`,
                opacity: distance === 0 ? 1 : distance === 1 ? 0.55 : 0.22,
              },
            },
            h('span', { className: 'dsh-wheel-switching__picker-line' },
              h('span', { className: 'dsh-wheel-switching__picker-name', title: label }, label),
              badge === undefined ? null : h('span', { className: 'dsh-wheel-switching__picker-badge' }, badge)
            ),
            sublabel === null ? null : h('span', {
              className: 'dsh-wheel-switching__picker-sub',
              title: sublabel,
            }, sublabel)
            )
          })
          const trackOffset = PICKER_CENTER_OFFSET - snapshot.index * PICKER_ROW_HEIGHT
          return h('div', {
            ref: panelRef,
            className: 'dsh-wheel-switching__picker',
            'data-wheel-picker': 'true',
            role: 'listbox',
            'aria-label': title,
            'aria-activedescendant': `dsh-wheel-switching-option-${snapshot.index}`,
            'aria-busy': snapshot.phase === 'committing' ? 'true' : undefined,
            style: {
              left: placement === null ? 0 : placement.left,
              top: placement === null ? 0 : placement.top,
              visibility: placement === null ? 'hidden' : 'visible',
              '--dsh-wheel-switching-row': `${PICKER_ROW_HEIGHT}px`,
              '--dsh-wheel-switching-center': `${PICKER_CENTER_OFFSET}px`,
            },
          },
          h('div', { className: 'dsh-wheel-switching__picker-viewport' },
            h('div', { className: 'dsh-wheel-switching__picker-band', 'aria-hidden': true }),
            h('div', {
              className: 'dsh-wheel-switching__picker-track',
              style: { transform: `translateY(${trackOffset}px)` },
            }, rows)
          ),
          snapshot.phase === 'committing'
            ? h('span', { className: 'dsh-wheel-switching__picker-spinner', 'aria-hidden': true })
            : null
          )
        }

        function ConfirmPanel({ snapshot, translate, onConfirm, onCancel }) {
          const panelRef = useRef(null)
          const [placement, setPlacement] = useState(null)
          useLayoutEffect(() => {
            const anchor = snapshot.anchor
            if (anchor === null || anchor === undefined || !anchor.isConnected) return undefined
            const update = () => {
              const rect = anchor.getBoundingClientRect()
              const panel = panelRef.current
              const width = panel === null ? 300 : panel.offsetWidth
              const height = panel === null ? 120 : panel.offsetHeight
              const gap = 8
              const margin = 12
              const center = rect.left + rect.width / 2
              const left = Math.min(
                Math.max(center - width / 2, margin),
                Math.max(margin, window.innerWidth - width - margin),
              )
              const above = rect.top - gap - height >= margin
              const top = above
                ? rect.top - gap - height
                : Math.min(rect.bottom + gap, Math.max(margin, window.innerHeight - height - margin))
              setPlacement({ left, top })
            }
            update()
            window.addEventListener('resize', update)
            window.addEventListener('scroll', update, true)
            return () => {
              window.removeEventListener('resize', update)
              window.removeEventListener('scroll', update, true)
            }
          }, [snapshot.anchor, snapshot.phase, snapshot.target])

          useEffect(() => {
            const onPointerDown = (event) => {
              const panel = panelRef.current
              if (panel !== null && event.target instanceof Node && panel.contains(event.target)) return
              onCancel()
            }
            const onKeyDown = (event) => {
              if (event.key !== 'Escape') return
              event.preventDefault()
              onCancel()
            }
            window.addEventListener('pointerdown', onPointerDown, true)
            window.addEventListener('keydown', onKeyDown, true)
            return () => {
              window.removeEventListener('pointerdown', onPointerDown, true)
              window.removeEventListener('keydown', onKeyDown, true)
            }
          }, [onCancel])

          const titleKeys = {
            model: 'confirm.title.model',
            effort: 'confirm.title.effort',
            permission: 'confirm.title.permission',
          }
          const hintKeys = {
            model: 'confirm.hint',
            effort: 'confirm.hint',
            permission: 'confirm.hint.permission',
          }
          const title = translate(titleKeys[snapshot.kind] ?? 'confirm.title.model')
          return h('div', {
            ref: panelRef,
            className: 'dsh-wheel-switching__confirm',
            'data-wheel-confirm': 'true',
            role: 'dialog',
            'aria-label': title,
            'aria-describedby': 'dsh-wheel-switching-confirm-hint',
            style: {
              left: placement === null ? 0 : placement.left,
              top: placement === null ? 0 : placement.top,
              visibility: placement === null ? 'hidden' : 'visible',
            },
          },
          h('p', { className: 'dsh-wheel-switching__confirm-title' }, title),
          h('p', { className: 'dsh-wheel-switching__confirm-target' },
            translate('confirm.target', { target: snapshot.target })),
          h('p', {
            id: 'dsh-wheel-switching-confirm-hint',
            className: 'dsh-wheel-switching__confirm-hint',
          }, translate(hintKeys[snapshot.kind] ?? 'confirm.hint')),
          h('div', { className: 'dsh-wheel-switching__confirm-actions' },
            h('button', {
              type: 'button',
              className: 'dsh-wheel-switching__confirm-button',
              onClick: onCancel,
            }, translate('confirm.cancel')),
            h('button', {
              type: 'button',
              className: 'dsh-wheel-switching__confirm-button',
              'data-primary': 'true',
              onClick: onConfirm,
            }, translate('confirm.confirm'))
          )
          )
        }

        const EMPTY_UNDO_VIEW = { count: 0, busy: false }

        function UndoButton({ sessionId, t: translate }) {
          const [view, setView] = useState(EMPTY_UNDO_VIEW)
          const controllerRef = useRef(null)
          const translateRef = useRef(translate)
          translateRef.current = translate
          useEffect(() => {
            let active = true
            setView(EMPTY_UNDO_VIEW)
            controllerRef.current = null
            const controller = createSessionUndo(
              sessionId,
              (next) => {
                if (active) setView(next)
              },
              (key, params) => {
                let message
                try {
                  message = translateRef.current(key, params)
                } catch {
                  message = key
                }
                notices.push(message)
              },
            )
            if (controller === null) return undefined
            controllerRef.current = controller
            const onBlur = () => { controller.clear() }
            const onVisibility = () => {
              if (document.hidden) controller.clear()
            }
            window.addEventListener('blur', onBlur)
            document.addEventListener('visibilitychange', onVisibility)
            return () => {
              active = false
              window.removeEventListener('blur', onBlur)
              document.removeEventListener('visibilitychange', onVisibility)
              controllerRef.current = null
              controller.dispose()
            }
          }, [sessionId])
          if (view.count === 0) return null
          const label = translate('undo.aria')
          return h(Fragment, null,
            h('style', null, STYLE_TEXT),
            h('button', {
              type: 'button',
              className: 'dsh-wheel-switching__undo',
              'aria-label': label,
              title: label,
              disabled: view.busy,
              'aria-busy': view.busy ? 'true' : undefined,
              onMouseDown: (event) => { event.preventDefault() },
              onClick: () => {
                const controller = controllerRef.current
                if (controller !== null) void controller.undo()
              },
            },
            h('svg', {
              viewBox: '0 0 16 16',
              width: 16,
              height: 16,
              fill: 'none',
              'aria-hidden': true,
            },
            h('path', {
              d: 'M5.5 3.5 2.5 6.5l3 3',
              stroke: 'currentColor',
              strokeWidth: 1.5,
              strokeLinecap: 'round',
              strokeLinejoin: 'round',
            }),
            h('path', {
              d: 'M2.5 6.5h6.25a3.75 3.75 0 0 1 0 7.5H6.5',
              stroke: 'currentColor',
              strokeWidth: 1.5,
              strokeLinecap: 'round',
              strokeLinejoin: 'round',
            })
            )
            )
          )
        }

        function WheelPicker({ t: translate }) {
          const snapshot = useSyncExternalStore(pickerStore.subscribe, pickerStore.getSnapshot)
          if (snapshot.phase === 'closed') return null
          return h(Fragment, null,
            h('style', null, STYLE_TEXT),
            snapshot.phase === 'confirm'
              ? h(ConfirmPanel, { snapshot, translate, onConfirm: confirmPending, onCancel: endPicker })
              : h(PickerPanel, { snapshot, translate })
          )
        }

        function FailureNotice() {
          const notice = useSyncExternalStore(notices.subscribe, notices.getSnapshot)
          useEffect(() => {
            if (notice === null) return undefined
            const timer = setTimeout(() => { notices.clear(notice.id) }, 5000)
            return () => { clearTimeout(timer) }
          }, [notice])
          if (notice === null) return null
          return h('div', { role: 'alert', style: FAILURE_NOTICE_STYLE },
            h('span', { style: FAILURE_NOTICE_ICON_STYLE, 'aria-hidden': true },
              h('svg', {
                viewBox: '0 0 16 16',
                width: 16,
                height: 16,
                fill: 'none',
              },
              h('circle', {
                cx: 8,
                cy: 8,
                r: 6.5,
                stroke: 'currentColor',
                strokeWidth: 1.5,
              }),
              h('path', {
                d: 'M8 4.5v4.2',
                stroke: 'currentColor',
                strokeWidth: 1.5,
                strokeLinecap: 'round',
              }),
              h('circle', { cx: 8, cy: 11.4, r: 0.9, fill: 'currentColor' })
              )
            ),
            h('span', { style: { minWidth: 0 } }, notice.message)
          )
        }

        ctx.slots.inject('plugins.bundle.config', () => ctx.slots.register({
          name: 'plugins.bundle.config',
          key: 'dsh-wheel-switching',
          locale: NS,
        }, WheelEffortSettings))

        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: 'wheel-switching.picker',
          order: 79,
          locale: NS,
        }, WheelPicker))

        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: 'wheel-switching.notice',
          order: 80,
          locale: NS,
        }, FailureNotice))

        ctx.slots.inject('conversation.input.right', () => ctx.slots.register({
          name: 'conversation.input.right',
          id: 'wheel-switching.undo',
          order: 100,
          locale: NS,
        }, UndoButton))
      },
    }
  },
})
