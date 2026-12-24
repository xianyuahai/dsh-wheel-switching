#!/usr/bin/env node
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const read = file => readFileSync(join(root, file), 'utf8')
const escapeRegExp = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const pkg = JSON.parse(read('package.json'))

assert.ok(!pkg.name.startsWith('@local/'), 'package name must not use the @local scope')
assert.notEqual(pkg.private, true, 'package must not be private')
assert.match(
  pkg.version,
  /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/,
  'version must be valid SemVer',
)
assert.ok(pkg.license, 'package must declare a license')
assert.ok(existsSync(join(root, 'LICENSE')), 'LICENSE file must exist')
assert.ok(pkg.repository?.url && !pkg.repository.url.includes('<'), 'repository URL must be real')
assert.ok(pkg.homepage && !pkg.homepage.includes('<'), 'homepage must be real')
assert.ok(pkg.bugs?.url && !pkg.bugs.url.includes('<'), 'bugs URL must be real')
assert.ok(
  pkg.peerDependencies?.['@deepseek-ai/schemastery'],
  'package must declare the DSH-provided schemastery peer for its Config schema',
)
assert.ok(
  pkg.dsh?.client?.inject?.includes('@deepseek-ai/dsh-client-ui-settings'),
  'client inject must order activation after the settings form provider',
)

for (const [name, target] of Object.entries(pkg.exports ?? {})) {
  if (target.includes('*')) {
    const directory = dirname(target)
    assert.ok(existsSync(join(root, directory)), `export ${name} points to a missing directory`)
  } else {
    assert.ok(existsSync(join(root, target)), `export ${name} points to a missing file`)
  }
}

const patchFile = pkg.dsh?.bundle?.patch
assert.ok(patchFile, 'package must declare dsh.bundle.patch')
assert.ok(
  stringIncludesWord(read(patchFile), pkg.name),
  'Cordis patch must mount the package by its published name',
)

const client = read('client.js')
assert.match(
  client,
  new RegExp(`id:\\s*['"]${escapeRegExp(pkg.name)}['"]`),
  'client loader id must match the published package name',
)
assert.match(
  client,
  new RegExp(`key:\\s*['"]${escapeRegExp(pkg.name)}['"]`),
  'plugin configuration key must match the published package name',
)

for (const file of ['index.js', 'client.js', 'scripts/verify-package.mjs']) {
  const checked = spawnSync(process.execPath, ['--check', join(root, file)], {
    encoding: 'utf8',
  })
  assert.equal(checked.status, 0, `${file} failed syntax checking\n${checked.stderr}`)
}

for (const file of ['locale/en.json', 'locale/zh.json']) {
  const locale = JSON.parse(read(file))
  assert.ok(locale.meta?.title, `${file} must define meta.title`)
  assert.ok(locale.meta?.description, `${file} must define meta.description`)
  if (locale.meta.detail) {
    assert.ok(
      existsSync(join(root, locale.meta.detail)),
      `${file} declares a missing detail document`,
    )
  }
}

const icon = read('icon.svg')
assert.match(icon, /<svg[\s>]/, 'icon must be an SVG image')
assert.ok(Buffer.byteLength(icon) <= 256 * 1024, 'icon must stay below 256 KiB')

const readmeImages = new Set()
for (const readme of ['README.md', 'README.zh-CN.md']) {
  for (const match of read(readme).matchAll(/!\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
    const target = match[1].replace(/^<|>$/g, '')
    if (/^(?:https?:)?\/\//.test(target) || target.startsWith('/') || target.startsWith('#')) continue
    const file = target.replace(/^\.\//, '')
    assert.ok(existsSync(join(root, file)), `${readme} references a missing image: ${target}`)
    readmeImages.add(file)
  }
}

for (const entry of [
  'index.js',
  'client.js',
  'cordis.patch.yml',
  'locale/en.json',
  'locale/zh.json',
  'icon.svg',
]) {
  assert.ok(pkg.files?.includes(entry) || pkg.files?.some(pattern => pattern.endsWith('/*.json') && entry.startsWith(pattern.slice(0, -'*.json'.length))), `${entry} must be in package.files`)
}

const cache = mkdtempSync(join(tmpdir(), 'dsh-wheel-switching-npm-'))
try {
  const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm'
  const result = spawnSync(npm, ['pack', '--dry-run', '--json', '--ignore-scripts'], {
    cwd: root,
    encoding: 'utf8',
    env: {
      ...process.env,
      npm_config_cache: cache,
      npm_config_update_notifier: 'false',
    },
  })
  assert.equal(
    result.status,
    0,
    `npm pack --dry-run failed\n${result.error?.message ?? ''}\n${result.stderr}\n${result.stdout}`,
  )

  const report = JSON.parse(result.stdout)
  const packed = Array.isArray(report) ? report[0] : Object.values(report)[0]
  assert.ok(packed?.files, 'npm pack did not report a file list')
  const packedFiles = new Set(packed.files.map(file => file.path))
  const required = [
    'package.json',
    'index.js',
    'client.js',
    'cordis.patch.yml',
    'icon.svg',
    'locale/en.json',
    'locale/zh.json',
    'README.md',
    'README.zh-CN.md',
    'LICENSE',
  ]
  for (const file of required) {
    assert.ok(packedFiles.has(file), `${file} is missing from the npm package`)
  }
  for (const file of readmeImages) {
    assert.ok(packedFiles.has(file), `${file} is referenced by a README but missing from the npm package`)
  }
  for (const file of packedFiles) {
    assert.ok(
      !file.startsWith('test/') && !file.startsWith('scripts/') && !file.startsWith('.github/'),
      `${file} should not be shipped in the npm package`,
    )
    assert.ok(!file.includes('..'), `${file} escapes the package root`)
  }

  console.log(`Package ${pkg.name}@${pkg.version}: manifest checks passed, ${packedFiles.size} files packed.`)
} finally {
  rmSync(cache, { recursive: true, force: true })
}

function stringIncludesWord(text, word) {
  return new RegExp(`['"]${escapeRegExp(word)}['"]`).test(text)
}
