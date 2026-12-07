import { useState } from 'react'
import { call, getToken } from './api'

const when = (t: number) => new Date(t).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })
const pct = (a: any) => (a.total ? Math.round(a.score / a.total * 1000) / 10 : 0).toFixed(1) + '%'

export default function MyQuizzes({ schedule, attempts, onStart }: { schedule: any[]; attempts: any[]; onStart: (token: string) => void }) {
  const [review, setReview] = useState<any>(null); const [msg, setMsg] = useState('')
  const active = schedule.filter(q => q.status === 'open' && !q.done)
  const done = [...attempts].sort((a, b) => b.submittedAt - a.submittedAt)

  const openReview = async (a: any) => { setMsg(''); try { setReview(await call('student', 'GET', `/student/attempts/${a.id}/review`)) } catch (e: any) { setMsg(e.message) } }
  const pdf = async (a: any) => {
    setMsg('')
    const r = await fetch(`/api/student/attempts/${a.id}/pdf`, { headers: { Authorization: 'Bearer ' + getToken('student') } })
    if (!r.ok) return setMsg('Could not download the PDF.')
    const l = document.createElement('a'); l.href = URL.createObjectURL(await r.blob()); l.download = `${a.quiz.replace(/[^\w-]+/g, '_')}-result.pdf`; l.click()
  }

  if (review) return <section className="simple-panel"><div className="section-heading"><h2>{review.title}</h2><button className="link-btn" onClick={() => setReview(null)}>← Back to my quizzes</button></div>
    <p>{review.score} of {review.total} correct · {when(review.submittedAt)}</p>
    {review.items.map((it: any, i: number) => <div className="q-edit" key={i}><b>{i + 1}. {it.text}</b>
      <span style={{ color: it.isRight ? '#1a7f37' : '#c0392b', fontSize: 14 }}>Your answer: {it.yours} {it.isRight ? '✓' : '✗'}</span>
      {!it.isRight && <span style={{ fontSize: 14 }}>Correct answer: {it.correct}</span>}</div>)}</section>

  return <div className="profile">
    <section className="simple-panel"><h2>My quizzes</h2><p>Active quizzes you can take and your past results. Marks are kept forever; question review is available for 21 days.</p>{msg && <div className="notice">{msg}</div>}</section>
    <section className="simple-panel"><h2>Active quizzes</h2>
      {active.length ? active.map(q => <div className="row-card" key={q.id}><div><b>{q.title}</b><p>{q.minutes} min{q.closesAt ? ' · closes ' + when(q.closesAt) : ''}</p></div><button className="link-btn" onClick={() => onStart(q.token)}>Start</button></div>) : <p>No active quizzes right now.</p>}</section>
    <section className="simple-panel"><h2>Completed quizzes</h2>
      {done.length ? done.map(a => <div className="row-card" key={a.id}><div><b>{a.quiz}</b><p>{when(a.submittedAt)}</p></div>
        <div style={{ textAlign: 'right' }}><b>{pct(a)}</b><p>{a.score} of {a.total} correct</p>
          <div className="row-actions" style={{ justifyContent: 'flex-end' }}><button className="link-btn" onClick={() => pdf(a)}>PDF</button><button className="link-btn" onClick={() => openReview(a)}>Review</button></div></div></div>) : <p>You have not completed any quizzes yet.</p>}</section>
  </div>
}
