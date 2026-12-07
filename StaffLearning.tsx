import { useEffect, useState } from 'react'
import { call, getToken } from './api'

const tabs = ['Lessons', 'Live classes', 'Assignments', 'Question banks', 'Announcements', 'Messages', 'Progress', 'Approvals'] as const
type Tab = typeof tabs[number]
const localTime = (value: string) => value ? new Date(value).getTime() : null
const displayTime = (value?: number | null) => value ? new Date(value).toLocaleString() : 'No deadline'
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

type AQ = { type: 'mcq' | 'multi' | 'tf' | 'short'; text: string; options: string[]; answer: any; answers: string[] }
const blankAQ = (): AQ => ({ type: 'mcq', text: '', options: ['', '', '', ''], answer: 0, answers: [''] })

export default function StaffLearning() {
  const [tab, setTab] = useState<Tab>('Lessons')
  const [msg, setMsg] = useState('')
  const [lessons, setLessons] = useState<any[]>([])
  const [classes, setClasses] = useState<any[]>([])
  const [assignments, setAssignments] = useState<any[]>([])
  const [announcements, setAnnouncements] = useState<any[]>([])
  const [messages, setMessages] = useState<any[]>([])
  const [students, setStudents] = useState<any[]>([])
  const [progress, setProgress] = useState<any[]>([])
  const [requests, setRequests] = useState<any[]>([])
  const [submissions, setSubmissions] = useState<any[]>([])
  const [selectedAssignment, setSelectedAssignment] = useState('')
  const [selectedStudent, setSelectedStudent] = useState('')
  const [reply, setReply] = useState('')
  const [lesson, setLesson] = useState({ title: '', course: '', week: 1, videoUrl: '', body: '', className: '' })
  const [liveClass, setLiveClass] = useState({ title: '', course: '', startAt: '', endAt: '', url: '', youtubeUrl: '', description: '', className: '' })
  const [assignment, setAssignment] = useState({ title: '', course: '', instructions: '', dueAt: '', maxPoints: 100, className: '', bankId: '' })
  const [aq, setAq] = useState<AQ[]>([blankAQ()])
  const [announcement, setAnnouncement] = useState({ title: '', body: '', className: '' })
  const [grades, setGrades] = useState<Record<string, { score: string; feedback: string }>>({})
  const [banks, setBanks] = useState<any[]>([])
  const [bank, setBank] = useState({ title: '', course: '', className: '', questions: [blankAQ()] })

  const load = async () => {
    const [l, c, a, n, m, s, p, r, b] = await Promise.all([
      call<any[]>('staff', 'GET', '/staff/lessons'),
      call<any[]>('staff', 'GET', '/staff/live-classes'),
      call<any[]>('staff', 'GET', '/staff/assignments'),
      call<any[]>('staff', 'GET', '/staff/announcements'),
      call<any[]>('staff', 'GET', '/staff/messages'),
      call<any[]>('staff', 'GET', '/staff/students'),
      call<any[]>('staff', 'GET', '/staff/progress'),
      call<any[]>('staff', 'GET', '/staff/registration-requests'),
      call<any[]>('staff', 'GET', '/staff/questionbanks')
    ])
    setLessons(l); setClasses(c); setAssignments(a); setAnnouncements(n); setMessages(m); setStudents(s); setProgress(p); setRequests(r); setBanks(b)
  }
  useEffect(() => { load().catch(e => setMsg(e.message)) }, [])
  const run = async (action: () => Promise<unknown>, success: string) => {
    setMsg('')
    try { await action(); await load(); setMsg(success) } catch (e: any) { setMsg(e.message) }
  }
  const updAq = (i: number, p: Partial<AQ>) => setAq(aq.map((q, j) => j === i ? { ...q, ...p } : q))
  const openSubmissions = async (id: string) => {
    setSelectedAssignment(id); setMsg('')
    try { setSubmissions(await call<any[]>('staff', 'GET', `/staff/assignments/${id}/submissions`)) } catch (e: any) { setMsg(e.message) }
  }
  const submitGrade = (s: any) => run(async () => {
    const grade = grades[s.id] || { score: String(s.score ?? 0), feedback: s.feedback || '' }
    await call('staff', 'PATCH', `/staff/submissions/${s.id}`, grade)
    if (selectedAssignment) setSubmissions(await call<any[]>('staff', 'GET', `/staff/assignments/${selectedAssignment}/submissions`))
  }, 'Grade saved.')
  const download = async (id: string, name: string) => {
    setMsg('')
    try {
      const response = await fetch(`/api/staff/submissions/${id}/file`, { headers: { Authorization: 'Bearer ' + getToken('staff') } })
      if (!response.ok) throw new Error('Could not download this submission.')
      const url = URL.createObjectURL(await response.blob()), link = document.createElement('a')
      link.href = url; link.download = name; link.click(); URL.revokeObjectURL(url)
    } catch (e: any) { setMsg(e.message) }
  }
  const sendReply = (studentId: string) => run(async () => {
    if (!reply.trim()) throw new Error('Write a reply first.')
    await call('staff', 'POST', `/staff/messages/${studentId}`, { body: reply })
    setReply(''); setSelectedStudent(studentId)
  }, 'Message sent.')

  return <section className="learning-shell">
    <div className="section-heading"><div><h2>Teaching & learning</h2><p>Build lessons, run classes, grade work and support your learners.</p></div></div>
    <nav className="learning-tabs">{tabs.map(t => <button key={t} className={tab === t ? 'active' : ''} onClick={() => { setTab(t); setMsg('') }}>{t}{t === 'Approvals' && requests.length > 0 ? ` (${requests.length})` : ''}</button>)}</nav>
    {msg && <div className="notice" role="status">{msg}</div>}

    {tab === 'Lessons' && <div className="staff-grid">
      <section className="simple-panel"><h2>Create a lesson</h2><p>Manage lessons for your students.</p>
        <input className="auth-input" placeholder="Lesson title" value={lesson.title} onChange={e => setLesson({ ...lesson, title: e.target.value })} />
        <input className="auth-input" placeholder="Course name" value={lesson.course} onChange={e => setLesson({ ...lesson, course: e.target.value })} />
        <label className="lbl">WEEK</label><input className="auth-input" type="number" min={1} max={52} value={lesson.week} onChange={e => setLesson({ ...lesson, week: +e.target.value })} />
        <input className="auth-input" type="url" placeholder="Video lesson link (YouTube https://…)" value={lesson.videoUrl} onChange={e => setLesson({ ...lesson, videoUrl: e.target.value })} />
        {lesson.videoUrl && <div className="video-embed" style={{ margin: '10px 0' }}><iframe src={ytEmbed(lesson.videoUrl)} frameBorder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowFullScreen></iframe></div>}
        <textarea className="auth-input learning-textarea" placeholder="Lesson notes or instructions" value={lesson.body} onChange={e => setLesson({ ...lesson, body: e.target.value })} />
        <input className="auth-input" placeholder="Classes (comma-separated, blank = all students)" value={lesson.className} onChange={e => setLesson({ ...lesson, className: e.target.value })} />
        <button className="yellow-submit" onClick={() => run(async () => { await call('staff', 'POST', '/staff/lessons', lesson); setLesson({ ...lesson, title: '', videoUrl: '', body: '' }) }, 'Lesson published.')}>Publish lesson</button>
      </section>
      <section className="simple-panel"><h2>Lessons ({lessons.length})</h2>{lessons.length ? lessons.map(l => <div className="row-card" key={l.id}><div><b>{l.title}</b><p>{l.course} · Week {l.week} · {l.className || 'All students'}</p></div><button className="link-btn danger" onClick={() => confirm('Remove this lesson?') && run(() => call('staff', 'DELETE', `/staff/lessons/${l.id}`), 'Lesson removed.')}>Remove</button></div>) : <p>No lessons yet.</p>}</section>
    </div>}

    {tab === 'Live classes' && <div className="staff-grid">
      <section className="simple-panel"><h2>Schedule an online class</h2><p>Manage live classes for your students.</p>
        <input className="auth-input" placeholder="Class title" value={liveClass.title} onChange={e => setLiveClass({ ...liveClass, title: e.target.value })} />
        <input className="auth-input" placeholder="Course name" value={liveClass.course} onChange={e => setLiveClass({ ...liveClass, course: e.target.value })} />
        <label className="lbl">START</label><input className="auth-input" type="datetime-local" value={liveClass.startAt} onChange={e => setLiveClass({ ...liveClass, startAt: e.target.value })} />
        <label className="lbl">END</label><input className="auth-input" type="datetime-local" value={liveClass.endAt} onChange={e => setLiveClass({ ...liveClass, endAt: e.target.value })} />
        <label className="lbl">YOUTUBE LIVE URL (OPTIONAL)</label><input className="auth-input" type="url" placeholder="https://youtube.com/live/..." value={liveClass.youtubeUrl || ''} onChange={e => setLiveClass({ ...liveClass, youtubeUrl: e.target.value })} />
        <label className="lbl">MEETING LINK (ZOOM / MEET / TEAMS)</label><input className="auth-input" type="url" placeholder="Meeting link" value={liveClass.url} onChange={e => setLiveClass({ ...liveClass, url: e.target.value })} />
        <textarea className="auth-input learning-textarea" placeholder="Class details" value={liveClass.description} onChange={e => setLiveClass({ ...liveClass, description: e.target.value })} />
        <input className="auth-input" placeholder="Classes (comma-separated, blank = all students)" value={liveClass.className} onChange={e => setLiveClass({ ...liveClass, className: e.target.value })} />
        <button className="yellow-submit" onClick={() => run(async () => { await call('staff', 'POST', '/staff/live-classes', { ...liveClass, startAt: localTime(liveClass.startAt), endAt: localTime(liveClass.endAt) }); setLiveClass({ ...liveClass, title: '', startAt: '', endAt: '', url: '', youtubeUrl: '', description: '' }) }, 'Online class scheduled.')}>Schedule class</button>
      </section>
      <section className="simple-panel"><h2>Scheduled classes ({classes.length})</h2>{classes.length ? classes.map(c => {
        const embed = c.youtubeUrl && <div className="youtube-embed"><iframe src={ytEmbed(c.youtubeUrl)} frameBorder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowFullScreen></iframe></div>
        const btn = c.url ? (c.youtubeUrl ? <a className="link-btn" href={c.url} target="_blank" rel="noopener noreferrer">Open meeting</a> : <a className="link-btn" href={c.url} target="_blank" rel="noopener noreferrer">Join class</a>) : c.youtubeUrl ? <a className="link-btn" href={c.youtubeUrl} target="_blank" rel="noopener noreferrer">Watch on YouTube</a> : <span>No link</span>
        const ytBtn = c.youtubeUrl && <a className="link-btn" href={c.youtubeUrl} target="_blank" rel="noopener noreferrer">Open on YouTube</a>
        return <div className="row-card" key={c.id}><div><b>{c.title}</b><p>{c.course} · {displayTime(c.startAt)} · {c.className?.length ? c.className.join(', ') : c.className || 'All students'}</p>{embed}{btn}{ytBtn}</div><button className="link-btn danger" onClick={() => confirm('Remove this class?') && run(() => call('staff', 'DELETE', `/staff/live-classes/${c.id}`), 'Class removed.')}>Remove</button></div>
      }) : <p>No classes scheduled.</p>}</section>
    </div>}

    {tab === 'Assignments' && <div className="staff-grid">
      <section className="simple-panel"><h2>Create an assignment</h2><p>Manage assignments for your students.</p>
        <input className="auth-input" placeholder="Assignment title" value={assignment.title} onChange={e => setAssignment({ ...assignment, title: e.target.value })} />
        <input className="auth-input" placeholder="Course name" value={assignment.course} onChange={e => setAssignment({ ...assignment, course: e.target.value })} />
        <textarea className="auth-input learning-textarea" placeholder="Instructions and requirements" value={assignment.instructions} onChange={e => setAssignment({ ...assignment, instructions: e.target.value })} />
        <label className="lbl">DUE DATE (OPTIONAL)</label><input className="auth-input" type="datetime-local" value={assignment.dueAt} onChange={e => setAssignment({ ...assignment, dueAt: e.target.value })} />
        <label className="lbl">MAXIMUM POINTS</label><input className="auth-input" type="number" min={1} value={assignment.maxPoints} onChange={e => setAssignment({ ...assignment, maxPoints: +e.target.value })} />
        <input className="auth-input" placeholder="Classes (comma-separated, blank = all students)" value={assignment.className} onChange={e => setAssignment({ ...assignment, className: e.target.value })} />
        {banks.length && <div className="q-edit" style={{ margin: '14px 0 0' }}><label className="lbl" style={{ margin: 0 }}>QUESTION BANK (OPTIONAL — DRAW QUESTIONS FROM)</label><select className="auth-input" value={assignment.bankId} onChange={e => setAssignment({ ...assignment, bankId: e.target.value })}><option value="">None</option>{banks.map(bk => <option key={bk.id} value={bk.id}>{bk.title} ({bk.questionCount || bk.questions?.length || 0} questions) · {bk.course}</option>)}</select></div>}
        <h3 style={{ margin: '18px 0 6px', fontSize: 14, fontWeight: 800, letterSpacing: '.8px', color: '#626262' }}>QUESTIONS (OPTIONAL — ADD FOR AUTO-GRADING)</h3>
        {aq.map((q, i) => <div className="q-edit" key={i}>
          <div className="opt-row"><b>Question {i + 1}</b>
            <select className="auth-input" style={{ height: 38, width: 'auto' }} value={q.type} onChange={e => updAq(i, { type: e.target.value as AQ['type'], answer: e.target.value === 'multi' ? [] : e.target.value === 'tf' ? 0 : 0 })}><option value="mcq">Single choice</option><option value="multi">Multiple correct</option><option value="tf">True / False</option><option value="short">Short answer</option></select>
            {aq.length > 1 && <button className="link-btn" onClick={() => setAq(aq.filter((_, j) => j !== i))}>Remove</button>}</div>
          <input className="auth-input" placeholder="Question text" value={q.text} onChange={e => updAq(i, { text: e.target.value })} />
          {q.type === 'short' ? <input className="auth-input" placeholder="Accepted answers, separated by | (case ignored)" value={q.answers.join('|')} onChange={e => updAq(i, { answers: e.target.value.split('|') })} />
            : q.type === 'tf' ? <div className="opt-row">{['True', 'False'].map((o, k) => <label key={o} className="opt-pick"><input type="radio" name={'aa' + i} checked={q.answer === k} onChange={() => updAq(i, { answer: k })} /> {o} is correct</label>)}</div>
            : q.options.map((o, k) => <div className="opt-row" key={k}>
              {q.type === 'multi' ? <input type="checkbox" checked={Array.isArray(q.answer) && q.answer.includes(k)} onChange={() => updAq(i, { answer: q.answer.includes(k) ? q.answer.filter((x: number) => x !== k) : [...q.answer, k] })} title="Correct" />
                : <input type="radio" name={'aa' + i} checked={q.answer === k} onChange={() => updAq(i, { answer: k })} title="Correct" />}
              <input className="auth-input" placeholder={`Option ${k + 1}`} value={o} onChange={e => updAq(i, { options: q.options.map((x, m) => m === k ? e.target.value : x) })} /></div>)}
          {(q.type === 'mcq' || q.type === 'multi') && <small>Mark the correct option{q.type === 'multi' ? 's' : ''} with the {q.type === 'multi' ? 'tick boxes' : 'radio button'}.</small>}</div>)}
        <button className="ghost-btn" onClick={() => setAq([...aq, blankAQ()])}>+ Add question</button>
        <button className="yellow-submit" onClick={() => run(async () => { await call('staff', 'POST', '/staff/assignments', { ...assignment, dueAt: localTime(assignment.dueAt), questions: aq }); setAssignment({ ...assignment, title: '', instructions: '', dueAt: '' }); setAq([blankAQ()]) }, 'Assignment published.')}>Publish assignment</button>
      </section>
      <section className="simple-panel"><h2>Assignments ({assignments.length})</h2>{assignments.length ? assignments.map(a => <div className="row-card" key={a.id}><div><b>{a.title}</b><p>{a.course} · {a.maxPoints} points · Due {displayTime(a.dueAt)}</p><button className="link-btn" onClick={() => openSubmissions(a.id)}>View submissions</button></div><button className="link-btn danger" onClick={() => confirm('Delete this assignment and all submissions?') && run(() => call('staff', 'DELETE', `/staff/assignments/${a.id}`), 'Assignment removed.')}>Remove</button></div>) : <p>No assignments yet.</p>}</section>
      {selectedAssignment && <section className="simple-panel learning-wide"><h2>Submissions</h2>{submissions.length ? submissions.map(s => {
        const values = grades[s.id] || { score: String(s.score ?? ''), feedback: s.feedback || '' }
        return <div className="q-edit" key={s.id}><b>{s.studentName} · {s.index}</b><p>{s.answer || 'File submission'}</p>{s.fileName && <button className="link-btn" onClick={() => download(s.id, s.fileName)}>Download {s.fileName}</button>}
          <label className="lbl">SCORE</label><input className="auth-input" type="number" min={0} value={values.score} onChange={e => setGrades({ ...grades, [s.id]: { ...values, score: e.target.value } })} />
          <textarea className="auth-input learning-textarea" placeholder="Feedback" value={values.feedback} onChange={e => setGrades({ ...grades, [s.id]: { ...values, feedback: e.target.value } })} />
          {s.gradedAt && <small>Last graded {displayTime(s.gradedAt)}</small>}<button className="link-btn" onClick={() => submitGrade(s)}>Save grade</button></div>
      }) : <p>No submissions yet.</p>}</section>}
    </div>}

    {tab === 'Question banks' && <div className="staff-grid">
      <section className="simple-panel"><h2>Create a question bank</h2><p>Reusable question pools you can draw from when creating assignments.</p>
        <input className="auth-input" placeholder="Bank title" value={bank.title} onChange={e => setBank({ ...bank, title: e.target.value })} />
        <input className="auth-input" placeholder="Course name" value={bank.course} onChange={e => setBank({ ...bank, course: e.target.value })} />
        <input className="auth-input" placeholder="Classes (comma-separated, blank = all students)" value={bank.className} onChange={e => setBank({ ...bank, className: e.target.value })} />
        <h3 style={{ margin: '18px 0 6px', fontSize: 14, fontWeight: 800, letterSpacing: '.8px', color: '#626262' }}>QUESTIONS</h3>
        {bank.questions.map((q, i) => <div className="q-edit" key={i}>
          <div className="opt-row"><b>Question {i + 1}</b>
            <select className="auth-input" style={{ height: 38, width: 'auto' }} value={q.type} onChange={e => setBank({ ...bank, questions: bank.questions.map((x, j) => j === i ? { ...x, type: e.target.value as AQ['type'], answer: e.target.value === 'multi' ? [] : e.target.value === 'tf' ? 0 : 0 } : x) })}><option value="mcq">Single choice</option><option value="multi">Multiple correct</option><option value="tf">True / False</option><option value="short">Short answer</option></select>
            {bank.questions.length > 1 && <button className="link-btn" onClick={() => setBank({ ...bank, questions: bank.questions.filter((_, j) => j !== i) })}>Remove</button>}</div>
          <input className="auth-input" placeholder="Question text" value={q.text} onChange={e => setBank({ ...bank, questions: bank.questions.map((x, j) => j === i ? { ...x, text: e.target.value } : x) })} />
          {q.type === 'short' ? <input className="auth-input" placeholder="Accepted answers, separated by | (case ignored)" value={q.answers.join('|')} onChange={e => setBank({ ...bank, questions: bank.questions.map((x, j) => j === i ? { ...x, answers: e.target.value.split('|') } : x) })} />
            : q.type === 'tf' ? <div className="opt-row">{['True', 'False'].map((o, k) => <label key={o} className="opt-pick"><input type="radio" name={'ba' + i} checked={q.answer === k} onChange={() => setBank({ ...bank, questions: bank.questions.map((x, j) => j === i ? { ...x, answer: k } : x) })} /> {o} is correct</label>)}</div>
            : q.options.map((o, k) => <div className="opt-row" key={k}>
              {q.type === 'multi' ? <input type="checkbox" checked={Array.isArray(q.answer) && q.answer.includes(k)} onChange={() => setBank({ ...bank, questions: bank.questions.map((x, j) => j === i ? { ...x, answer: q.answer.includes(k) ? q.answer.filter((n: number) => n !== k) : [...q.answer, k] } : x) })} title="Correct" />
                : <input type="radio" name={'ba' + i} checked={q.answer === k} onChange={() => setBank({ ...bank, questions: bank.questions.map((x, j) => j === i ? { ...x, answer: k } : x) })} title="Correct" />}
              <input className="auth-input" placeholder={`Option ${k + 1}`} value={o} onChange={e => setBank({ ...bank, questions: bank.questions.map((x, j) => j === i ? { ...x, options: x.options.map((m, mm) => mm === k ? e.target.value : m) } : x) })} /></div>)}
          {(q.type === 'mcq' || q.type === 'multi') && <small>Mark the correct option{q.type === 'multi' ? 's' : ''} with the {q.type === 'multi' ? 'tick boxes' : 'radio button'}.</small>}</div>)}
        <button className="ghost-btn" onClick={() => setBank({ ...bank, questions: [...bank.questions, blankAQ()] })}>+ Add question</button>
        <button className="yellow-submit" onClick={() => run(async () => { await call('staff', 'POST', '/staff/questionbanks', bank); setBank({ title: '', course: '', className: '', questions: [blankAQ()] }) }, 'Question bank created.')}>Create bank</button></section>
      <section className="simple-panel"><h2>Question banks ({banks.length})</h2>{banks.length ? banks.map(bk => <div className="row-card" key={bk.id}><div><b>{bk.title}</b><p>{bk.course} · {bk.questionCount || bk.questions?.length || 0} questions · {bk.className || 'All students'}</p></div><button className="link-btn danger" onClick={() => confirm('Remove this bank?') && run(() => call('staff', 'DELETE', `/staff/questionbanks/${bk.id}`), 'Bank removed.')}>Remove</button></div>) : <p>No question banks yet.</p>}</section>
    </div>}

    {tab === 'Announcements' && <div className="staff-grid">
      <section className="simple-panel"><h2>Post an announcement</h2><p>Manage announcements for your students.</p><input className="auth-input" placeholder="Title" value={announcement.title} onChange={e => setAnnouncement({ ...announcement, title: e.target.value })} />
        <textarea className="auth-input learning-textarea" placeholder="Message for learners" value={announcement.body} onChange={e => setAnnouncement({ ...announcement, body: e.target.value })} />
        <input className="auth-input" placeholder="Classes (comma-separated, blank = all students)" value={announcement.className} onChange={e => setAnnouncement({ ...announcement, className: e.target.value })} />
        <button className="yellow-submit" onClick={() => run(async () => { await call('staff', 'POST', '/staff/announcements', announcement); setAnnouncement({ ...announcement, title: '', body: '' }) }, 'Announcement posted.')}>Post announcement</button></section>
      <section className="simple-panel"><h2>Announcements ({announcements.length})</h2>{announcements.map(a => <div className="row-card" key={a.id}><div><b>{a.title}</b><p>{displayTime(a.createdAt)} · {a.className || 'All students'}</p><p>{a.body}</p></div><button className="link-btn danger" onClick={() => run(() => call('staff', 'DELETE', `/staff/announcements/${a.id}`), 'Announcement removed.')}>Remove</button></div>)}</section>
    </div>}

    {tab === 'Messages' && <section className="simple-panel"><h2>Student messages</h2><p>Manage messages for your students.</p>
      <select className="auth-input" value={selectedStudent} onChange={e => setSelectedStudent(e.target.value)}><option value="">Choose a student</option>{students.map(s => <option key={s.id} value={s.id}>{s.name} · {s.index}</option>)}</select>
      <div className="message-list">{messages.filter(m => !selectedStudent || m.studentId === selectedStudent).map(m => <article className={`message-bubble ${m.from === 'staff' ? 'outgoing' : ''}`} key={m.id}><b>{m.from === 'staff' ? 'Staff' : `${m.studentName} · ${m.index}`}{m.course ? ` · ${m.course}` : ''}</b><p>{m.body}</p><small>{displayTime(m.sentAt)}</small></article>)}</div>
      {selectedStudent && <><textarea className="auth-input learning-textarea" placeholder="Reply to this student" value={reply} onChange={e => setReply(e.target.value)} /><button className="yellow-submit" onClick={() => sendReply(selectedStudent)}>Send reply</button></>}
    </section>}

    {tab === 'Progress' && <section className="simple-panel"><h2>Student progress</h2><p>Manage progress for your students.</p>{progress.length ? <div className="learning-table-wrap"><table className="tbl"><thead><tr><th>Student</th><th>Index</th><th>Lessons</th><th>Assignments</th><th>Graded</th><th>Exam average</th></tr></thead><tbody>{progress.map(p => <tr key={p.id}><td>{p.name}</td><td>{p.index}</td><td>{p.lessonsCompleted}/{p.lessonsTotal}</td><td>{p.assignmentsSubmitted}/{p.assignmentsTotal}</td><td>{p.assignmentsGraded}</td><td>{p.examAverage == null ? '—' : `${p.examAverage}%`}</td></tr>)}</tbody></table></div> : <p>No enrolled students yet.</p>}</section>}

    {tab === 'Approvals' && <section className="simple-panel"><h2>Student registration requests ({requests.length})</h2><p>Manage approvals for your students.</p>{requests.length ? requests.map(r => <div className="row-card" key={r.id}><div><b>{r.name} · {r.index}</b><p>{r.className || 'No class specified'}{r.email ? ` · ${r.email}` : ''}{r.phone ? ` · ${r.phone}` : ''}</p><small>Requested {displayTime(r.createdAt)}</small></div><div className="row-actions"><button className="link-btn" onClick={() => run(() => call('staff', 'POST', `/staff/registration-requests/${r.id}/approve`, {}), 'Student approved. They can now sign in with their chosen code.')}>Approve</button><button className="link-btn danger" onClick={() => confirm('Reject this registration request?') && run(() => call('staff', 'DELETE', `/staff/registration-requests/${r.id}`), 'Request rejected.')}>Reject</button></div></div>) : <p>No requests awaiting approval.</p>}</section>}
  </section>
}
