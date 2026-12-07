import { useEffect, useState } from 'react'
import { call, getToken } from './api'

const tabs = ['Lessons', 'Live classes', 'Assignments', 'Certificates', 'Announcements', 'Messages', 'Progress'] as const
type Tab = typeof tabs[number]
const date = (value?: number | null) => value ? new Date(value).toLocaleString() : 'No deadline'
const ytEmbed = (url: string) => {
  try {
    const u = new URL(url)
    if (u.hostname.includes('youtu.be')) return `https://www.youtube.com/embed/${u.pathname.slice(1)}?autoplay=0`
    if (u.hostname.includes('youtube.com')) {
      const v = u.searchParams.get('v')
      if (v) return `https://www.youtube.com/embed/${v}?autoplay=0`
    }
  } catch {}
  return url
}

export default function StudentLearning() {
  const [tab, setTab] = useState<Tab>('Lessons')
  const [msg, setMsg] = useState('')
  const [lessons, setLessons] = useState<any[]>([])
  const [classes, setClasses] = useState<any[]>([])
  const [assignments, setAssignments] = useState<any[]>([])
  const [announcements, setAnnouncements] = useState<any[]>([])
  const [messages, setMessages] = useState<any[]>([])
  const [progress, setProgress] = useState<any>(null)
  const [answer, setAnswer] = useState<Record<string, string>>({})
  const [answers, setAnswers] = useState<Record<string, any[]>>({})
  const [files, setFiles] = useState<Record<string, File | null>>({})
  const [course, setCourse] = useState('')
  const [message, setMessage] = useState('')
  const [areview, setAreview] = useState<any>(null)
  const [certificates, setCertificates] = useState<any[]>([])

  const load = async () => {
    const [l, c, a, n, m, p, certs] = await Promise.all([
      call<any[]>('student', 'GET', '/student/lessons'),
      call<any[]>('student', 'GET', '/student/live-classes'),
      call<any[]>('student', 'GET', '/student/assignments'),
      call<any[]>('student', 'GET', '/student/announcements'),
      call<any[]>('student', 'GET', '/student/messages'),
      call<any>('student', 'GET', '/student/progress'),
      call<any[]>('student', 'GET', '/student/certificates')
    ])
    setLessons(l); setClasses(c); setAssignments(a); setAnnouncements(n); setMessages(m); setProgress(p); setCertificates(certs)
  }
  useEffect(() => { load().catch(e => setMsg(e.message)) }, [])
  const run = async (action: () => Promise<unknown>, success?: string) => {
    setMsg('')
    try { await action(); await load(); if (success) setMsg(success) } catch (e: any) { setMsg(e.message) }
  }
  const openAreview = async (a: any) => { setMsg(''); try { setAreview(await call('student', 'GET', `/student/assignments/${a.id}/review`))     } catch (e: any) { setMsg(e.message) }
  }
  const certsUI = certificates.length ? (
    <div className="learning-cards">{certificates.map(c => (
      <article className="simple-panel learning-card" key={c.id}>
        <div className="section-heading">
          <div><small>{new Date(c.createdAt).toLocaleString()} · {c.total ? Math.round(c.score / c.total * 100) + '%' : 'Passed'}</small><h2>{c.title}</h2></div>
        </div>
        <p>{c.score} of {c.total} correct</p>
        <button className="yellow-submit learning-action" onClick={() => downloadCert(c.id)}>Download certificate PDF</button>
      </article>
    ))}</div>
  ) : (
    <div className="simple-panel"><h2>No certificates yet</h2><p>Pass a quiz with a passing score to earn a certificate.</p></div>
  )
  const downloadCert = async (id: string) => {
    setMsg('')
    try {
      const response = await fetch(`/api/student/certificates/${id}/pdf`, { headers: { Authorization: 'Bearer ' + getToken('student') } })
      if (!response.ok) throw new Error('Could not download certificate.')
      const url = URL.createObjectURL(await response.blob()), link = document.createElement('a')
      link.href = url; link.download = `classpal-certificate-${id}.pdf`; link.click(); URL.revokeObjectURL(url)
    } catch (e: any) { setMsg(e.message) }
  }
  const setShortAns = (aid: string, i: number, v: string) => setAnswers({ ...answers, [aid]: (answers[aid] || []).map((x, idx) => idx === i ? v : x) })
  const setSingleAns = (aid: string, i: number, k: number) => setAnswers({ ...answers, [aid]: (answers[aid] || []).map((x, idx) => idx === i ? k : x) })
  const toggleMultiAns = (aid: string, i: number, k: number) => { const cur = (answers[aid] || [])[i] || []; setAnswers({ ...answers, [aid]: (answers[aid] || []).map((x, idx) => idx === i ? (cur.includes(k) ? cur.filter((n: number) => n !== k) : [...cur, k]) : x) }) }
  const submitAssignment = (a: any) => run(async () => {
    const file = files[a.id]
    if (file && file.size > 10 * 1024 * 1024) throw new Error('Attachments must be 10 MB or smaller.')
    const data = file ? await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result))
      reader.onerror = () => reject(new Error('Could not read the selected file.'))
      reader.readAsDataURL(file)
    }) : undefined
    await call('student', 'POST', `/student/assignments/${a.id}/submit`, { answer: answer[a.id] || '', answers: answers[a.id] || [], ...(file ? { fileName: file.name, data } : {}) })
    setFiles({ ...files, [a.id]: null })
  }, 'Assignment submitted.')
  const sendMessage = () => run(async () => {
    if (!message.trim()) throw new Error('Write a message before sending.')
    await call('student', 'POST', '/student/messages', { course, body: message })
    setMessage('')
  }, 'Message sent to your teaching staff.')
  const download = async (id: string, name: string) => {
    setMsg('')
    try {
      const response = await fetch(`/api/student/submissions/${id}/file`, { headers: { Authorization: 'Bearer ' + getToken('student') } })
      if (!response.ok) throw new Error('Could not download your submission.')
      const url = URL.createObjectURL(await response.blob()), link = document.createElement('a')
      link.href = url; link.download = name; link.click(); URL.revokeObjectURL(url)
    } catch (e: any) { setMsg(e.message) }
  }

  return <section className="learning-shell">
    <div className="section-heading"><div><h2>My learning</h2><p>Study lessons, join classes, submit work and follow your progress.</p></div></div>
    <nav className="learning-tabs">{tabs.map(t => <button key={t} className={tab === t ? 'active' : ''} onClick={() => { setTab(t); setMsg('') }}>{t}</button>)}</nav>
    {msg && <div className="notice" role="status">{msg}</div>}

    {tab === 'Lessons' && <div className="learning-cards">{lessons.length ? lessons.map(l => <article className="simple-panel learning-card" key={l.id}>
      <div className="section-heading"><div><small>Week {l.week} · {l.course}</small><h2>{l.title}</h2></div><span className={l.completed ? 'learning-status done' : 'learning-status'}>{l.completed ? 'Completed' : 'In progress'}</span></div>
      {l.body && <p className="learning-body">{l.body}</p>}
      {l.videoUrl && <div className="video-embed"><iframe src={ytEmbed(l.videoUrl)} frameBorder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowFullScreen></iframe></div>}
      {!l.completed && <button className="yellow-submit learning-action" onClick={() => run(() => call('student', 'POST', `/student/lessons/${l.id}/complete`, {}), 'Lesson marked complete.')}>Mark as complete</button>}
    </article>) : <div className="simple-panel"><h2>No lessons shared yet</h2><p>Your teacher’s lessons will appear here.</p></div>}</div>}

    {tab === 'Live classes' && <section className="simple-panel"><h2>Online classes</h2>{classes.length ? classes.map(c => {
      const now = Date.now(), started = now >= c.startAt && now <= c.endAt, ended = now > c.endAt
      const embed = c.youtubeUrl && <div className="youtube-embed"><iframe src={ytEmbed(c.youtubeUrl)} frameBorder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowFullScreen></iframe></div>
      const btn = ended ? <span className="learning-status">Ended</span> : c.youtubeUrl ? <span className="learning-status">{started ? 'Live now' : 'Scheduled'}</span> : <a className="link-btn" href={c.url} target="_blank" rel="noopener noreferrer">{started ? 'Join class' : 'Open meeting link'}</a>
      const ytBtn = c.youtubeUrl && <a className="link-btn" href={c.youtubeUrl} target="_blank" rel="noopener noreferrer">Open on YouTube</a>
      return <article className="row-card learning-event" key={c.id}><div><b>{c.title}</b><p>{c.course} · {date(c.startAt)} – {new Date(c.endAt).toLocaleTimeString()}</p>{c.description && <p>{c.description}</p>}</div>{embed}{btn}{ytBtn}</article>
    }) : <p>No online classes scheduled.</p>}</section>}

    {tab === 'Assignments' && areview ? <section className="simple-panel"><div className="section-heading"><h2>{areview.title}</h2><button className="link-btn" onClick={() => setAreview(null)}>← Back to my assignments</button></div>
      <p>{areview.score} of {areview.total} correct · {date(areview.submittedAt)}</p>
      {areview.items.map((it: any, i: number) => <div className="q-edit" key={i}><b>{i + 1}. {it.text}</b>
        <span style={{ color: it.isRight ? '#1a7f37' : '#c0392b', fontSize: 14 }}>Your answer: {it.yours} {it.isRight ? '✓' : '✗'}</span>
        {!it.isRight && <span style={{ fontSize: 14 }}>Correct answer: {it.correct}</span>}</div>)}</section>
    : tab === 'Assignments' && <div className="learning-cards">{assignments.length ? assignments.map(a => {
      const s = a.submission, late = a.dueAt && Date.now() > a.dueAt, hasQuestions = a.questions && a.questions.length
      return <article className="simple-panel learning-card" key={a.id}><div className="section-heading"><div><small>{a.course} · Due {date(a.dueAt)}</small><h2>{a.title}</h2></div><span className={s ? 'learning-status done' : late ? 'learning-status overdue' : 'learning-status'}>{s ? 'Submitted' : late ? 'Past due' : 'Not submitted'}</span></div>
        <p className="learning-body">{a.instructions}</p>
        {hasQuestions && <div className="simple-panel"><h3 style={{ margin: '0 0 8px', fontSize: 14, fontWeight: 700 }}>Questions</h3>{a.questions.map((q: any, i: number) => <div className="q-edit" key={i}><b>{i + 1}. {q.text}</b>
          {q.type === 'short' ? <input className="auth-input" placeholder="Your answer" value={answers[a.id]?.[i] ?? ''} onChange={e => setShortAns(a.id, i, e.target.value)} />
            : q.type === 'tf' ? <div className="opt-row">{['True', 'False'].map((o, k) => <label key={o} className="opt-pick"><input type="radio" name={'sa' + a.id + i} checked={answers[a.id]?.[i] === k} onChange={() => setSingleAns(a.id, i, k)} /> {o}</label>)}</div>
            : q.options.map((o: string, k: number) => <div className="opt-row" key={k}>
              {q.type === 'multi' ? <input type="checkbox" checked={Array.isArray(answers[a.id]?.[i]) && answers[a.id][i].includes(k)} onChange={() => toggleMultiAns(a.id, i, k)} /> : <input type="radio" name={'sa' + a.id + i} checked={answers[a.id]?.[i] === k} onChange={() => setSingleAns(a.id, i, k)} />}
              {o}</div>)}</div>)}</div>}
        {!hasQuestions && s?.answer && <div className="submission-preview"><b>Your answer</b><p>{s.answer}</p></div>}
        {s?.fileName && <button className="link-btn" onClick={() => download(s.id, s.fileName)}>Download your file: {s.fileName}</button>}
        {s?.score != null && <div className="grade-box"><b>Grade: {s.score} / {s.total}</b>{s.feedback && <p>{s.feedback}</p>}{!late && <button className="link-btn" onClick={() => openAreview(a)}>Review answers</button>}</div>}
        {!late && !hasQuestions && <><textarea className="auth-input learning-textarea" placeholder="Write your answer (optional if attaching a file)" value={answer[a.id] ?? s?.answer ?? ''} onChange={e => setAnswer({ ...answer, [a.id]: e.target.value })} />
          <label className="lbl">ATTACHMENT (OPTIONAL · MAX 10 MB)</label><input className="auth-input learning-file" type="file" accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.png,.jpg,.jpeg" onChange={e => setFiles({ ...files, [a.id]: e.target.files?.[0] || null })} />
          <button className="yellow-submit learning-action" onClick={() => submitAssignment(a)}>{s ? 'Update submission' : 'Submit assignment'}</button></>}
        {!late && hasQuestions && <button className="yellow-submit learning-action" onClick={() => submitAssignment(a)}>{s ? 'Update submission' : 'Submit assignment'}</button>}
      </article>
    }) : <div className="simple-panel"><h2>No assignments yet</h2><p>New assignments will appear here.</p></div>}</div>}

    {tab === 'Announcements' && <section className="learning-cards">{announcements.length ? announcements.map(a => <article className="simple-panel learning-card" key={a.id}><small>{date(a.createdAt)} · {a.className || 'All students'}</small><h2>{a.title}</h2><p className="learning-body">{a.body}</p></article>) : <div className="simple-panel"><h2>No announcements</h2><p>Teacher updates will appear here.</p></div>}</section>}

    {tab === 'Certificates' && <section className="simple-panel"><h2>Certificates</h2><p>Download certificates for quizzes you passed.</p>{certsUI}</section>}

    {tab === 'Messages' && <section className="simple-panel"><h2>Ask your teaching staff</h2><p>Send a course question and check replies here.</p>
      <input className="auth-input" placeholder="Course (optional)" value={course} onChange={e => setCourse(e.target.value)} />
      <textarea className="auth-input learning-textarea" placeholder="Write a message" value={message} onChange={e => setMessage(e.target.value)} />
      <button className="yellow-submit learning-action" onClick={sendMessage}>Send message</button>
      <div className="message-list">{messages.map(m => <article className={`message-bubble ${m.from === 'student' ? 'outgoing' : ''}`} key={m.id}><b>{m.from === 'student' ? 'You' : 'Teaching staff'}{m.course ? ` · ${m.course}` : ''}</b><p>{m.body}</p><small>{date(m.sentAt)}</small></article>)}</div>
    </section>}

    {tab === 'Progress' && progress && <section className="simple-panel"><h2>Learning progress</h2><div className="progress-grid">
      <article><small>Lessons completed</small><b>{progress.lessonsCompleted} / {progress.lessonsTotal}</b><div className="progress-track"><span style={{ width: `${progress.lessonsPercent}%` }} /></div></article>
      <article><small>Assignments submitted</small><b>{progress.assignmentsSubmitted} / {progress.assignmentsTotal}</b></article>
      <article><small>Assignments graded</small><b>{progress.assignmentsGraded}</b></article>
      <article><small>Exam average</small><b>{progress.examAverage == null ? 'No exams yet' : `${progress.examAverage}%`}</b></article>
    </div></section>}
  </section>
}
