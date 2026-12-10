import { useRef, useState } from 'react'
import { NOT_READY, notMigrated, useStore } from '../lib/store'
import { campCount } from '../lib/challenges'
import type { Challenge } from '../lib/types'
import { ACCESSORIES, CAPES, SLOTS, WEAR, effectiveLook, lockedLine, unlocked, wearMarkup, winUnlock, type KatyLook, type Slot } from '../lib/katyLook'
import { Mascot } from './Mascot'
import { Sheet, type SheetHandle } from './Sheet'
import { useToast } from './Toast'
import './DressKaty.css'

const same = (a: KatyLook, b: KatyLook) => JSON.stringify(a) === JSON.stringify(b)

/** For the win card: "And KATY can wear a salakot now." when the win it shows unlocked something, with a way to try it. */
export function UnlockLine({ won, onDress }: { won: Challenge; onDress: () => void }) {
  const { data } = useStore()
  const line = winUnlock(data.challenges, won)
  if (!line) return null
  return (
    <p className="small" style={{ marginTop: 8 }}>
      {line}{' '}
      <button type="button" className="link small" onClick={onDress}>Dress her</button>
    </p>
  )
}

/** A small picture of one accessory, cut from her drawing. */
function WearPreview({ k }: { k: string }) {
  return <svg viewBox={WEAR[k].box} width="40" height="40" aria-hidden="true" dangerouslySetInnerHTML={{ __html: wearMarkup(k) }} />
}

/**
 * Dress KATY: a cape and an accessory for her head, face and neck, as far as the challenges won allow.
 * Opened from Settings, the Challenges page and the camp; saving shows the look everywhere at once.
 */
export function DressKatySheet({ onClose }: { onClose: () => void }) {
  const store = useStore()
  const toast = useToast()
  const sheet = useRef<SheetHandle>(null)
  const wins = campCount(store.data.challenges)
  const open = unlocked(wins)
  const [saved] = useState(() => effectiveLook(store.data.settings.katy_look, wins))
  const [look, setLook] = useState<KatyLook>(saved)
  const [changed, setChanged] = useState(false)
  const [saving, setSaving] = useState(false)

  function wear(patch: KatyLook) {
    setLook((l) => {
      const next = { ...l, ...patch }
      for (const k of Object.keys(next) as (keyof KatyLook)[]) if (!next[k]) delete next[k]
      return next
    })
    setChanged(true)
  }

  async function save() {
    const next = effectiveLook(look, wins)
    if (same(next, saved)) return sheet.current?.close()
    setSaving(true)
    try {
      await store.saveSettings({ katy_look: next })
      toast('How do I look?', 'happy')
      sheet.current?.close()
    } catch (e) {
      toast(notMigrated(e as Error) ? NOT_READY : (e as Error).message, 'worry')
      setSaving(false)
    }
  }

  const slotRow = (slot: Slot, name: string) => (
    <section key={slot} className="dress-group">
      <p className="eyebrow">{name}</p>
      <div className="dress-opts" role="group" aria-label={name}>
        <button type="button" className="dress-opt" aria-pressed={!look[slot]} onClick={() => wear({ [slot]: undefined })}>
          <span className="dress-pic dress-none" aria-hidden="true" />
          <span className="dress-name">None</span>
        </button>
        {ACCESSORIES.filter((a) => a.slot === slot).map((a) => {
          const locked = !open.accessories.includes(a.key)
          return (
            <button
              key={a.key}
              type="button"
              className={`dress-opt${locked ? ' is-locked' : ''}`}
              aria-pressed={look[slot] === a.key}
              disabled={locked}
              onClick={() => wear({ [slot]: a.key })}
            >
              <span className="dress-pic"><WearPreview k={a.key} /></span>
              <span className="dress-name">{a.name}</span>
              {locked && <span className="dress-lock">{lockedLine(a.wins)}</span>}
            </button>
          )
        })}
      </div>
    </section>
  )

  return (
    <Sheet
      ref={sheet}
      title="Dress KATY"
      onClose={onClose}
      foot={
        <button className="btn block" onClick={save} disabled={saving}>
          {saving ? 'Saving…' : 'Save'}
        </button>
      }
    >
      <div className="dress-stage">
        <Mascot look={effectiveLook(look, wins)} action={changed ? 'happy' : 'wave'} size={176} />
      </div>
      <p className="small muted dress-wins">
        {wins === 0 ? 'Win challenges to unlock more for her to wear.' : `${wins} ${wins === 1 ? 'challenge' : 'challenges'} won`}
      </p>

      <section className="dress-group">
        <p className="eyebrow">Cape</p>
        <div className="dress-opts" role="group" aria-label="Cape">
          {CAPES.map((c) => {
            const locked = !open.capes.includes(c.key)
            return (
              <button
                key={c.key}
                type="button"
                className={`dress-opt${locked ? ' is-locked' : ''}`}
                aria-pressed={(look.cape ?? 'navy') === c.key}
                disabled={locked}
                onClick={() => wear({ cape: c.key === 'navy' ? undefined : c.key })}
              >
                <span className={`dress-swatch${c.key === 'night' ? ' is-night' : ''}`} style={{ background: c.colour, borderColor: c.edge }} aria-hidden="true" />
                <span className="dress-name">{c.name}</span>
                {locked && c.wins && <span className="dress-lock">{lockedLine(c.wins)}</span>}
              </button>
            )
          })}
        </div>
      </section>

      {SLOTS.map((s) => slotRow(s.slot, s.name))}
    </Sheet>
  )
}
