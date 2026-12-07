import { useEffect, useRef, useState } from 'react'
import { call } from './api'

type Q = { type: 'mcq' | 'multi' | 'tf' | 'short'; text: string; options?: string[] }
const empty = (q: Q): any => q.type === 'multi' ? [] : q.type === 'short' ? '' : -1

export default function Quiz({ token, onExit }: { token: string; onExit: () => void }) {
  const [quiz, setQuiz] = useState<any>(null); const [err, setErr] = useState(''); const [started, setStarted] = useState(false)
  const [ans, setAns] = useState<any[]>([]); const [left, setLeft] = useState(0); const [warn, setWarn] = useState('')
  const [result, setResult] = useState<{ score: number; total: number; late?: boolean } | null>(null)
  const done = useRef(false), latest = useRef<any[]>([]), video = useRef<HTMLVideoElement>(null), stream = useRef<MediaStream | null>(null)
  latest.current = ans

  const stop = () => { stream.current?.getTracks().forEach(t => t.stop()); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}) }
  const submit = async () => {
    if (done.current) return; done.current = true
    try { const r = await call('student', 'POST', `/quiz/${token}/submit`, { answers: latest.current }); stop(); setResult(r) } catch (e: any) { done.current = false; setErr(e.message) }
  }
  const report = async (type: string) => {
    if (done.current) return
    try { const r = await call('student', 'POST', `/quiz/${token}/event`, { type }); if (type !== 'webcam_denied' && type !== 'webcam_lost') setWarn(`Integrity warning ${r.violations}${quiz?.maxViolations ? ' of ' + quiz.maxViolations : ''}: stay on this page in full screen.`); if (r.autoSubmit) { setWarn('Too many violations. Your quiz was submitted automatically.'); submit() } } catch {}
  }
  const rep = useRef(report); rep.current = report

  const begin = async () => {
    setErr('')
    try {
      const q = await call('student', 'POST', `/quiz/${token}/start`)
      if (q.webcam) {
        try { stream.current = await navigator.mediaDevices.getUserMedia({ video: { width: 320, height: 240 } }) }
        catch { setErr('This quiz needs camera access. Allow the camera in your browser and try again.'); return }
      }
      try { await document.documentElement.requestFullscreen() } catch {}
      setQuiz(q); setAns(q.questions.map(empty)); setLeft(q.remaining); setStarted(true)
      if (q.webcam) setTimeout(() => { if (video.current && stream.current) video.current.srcObject = stream.current }, 50)
    } catch (e: any) { setErr(e.message) }
  }

  useEffect(() => { if (!started || result) return
    const t = setInterval(() => setLeft(l => { if (l <= 1) { clearInterval(t); submit(); return 0 } return l - 1 }), 1000)
    const vis = () => document.hidden && rep.current('tab_hidden')
    const fs = () => !document.fullscreenElement && rep.current('fullscreen_exit')
    const cp = (e: Event) => { e.preventDefault(); rep.current('copy_paste') }
    document.addEventListener('visibilitychange', vis); document.addEventListener('fullscreenchange', fs)
    for (const ev of ['copy', 'cut', 'paste', 'contextmenu']) document.addEventListener(ev, cp)
    const snap = () => { const v = video.current; if (!v || !v.videoWidth) return; const c = document.createElement('canvas'); c.width = 320; c.height = 240; c.getContext('2d')!.drawImage(v, 0, 0, 320, 240); call('student', 'POST', `/quiz/${token}/snapshot`, { image: c.toDataURL('image/jpeg', 0.6) }).catch(() => {}) }
    const st = quiz?.webcam ? setInterval(snap, 45000) : 0; const first = quiz?.webcam ? setTimeout(snap, 4000) : 0
    return () => { clearInterval(t); clearInterval(st); clearTimeout(first); document.removeEventListener('visibilitychange', vis); document.removeEventListener('fullscreenchange', fs); for (const ev of ['copy', 'cut', 'paste', 'contextmenu']) document.removeEventListener(ev, cp) }
  }, [started, result])
  useEffect(() => () => stop(), [])

  const card = (c: any) => <main className="auth-page"><section className="auth-card" style={{ width: 'min(100%,640px)' }}>{c}</section></main>
  if (result) return card(<><h3>Quiz submitted</h3><p className="field-hint">Your score</p><h1 style={{ margin: '0 0 12px' }}>{result.score} / {result.total}</h1>{result.late && <div className="notice">Submitted after the time limit; your lecturer will see this.</div>}<button className="yellow-submit" onClick={onExit}>Back to dashboard</button></>)
  if (!started) return card(<><h3>Before you begin</h3><ul className="rules"><li>The timer starts as soon as you press Begin and cannot be paused.</li><li>The quiz opens in full screen. Leaving full screen, switching tabs, or copy/paste is recorded and may submit your quiz automatically.</li><li>Some quizzes take occasional webcam photos. Your lecturer can review them.</li><li>You get one attempt.</li></ul>{err && <div className="notice">{err}</div>}<button className="yellow-submit" onClick={begin}>Begin quiz</button><button className="ghost-btn" style={{ marginTop: 10 }} onClick={onExit}>Cancel</button></>)
  const set = (i: number, v: any) => setAns(ans.map((x, j) => j === i ? v : x))
  const m = Math.floor(left / 60), s = String(left % 60).padStart(2, '0')
  return card(<>
    <div className="section-heading"><h3>{quiz.title}</h3><b style={{ color: left < 60 ? '#c0392b' : undefined }}>{m}:{s}</b></div>
    {quiz.webcam && <video ref={video} autoPlay muted playsInline className="cam" />}
    {warn && <div className="notice" style={{ marginBottom: 12 }}>{warn}</div>}
    {quiz.questions.map((q: Q, i: number) => <div className="q-edit" key={i}><b>{i + 1}. {q.text}</b>
      {q.type === 'short' ? <input className="auth-input" style={{ height: 46 }} placeholder="Type your answer" value={ans[i]} onChange={e => set(i, e.target.value)} />
        : q.options!.map((o, k) => <label key={k} className="opt-pick">
          {q.type === 'multi' ? <input type="checkbox" checked={ans[i].includes(k)} onChange={() => set(i, ans[i].includes(k) ? ans[i].filter((x: number) => x !== k) : [...ans[i], k])} />
            : <input type="radio" name={'q' + i} checked={ans[i] === k} onChange={() => set(i, k)} />} {o}</label>)}
      {q.type === 'multi' && <small>Select all that apply.</small>}</div>)}
    {err && <div className="notice">{err}</div>}
    <button className="yellow-submit" onClick={() => { const un = ans.filter((a, i) => a === -1 || a === '' || (Array.isArray(a) && !a.length)).length; if (!un || confirm(`${un} unanswered. Submit anyway?`)) submit() }}>Submit quiz</button></>)
}
