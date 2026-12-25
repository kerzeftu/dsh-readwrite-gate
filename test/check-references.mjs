import assert from 'node:assert/strict'
import { extractReferencePaths, referencePathsOf } from '../references.js'

assert.deepEqual(
  extractReferencePaths('read @/tmp/a and @"my file.txt", then'),
  ['/tmp/a', 'my file.txt'],
)
assert.deepEqual(
  extractReferencePaths('open @"report, final.md" now'),
  ['report, final.md'],
  'a quoted path keeps its punctuation',
)
assert.deepEqual(
  extractReferencePaths('look at @src/app.ts. then'),
  ['src/app.ts'],
  'sentence punctuation is not part of an unquoted path',
)
assert.deepEqual(
  extractReferencePaths('(see @/tmp/a.txt) and @src/b.ts]'),
  ['/tmp/a.txt', 'src/b.ts'],
  'closing brackets are not part of an unquoted path',
)
assert.deepEqual(extractReferencePaths('mail me@example.com'), [], 'an email is not a reference')
assert.deepEqual(extractReferencePaths('foo@bar'), [], 'an @ inside another token is not a reference')
assert.deepEqual(extractReferencePaths('@a @a'), ['a', 'a'], 'the parser does not deduplicate')
assert.deepEqual(extractReferencePaths('@'), [], 'a bare @ is not a reference')
assert.deepEqual(extractReferencePaths(undefined), [])

const message = (content, source = { kind: 'user' }) => ({ source, content })
assert.deepEqual(
  referencePathsOf(message([
    { type: 'text', text: 'see @a' },
    { type: 'image', path: 'ignored.png' },
    { type: 'text', text: '@b and @"c d"' },
  ])),
  ['a', 'b', 'c d'],
)
assert.deepEqual(
  referencePathsOf(message([{ type: 'text', text: '@a' }], { kind: 'synthetic' })),
  [],
  'only genuinely user-authored messages count',
)
assert.deepEqual(referencePathsOf(null), [])
assert.deepEqual(referencePathsOf({ source: { kind: 'user' }, content: 'not-an-array' }), [])

console.log('references: ALL PASS')
