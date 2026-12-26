/**
 * Host-side tests for the no-access default: a session that resolves to the
 * `none` level chooses the Chat agent preset while its preset is still
 * selectable. The permission switch keeps its own result; the default never
 * overrides a started session, a subagent's own composition, or a session whose
 * deployment has no agent-preset service.
 */
import assert from 'node:assert/strict'
import { apply } from '../index.js'

const flush = () => new Promise((resolve) => setImmediate(resolve))
const levels = {
  'no-access': { preset: 'no-access', level: 'none', label: '无权限' },
  'workspace-edit': { preset: 'workspace-access', level: 'workspace', readScope: 'workspace', writeScope: 'workspace', label: '工作区内读写' },
}

function fixture({ preset = 'workspace-access', current, select, presetForSession, agentPresets = true, agents } = {}) {
  const handlers = new Map()
  const sessions = new Map()
  const calls = { select: [], ask: 0 }
  const registry = {
    select: async (agent, id) => {
      calls.select.push({ agentId: agent.id, id })
      if (select !== undefined) return select(agent, id)
      return id
    },
    ...(presetForSession === undefined ? {} : { presetForSession }),
  }
  const agentRegistry = {
    get: (id) => {
      if (agents !== undefined) return agents(id)
      return sessions.get(id)?.agent
    },
  }
  const ctx = {
    on(event, handler) {
      if (!handlers.has(event)) handlers.set(event, [])
      handlers.get(event).push(handler)
    },
    effect(fn) { const dispose = fn(); return typeof dispose === 'function' ? dispose : () => {} },
    get(name) {
      if (name === 'agents') return agentRegistry
      if (name === 'agentPresets') return agentPresets ? registry : undefined
      return undefined
    },
    systemPrompt: { section: () => () => {} },
    commands: { register() {} },
    tools: { register() {} },
    userQuestions: { ask: async () => { calls.ask += 1; return { answers: [{ selected: ['不允许'] }] } } },
    permissionPresets: { current: (session) => (current !== undefined ? current(session) : preset) },
    sandboxPolicy: { resolve: () => ({ mode: 'workspace-write', workspaceRoot: '/home/user/project' }) },
  }
  apply(ctx, { levels, defaultLevel: 'no-access', treatReadOnlyAsNoAccess: false, opaquePolicy: 'directory' })
  const emit = (event, ...args) => { for (const handler of handlers.get(event) ?? []) handler(...args) }
  const agentFor = (session) => {
    const agent = {
      id: session.id,
      session,
      ctx: {
        effect: (fn) => { const dispose = fn(); return typeof dispose === 'function' ? dispose : () => {} },
        systemPrompt: { section: () => () => {} },
      },
    }
    sessions.set(session.id, { agent })
    return agent
  }
  const add = (id, header = {}) => {
    const session = { id, header, snapshotEvents: () => [] }
    agentFor(session)
    return session
  }
  const permission = (session, name) => emit('session/event', session, { type: 'permission/preset', data: { preset: name } })
  return { calls, emit, add, agentFor, sessions, permission }
}

// A permission switch to no-access defaults a fresh session to Chat.
{
  const f = fixture({ preset: 'no-access' })
  const session = f.add('s1')
  f.permission(session, 'no-access')
  await flush()
  assert.deepEqual(f.calls.select, [{ agentId: 's1', id: 'chat' }], 'no-access must select Chat')
}
// The other rungs never change the agent preset.
{
  const f = fixture({ preset: 'workspace-access' })
  const session = f.add('s2')
  f.permission(session, 'workspace-access')
  await flush()
  assert.deepEqual(f.calls.select, [], 'a workspace level is not no-access')
}
// An already-recorded Chat composition is left untouched.
{
  const f = fixture({ preset: 'no-access', presetForSession: () => 'chat' })
  const session = f.add('s3')
  f.permission(session, 'no-access')
  await flush()
  assert.deepEqual(f.calls.select, [], 'Chat recorded on the session needs no switch')
}
// A started session is locked by the registry; the refusal stays contained.
{
  const f = fixture({
    preset: 'no-access',
    select: async () => { throw new Error('agent-preset/locked') },
  })
  const session = f.add('s4')
  f.permission(session, 'no-access')
  await flush()
  assert.equal(f.calls.select.length, 1, 'the default must try the switch')
  assert.equal(f.emit('session/event', session, { type: 'user/message', data: { message: { role: 'user', content: [{ type: 'text', text: 'hi' }] } } }), undefined)
}
// A session created under no-access gets Chat without any permission event.
{
  const f = fixture({ preset: 'no-access' })
  const session = { id: 's5', header: {}, snapshotEvents: () => [] }
  const agent = f.agentFor(session)
  f.emit('agent/created', { agent })
  await flush()
  assert.deepEqual(f.calls.select, [{ agentId: 's5', id: 'chat' }], 'a new no-access session defaults to Chat')
}
// Every event for one pending default produces one attempt, even when the
// permission event and the agent creation arrive before the microtask runs.
{
  const f = fixture({ preset: 'no-access' })
  const session = { id: 's6', header: {}, snapshotEvents: () => [] }
  const agent = f.agentFor(session)
  f.permission(session, 'no-access')
  f.emit('agent/created', { agent })
  await flush()
  assert.equal(f.calls.select.length, 1, 'concurrent triggers coalesce to one switch')
}
// Delegated sessions keep the preset their dispatcher chose.
{
  const f = fixture({ preset: 'no-access' })
  const child = f.add('s7', { origin: 'subagent', parentSession: 's1' })
  f.permission(child, 'no-access')
  const freshChild = { id: 's8', header: { origin: 'subagent', parentSession: 's1' }, snapshotEvents: () => [] }
  f.emit('agent/created', { agent: f.agentFor(freshChild) })
  await flush()
  assert.deepEqual(f.calls.select, [], 'delegated sessions must not be switched')
}
// A disposed session, a missing live agent, and an unreadable permission
// projection are all non-targets and must not call the agent-preset service.
{
  const f = fixture({ preset: 'no-access' })
  const session = f.add('s9')
  f.permission(session, 'no-access')
  f.emit('session/disposed', session)
  await flush()
  assert.deepEqual(f.calls.select, [], 'a disposed session is not switched')

  const g = fixture({ preset: 'no-access', agents: () => undefined })
  const s10 = { id: 's10', header: {}, snapshotEvents: () => [] }
  g.emit('session/event', s10, { type: 'permission/preset', data: { preset: 'no-access' } })
  await flush()
  assert.deepEqual(g.calls.select, [], 'a missing live agent is not switched')

  const h = fixture({ preset: 'no-access', current: () => undefined })
  const s11 = h.add('s11')
  h.permission(s11, 'no-access')
  await flush()
  assert.deepEqual(h.calls.select, [], 'a missing permission projection is not guessed as no-access')
}
// A deployment without the optional agent-preset service keeps working.
{
  const f = fixture({ preset: 'no-access', agentPresets: false })
  const session = f.add('s12')
  assert.doesNotThrow(() => f.permission(session, 'no-access'))
  await flush()
  assert.equal(f.calls.ask, 0, 'the permission path is unaffected')
}
// Multiple events after the default ran may retry; the session is checked again.
{
  let failOnce = true
  const f = fixture({
    preset: 'no-access',
    select: async () => {
      if (failOnce) { failOnce = false; throw new Error('transient') }
      return 'chat'
    },
  })
  const session = f.add('s13')
  f.permission(session, 'no-access')
  await flush()
  f.permission(session, 'no-access')
  await flush()
  assert.equal(f.calls.select.length, 2, 'a later event retries a default that failed')
}
console.log('chat default: ALL PASS')
