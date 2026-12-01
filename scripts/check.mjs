/**
 * Bundle checks that need no browser: the host module's exports and Config
 * schema, the bundle patch against that schema, the package manifest, the
 * locale metadata, and the client bundle's registration contract.
 *
 * Run with `pnpm check` (CI runs the same script after `pnpm install`).
 */
import assert from 'node:assert/strict'
import { readFileSync, statSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse as parseYaml } from 'yaml'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const read = (relative) => readFileSync(join(root, relative), 'utf8')
const json = (relative) => JSON.parse(read(relative))
const readPkg = (relative) => json(relative)
const exists = (relative) => existsSync(join(root, relative))

let checks = 0
const ok = (label) => {
  checks += 1
  console.log(`ok ${checks} — ${label}`)
}

/* ---------------------------------------------------------------- manifest */

const pkg = readPkg('package.json')
assert.match(pkg.version, /^\d+\.\d+\.\d+$/u, 'package.json needs a semver version')
ok(`package ${pkg.name}@${pkg.version}`)
assert.equal(pkg.type, 'module', 'the bundle must be an ESM package')
assert.equal(pkg.license, 'MIT', 'LICENSE declares MIT')
assert.ok(exists('LICENSE'), 'LICENSE file exists')
ok('license MIT with a LICENSE file')

assert.equal(pkg.dsh?.bundle?.patch, './cordis.patch.yml', 'the bundle patch is declared')
assert.equal(pkg.dsh?.client?.platform, 'web', 'the client half targets the web platform')
assert.ok(Array.isArray(pkg.dsh?.client?.inject), 'dsh.client.inject is declared')
ok('dsh.bundle + dsh.client declarations')

for (const [subpath, target] of Object.entries(pkg.exports)) {
  if (target.includes('*')) continue
  assert.ok(exists(target), `exports "${subpath}" points at a missing file: ${target}`)
}
for (const entry of pkg.files) {
  if (entry.includes('*')) continue
  assert.ok(exists(entry) || entry === 'docs', `files entry is missing on disk: ${entry}`)
}
const covers = (entry, path) => {
  if (entry === path) return true
  if (!entry.includes('*')) return false
  const pattern = new RegExp(`^${entry.split('*').map(part => part.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')).join('[^/]*')}$`, 'u')
  return pattern.test(path)
}
for (const required of ['index.js', 'client.js', 'cordis.patch.yml', 'locale/en.json', 'locale/zh.json', 'icon.svg']) {
  assert.ok(pkg.files.some(entry => covers(entry, required)), `files must publish ${required}`)
}
ok('every export and published file exists')

/* ------------------------------------------------------------------- host */

const host = await import(new URL('../index.js', import.meta.url))
assert.equal(host.name, 'promptor', 'the host plugin is named promptor')
assert.deepEqual(host.inject, ['llm'], 'the host half requires the llm seam')
assert.equal(typeof host.apply, 'function', 'the host half exports apply')
assert.ok(host.Config !== undefined, 'the host half exports a Config schema')
const defaults = host.Config({})
const expectedFields = [
  'contextMaxChars', 'contextTurns', 'defaultMode', 'extraInstructions', 'maxDraftChars',
  'maxTokens', 'model', 'outputLanguage', 'provider', 'reasoningEffort', 'temperature', 'timeoutMs',
]
assert.deepEqual(Object.keys(defaults).sort(), expectedFields.slice().sort(), 'Config defaults lost or gained a field')
ok('host exports name/inject/Config/apply')

const fieldNames = Object.keys(host.Config.dict ?? {})
assert.deepEqual(fieldNames.slice().sort(), expectedFields.slice().sort(), 'the schema fields and the defaults disagree')
for (const field of fieldNames) {
  assert.equal(host.Config.dict[field].meta.volatile, true, `Config field "${field}" must be .volatile() or DSH hides the settings form`)
}
ok(`${fieldNames.length} config fields, all volatile`)

/* ------------------------------------------------------------------ patch */

const patch = parseYaml(read('cordis.patch.yml'))
assert.ok(Array.isArray(patch), 'cordis.patch.yml must be a YAML sequence')
const inserted = patch.flatMap((entry) => entry?.insert ?? [])
assert.equal(inserted.length, 1, 'the patch inserts exactly one row')
const row = inserted[0]
assert.equal(row.name, pkg.name, 'the inserted row names this package')
assert.equal(typeof row.id, 'string', 'the inserted row has an id')
for (const key of Object.keys(row.config ?? {})) {
  assert.ok(fieldNames.includes(key), `patch config key "${key}" is not a Config field`)
}
ok(`patch inserts row "${row.id}" with ${Object.keys(row.config ?? {}).length} overridden fields`)

/* ----------------------------------------------------------------- locale */

const english = json('locale/en.json')
const chinese = json('locale/zh.json')
for (const [name, locale] of [['en', english], ['zh', chinese]]) {
  assert.equal(typeof locale.meta?.title, 'string', `locale/${name}.json needs meta.title`)
  assert.equal(typeof locale.meta?.description, 'string', `locale/${name}.json needs meta.description`)
  assert.equal(locale.meta?.detail, 'docs/DETAIL.md', `locale/${name}.json should name the detail document`)
}
assert.ok(statSync(join(root, 'docs/DETAIL.md')).size < 1024 * 1024, 'the detail document must stay under 1 MiB')
ok('locale metadata and the detail document')

/* ----------------------------------------------------------------- client */

const client = read('client.js')
const registration = /__ModuleLoader__\.load\(\{\s*id:\s*'([^']+)'/u.exec(client)
assert.ok(registration !== null, 'client.js registers through window.__ModuleLoader__.load')
assert.equal(registration[1], pkg.name, 'the client bundle id must equal the package name')
for (const slot of [
  "'conversation.input.left'",
  "'conversation.input.dock'",
  "'settings.section'",
  "'settings.section.icon'",
]) {
  assert.ok(client.includes(slot), `client.js should register ${slot}`)
}
assert.ok(client.includes('ctx.inject([\'remote.settings\']'), 'the settings page must declare the remote.settings dependency')
ok('client bundle id, slots, and the settings dependency')

console.log(`\n${checks} checks passed`)
