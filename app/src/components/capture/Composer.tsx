import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { Photo } from '../../lib/photos'
import { Glyph } from '../Glyph'
import { PickPhoto, Thumb } from '../Photo'

// the browser's own speech-to-text, where there is one
type Recognition = { lang: string; interimResults: boolean; start: () => void; stop: () => void; onresult: (e: { results: { 0: { transcript: string } }[] }) => void; onend: () => void; onerror: () => void }
const Speech = (window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition }).SpeechRecognition ??
  (window as unknown as { webkitSpeechRecognition?: new () => Recognition }).webkitSpeechRecognition

/** The message box: words, up to 4 photos, the mic, and Send. */
export function Composer({ busy, onSend, initialPhotos = [], onError }: { busy: boolean; onSend: (text: string, photos: Photo[]) => void; initialPhotos?: Photo[]; onError: (msg: string) => void }) {
  const [text, setText] = useState('')
  const [photos, setPhotos] = useState<Photo[]>(initialPhotos)
  const [listening, setListening] = useState(false)
  const box = useRef<HTMLTextAreaElement>(null)
  const rec = useRef<Recognition | null>(null)
  useEffect(() => {
    box.current?.focus({ preventScroll: true })
    return () => rec.current?.stop()
  }, [])

  const canSend = !busy && (!!text.trim() || photos.length > 0)
  function send(e?: FormEvent) {
    e?.preventDefault()
    if (!canSend) return
    onSend(text.trim(), photos)
    setText('')
    setPhotos([])
  }
  function listen() {
    if (!Speech) return
    if (listening) return rec.current?.stop()
    const r = new Speech()
    r.lang = 'en-PH'
    r.interimResults = false
    r.onresult = (ev) => setText((t) => `${t} ${ev.results[0][0].transcript}`.trim())
    r.onend = () => setListening(false)
    r.onerror = () => setListening(false)
    rec.current = r
    setListening(true)
    r.start()
  }

  return (
    <form className="kcompose" onSubmit={send}>
      {photos.length > 0 && (
        <div className="kcompose-photos">
          {photos.map((p, i) => (
            <Thumb key={p.url} src={p.url} size={56} label={`Photo ${i + 1}`} onRemove={() => setPhotos(photos.filter((x) => x !== p))} />
          ))}
        </div>
      )}
      <div className="kcompose-row">
        <PickPhoto
          className="icon-btn"
          label="Add photos"
          multiple
          disabled={photos.length >= 4}
          onPickMany={(ps) => setPhotos((cur) => [...cur, ...ps].slice(0, 4))}
          onError={onError}
        >
          <Glyph name="camera" size={22} />
        </PickPhoto>
        <textarea
          ref={box}
          rows={Math.min(4, Math.max(1, text.split('\n').length))}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && (e.preventDefault(), send())}
          placeholder={listening ? 'Listening…' : photos.length ? 'Add a word about them, or just send' : 'What did you spend or receive?'}
          aria-label="Message to KATY"
          maxLength={1000}
          enterKeyHint="send"
        />
        {Speech && (
          <button type="button" className={`icon-btn${listening ? ' is-on' : ''}`} aria-label={listening ? 'Stop listening' : 'Speak'} aria-pressed={listening} onClick={listen}>
            <Glyph name="mic" size={20} />
          </button>
        )}
        <button className="icon-btn send" aria-label="Send" disabled={!canSend}>
          <Glyph name="send" size={20} />
        </button>
      </div>
    </form>
  )
}
