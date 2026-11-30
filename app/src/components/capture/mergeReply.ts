// Matching KATY's reply to the open draft cards. Every card gets an app-made ref ("d-" + 8 characters) that is
// what KATY sees for open drafts; Claude's own refs ("n1", "e1") only ever name new entries, so a new entry can
// never overwrite an open draft by reusing a ref, and two entries with the same ref stay two cards.

/** A ref for a new card, unique in this app. */
export const draftRef = () => `d-${crypto.randomUUID().slice(0, 8)}`

/** Which open drafts the reply completes (by card key), and which entries are new (with fresh d- refs). */
export function mergeReply<E extends { ref: string }>(open: { key: string; entry: E }[], entries: E[], newRef: () => string = draftRef): { completed: Map<string, E>; fresh: E[] } {
  const completed = new Map<string, E>()
  const fresh: E[] = []
  for (const e of entries) {
    const draft = e.ref.startsWith('d-') ? open.find((c) => c.entry.ref === e.ref && !completed.has(c.key)) : undefined
    if (draft) completed.set(draft.key, e)
    else fresh.push({ ...e, ref: newRef() })
  }
  return { completed, fresh }
}
