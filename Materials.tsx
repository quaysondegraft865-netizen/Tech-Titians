import { useState } from 'react'
import { getToken } from './api'

const size = (n: number) => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'

export default function Materials({ materials }: { materials: any[] }) {
  const [week, setWeek] = useState<number | null>(null); const [open, setOpen] = useState(''); const [msg, setMsg] = useState('')
  const weeks = [...new Set(materials.map(m => m.week || 0))].sort((a, b) => a - b)
  const label = (w: number) => w ? `Week ${w}` : 'General'
  const file = async (m: any) => {
    setMsg(''); const r = await fetch(`/api/student/materials/${m.id}/file`, { headers: { Authorization: 'Bearer ' + getToken('student') } })
    if (!r.ok) return setMsg('Could not open this file.')
    const b = await r.blob(), url = URL.createObjectURL(b), a = document.createElement('a'); a.href = url
    if (/^(application\/pdf|image\/)/.test(b.type)) a.target = '_blank'; else a.download = m.fileName
    a.rel = 'noopener'; a.click()
  }
  if (week === null) return <div className="profile">
    <section className="simple-panel"><h2>Course materials</h2><p>Weekly course files and notes</p></section>
    <section className="simple-panel"><h2>Weeks</h2>{msg && <div className="notice">{msg}</div>}
      {weeks.length ? <div className="weeks">{weeks.map(w => <button key={w} className="week-card" onClick={() => setWeek(w)}><b>{label(w)}</b><small>Click to view</small><em>{materials.filter(m => (m.week || 0) === w).length} item(s)</em></button>)}</div> : <p>No materials have been shared yet.</p>}</section></div>
  const items = materials.filter(m => (m.week || 0) === week), courses = [...new Set(items.map(m => m.course || 'General'))]
  return <div className="profile"><section className="simple-panel"><div className="section-heading"><h2>{label(week)}</h2><button className="link-btn" onClick={() => setWeek(null)}>← All weeks</button></div>{msg && <div className="notice">{msg}</div>}</section>
    {courses.map(c => <section className="simple-panel" key={c}><h2>{c}</h2>
      {items.filter(m => (m.course || 'General') === c).map(m => <div className="cal-item" key={m.id} style={{ alignItems: 'flex-start' }}><div style={{ flex: 1 }}><b>{m.title}</b>
        <p>{m.kind === 'file' ? `${m.fileName} · ${size(m.size)}` : m.kind === 'link' ? 'Link' : 'Note'}</p>
        {m.kind === 'note' && (open === m.id ? <p style={{ whiteSpace: 'pre-wrap', color: '#333', fontSize: 14 }}>{m.body}</p> : null)}</div>
        {m.kind === 'file' && <button className="link-btn" onClick={() => file(m)}>Open</button>}
        {m.kind === 'link' && <a className="link-btn" href={m.url} target="_blank" rel="noopener noreferrer">Open</a>}
        {m.kind === 'note' && <button className="link-btn" onClick={() => setOpen(open === m.id ? '' : m.id)}>{open === m.id ? 'Hide' : 'Read'}</button>}</div>)}</section>)}</div>
}
