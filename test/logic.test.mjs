import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import vm from 'node:vm'

const source = readFileSync(new URL('../client.js', import.meta.url), 'utf8')
const hostSource = readFileSync(new URL('../index.js', import.meta.url), 'utf8')
const block = source.match(/\/\/ #region wheel-switching\.pure\n([\s\S]*?)\/\/ #endregion wheel-switching\.pure/)
assert.ok(block, 'pure logic block must exist in client.js')

const api = vm.runInNewContext(`${block[1]}\n({
  normalizeModelRules,
  modelEnabled,
  setModelEnabled,
  setProviderEnabled,
  setAllEnabled,
  selectionState,
  pruneModelRules,
  modelRuleCount,
  modelRulesToConfig,
  modelRulesFromConfig,
  preferencesFromConfig,
  createPreferencesStore,
  defaultPreferences,
  buildEffortChoices,
  stepReasoningEffort,
  firstEffortTarget,
  orderModelGroups,
  orderedAvailableModels,
  buildModelChoices,
  initialModelTarget,
  moveChoiceIndex,
  normalizeWheelDelta,
  consumeWheelDelta,
  createCommitGate,
  selectionForEffort,
  selectionForModel,
  currentSignature,
  needsSwitchConfirmation,
  needsPluginSwitchConfirmation,
  permissionNeedsRiskConfirmation,
  needsPermissionSwitchConfirmation,
  buildWorkspaceChoices,
  buildAgentPresetChoices,
  buildPermissionChoices,
  initialChoiceIndex,
  choiceKeyFromLabel,
  matchMenuItemIndex,
  undoEntryForChange,
  shouldClearUndoForSend,
  selectionAvailableInCatalog,
  createUndoHistory,
  createUndoController,
  normalizeSettleMs,
  normalizeConfirm,
  normalizeSkipPermissionRiskConfirmation,
  formatSettleSeconds,
  DEFAULT_SETTLE_MS,
  MIN_SETTLE_MS,
  MAX_SETTLE_MS,
})`)

const dumpRules = (rules) => ({
  default: rules.default,
  providers: Array.from(rules.providers.entries(), ([key, value]) => [key, value]).sort((a, b) => a[0].localeCompare(b[0])),
  models: Array.from(rules.models.entries(), ([key, value]) => [key, value]).sort((a, b) => a[0].localeCompare(b[0])),
})

const dumpChoices = (choices) => Array.from(choices, choice => ({
  ...choice,
  ...(choice.selection === undefined ? {} : { selection: { ...choice.selection } }),
}))

const plain = (value) => JSON.parse(JSON.stringify(value))

const efforts = [
  { id: 'off', name: 'Off' },
  { id: 'low', name: 'Low' },
  { id: 'medium', name: 'Medium' },
  { id: 'high', name: 'High' },
]

const groups = [
  { id: 'third', name: 'Third', models: [{ id: 't1', name: 'T1' }] },
  {
    id: 'deepseek-official',
    name: 'DeepSeek API',
    models: [
      { id: 'm2', name: 'Shared', reasoning: { efforts, defaultEffort: 'high' } },
      { id: 'm3', name: 'Plain' },
    ],
  },
  {
    id: 'deepseek-account',
    name: 'DeepSeek',
    models: [
      { id: 'm1', name: 'Shared', reasoning: { efforts, defaultEffort: 'low' } },
    ],
  },
]

function createMockStore(initial) {
  let snapshot = initial
  const listeners = new Set()
  return {
    getSnapshot: () => snapshot,
    subscribe: (listener) => {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    set: (next) => {
      snapshot = next
      for (const listener of [...listeners]) listener()
    },
  }
}

const selection = (provider, model, reasoningEffort) => ({
  provider,
  model,
  ...(reasoningEffort === undefined ? {} : { reasoningEffort }),
})

function createUndoFixture(overrides = {}) {
  const control = { failure: overrides.failure }
  const store = createMockStore({
    current: overrides.current ?? selection('deepseek-account', 'm1', 'low'),
    groups: overrides.groups ?? groups,
    failures: [],
    status: 'ready',
    pending: null,
    routable: true,
    error: null,
  })
  const sessionStore = createMockStore({
    blank: true,
    running: false,
    awaitingFirstTurn: false,
    pendingSubmissions: [],
    promptAttempted: false,
  })
  const directory = {
    store,
    select: async (next) => {
      const before = store.getSnapshot()
      store.set({ ...before, status: 'selecting', pending: next })
      if (control.failure !== undefined) {
        store.set({ ...before, status: 'error', pending: null })
        return control.failure
      }
      store.set({ ...before, status: 'ready', pending: null, current: next })
      return { ok: true, value: undefined }
    },
  }
  const selectDirect = (next) => {
    const before = store.getSnapshot()
    store.set({ ...before, status: 'selecting', pending: next })
    store.set({ ...before, status: 'ready', pending: null, current: next })
  }
  const session = {
    getSnapshot: sessionStore.getSnapshot,
    subscribe: sessionStore.subscribe,
  }
  const views = []
  const notices = []
  let closed = 0
  const controller = api.createUndoController({
    directory,
    session,
    onChange: (view) => { views.push(view) },
    notify: (key, params) => { notices.push(params === undefined ? key : `${key}:${params.message ?? ''}`) },
    closePicker: () => { closed += 1 },
  })
  return {
    controller,
    control,
    store,
    directory,
    selectDirect,
    sessionStore,
    views,
    notices,
    closed: () => closed,
    latest: () => views[views.length - 1],
  }
}

test('normalizeModelRules defaults to enabling every model and drops malformed entries', () => {
  const defaults = api.normalizeModelRules(undefined)
  assert.equal(defaults.default, true)
  assert.equal(defaults.providers.size, 0)
  assert.equal(defaults.models.size, 0)

  const parsed = api.normalizeModelRules({
    default: false,
    providers: [['p', true], ['bad'], ['q', 'yes'], [3, true]],
    models: [['p', 'm', true], ['p', '', true], ['p', 'm2', 'no']],
  })
  assert.deepEqual(dumpRules(parsed), {
    default: false,
    providers: [['p', true]],
    models: [['p\u0000m', true]],
  })
})

test('model rules resolve model override, then provider override, then default', () => {
  let rules = api.normalizeModelRules({ default: false })
  assert.equal(api.modelEnabled(rules, 'p', 'm'), false)

  rules = api.setProviderEnabled(rules, 'p', true)
  assert.equal(api.modelEnabled(rules, 'p', 'm'), true)
  assert.equal(api.modelEnabled(rules, 'q', 'm'), false)

  rules = api.setModelEnabled(rules, 'p', 'm', false)
  assert.equal(api.modelEnabled(rules, 'p', 'm'), false)
  assert.equal(rules.providers.get('p'), true)

  // Setting it back to the inherited value removes the redundant override.
  rules = api.setModelEnabled(rules, 'p', 'm', true)
  assert.equal(rules.models.size, 0)

  // A provider override equal to the default is redundant too.
  rules = api.setProviderEnabled(rules, 'p', false)
  assert.equal(rules.providers.size, 0)
})

test('provider and global toggles clear narrower overrides', () => {
  let rules = api.normalizeModelRules({
    default: true,
    providers: [['p', false], ['q', true]],
    models: [['p', 'm', true], ['q', 'x', false]],
  })
  rules = api.setProviderEnabled(rules, 'p', true)
  assert.equal(rules.providers.has('p'), false)
  assert.equal(rules.models.has('p\u0000m'), false)
  assert.equal(rules.providers.get('q'), true)
  assert.equal(rules.models.get('q\u0000x'), false)

  rules = api.setAllEnabled(rules, false)
  assert.deepEqual(dumpRules(rules), { default: false, providers: [], models: [] })
})

test('selectionState reports all, some, and none', () => {
  const routes = [
    { provider: 'p1', model: 'a' },
    { provider: 'p1', model: 'b' },
    { provider: 'p2', model: 'c' },
  ]
  const rules = api.normalizeModelRules({ default: true, providers: [['p2', false]] })
  assert.equal(api.selectionState(rules, routes), 'some')
  assert.equal(api.selectionState(rules, [{ provider: 'p1', model: 'a' }]), 'all')
  assert.equal(api.selectionState(rules, [{ provider: 'p2', model: 'c' }]), 'none')
  assert.equal(api.selectionState(rules, []), 'none')
})

test('pruneModelRules removes deleted providers and models but keeps failed providers', () => {
  const rules = api.normalizeModelRules({
    default: false,
    providers: [['p1', true], ['p2', false], ['p3', true], ['p5', true]],
    models: [
      ['p1', 'a', false],
      ['p1', 'gone', true],
      ['p2', 'x', true],
      ['p3', 'a', true],
      ['p4', 'z', true],
    ],
  })
  const catalogGroups = [
    { id: 'p1', name: 'P1', models: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }] },
    { id: 'p5', name: 'P5', models: [{ id: 'k', name: 'K' }] },
  ]
  const failures = [{ id: 'p3', name: 'P3', message: 'failed' }]
  const next = api.pruneModelRules(rules, catalogGroups, failures)
  // p2 and p4 are gone without a failure, p1 keeps only its existing extra rule,
  // p3 keeps its provider rule (load failed), and p5 keeps its provider rule
  // because it differs from the default.
  assert.deepEqual(dumpRules(next).providers, [['p1', true], ['p3', true], ['p5', true]])
  assert.deepEqual(dumpRules(next).models, [['p1\u0000a', false]])
  assert.equal(api.modelRuleCount(next), 4)

  const redundant = api.pruneModelRules(
    api.normalizeModelRules({ default: true, providers: [['p1', true]] }),
    [{ id: 'p1', name: 'P1', models: [{ id: 'a', name: 'A' }] }],
    [],
  )
  assert.deepEqual(dumpRules(redundant), { default: true, providers: [], models: [] })
})

test('model rules convert to and from the profile configuration shape', () => {
  const rules = api.normalizeModelRules({
    default: false,
    providers: [['zeta', true], ['alpha', false]],
    models: [['alpha', 'm/1:free', true], ['zeta', 'm2', false]],
  })
  const config = plain(api.modelRulesToConfig(rules))
  assert.deepEqual(config, {
    default: false,
    providers: { alpha: false, zeta: true },
    models: {
      alpha: { 'm/1:free': true },
      zeta: { m2: false },
    },
  })
  assert.equal('version' in config, false)
  assert.equal('direction' in config, false)
  const parsed = api.preferencesFromConfig({ confirm: false, settleMs: 1500, modelWheel: config })
  assert.deepEqual(dumpRules(parsed.modelWheel), dumpRules(rules))
  assert.equal(parsed.confirm, false)
  assert.equal(parsed.settleMs, 1500)
})

test('preferences read from configuration fall back to defaults and drop malformed rules', () => {
  const empty = api.preferencesFromConfig(undefined)
  assert.equal(empty.modelWheel.default, true)
  assert.equal(empty.confirm, true)
  assert.equal(empty.settleMs, 1000)
  assert.equal(empty.skipPermissionRiskConfirmation, false)
  const bad = api.preferencesFromConfig({
    confirm: 'no',
    settleMs: 'slow',
    skipPermissionRiskConfirmation: 'yes',
    modelWheel: {
      default: 'yes',
      providers: { p: true, q: 'yes', '': true },
      models: { p: { a: false, b: 1 }, q: null },
    },
  })
  assert.equal(bad.confirm, true)
  assert.equal(bad.settleMs, 1000)
  assert.equal(bad.skipPermissionRiskConfirmation, false)
  assert.equal(bad.modelWheel.default, true)
  assert.deepEqual(dumpRules(bad.modelWheel), { default: true, providers: [['p', true]], models: [['p\u0000a', false]] })
  assert.equal(api.preferencesFromConfig({ settleMs: 999999 }).settleMs, 10000)
  const partial = api.preferencesFromConfig({ modelWheel: { default: false } })
  assert.equal(partial.modelWheel.default, false)
  assert.equal(partial.confirm, true)
  assert.equal(partial.settleMs, 1000)
  assert.equal(partial.skipPermissionRiskConfirmation, false)
})

test('default preferences use a 1 second wait with confirmation on', () => {
  const prefs = api.defaultPreferences()
  assert.equal('direction' in prefs, false)
  assert.equal(prefs.confirm, true)
  assert.equal(prefs.settleMs, api.DEFAULT_SETTLE_MS)
  assert.equal(prefs.skipPermissionRiskConfirmation, false)
  assert.equal(api.DEFAULT_SETTLE_MS, 1000)
})

test('settle delay is clamped to 0.2–10 seconds in 0.1 second steps', () => {
  assert.equal(api.MIN_SETTLE_MS, 200)
  assert.equal(api.MAX_SETTLE_MS, 10000)
  assert.equal(api.normalizeSettleMs(undefined), 1000)
  assert.equal(api.normalizeSettleMs(Number.NaN), 1000)
  assert.equal(api.normalizeSettleMs(150), 200)
  assert.equal(api.normalizeSettleMs(1550), 1600)
  assert.equal(api.normalizeSettleMs(999999), 10000)
  assert.equal(api.normalizeSettleMs(1000), 1000)
  assert.equal(api.formatSettleSeconds(1000), '1')
  assert.equal(api.formatSettleSeconds(1500), '1.5')
  assert.equal(api.normalizeConfirm(false), false)
  assert.equal(api.normalizeConfirm(true), true)
  assert.equal(api.normalizeConfirm(undefined), true)
  assert.equal(api.normalizeConfirm('no'), true)
  assert.equal(api.normalizeSkipPermissionRiskConfirmation(true), true)
  assert.equal(api.normalizeSkipPermissionRiskConfirmation(false), false)
  assert.equal(api.normalizeSkipPermissionRiskConfirmation('yes'), false)
  assert.equal(api.normalizeSkipPermissionRiskConfirmation(undefined), false)
})

function createFakeConfigForm(initial = {}) {
  let snapshot = {
    status: 'loading',
    value: undefined,
    writable: true,
    revision: undefined,
    ...initial,
  }
  let behavior = 'accept'
  const listeners = new Set()
  const calls = []
  const publish = (next) => {
    snapshot = { ...snapshot, ...next }
    for (const listener of listeners) listener()
  }
  return {
    calls,
    getSnapshot: () => snapshot,
    subscribe: (listener) => {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    publish,
    setBehavior(next) { behavior = next },
    set(field, value) {
      calls.push([field, value])
      if (behavior === 'throw') return Promise.reject(new Error('transport failed'))
      if (behavior === 'reject') return Promise.resolve(false)
      publish({
        status: 'ready',
        value: { ...(snapshot.value ?? {}), [field]: value },
      })
      return Promise.resolve(true)
    },
  }
}

test('preferences store uses defaults while loading and applies accepted configuration', () => {
  const form = createFakeConfigForm()
  const store = api.createPreferencesStore(form)
  assert.equal(store.getSnapshot().status, 'loading')
  assert.equal(store.getSnapshot().confirm, true)
  assert.equal(store.getSnapshot().settleMs, 1000)
  assert.equal(store.getSnapshot().skipPermissionRiskConfirmation, false)
  assert.equal(store.getSnapshot().modelWheel.default, true)
  const updates = []
  const unsubscribe = store.subscribe(() => { updates.push(store.getSnapshot()) })
  form.publish({
    status: 'ready',
    value: {
      confirm: false,
      settleMs: 1500,
      skipPermissionRiskConfirmation: true,
      modelWheel: { default: false, providers: { p: true }, models: {} },
    },
  })
  const ready = store.getSnapshot()
  assert.equal(ready.status, 'ready')
  assert.equal(ready.confirm, false)
  assert.equal(ready.settleMs, 1500)
  assert.equal(ready.skipPermissionRiskConfirmation, true)
  assert.equal(ready.modelWheel.default, false)
  assert.equal(ready.modelWheel.providers.get('p'), true)
  assert.equal(updates.length, 1)
  unsubscribe()
  store.dispose()
})

test('preferences store writes config fields and keeps optimistic values until accepted', async () => {
  const form = createFakeConfigForm({
    status: 'ready',
    value: { confirm: true, settleMs: 1000, modelWheel: { default: true, providers: {}, models: {} } },
  })
  const store = api.createPreferencesStore(form)
  const pending = store.setConfirm(false)
  assert.equal(store.getSnapshot().confirm, false)
  assert.deepEqual(form.calls[0], ['confirm', false])
  assert.equal(await pending, true)
  assert.equal(store.getSnapshot().confirm, false)

  await store.setSettleMs(1550)
  assert.deepEqual(form.calls[1], ['settleMs', 1600])
  assert.equal(store.getSnapshot().settleMs, 1600)

  const rules = api.normalizeModelRules({
    default: false,
    providers: [['p', true]],
    models: [['p', 'm', false]],
  })
  await store.setModelWheel(rules)
  assert.deepEqual(plain(form.calls[2]), ['modelWheel', {
    default: false,
    providers: { p: true },
    models: { p: { m: false } },
  }])
  assert.deepEqual(dumpRules(store.getSnapshot().modelWheel), dumpRules(rules))
  await store.setSkipPermissionRiskConfirmation(true)
  assert.deepEqual(form.calls[3], ['skipPermissionRiskConfirmation', true])
  assert.equal(store.getSnapshot().skipPermissionRiskConfirmation, true)
  await store.setSettleMs(1600)
  assert.equal(form.calls.length, 4)
  store.dispose()
})

test('preferences store restores accepted values and flags failed writes', async () => {
  const form = createFakeConfigForm({
    status: 'ready',
    value: { confirm: true, settleMs: 1000, modelWheel: { default: true, providers: {}, models: {} } },
  })
  const store = api.createPreferencesStore(form)
  form.setBehavior('reject')
  assert.equal(await store.setConfirm(false), false)
  assert.equal(store.getSnapshot().confirm, true)
  assert.equal(store.getSnapshot().saveError, true)

  form.setBehavior('throw')
  assert.equal(await store.setSettleMs(1500), false)
  assert.equal(store.getSnapshot().settleMs, 1000)
  assert.equal(store.getSnapshot().saveError, true)

  form.setBehavior('accept')
  assert.equal(await store.setSettleMs(1500), true)
  assert.equal(store.getSnapshot().settleMs, 1500)
  assert.equal(store.getSnapshot().saveError, false)
  store.dispose()
})

test('preferences store prunes stale rules only after configuration is ready and writable', async () => {
  const form = createFakeConfigForm()
  const store = api.createPreferencesStore(form)
  const groups = [{ id: 'p', models: [{ id: 'keep' }] }]
  assert.equal(store.prune(groups, []), 0)
  assert.equal(form.calls.length, 0)

  form.publish({
    status: 'ready',
    writable: false,
    value: {
      confirm: true,
      settleMs: 1000,
      modelWheel: { default: true, providers: { q: false }, models: { p: { gone: true } } },
    },
  })
  assert.equal(store.prune(groups, []), 0)
  assert.equal(form.calls.length, 0)

  form.publish({ writable: true })
  const removed = store.prune(groups, [])
  assert.equal(removed, 2)
  await new Promise(resolve => setTimeout(resolve, 0))
  assert.deepEqual(plain(form.calls.at(-1)), ['modelWheel', {
    default: true,
    providers: {},
    models: {},
  }])
  assert.equal(store.getSnapshot().saveError, false)
  assert.deepEqual(dumpRules(store.getSnapshot().modelWheel), { default: true, providers: [], models: [] })
  store.dispose()
})

test('preferences store stops following configuration after dispose', () => {
  const form = createFakeConfigForm()
  const store = api.createPreferencesStore(form)
  store.dispose()
  form.publish({
    status: 'ready',
    value: { confirm: false, settleMs: 2000, modelWheel: { default: true, providers: {}, models: {} } },
  })
  assert.equal(store.getSnapshot().status, 'loading')
  assert.equal(store.getSnapshot().confirm, true)
})

test('buildEffortChoices adds the provider default when the model has no default effort', () => {
  const choices = api.buildEffortChoices({ efforts, defaultEffort: undefined }, 'other-provider')
  assert.deepEqual([...choices.map(choice => choice.id)], [undefined, 'off', 'low', 'medium', 'high'])
  assert.deepEqual([...choices.map(choice => choice.name)], [undefined, 'Off', 'Low', 'Medium', 'High'])
})

test('buildEffortChoices omits off for DeepSeek providers unless off is the model default', () => {
  assert.deepEqual(
    [...api.buildEffortChoices({ efforts, defaultEffort: 'high' }, 'deepseek-account').map(choice => choice.id)],
    ['low', 'medium', 'high'],
  )
  assert.deepEqual(
    [...api.buildEffortChoices({ efforts, defaultEffort: 'off' }, 'deepseek-official').map(choice => choice.id)],
    ['off', 'low', 'medium', 'high'],
  )
})

test('stepReasoningEffort walks offered levels in both directions and clamps at the ends', () => {
  const reasoning = { efforts, defaultEffort: 'high' }
  const choices = api.buildEffortChoices(reasoning, 'deepseek-account')
  assert.deepEqual({ ...api.stepReasoningEffort(choices, 'low', 1, reasoning) }, { hasNext: true, effort: 'medium' })
  assert.deepEqual({ ...api.stepReasoningEffort(choices, 'medium', -1, reasoning) }, { hasNext: true, effort: 'low' })
  assert.deepEqual({ ...api.stepReasoningEffort(choices, 'high', 1, reasoning) }, { hasNext: false })
  assert.deepEqual({ ...api.stepReasoningEffort(choices, 'low', -1, reasoning) }, { hasNext: false })
})

test('stepReasoningEffort includes the implicit provider default when the model has none', () => {
  const reasoning = { efforts, defaultEffort: undefined }
  const choices = api.buildEffortChoices(reasoning, 'other-provider')
  assert.deepEqual({ ...api.stepReasoningEffort(choices, 'low', -1, reasoning) }, { hasNext: true, effort: 'off' })
  assert.deepEqual({ ...api.stepReasoningEffort(choices, 'off', -1, reasoning) }, { hasNext: true, effort: undefined })
  assert.deepEqual({ ...api.stepReasoningEffort(choices, undefined, 1, reasoning) }, { hasNext: true, effort: 'off' })
  assert.deepEqual({ ...api.stepReasoningEffort(choices, undefined, -1, reasoning) }, { hasNext: false })
  assert.equal(api.firstEffortTarget(choices, undefined, 1, reasoning), 1)
  assert.equal(api.firstEffortTarget(choices, undefined, -1, reasoning), -1)
})

test('stepReasoningEffort can leave a preserved off value hidden from the menu', () => {
  const reasoning = { efforts, defaultEffort: 'high' }
  const choices = api.buildEffortChoices(reasoning, 'deepseek-account')
  assert.deepEqual({ ...api.stepReasoningEffort(choices, 'off', 1, reasoning) }, { hasNext: true, effort: 'low' })
  assert.deepEqual({ ...api.stepReasoningEffort(choices, 'off', -1, reasoning) }, { hasNext: false })
})

test('model groups follow the official provider order and keep catalog order inside a provider', () => {
  assert.deepEqual([...api.orderModelGroups(groups).map(group => group.id)], [
    'deepseek-account',
    'deepseek-official',
    'third',
  ])
  assert.deepEqual([...api.orderedAvailableModels(groups).map(route => `${route.provider}/${route.model}`)], [
    'deepseek-account/m1',
    'deepseek-official/m2',
    'deepseek-official/m3',
    'third/t1',
  ])
})

test('buildModelChoices filters by rules and mirrors the official model selection', () => {
  const rules = api.normalizeModelRules({ default: true, models: [['deepseek-official', 'm3', false]] })
  const choices = dumpChoices(api.buildModelChoices(groups, rules))
  assert.deepEqual(choices.map(choice => choice.key), [
    'deepseek-account\u0000m1',
    'deepseek-official\u0000m2',
    'third\u0000t1',
  ])
  assert.equal(choices[0].modelName, 'Shared')
  assert.equal(choices[0].providerName, 'DeepSeek')
  assert.deepEqual(choices[0].selection, {
    provider: 'deepseek-account',
    model: 'm1',
    reasoningEffort: 'low',
  })
  assert.deepEqual(choices[1].selection, {
    provider: 'deepseek-official',
    model: 'm2',
    reasoningEffort: 'high',
  })
  assert.deepEqual(choices[2].selection, { provider: 'third', model: 't1' })
})

test('initialModelTarget starts next to the current model and skips excluded rows in the scroll direction', () => {
  const rules = api.normalizeModelRules({
    default: true,
    models: [
      ['deepseek-account', 'm1', false],
      ['deepseek-official', 'm3', false],
      ['third', 't1', false],
    ],
  })
  const choices = api.buildModelChoices(groups, rules)
  const current = { provider: 'deepseek-account', model: 'm1', reasoningEffort: 'low' }
  // m1 is excluded; only m2 is enabled, and it comes after m1 in the catalog.
  assert.equal(api.initialModelTarget(choices, groups, current, 1), 0)
  assert.equal(api.initialModelTarget(choices, groups, current, -1), -1)

  const enabledAll = api.buildModelChoices(groups, api.normalizeModelRules(undefined))
  assert.equal(api.initialModelTarget(enabledAll, groups, current, 1), 1)
  assert.equal(api.initialModelTarget(enabledAll, groups, current, -1), -1)
  assert.equal(api.initialModelTarget(enabledAll, groups, { provider: 'third', model: 't1' }, 1), -1)
  assert.equal(api.initialModelTarget(enabledAll, groups, { provider: 'third', model: 't1' }, -1), 2)
})

test('initialModelTarget handles a current model that is absent from the catalog', () => {
  const choices = api.buildModelChoices(groups, api.normalizeModelRules(undefined))
  const absent = { provider: 'gone', model: 'x' }
  assert.equal(api.initialModelTarget(choices, groups, absent, 1), 0)
  assert.equal(api.initialModelTarget(choices, groups, absent, -1), choices.length - 1)
  assert.equal(api.initialModelTarget([], groups, absent, 1), -1)
})

test('moveChoiceIndex clamps while scrolling and reports boundaries for the first step', () => {
  assert.equal(api.moveChoiceIndex(1, 1, 3), 2)
  assert.equal(api.moveChoiceIndex(2, 1, 3), 2)
  assert.equal(api.moveChoiceIndex(0, -1, 3), 0)
  assert.equal(api.moveChoiceIndex(2, 1, 3, false), -1)
  assert.equal(api.moveChoiceIndex(0, -1, 3, false), -1)
})

test('normalizeWheelDelta converts pixels, lines, and pages into pixels', () => {
  assert.equal(api.normalizeWheelDelta(100, 0), 100)
  assert.equal(api.normalizeWheelDelta(-100, 0), -100)
  assert.equal(api.normalizeWheelDelta(3, 1), 60)
  assert.equal(api.normalizeWheelDelta(-1, 2), -100)
  assert.equal(api.normalizeWheelDelta(0, 0), 0)
})

test('consumeWheelDelta treats one mouse notch as one step and accumulates trackpad input', () => {
  let state = { sign: 0, carry: 0 }
  let consumed = api.consumeWheelDelta(state, 100)
  assert.equal(consumed.step, true)
  state = consumed.next
  consumed = api.consumeWheelDelta(state, 100)
  assert.equal(consumed.step, true)
  state = consumed.next
  // Three lines in Firefox's line mode are one notch.
  consumed = api.consumeWheelDelta({ sign: 0, carry: 0 }, -60)
  assert.equal(consumed.step, true)
  // Small trackpad events accumulate until a notch-sized distance is reached.
  let trackpad = { sign: 0, carry: 0 }
  let steps = 0
  for (let index = 0; index < 6; index += 1) {
    consumed = api.consumeWheelDelta(trackpad, -10)
    if (consumed.step) steps += 1
    trackpad = consumed.next
  }
  assert.equal(steps, 1)
  // A reversed direction drops the previous direction's carried distance.
  consumed = api.consumeWheelDelta({ sign: -1, carry: 50 }, 20)
  assert.equal(consumed.step, false)
  assert.equal(consumed.next.carry, 20)
  // One oversized event completes at most one step and does not carry a burst.
  consumed = api.consumeWheelDelta({ sign: 0, carry: 0 }, 500)
  assert.equal(consumed.step, true)
  assert.equal(consumed.next.carry, 59)
})

test('createCommitGate restarts the settle timer and commits once', () => {
  let next = 0
  const timers = new Map()
  const schedule = (fn, delay) => {
    const id = ++next
    timers.set(id, { fn, delay })
    return id
  }
  const cancel = (id) => { timers.delete(id) }
  let commits = 0
  const gate = api.createCommitGate({
    delay: api.DEFAULT_SETTLE_MS,
    schedule,
    cancel,
    onCommit: () => { commits += 1 },
  })
  gate.reset()
  gate.reset()
  gate.reset()
  assert.equal(timers.size, 1)
  assert.equal(gate.isPending(), true)
  const [timer] = timers.values()
  assert.equal(timer.delay, api.DEFAULT_SETTLE_MS)
  timers.clear()
  timer.fn()
  assert.equal(commits, 1)
  assert.equal(gate.isPending(), false)

  gate.reset()
  gate.clear()
  assert.equal(timers.size, 0)
  assert.equal(commits, 1)
  assert.equal(api.DEFAULT_SETTLE_MS, 1000)
})

test('needsSwitchConfirmation requires a prompt for non-blank or active sessions', () => {
  const fresh = {
    blank: true,
    running: false,
    awaitingFirstTurn: false,
    pendingSubmissions: [],
  }
  assert.equal(api.needsSwitchConfirmation(fresh), false)
  assert.equal(api.needsSwitchConfirmation({ ...fresh, blank: false }), true)
  assert.equal(api.needsSwitchConfirmation({ ...fresh, running: true }), true)
  assert.equal(api.needsSwitchConfirmation({ ...fresh, awaitingFirstTurn: true }), true)
  assert.equal(api.needsSwitchConfirmation({ ...fresh, pendingSubmissions: [{ requestId: 'r' }] }), true)
  // An unavailable snapshot must not silently skip confirmation.
  assert.equal(api.needsSwitchConfirmation(undefined), true)
  assert.equal(api.needsSwitchConfirmation(null), true)
})

test('the plugin confirmation applies to model and effort switches only', () => {
  const fresh = {
    blank: true,
    running: false,
    awaitingFirstTurn: false,
    pendingSubmissions: [],
  }
  const nonBlank = { ...fresh, blank: false }
  assert.equal(api.needsPluginSwitchConfirmation('model', fresh, true), false)
  assert.equal(api.needsPluginSwitchConfirmation('model', nonBlank, true), true)
  assert.equal(api.needsPluginSwitchConfirmation('model', nonBlank, false), false)
  assert.equal(api.needsPluginSwitchConfirmation('effort', nonBlank, true), true)
  assert.equal(api.needsPluginSwitchConfirmation('permission', nonBlank, true), false)
  assert.equal(api.needsPluginSwitchConfirmation('workspace', nonBlank, true), false)
  assert.equal(api.needsPluginSwitchConfirmation('agentPreset', nonBlank, true), false)
})

test('only the host-risk permission presets need confirmation', () => {
  assert.equal(api.permissionNeedsRiskConfirmation('danger-full-access'), true)
  assert.equal(api.permissionNeedsRiskConfirmation('auto'), true)
  assert.equal(api.permissionNeedsRiskConfirmation('read-only'), false)
  assert.equal(api.permissionNeedsRiskConfirmation('workspace-write'), false)
  assert.equal(api.permissionNeedsRiskConfirmation('custom'), false)
  assert.equal(api.permissionNeedsRiskConfirmation(undefined), false)
})

test('running permission switches use the plugin prompt only when the host risk prompt does not take over', () => {
  const running = { running: true }
  const idle = { running: false }
  assert.equal(api.needsPermissionSwitchConfirmation('workspace-write', running, true, false), true)
  assert.equal(api.needsPermissionSwitchConfirmation('read-only', running, true, true), true)
  assert.equal(api.needsPermissionSwitchConfirmation('danger-full-access', running, true, false), false)
  assert.equal(api.needsPermissionSwitchConfirmation('auto', running, true, false), false)
  assert.equal(api.needsPermissionSwitchConfirmation('danger-full-access', running, true, true), true)
  assert.equal(api.needsPermissionSwitchConfirmation('auto', running, true, true), true)
  assert.equal(api.needsPermissionSwitchConfirmation('workspace-write', idle, true, false), false)
  assert.equal(api.needsPermissionSwitchConfirmation('danger-full-access', idle, true, true), false)
  assert.equal(api.needsPermissionSwitchConfirmation('workspace-write', running, false, false), false)
  assert.equal(api.needsPermissionSwitchConfirmation('workspace-write', undefined, true, false), false)
  assert.equal(api.needsPermissionSwitchConfirmation('workspace-write', null, true, false), false)
})

test('workspace choices use stored titles, the localized default, and current labels', () => {
  const choices = api.buildWorkspaceChoices([
    { workspaceId: 'w1', title: null, path: '/one' },
    { workspaceId: 'w2', title: 'Two', path: '/two' },
    { workspaceId: 'w3', title: '', path: '' },
  ], '默认工作区')
  assert.deepEqual(plain(choices), [
    { key: 'w1', label: '默认工作区', detail: '/one' },
    { key: 'w2', label: 'Two', detail: '/two' },
    { key: 'w3', label: '默认工作区' },
  ])
  assert.equal(api.choiceKeyFromLabel(choices, 'Two'), 'w2')
  assert.equal(api.choiceKeyFromLabel(choices, '  默认工作区  '), undefined)
  assert.equal(api.choiceKeyFromLabel(choices, 'missing'), undefined)
  assert.deepEqual(plain(api.buildWorkspaceChoices(undefined, 'Default')), [])
})

test('agent preset choices mirror healthy roster filtering and localized built-ins', () => {
  const presets = [
    { id: 'chat' },
    { id: 'standard', isDefault: true },
    { id: 'ptc' },
    { id: 'minimal' },
    { id: 'custom', name: 'Custom', description: 'Own copy' },
    { id: 'ptc-named', name: 'Named PTC', description: 'Own PTC' },
    { id: 'broken', broken: 'bad' },
  ]
  const translate = key => `T:${key}`
  const all = api.buildAgentPresetChoices(presets, true, translate)
  assert.deepEqual(plain(all.map(choice => choice.key)), ['chat', 'standard', 'ptc', 'minimal', 'custom', 'ptc-named'])
  assert.equal(all.find(choice => choice.key === 'standard').label, 'T:presetStandardName')
  assert.equal(all.find(choice => choice.key === 'standard').detail, 'T:presetStandardDescription')
  assert.equal(all.find(choice => choice.key === 'custom').label, 'Custom')
  assert.equal(all.find(choice => choice.key === 'ptc').label, 'T:presetPtcName')
  const hiddenTools = api.buildAgentPresetChoices(presets, false, translate)
  assert.deepEqual(plain(hiddenTools.map(choice => choice.key)), ['chat', 'standard', 'custom', 'ptc-named'])
  assert.deepEqual(plain(api.buildAgentPresetChoices(undefined, true, translate)), [])
})

test('permission choices preserve official labels, descriptions, and the Auto badge', () => {
  const options = [
    { value: 'read-only', name: 'read-only', description: 'read only description' },
    { value: 'workspace-write', name: 'Workspace Write', description: 'workspace description' },
    { value: 'danger-full-access', name: 'Full access', description: 'full description' },
    { value: 'auto', name: 'auto', description: 'host auto description' },
    { value: 'custom', name: 'Custom Preset', description: 'custom description' },
  ]
  const zh = {
    'preset.readOnly': '仅可查看',
    'preset.workspaceWrite': '工作区内修改',
    'preset.fullAccess': '完全权限',
    'auto.label': '自动审查',
    'auto.badge': 'EXP',
    'auto.description': '自动审查说明',
  }
  const choices = api.buildPermissionChoices(options, key => zh[key] ?? key)
  assert.deepEqual(plain(choices[0]), { key: 'read-only', label: '仅可查看', detail: 'read only description' })
  assert.deepEqual(plain(choices[1]), { key: 'workspace-write', label: '工作区内修改', detail: 'workspace description' })
  assert.deepEqual(plain(choices[2]), { key: 'danger-full-access', label: '完全权限', detail: 'full description' })
  assert.deepEqual(plain(choices[3]), { key: 'auto', label: '自动审查', detail: '自动审查说明', badge: 'EXP' })
  assert.deepEqual(plain(choices[4]), { key: 'custom', label: 'Custom Preset', detail: 'custom description' })
  const fallback = api.buildPermissionChoices([
    { value: 'read-only', name: 'Read Only' },
    { value: 'auto', name: 'auto' },
  ], undefined)
  assert.equal(fallback[0].label, 'Read Only')
  assert.equal(fallback[1].label, 'Auto review')
  assert.equal(fallback[1].badge, 'EXP')
  assert.deepEqual(plain(api.buildPermissionChoices(undefined, () => '')), [])
})

test('simple choices start next to the current row and skip absent rows', () => {
  const choices = [{ key: 'a' }, { key: 'b' }, { key: 'c' }]
  assert.equal(api.initialChoiceIndex(choices, 'b', 1), 2)
  assert.equal(api.initialChoiceIndex(choices, 'b', -1), 0)
  assert.equal(api.initialChoiceIndex(choices, 'a', -1), -1)
  assert.equal(api.initialChoiceIndex(choices, 'c', 1), -1)
  assert.equal(api.initialChoiceIndex(choices, 'missing', 1), 0)
  assert.equal(api.initialChoiceIndex(choices, 'missing', -1), 2)
  assert.equal(api.initialChoiceIndex([], undefined, 1), -1)
})

test('official menu targets validate labels and fall back to an expected index only when it matches', () => {
  const items = ['标准模式说明', '聊天模式说明', '标准模式扩展说明']
  assert.equal(api.matchMenuItemIndex(items, 0, '标准模式'), 0)
  assert.equal(api.matchMenuItemIndex(items, 2, '聊天模式'), 1)
  assert.equal(api.matchMenuItemIndex(items, 0, '聊天模式'), 1)
  assert.equal(api.matchMenuItemIndex(['标准模式说明'], 0, '标准模式'), 0)
  assert.equal(api.matchMenuItemIndex(['标准模式说明', '标准模式扩展'], 0, '标准模式'), 0)
  assert.equal(api.matchMenuItemIndex(['其他'], 0, '标准模式'), -1)
  assert.equal(api.matchMenuItemIndex(['其他'], 1, ''), -1)
})

test('selection builders omit a missing effort and model choices keep the default effort', () => {
  const current = { provider: 'p', model: 'm', reasoningEffort: 'low' }
  assert.deepEqual({ ...api.selectionForEffort(current, { id: undefined }) }, { provider: 'p', model: 'm' })
  assert.deepEqual({ ...api.selectionForEffort(current, { id: 'high' }) }, {
    provider: 'p',
    model: 'm',
    reasoningEffort: 'high',
  })
  const [choice] = api.buildModelChoices(groups, api.normalizeModelRules(undefined))
  assert.deepEqual({ ...api.selectionForModel(choice) }, { ...choice.selection })
  assert.equal(api.currentSignature(current), 'p\u0000m\u0000low')
  assert.equal(api.currentSignature({ provider: 'p', model: 'm' }), 'p\u0000m\u0000')
  assert.equal(api.currentSignature(null), '')
})

test('undo entries record real model and effort changes only', () => {
  const current = { provider: 'p', model: 'm', reasoningEffort: 'low' }
  assert.equal(api.undoEntryForChange(current, { ...current }), null)
  assert.equal(api.undoEntryForChange(null, current), null)
  assert.equal(api.undoEntryForChange(current, null), null)
  const effort = api.undoEntryForChange(current, { ...current, reasoningEffort: 'high' })
  assert.deepEqual({ ...effort.before }, { ...current })
  assert.equal(effort.after, 'p\u0000m\u0000high')
  const model = api.undoEntryForChange(current, { provider: 'q', model: 'n' })
  assert.equal(model.after, 'q\u0000n\u0000')
  current.reasoningEffort = 'off'
  assert.equal(effort.before.reasoningEffort, 'low')
})

test('sending a prompt clears undo while ordinary updates keep it', () => {
  const base = {
    blank: true,
    running: false,
    awaitingFirstTurn: false,
    pendingSubmissions: [],
    promptAttempted: false,
  }
  assert.equal(api.shouldClearUndoForSend(base, { ...base }), false)
  assert.equal(api.shouldClearUndoForSend(base, { ...base, pendingSubmissions: [{ requestId: 'r' }] }), true)
  assert.equal(api.shouldClearUndoForSend(
    { ...base, pendingSubmissions: [{ requestId: 'r' }] },
    { ...base, pendingSubmissions: [{ requestId: 'r' }, { requestId: 's' }] },
  ), true)
  assert.equal(api.shouldClearUndoForSend(base, { ...base, running: true }), true)
  assert.equal(api.shouldClearUndoForSend({ ...base, running: true }, { ...base, running: true }), false)
  assert.equal(api.shouldClearUndoForSend(base, { ...base, awaitingFirstTurn: true }), true)
  assert.equal(api.shouldClearUndoForSend(base, { ...base, promptAttempted: true }), true)
  assert.equal(api.shouldClearUndoForSend(base, { ...base, blank: false }), true)
  assert.equal(api.shouldClearUndoForSend(null, { ...base, running: true }), false)
})

test('undo targets must still exist in the live catalog', () => {
  assert.equal(api.selectionAvailableInCatalog(groups, {
    provider: 'deepseek-account', model: 'm1', reasoningEffort: 'high',
  }), true)
  assert.equal(api.selectionAvailableInCatalog(groups, { provider: 'deepseek-account', model: 'm1' }), true)
  assert.equal(api.selectionAvailableInCatalog(groups, {
    provider: 'deepseek-account', model: 'm1', reasoningEffort: 'max',
  }), false)
  assert.equal(api.selectionAvailableInCatalog(groups, { provider: 'deepseek-account', model: 'gone' }), false)
  assert.equal(api.selectionAvailableInCatalog(groups, { provider: 'gone', model: 'm1' }), false)
  assert.equal(api.selectionAvailableInCatalog(groups, {
    provider: 'third', model: 't1', reasoningEffort: 'low',
  }), false)
  assert.equal(api.selectionAvailableInCatalog(null, { provider: 'third', model: 't1' }), false)
})

test('undo history unwinds one completed selection at a time', () => {
  const history = api.createUndoHistory()
  assert.equal(history.peek(), null)
  assert.equal(history.pop(), null)
  const first = { before: { provider: 'p', model: 'a' }, after: 'p\u0000b\u0000' }
  const second = { before: { provider: 'p', model: 'b' }, after: 'p\u0000c\u0000' }
  history.push(first)
  history.push(second)
  assert.equal(history.size(), 2)
  assert.equal(history.peek(), second)
  assert.equal(history.pop(), second)
  assert.equal(history.peek(), first)
  history.clear()
  assert.equal(history.size(), 0)
  assert.equal(history.peek(), null)
  history.push(null)
  assert.equal(history.size(), 0)
})

test('undo controller records successful selections and reverts them one at a time', async () => {
  const fixture = createUndoFixture()
  assert.equal(fixture.latest().count, 0)
  fixture.selectDirect(selection('deepseek-account', 'm1', 'high'))
  assert.equal(fixture.latest().count, 1)
  assert.equal(fixture.latest().busy, false)
  fixture.selectDirect(selection('deepseek-account', 'm1', 'medium'))
  assert.equal(fixture.latest().count, 2)
  await fixture.controller.undo()
  assert.equal(fixture.latest().count, 1)
  assert.equal(fixture.latest().busy, false)
  assert.equal(fixture.closed(), 1)
  assert.equal(fixture.store.getSnapshot().current.reasoningEffort, 'high')
  await fixture.controller.undo()
  assert.equal(fixture.latest().count, 0)
  assert.equal(fixture.store.getSnapshot().current.reasoningEffort, 'low')
  fixture.selectDirect(selection('deepseek-account', 'm1', 'low'))
  assert.equal(fixture.latest().count, 0)
})

test('undo controller clears on send, window clear, and ignores external changes', () => {
  const fixture = createUndoFixture()
  fixture.selectDirect(selection('deepseek-account', 'm1', 'high'))
  assert.equal(fixture.latest().count, 1)
  fixture.sessionStore.set({
    ...fixture.sessionStore.getSnapshot(),
    pendingSubmissions: [{ requestId: 'r' }],
  })
  assert.equal(fixture.latest().count, 0)

  fixture.selectDirect(selection('deepseek-account', 'm1', 'medium'))
  assert.equal(fixture.latest().count, 1)
  fixture.controller.clear()
  assert.equal(fixture.latest().count, 0)

  const external = createUndoFixture()
  external.store.set({
    ...external.store.getSnapshot(),
    current: selection('deepseek-account', 'm1', 'high'),
  })
  assert.equal(external.latest().count, 0)
})

test('undo controller drops unavailable targets and keeps entries on failed undo', async () => {
  const fixture = createUndoFixture()
  fixture.selectDirect(selection('deepseek-account', 'm1', 'high'))
  fixture.store.set({
    ...fixture.store.getSnapshot(),
    groups: [],
    current: selection('deepseek-account', 'm1', 'high'),
  })
  await fixture.controller.undo()
  assert.equal(fixture.latest().count, 0)
  assert.deepEqual(fixture.notices, ['undo.unavailable'])
  assert.equal(fixture.store.getSnapshot().current.reasoningEffort, 'high')

  const failing = createUndoFixture()
  failing.selectDirect(selection('deepseek-account', 'm1', 'high'))
  failing.control.failure = { ok: false, error: { code: 'x', message: 'boom' } }
  await failing.controller.undo()
  assert.equal(failing.latest().count, 1)
  assert.deepEqual(failing.notices, ['undo.failed:x: boom'])
  assert.equal(failing.store.getSnapshot().current.reasoningEffort, 'high')
})

test('the plugin keeps both wheels on the existing slots and stores settings in profile configuration', () => {
  assert.match(source, /ctx\.slots\.inject\('plugins\.bundle\.config'/)
  assert.match(source, /name: 'plugins\.bundle\.config'/)
  assert.match(source, /key: 'dsh-wheel-switching'/)
  assert.match(source, /id: 'wheel-switching\.picker'/)
  assert.match(source, /id: 'wheel-switching\.notice'/)
  assert.match(source, /name: 'conversation\.input\.right'/)
  assert.match(source, /id: 'wheel-switching\.undo'/)
  assert.match(source, /'undo\.aria'/)
  assert.match(source, /'undo\.failed'/)
  assert.match(source, /addEventListener\('blur', onBlur\)/)
  assert.match(source, /visibilitychange/)
  assert.doesNotMatch(source, /localStorage/)
  assert.match(source, /const CONFIG_ENTRY_ID = 'wheel-switching'/)
  assert.match(source, /ctx\.configForms\.get\(CONFIG_ENTRY_ID\)/)
  assert.match(source, /createPreferencesStore\(configForm\)/)
  assert.match(source, /preferences\.dispose\(\)/)
  assert.match(source, /'settings\.configLoading'/)
  assert.match(source, /'settings\.unavailable'/)
  assert.match(source, /'settings\.readOnly'/)
  assert.match(source, /'settings\.saveFailed'/)
  assert.doesNotMatch(source, /DIRECTIONS|DIRECTION_LABELS|setDirection|wheelDirectionFor/)
  assert.doesNotMatch(source, /preferences\.direction|settings\.(title|hint|note|down-increase|down-decrease)/)
  assert.doesNotMatch(source, /dsh-wheel-switching__(options|radio-row|radio-input|note)/)
  assert.match(source, /const direction = Math\.sign\(delta\)/)
  assert.match(source, /'settings\.modelsTitle'/)
  assert.match(source, /'settings\.allProviders'/)
  assert.match(source, /'picker\.modelLabel'/)
  assert.match(source, /'picker\.effortLabel'/)
  assert.match(source, /'picker\.workspaceLabel'/)
  assert.match(source, /'picker\.agentPresetLabel'/)
  assert.match(source, /'picker\.permissionLabel'/)
  assert.match(source, /'confirm\.title\.model'/)
  assert.match(source, /'confirm\.title\.effort'/)
  assert.match(source, /'confirm\.title\.permission'/)
  assert.match(source, /'confirm\.hint\.permission'/)
  assert.match(source, /'settings\.confirmLabel'/)
  assert.match(source, /'settings\.settleLabel'/)
  assert.match(source, /'settings\.permissionTitle'/)
  assert.match(source, /'settings\.skipPermissionRiskLabel'/)
  assert.match(source, /skipPermissionRiskConfirmation/)
  assert.match(source, /permissionNeedsRiskConfirmation/)
  assert.match(source, /needsPermissionSwitchConfirmation/)
  assert.match(source, /activateOfficialMenuItem/)
  assert.match(source, /data-dsw-wheel-menu-hidden/)
  assert.match(source, /dsw-icon-agent-preset-outline-regular/)
  assert.match(source, /dsw-icon-folder-open-regular/)
  assert.match(source, /needsPluginSwitchConfirmation/)
  assert.match(source, /pendingKey/)
  assert.match(source, /skipPermissionRiskConfirmation = settings\.skipPermissionRiskConfirmation === true/)
  assert.match(source, /const DEFAULT_SETTLE_MS = 1000/)
  assert.match(source, /delay: preferences\.getSnapshot\(\)\.settleMs/)
  assert.match(source, /preferences\.getSnapshot\(\)\.confirm/)
  assert.doesNotMatch(source, /PICKER_SETTLE_MS/)
  assert.match(source, /needsSwitchConfirmation/)
  assert.match(source, /ctx\.sessions\.binding\(sessionId\)/)
  assert.match(source, /inject: \[[^\]]*'locale'[^\]]*'configForms'[^\]]*\]/)
  assert.doesNotMatch(source, /conversation\.input\.model\.(options|pane)/)
  assert.doesNotMatch(source, /data-model-menu-pane/)
})

test('the host half declares the volatile profile configuration', () => {
  assert.match(hostSource, /import z from '@deepseek-ai\/schemastery'/)
  assert.match(hostSource, /export const Config = z\.object\(/)
  assert.match(hostSource, /confirm: z\.boolean\(\)\.default\(true\)\.volatile\(\)/)
  assert.match(hostSource, /settleMs: z\.number\(\)\.min\(200\)\.max\(10000\)\.default\(1000\)\.volatile\(\)/)
  assert.match(hostSource, /skipPermissionRiskConfirmation: z\.boolean\(\)\.default\(false\)\.volatile\(\)/)
  assert.match(hostSource, /modelWheel: z\.object\(/)
  assert.match(hostSource, /providers: z\.dict\(z\.boolean\(\)\)\.default\(\{\}\)/)
  assert.match(hostSource, /models: z\.dict\(z\.dict\(z\.boolean\(\)\)\)\.default\(\{\}\)/)
  assert.match(hostSource, /settings\.configure\(\{ auto: false \}, ctx\.fiber\)/)
})
