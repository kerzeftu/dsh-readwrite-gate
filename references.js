/**
 * Read the path references a user typed into one message.
 *
 * The host has no exported "scan a whole user message" reference parser, so
 * this mirrors the token grammar the client uses for `@` mentions: an unquoted
 * token ends at whitespace and drops trailing punctuation, a quoted token keeps
 * its contents verbatim. Path resolution and existence checks stay in the
 * host, where the session workspace and storage live.
 */

/** One `@` mention at the start of a whitespace-delimited token. */
const TOKEN = /(?<!\S)(@"[^"\n]+"|@[^\s]+)/gu

/** Sentence punctuation and closing brackets the unquoted form drops; quoted paths keep them. */
const TRAILING_PUNCTUATION = /[)\]}>.,;:!?，。；：！？）】」』》]+$/u

/**
 * Extract every readable path-shaped mention from one text block.
 * @param text - the text a user sent.
 * @returns the path portion of each mention, in message order.
 */
export function extractReferencePaths(text) {
  if (typeof text !== 'string') return []
  const paths = []
  for (const match of text.matchAll(TOKEN)) {
    const token = match[0]
    const raw = token.startsWith('@"') ? token : token.replace(TRAILING_PUNCTUATION, '')
    if (raw.length <= 1) continue
    // Mention tokens have no escaped quotes; strip the pair that frames the
    // quoted form, leaving any other quote inside the path alone.
    const path = raw.slice(1).replace(/^"|"$/gu, '')
    if (path !== '') paths.push(path)
  }
  return paths
}

/**
 * Extract references from the plain-text blocks of one message. Only messages
 * authored by the user count: synthetic injections and replay use the same
 * `user/message` event but a different source.
 * @param message - a session user message.
 * @returns the path mentions in message order.
 */
export function referencePathsOf(message) {
  if (message === null || typeof message !== 'object') return []
  if (message.source?.kind !== 'user') return []
  const content = Array.isArray(message.content) ? message.content : []
  const paths = []
  for (const block of content) {
    if (block?.type !== 'text' || typeof block.text !== 'string') continue
    paths.push(...extractReferencePaths(block.text))
  }
  return paths
}
