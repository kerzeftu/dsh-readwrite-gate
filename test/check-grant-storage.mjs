import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, parse } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createGrantStorage, GRANT_DOMAIN } from '../grant-storage.js'
import { apply } from '../index.js'

const absolute = (...parts) => join(parse(tmpdir()).root, ...parts)
const full = { version: 1, readAllow: [absolute('example', 'manual')], grants: [
  { path: absolute('example', 'standing'), directory: true, read: true, write: false },
] }
const cleared = { version: 1, readAllow: [], grants: [] }
let medium = new Map()
async function exercise(newFacility) {
  async function cycle(job) {
    const { facility, dispose } = await newFacility()
    const primary = createGrantStorage({ facility, namespace: 'profile-A' })
    try { await job(primary, facility) } finally { await primary.close(); await dispose() }
  }
  await cycle(async (primary) => {
    assert.equal(await primary.load('original'), undefined)
    await primary.save('original', full)
    await assert.rejects(primary.save('bad-version', { ...full, version: 2 }), /Invalid authorization snapshot/)
    await assert.rejects(primary.save('bad-grant', {
      ...full, grants: [{ ...full.grants[0], write: 'true' }],
    }), /Invalid authorization entry/)
  })
  await cycle(async (primary, facility) => {
    assert.deepEqual(await primary.load('original'), full)
    assert.equal(await primary.load('new-conversation'), undefined)
    await primary.save('original', cleared)
    await primary.close()
    const other = createGrantStorage({ facility, namespace: 'profile-B' })
    try { assert.equal(await other.load('original'), undefined) } finally { await other.close() }
  })
  await cycle(async (primary) => {
    assert.deepEqual(await primary.load('original'), cleared)
  })
}

const records = new Map()
const parent = { id: 'original', header: {} }
const fresh = { id: 'new', header: {} }
const child = { id: 'child', header: { origin: 'subagent', parentSession: parent.id } }
const fork = { id: 'fork', header: { parentSession: parent.id } }
const grantDir = absolute('opt', 'gate-persistence')
const outside = join(grantDir, 'item.txt')
const manualPath = absolute('opt', 'gate-manual.txt')
const manualWriteDir = absolute('opt', 'gate-manual-write')

if (process.argv.length > 2) {
  const { DomainFacility } = await import(pathToFileURL(process.argv[2]))
  const { JsonStorageBackend } = await import(pathToFileURL(process.argv[3]))
  const openAt = (directory, routed) => async () => {
    const expected = routed ? 'isolated' : 'json'
    const json = new JsonStorageBackend(directory)
    const ctx = { storage: { backend: { get: (key) => {
      assert.equal(key, expected, 'grant domain must use the selected backend')
      return json
    } } }, emit() {} }
    const facility = new DomainFacility(ctx, {
      backend: 'json', routes: routed ? { [GRANT_DOMAIN]: expected } : {},
    })
    return { facility, dispose: () => json.close() }
  }
  const [directory, route, phase] = process.argv.slice(4)
  if (directory !== undefined) {
    await exerciseHostOnDisk(openAt(directory, route === 'routed'), Number(phase))
    process.exit(0)
  }
  const root = await mkdtemp(join(tmpdir(), 'gate-storage-'))
  try {
    for (const route of ['default', 'routed']) {
      await exercise(openAt(join(root, `${route}-adapter`), route === 'routed'))
      for (let phase = 0; phase < 4; phase++) {
        const result = spawnSync(process.execPath, [
          ...process.argv.slice(1, 4), join(root, route), route, String(phase),
        ], { encoding: 'utf8', timeout: 30_000 })
        if (result.error) throw result.error
        assert.equal(result.status, 0, `${route}, process ${phase}: ${result.stderr || result.stdout}`)
      }
    }
  } finally { await rm(root, { recursive: true }) }
} else {
  await exercise(async () => {
    let open = false
    const facility = { async open(spec) {
      assert.equal(spec.name, GRANT_DOMAIN)
      assert.equal(spec.layout, 'per-record')
      assert.equal(open, false)
      open = true
      for (const value of medium.values()) spec.tables.sessions.valueSchema.parse(value)
      return { table(name) {
        assert.equal(name, 'sessions')
        return { get: (key) => medium.get(key), async put(key, value) { medium.set(key, structuredClone(value)) } }
      }, async close() { open = false } }
    } }
    return { facility, dispose() { assert.equal(open, false) } }
  })
  const unavailable = createGrantStorage({ namespace: 'profile-A', facility: { async open() { throw new Error('offline') } } })
  await assert.rejects(unavailable.load('original'), /offline/)
  await unavailable.close()
}

function host({ mode = 'protected-backend', omitPersistence = false, readFails = false, writeFails = false,
  openFailures = 0, loadFailures = 0, allow = undefined,
  profile = absolute('opt', 'profile-a'), duringPut, storageFacility } = {}) {
  let hook, command, cleanup, disposeSession, sessionEvent, requestAccess
  let preset = 'work'
  let answer = '不允许'
  let opens = 0
  const facility = storageFacility ?? { async open() {
    opens++
    if (openFailures > 0) { openFailures--; throw new Error('unreadable medium') }
    if (readFails) throw new Error('unreadable medium')
    return { async close() {}, table: () => ({
      get: (key) => {
        if (loadFailures > 0) { loadFailures--; throw new Error('temporary load failure') }
        return records.get(key)
      },
      async put(key, value) {
        if (writeFails) throw new Error('unwritable medium')
        await duringPut?.()
        records.set(key, structuredClone(value))
      },
    }) }
  } }
  apply({
    on(event, fn) {
      if (event === 'tools/pre-execute') hook = fn
      if (event === 'session/disposed') disposeSession = fn
      if (event === 'session/event') sessionEvent = fn
    },
    effect(fn) { cleanup = fn() },
    get(name) { return {
      storageDomain: facility, profileContext: { dir: profile },
      sessions: { get: (key) => key === parent.id ? parent : undefined },
    }[name] },
    commands: { register(definition) { command = definition.handler } },
    tools: { register(definition) { requestAccess = definition } },
    userQuestions: { ask: async ({ questions }) => ({ answers: [{ id: questions[0].id, selected: [answer] }] }) },
    permissionPresets: { current: () => preset },
    sandboxPolicy: { resolve: () => ({ workspaceRoot: absolute('home', 'user', 'project'), mode: 'workspace-write' }) },
  }, { allow, levels: {
    work: { level: 'workspace', readScope: 'workspace', writeScope: 'workspace' },
    off: { level: 'none', readScope: 'none', writeScope: 'none' },
  }, ...(omitPersistence ? {} : { grantPersistence: mode }) })
  return {
    async call(session, name, args) {
      const agent = { session }
      if (requestAccess !== undefined) {
        await requestAccess.execute({ kind: 'read', reason: '因为测试需要访问工作区外的文件。' }, { agent })
        await requestAccess.execute({ kind: 'write', reason: '因为测试需要修改工作区外的文件。' }, { agent })
      }
      return hook({ agent, name, arguments: args }, () => ({ kind: 'allow' }))
    },
    async read(session, path = outside) {
      return (await this.call(session, 'read', { file_path: path })).kind
    },
    async write(session, path) {
      return (await this.call(session, 'write', { file_path: path })).kind
    },
    command: (session, rawInput) => command({ agent: { session }, rawInput }),
    userText(session, text) {
      sessionEvent?.(session, {
        type: 'user/message',
        data: { source: { kind: 'user' }, content: [{ type: 'text', text }] },
      })
    },
    message(session, data) {
      sessionEvent?.(session, { type: 'user/message', data })
    },
    answer(value) { answer = value },
    setPreset(value) { preset = value },
    disposeSession: (session) => disposeSession(session),
    opened: () => opens,
    close: async () => cleanup?.(),
  }
}
async function exerciseHostOnDisk(openFacility, phase) {
  async function command(plugin, input) {
    const result = await plugin.command(parent, input)
    assert.equal(result.kind, 'success', `${input}: ${result.text}`)
  }
  const phases = [
    async (plugin) => {
      plugin.answer('该对话中总是可以访问')
      assert.equal(await plugin.read(parent), 'allow')
      assert.equal((await plugin.command(parent, `add "${manualPath}"`)).kind, 'success')
      assert.equal((await plugin.command(parent, `add-write "${manualWriteDir}"`)).kind, 'success')
    },
    async (plugin) => {
      assert.equal(await plugin.read(parent), 'allow')
      assert.equal(await plugin.read(child), 'allow')
      assert.equal(await plugin.read(fresh), 'deny')
      assert.equal(await plugin.read(fork), 'deny')
      assert.equal(await plugin.read(parent, manualPath), 'allow')
      assert.equal(await plugin.write(parent, manualWriteDir), 'allow')
      await command(plugin, `remove-write "${manualWriteDir}"`)
      await command(plugin, `remove "${grantDir}"`)
      assert.equal(await plugin.read(child), 'deny')
    },
    async (plugin) => {
      assert.equal(await plugin.read(parent), 'deny')
      assert.equal(await plugin.write(parent, manualWriteDir), 'deny')
      assert.equal(await plugin.read(parent, manualPath), 'allow')
      assert.equal((await plugin.command(parent, 'clear')).kind, 'success')
    },
    async (plugin) => {
      assert.equal(await plugin.read(parent, manualPath), 'deny')
    },
  ]
  assert.equal(typeof phases[phase], 'function')
  const { facility, dispose } = await openFacility()
  const plugin = host({ storageFacility: facility })
  try { await phases[phase](plugin) } finally { await plugin.close(); await dispose() }
}
let instance = host()
instance.answer('仅一次')
assert.equal(await instance.read(parent), 'allow')
assert.equal(records.size, 0)
instance.answer('不允许')
assert.equal(await instance.read(parent), 'deny')
assert.equal(records.size, 0)
instance.answer('该对话中总是可以访问')
assert.equal(await instance.read(parent), 'allow')
assert.equal((await instance.command(parent, `add "${manualPath}"`)).kind, 'success')
await instance.close()
instance = host()
assert.equal(await instance.read(parent), 'allow')
assert.equal(await instance.read(fresh), 'deny')
assert.equal(await instance.read(fork), 'deny')
assert.equal(await instance.read(child), 'allow')
assert.match((await instance.command(parent, 'list')).text, /gate-manual/)
assert.equal((await instance.command(parent, `remove "${absolute('opt', 'gate_persistence')}"`)).kind, 'error')
assert.equal((await instance.command(parent, `remove "${grantDir}"`)).kind, 'success')
assert.equal(await instance.read(child), 'deny')
await instance.close()
instance = host()
assert.equal(await instance.read(parent), 'deny')
assert.match((await instance.command(parent, 'list')).text, /gate-manual/)
assert.equal((await instance.command(parent, 'clear')).kind, 'success')
await instance.close()
instance = host()
assert.doesNotMatch((await instance.command(parent, 'list')).text, /gate-manual/)
instance.answer('该对话中总是可以访问')
assert.equal(await instance.read(parent), 'allow')
await instance.close()
for (const options of [{ readFails: true }, { profile: absolute('opt', 'profile-b') }]) {
  instance = host(options)
  assert.equal(await instance.read(parent), 'deny')
  await instance.close()
}
instance = host({ writeFails: true })
assert.equal(await instance.read(parent), 'allow')
assert.equal((await instance.command(parent, 'clear')).kind, 'error')
assert.match((await instance.command(parent, 'list')).text, /\[persist: fault\]/)
assert.equal(await instance.read(parent), 'deny')
instance.answer('该对话中总是可以访问')
assert.equal(await instance.read(parent), 'deny')
await instance.close()
instance = host({ readFails: true, allow: [manualPath] })
assert.equal(await instance.read(parent, manualPath), 'allow',
  'a configured allow entry still works when storage cannot be read')
await instance.close()

// A saved grant is available again once a transient storage failure clears.
instance = host()
instance.answer('该对话中总是可以访问')
assert.equal(await instance.read(parent), 'allow')
await instance.close()
instance = host({ openFailures: 1 })
assert.equal(await instance.read(parent), 'deny')
assert.equal(await instance.read(parent), 'allow', 'a failed storage open is retried')
await instance.close()
instance = host({ loadFailures: 1 })
assert.equal(await instance.read(parent), 'deny')
assert.equal(await instance.read(parent), 'allow', 'a failed storage load is retried')
await instance.close()
instance = host({ mode: 'memory' })
assert.equal(await instance.read(parent), 'deny')
assert.equal(instance.opened(), 0)
assert.match((await instance.command(parent, 'list')).text, /仅在本次运行有效/)
instance.answer('该对话中总是可以访问')
assert.equal(await instance.read(fresh), 'allow')
instance.answer('不允许')
assert.equal(await instance.read(fresh), 'allow')
assert.equal(instance.opened(), 0)
await instance.close()
instance = host({ mode: 'memory' })
assert.equal(await instance.read(fresh), 'deny')
await instance.close()
instance = host({ duringPut: () => instance.setPreset('off') })
instance.answer('该对话中总是可以访问')
assert.equal(await instance.read(fresh), 'deny', 'a preset narrowed during storage must not allow the pending operation')
await instance.close()
instance = host({ duringPut: () => instance.disposeSession(fork) })
instance.answer('该对话中总是可以访问')
assert.equal(await instance.read(fork), 'deny', 'a disposed session must not publish a late grant')
assert.equal(await instance.read(fork), 'deny')
await instance.close()

const revokeStarted = Promise.withResolvers()
const continueRevoke = Promise.withResolvers()
instance = host({ duringPut: () => {
  revokeStarted.resolve()
  return continueRevoke.promise
} })
try {
  assert.equal(await instance.read(child), 'allow')
  const revoking = instance.command(parent, 'clear')
  await revokeStarted.promise
  const concurrentRead = instance.read(child)
  continueRevoke.resolve()
  assert.equal((await revoking).kind, 'success')
  assert.equal(await concurrentRead, 'deny', 'delegated reads wait for pending parent revocations')
} finally {
  continueRevoke.resolve()
  await instance.close()
}

// Omitting the persistence mode now means the profile's storage backend. The
// user interface and the command output both expose that decision.
instance = host({ omitPersistence: true })
assert.equal(instance.opened(), 0)
assert.match((await instance.command(parent, 'list')).text, /\[persist: profile\]/)
assert.equal(instance.opened(), 1)
await instance.close()

instance = host({ mode: 'surprise' })
assert.match((await instance.command(parent, 'list')).text, /\[persist: memory:unknown-mode\]/)
assert.match((await instance.command(parent, 'list')).text, /持久化配置值无法识别/)
assert.equal(instance.opened(), 0)
await instance.close()

instance = host({ mode: 'memory' })
assert.match((await instance.command(parent, 'list')).text, /\[persist: memory:memory-mode\]/)
assert.match((await instance.command(parent, 'list')).text, /已配置为仅保存在内存/)
assert.equal(instance.opened(), 0)
await instance.close()

// A user message's existing @ references join the read list. Missing paths,
// plain paths without an @, and non-user messages must not turn into grants.
// Keep the fixture outside the temporary area: DSH's gate treats the temp
// directory as already readable, which would hide whether a grant was added.
const referenceRoot = await mkdtemp(join(process.cwd(), '.gate-references-'))
const referenceSession = { id: 'reference-session', header: {} }
const quotedFile = join(referenceRoot, 'notes, final.txt')
const plainFile = join(referenceRoot, 'plain.txt')
const missingFile = join(process.cwd(), '.gate-reference-missing.txt')
const syntheticFile = join(referenceRoot, 'synthetic.txt')
const directoryReference = `${referenceRoot}/`
let refHost
try {
  await mkdir(join(referenceRoot, 'nested'))
  await writeFile(quotedFile, 'quoted\n')
  await writeFile(plainFile, 'plain\n')
  await writeFile(join(referenceRoot, 'nested', 'inside.txt'), 'inside\n')
  await writeFile(syntheticFile, 'synthetic\n')
  refHost = host({ omitPersistence: true })
  refHost.userText(referenceSession, `read @"${quotedFile}", @${directoryReference}, @${missingFile} and ${plainFile}`)
  const listed = await refHost.command(referenceSession, 'list')
  assert.equal(listed.kind, 'success')
  assert.ok(listed.text.includes(encodeURIComponent(quotedFile)), 'a quoted reference is listed')
  assert.ok(listed.text.includes(encodeURIComponent(directoryReference)), 'a directory reference is listed with its trailing separator')
  assert.equal(listed.text.includes(encodeURIComponent(missingFile)), false, 'a missing reference is not listed')
  assert.equal(listed.text.includes(encodeURIComponent(plainFile)), false, 'a plain path is not a reference')
  assert.equal(await refHost.read(referenceSession, quotedFile), 'allow')
  assert.equal(await refHost.read(referenceSession, join(referenceRoot, 'nested', 'inside.txt')), 'allow')
  assert.equal(await refHost.read(referenceSession, missingFile), 'deny')
  refHost.message(referenceSession, {
    source: { kind: 'synthetic' },
    content: [{ type: 'text', text: `@${syntheticFile}` }],
  })
  assert.equal((await refHost.command(referenceSession, 'list')).text.includes(encodeURIComponent(syntheticFile)), false,
    'a synthetic message does not add references')
  await refHost.close()
  refHost = undefined

  refHost = host({ omitPersistence: true })
  assert.equal(await refHost.read(referenceSession, quotedFile), 'allow', 'references survive a host restart')
  assert.equal(await refHost.read(referenceSession, join(referenceRoot, 'nested', 'inside.txt')), 'allow')
  assert.equal((await refHost.command(referenceSession, 'clear')).kind, 'success')
  await refHost.close()
  refHost = undefined
} finally {
  if (refHost !== undefined) await refHost.close()
  await rm(referenceRoot, { recursive: true, force: true })
}
console.log('grant storage: ALL PASS')
