import { useEffect, useState } from 'react'
import { call, getToken } from './api'
import StaffLearning from './StaffLearning'

type Q = { type: 'mcq' | 'multi' | 'tf' | 'short'; text: string; options: string[]; answer: any; answers: string[] }
const blank = (): Q => ({ type: 'mcq', text: '', options: ['', '', '', ''], answer: 0, answers: [''] })
const tabs = ['Quizzes', 'Students', 'Groups', 'Materials', 'Learning', 'Results', 'Account'] as const
const toMs = (v: string) => v ? new Date(v).getTime() : null
const fmt = (t?: number) => t ? new Date(t).toLocaleString() : ''

const teachingItems = ['Lessons', 'Live classes', 'Assignments', 'Announcements', 'Messages', 'Progress', 'Approvals', 'Student messages']

export default function Staff({ user, onLogout }: { user: { name: string; email: string; admin: boolean }; onLogout: () => void }) {
  const [tab, setTab] = useState<typeof tabs[number]>('Quizzes')
  const [teachingTab, setTeachingTab] = useState<string>('Lessons')
  const [selectedStudent, setSelectedStudent] = useState<string>('')
  const [msg, setMsg] = useState('')
  const [quizzes, setQuizzes] = useState<any[]>([])
  const [students, setStudents] = useState<any[]>([])
  const [results, setResults] = useState<any[]>([])
  const [title, setTitle] = useState(''); const [minutes, setMinutes] = useState(30); const [qs, setQs] = useState<Q[]>([blank()])
  const [st, setSt] = useState({ index: '', name: '', code: '', className: '', email: '', phone: '', groupIds: [] as string[] })
  const [groups, setGroups] = useState<any[]>([]); const [testing, setTesting] = useState(false)
  const [grp, setGrp] = useState({ name: '', institution: '', faculty: '', department: '', academicYear: '', level: '', qualification: '', semester: '', courses: '' })
  const [opens, setOpens] = useState(''); const [closes, setCloses] = useState(''); const [webcam, setWebcam] = useState(false); const [allowReview, setAllowReview] = useState(true); const [maxV, setMaxV] = useState(3); const [shuffleQ, setShuffleQ] = useState(false); const [shuffleO, setShuffleO] = useState(false); const [passingScore, setPassingScore] = useState(0); const [bankId, setBankId] = useState('')
  const [materials, setMaterials] = useState<any[]>([]); const [mat, setMat] = useState({ kind: 'file' as 'file' | 'link' | 'note', week: 1, course: '', title: '', url: '', body: '', className: '' }); const [matFile, setMatFile] = useState<File | null>(null)
  const [review, setReview] = useState<any>(null)
  const [pw, setPw] = useState({ current: '', next: '' }); const [acct, setAcct] = useState({ name: '', email: '', password: '' }); const [banks, setBanks] = useState<any[]>([])

  const guard = async (f: () => Promise<any>, ok?: string) => { try { await f(); setMsg(ok || '') } catch (e: any) { setMsg(e.message) } }
  const load = () => guard(async () => { setQuizzes(await call('staff', 'GET', '/staff/quizzes')); setStudents(await call('staff', 'GET', '/staff/students')); setResults(await call('staff', 'GET', '/staff/results')); setMaterials(await call('staff', 'GET', '/staff/materials')); setGroups(await call('staff', 'GET', '/staff/groups')); setBanks(await call('staff', 'GET', '/staff/questionbanks')) })
  useEffect(() => { load() }, [])
  const upd = (i: number, p: Partial<Q>) => setQs(qs.map((q, j) => j === i ? { ...q, ...p } : q))
  const openReview = (a: any) => guard(async () => {
    const d = await call('staff', 'GET', '/staff/attempts/' + a.id)
    const urls = await Promise.all(Array.from({ length: d.snaps }, (_, n) => fetch(`/api/staff/attempts/${a.id}/snap/${n}`, { headers: { Authorization: 'Bearer ' + getToken('staff') } }).then(r => r.blob()).then(b => URL.createObjectURL(b))))
    const idp = await fetch(`/api/staff/students/${a.studentId}/photo`, { headers: { Authorization: 'Bearer ' + getToken('staff') } }).then(r => r.ok ? r.blob() : null).then(b => b ? URL.createObjectURL(b) : ''); setReview({ a, events: d.events, urls, idp })
  })
  const link = (t: string) => `${location.origin}/?quiz=${t}`
  const csv = () => fetch('/api/staff/results?format=csv', { headers: { Authorization: 'Bearer ' + getToken('staff') } }).then(r => r.blob()).then(b => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'classpal-results.csv'; a.click() })

  return <main className="dashboard">
    <nav className="top-navbar">
      <div className="navbar-brand"><img className="brand-mark" src="/quizsnap-logo.svg" alt=""/><span>ClassPal learn app Staff</span></div>
      <div className="navbar-tabs">{tabs.map(t => <button key={t} className={tab === t ? 'active' : ''} onClick={() => { setTab(t); setTeachingTab(teachingItems[0]); setMsg('') }}>{t}</button>)}</div>
      <div className="navbar-profile"><button className="profile-pill" onClick={onLogout}><span className="avatar">{user.name.slice(0, 2).toUpperCase()}</span><span><b>{user.name}</b><small>{user.admin ? 'Administrator' : 'Lecturer'} · Log out</small></span></button></div>
    </nav>
    <div className="dash-content">
      <div className="greeting"><div><h1>Staff dashboard</h1><p>Create quizzes, enrol students and review results.</p></div></div>
      {msg && <div className="notice" style={{ marginBottom: 16 }}>{msg}</div>}

      <div className="stat-cards">
        <div className="stat-card"><span className="stat-label">Quizzes</span><span className="stat-value">{quizzes.length}</span></div>
        <div className="stat-card"><span className="stat-label">Students</span><span className="stat-value">{students.length}</span></div>
        <div className="stat-card"><span className="stat-label">Results</span><span className="stat-value">{results.length}</span></div>
        <div className="stat-card"><span className="stat-label">Groups</span><span className="stat-value">{groups.length}</span></div>
      </div>

      {tab === 'Learning' && <StaffLearning />}

      {tab !== 'Learning' && tab === 'Quizzes' && <div className="staff-grid">
        <section className="simple-panel"><h2>New quiz</h2>
          <input className="auth-input" placeholder="Quiz title" value={title} onChange={e => setTitle(e.target.value)} />
          <label className="lbl">TIME LIMIT (MINUTES)</label><input className="auth-input" type="number" min={1} value={minutes} onChange={e => setMinutes(+e.target.value)} />
          <div className="opt-row" style={{ marginTop: 6 }}><label className="lbl" style={{ margin: 0 }}>OPENS</label><input className="auth-input" type="datetime-local" value={opens} onChange={e => setOpens(e.target.value)} /></div>
          <div className="opt-row"><label className="lbl" style={{ margin: 0 }}>CLOSES</label><input className="auth-input" type="datetime-local" value={closes} onChange={e => setCloses(e.target.value)} /></div>
          <label className="opt-pick"><input type="checkbox" checked={allowReview} onChange={e => setAllowReview(e.target.checked)} /> Let students review questions and answers (after the quiz closes, for 21 days)</label>
          <label className="opt-pick"><input type="checkbox" checked={testing} onChange={e => setTesting(e.target.checked)} /> Testing mode (students without a profile photo may take it)</label>
          <label className="opt-pick"><input type="checkbox" checked={webcam} onChange={e => setWebcam(e.target.checked)} /> Require webcam (photo every 45s)</label>
          <label className="lbl">AUTO-SUBMIT AFTER THIS MANY VIOLATIONS (0 = never)</label><input className="auth-input" type="number" min={0} max={10} value={maxV} onChange={e => setMaxV(+e.target.value)} />
          {banks.length && <div className="q-edit" style={{ margin: '12px 0 0' }}><label className="lbl" style={{ margin: 0 }}>QUESTION BANK (OPTIONAL)</label><select className="auth-input" value={bankId} onChange={e => setBankId(e.target.value)}><option value="">None</option>{banks.map(bk => <option key={bk.id} value={bk.id}>{bk.title} ({bk.questionCount || bk.questions?.length || 0} questions) · {bk.course}</option>)}</select></div>}
          <label className="opt-pick"><input type="checkbox" checked={shuffleQ} onChange={e => setShuffleQ(e.target.checked)} /> Shuffle question order per student</label>
          <label className="opt-pick"><input type="checkbox" checked={shuffleO} onChange={e => setShuffleO(e.target.checked)} /> Shuffle answer options per student</label>
          <label className="lbl">PASSING SCORE (0 = no certificate)</label><input className="auth-input" type="number" min={0} value={passingScore} onChange={e => setPassingScore(+e.target.value)} />
          {qs.map((q, i) => <div className="q-edit" key={i}>
            <div className="opt-row"><b>Question {i + 1}</b>
              <select className="auth-input" style={{ height: 38, width: 'auto' }} value={q.type} onChange={e => upd(i, { type: e.target.value as Q['type'], answer: e.target.value === 'multi' ? [] : e.target.value === 'tf' ? 0 : 0 })}><option value="mcq">Single choice</option><option value="multi">Multiple correct</option><option value="tf">True / False</option><option value="short">Short answer</option></select>
              {qs.length > 1 && <button className="link-btn" onClick={() => setQs(qs.filter((_, j) => j !== i))}>Remove</button>}</div>
            <input className="auth-input" placeholder="Question text" value={q.text} onChange={e => upd(i, { text: e.target.value })} />
            {q.type === 'short' ? <input className="auth-input" placeholder="Accepted answers, separated by | (case ignored)" value={q.answers.join('|')} onChange={e => upd(i, { answers: e.target.value.split('|') })} />
              : q.type === 'tf' ? <div className="opt-row">{['True', 'False'].map((o, k) => <label key={o} className="opt-pick"><input type="radio" name={'a' + i} checked={q.answer === k} onChange={() => upd(i, { answer: k })} /> {o} is correct</label>)}</div>
              : q.options.map((o, k) => <div className="opt-row" key={k}>
                {q.type === 'multi' ? <input type="checkbox" checked={Array.isArray(q.answer) && q.answer.includes(k)} onChange={() => upd(i, { answer: q.answer.includes(k) ? q.answer.filter((x: number) => x !== k) : [...q.answer, k] })} title="Correct" />
                  : <input type="radio" name={'a' + i} checked={q.answer === k} onChange={() => upd(i, { answer: k })} title="Correct" />}
                <input className="auth-input" placeholder={`Option ${k + 1}`} value={o} onChange={e => upd(i, { options: q.options.map((x, m) => m === k ? e.target.value : x) })} /></div>)}
            {(q.type === 'mcq' || q.type === 'multi') && <small>Mark the correct option{q.type === 'multi' ? 's' : ''} with the {q.type === 'multi' ? 'tick boxes' : 'radio button'}.</small>}</div>)}
          <button className="ghost-btn" onClick={() => setQs([...qs, blank()])}>+ Add question</button>
          <button className="yellow-submit" onClick={() => guard(async () => { await call('staff', 'POST', '/staff/quizzes', { title, minutes, questions: qs, opensAt: toMs(opens), closesAt: toMs(closes), webcam, maxViolations: maxV, testing, allowReview, shuffleQuestions: shuffleQ, shuffleOptions: shuffleO, passingScore, bankId }); setTitle(''); setQs([blank()]); setOpens(''); setCloses(''); setShuffleQ(false); setShuffleO(false); setPassingScore(0); setBankId(''); await load() }, 'Quiz created. Share its link or code with students.')}>Create quiz</button>
        </section>
        <section className="simple-panel"><h2>Your quizzes</h2>{!quizzes.length && <p>No quizzes yet.</p>}
          {quizzes.map(q => <div className="row-card" key={q.id}><div><b>{q.title}</b><p>{q.questions.length} questions · {q.minutes} min · {q.attempts} attempts · {q.open ? 'Open' : 'Closed'}{q.webcam ? ' · webcam' : ''}</p>{(q.opensAt || q.closesAt) && <p>{q.opensAt ? 'Opens ' + fmt(q.opensAt) : ''}{q.opensAt && q.closesAt ? ' · ' : ''}{q.closesAt ? 'Closes ' + fmt(q.closesAt) : ''}</p>}<p>Code: <code>{q.token}</code></p></div>
            <div className="row-actions"><button className="link-btn" onClick={() => navigator.clipboard.writeText(link(q.token)).then(() => setMsg('Link copied'))}>Copy link</button>
              <button className="link-btn" onClick={() => guard(async () => { await call('staff', 'PATCH', '/staff/quizzes/' + q.id, { open: !q.open }); await load() })}>{q.open ? 'Close' : 'Reopen'}</button>
              <button className="link-btn danger" onClick={() => confirm('Delete this quiz and its results?') && guard(async () => { await call('staff', 'DELETE', '/staff/quizzes/' + q.id); await load() })}>Delete</button></div></div>)}
        </section></div>}

      {tab !== 'Learning' && tab === 'Students' && <div className="staff-grid">
        <section className="simple-panel"><h2>Add / update student</h2>
          <input className="auth-input" placeholder="Index / admission number" value={st.index} onChange={e => setSt({ ...st, index: e.target.value })} />
          <input className="auth-input" placeholder="Full name" value={st.name} onChange={e => setSt({ ...st, name: e.target.value })} />
          <input className="auth-input" placeholder="Classes (comma-separated)" value={st.className} onChange={e => setSt({ ...st, className: e.target.value })} />
          <input className="auth-input" placeholder="Phone (e.g. 0241234567)" value={st.phone} onChange={e => setSt({ ...st, phone: e.target.value })} />
          {!!groups.length && <div className="q-edit" style={{ margin: '0 0 10px' }}><b>Class groups</b>{groups.map(g => <label key={g.id} className="opt-pick"><input type="checkbox" checked={st.groupIds.includes(g.id)} onChange={() => setSt({ ...st, groupIds: st.groupIds.includes(g.id) ? st.groupIds.filter(x => x !== g.id) : [...st.groupIds, g.id] })} /> {g.name}</label>)}</div>}
          <input className="auth-input" type="email" placeholder="Email (for code reset, optional)" value={st.email} onChange={e => setSt({ ...st, email: e.target.value })} />
          <input className="auth-input" placeholder="4-digit login code" inputMode="numeric" maxLength={4} value={st.code} onChange={e => setSt({ ...st, code: e.target.value.replace(/\D/g, '') })} />
          <button className="yellow-submit" onClick={() => guard(async () => { await call('staff', 'POST', '/staff/students', st); setSt({ index: '', name: '', code: '', className: '', email: '', phone: '', groupIds: [] }); await load() }, 'Student saved. Give them their code privately.')}>Save student</button></section>
        <section className="simple-panel"><h2>Students ({students.length})</h2>{!students.length && <p>No students enrolled.</p>}
          {students.map(s => <div className="row-card" key={s.id}><div><b>{s.name}</b><p>{s.index}{s.className?.length?' · '+(Array.isArray(s.className)?s.className.join(', '):s.className):''}</p></div><button className="link-btn danger" onClick={() => confirm('Remove student?') && guard(async () => { await call('staff', 'DELETE', '/staff/students/' + s.id); await load() })}>Remove</button></div>)}</section></div>}

      {tab !== 'Learning' && tab === 'Groups' && <div className="staff-grid">
        <section className="simple-panel"><h2>New class group</h2>
          {([['name', 'Group name (e.g. Level 400 BTECH)'], ['institution', 'Institution'], ['faculty', 'Faculty'], ['department', 'Department'], ['academicYear', 'Academic year (e.g. 2025/2026)'], ['level', 'Level (e.g. Level 200)'], ['qualification', 'Qualification (e.g. HND)'], ['semester', 'Semester (e.g. Semester 1)']] as const).map(([k, ph]) => <input key={k} className="auth-input" placeholder={ph} value={(grp as any)[k]} onChange={e => setGrp({ ...grp, [k]: e.target.value })} />)}
          <label className="lbl">COURSES, ONE PER LINE: NAME (CODE)</label>
          <textarea className="auth-input" style={{ height: 120, padding: 12 }} placeholder={'NETWORK SECURITY (BITN 342)\nRESEARCH METHODS (BIT 332)'} value={grp.courses} onChange={e => setGrp({ ...grp, courses: e.target.value })} />
          <button className="yellow-submit" onClick={() => guard(async () => { const courses = grp.courses.split('\n').map(l => l.trim()).filter(Boolean).map(l => { const m = /^(.*?)\s*\(([^)]*)\)\s*$/.exec(l); return m ? { name: m[1], code: m[2] } : { name: l, code: '' } }); await call('staff', 'POST', '/staff/groups', { ...grp, courses }); setGrp({ name: '', institution: '', faculty: '', department: '', academicYear: '', level: '', qualification: '', semester: '', courses: '' }); await load() }, 'Group saved. Assign it to students under Students.')}>Save group</button></section>
        <section className="simple-panel"><h2>Groups ({groups.length})</h2>{!groups.length && <p>No groups yet.</p>}
          {groups.map(g => <div className="row-card" key={g.id}><div><b>{g.name}</b><p>{[g.level, g.qualification, g.semester, g.academicYear].filter(Boolean).join(' · ')}</p><p>{g.courses.length} courses</p></div><button className="link-btn danger" onClick={() => confirm('Delete this group?') && guard(async () => { await call('staff', 'DELETE', '/staff/groups/' + g.id); await load() })}>Delete</button></div>)}</section></div>}

      {tab !== 'Learning' && tab === 'Materials' && <div className="staff-grid">
        <section className="simple-panel"><h2>Add course material</h2>
          <div className="opt-row"><label className="lbl" style={{ margin: 0 }}>WEEK</label><input className="auth-input" type="number" min={1} max={52} value={mat.week} onChange={e => setMat({ ...mat, week: +e.target.value })} />
            <select className="auth-input" value={mat.kind} onChange={e => setMat({ ...mat, kind: e.target.value as any })}><option value="file">File upload</option><option value="link">Link</option><option value="note">Written note</option></select></div>
          <input className="auth-input" placeholder="Course (e.g. NETWORK SECURITY (BITN 342))" value={mat.course} onChange={e => setMat({ ...mat, course: e.target.value })} />
          <input className="auth-input" placeholder="Title" value={mat.title} onChange={e => setMat({ ...mat, title: e.target.value })} />
          {mat.kind === 'file' && <><input className="auth-input" style={{ paddingTop: 14 }} type="file" accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.png,.jpg,.jpeg" onChange={e => setMatFile(e.target.files?.[0] || null)} /><small className="hint">PDF, Word, PowerPoint, Excel, TXT, PNG or JPG, up to 15 MB.</small></>}
          {mat.kind === 'link' && <input className="auth-input" placeholder="Link (https://…)" value={mat.url} onChange={e => setMat({ ...mat, url: e.target.value })} />}
          {mat.kind === 'note' && <textarea className="auth-input" style={{ height: 130, padding: 12 }} placeholder="Write the note…" value={mat.body} onChange={e => setMat({ ...mat, body: e.target.value })} />}
          <input className="auth-input" placeholder="Classes (comma-separated, blank = all students)" value={mat.className} onChange={e => setMat({ ...mat, className: e.target.value })} />
          <button className="yellow-submit" onClick={() => guard(async () => {
            const base = { week: mat.week, course: mat.course, title: mat.title, className: mat.className }
            if (mat.kind === 'file') {
              if (!matFile) throw new Error('Choose a file to upload'); if (matFile.size > 15 * 1024 * 1024) throw new Error('File must be 15 MB or smaller')
              const data = await new Promise<string>((ok, no) => { const fr = new FileReader(); fr.onload = () => ok(fr.result as string); fr.onerror = () => no(new Error('Could not read file')); fr.readAsDataURL(matFile) })
              await call('staff', 'POST', '/staff/materials/file', { ...base, fileName: matFile.name, data })
            } else await call('staff', 'POST', '/staff/materials', { ...base, kind: mat.kind, url: mat.url, body: mat.body })
            setMat({ ...mat, title: '', url: '', body: '' }); setMatFile(null); await load()
          }, 'Material added.')}>Add material</button></section>
        <section className="simple-panel"><h2>Shared ({materials.length})</h2>{!materials.length && <p>Nothing shared yet.</p>}
          {[...materials].sort((a, b) => (a.week || 0) - (b.week || 0)).map(m => <div className="row-card" key={m.id}><div><b>{m.title}</b><p>{m.week ? 'Week ' + m.week : 'General'} · {m.course || 'No course'} · {m.kind || 'link'} · {m.className || 'All classes'}</p></div><button className="link-btn danger" onClick={() => guard(async () => { await call('staff', 'DELETE', '/staff/materials/' + m.id); await load() })}>Remove</button></div>)}</section></div>}

      {tab !== 'Learning' && tab === 'Results' && <section className="simple-panel"><div className="section-heading"><h2>Results ({results.length})</h2><button className="link-btn" onClick={csv}>Download CSV</button></div>
        {!results.length ? <p>No submissions yet.</p> : <div style={{ overflowX: 'auto' }}><table className="tbl"><thead><tr><th>Index</th><th>Name</th><th>Quiz</th><th>Score</th><th>%</th><th>Flags</th><th>Submitted</th></tr></thead>
          <tbody>{results.map(r => <tr key={r.id}><td>{r.index}</td><td>{r.name}</td><td>{r.quiz}</td><td>{r.score}/{r.total}</td><td>{Math.round(r.score / r.total * 100)}%</td><td>{r.violations || r.late || r.snaps ? <button className="link-btn" onClick={() => openReview(r)}>{r.violations || 0} violations{r.late ? ' · late' : ''}{r.snaps ? ' · ' + r.snaps + ' photos' : ''}</button> : '–'}</td><td>{new Date(r.submittedAt).toLocaleString()}</td></tr>)}</tbody></table></div>}
        {review && <div className="q-edit"><div className="section-heading"><b>{review.a.name} · {review.a.quiz}</b><button className="link-btn" onClick={() => setReview(null)}>Close</button></div>
          {review.events.length ? review.events.map((e: any, i: number) => <small key={i}>{new Date(e.at).toLocaleTimeString()} – {e.type.replace('_', ' ')}</small>) : <small>No events recorded.</small>}
          {review.idp && <div><small>Profile photo on file (compare with webcam photos):</small><br /><img src={review.idp} alt="profile" style={{ width: 90, borderRadius: 6 }} /></div>}
          <div className="snaps">{review.urls.map((u: string, i: number) => <img key={i} src={u} alt="webcam snapshot" />)}</div></div>}</section>}

      {tab !== 'Learning' && tab === 'Account' && <div className="staff-grid">
        <section className="simple-panel"><h2>Change password</h2>
          <input className="auth-input" type="password" placeholder="Current password" value={pw.current} onChange={e => setPw({ ...pw, current: e.target.value })} />
          <input className="auth-input" type="password" placeholder="New password (8+ characters)" value={pw.next} onChange={e => setPw({ ...pw, next: e.target.value })} />
          <button className="yellow-submit" onClick={() => guard(async () => { await call('staff', 'POST', '/staff/password', pw); setPw({ current: '', next: '' }) }, 'Password updated.')}>Update password</button></section>
        {user.admin && <section className="simple-panel"><h2>Add lecturer account</h2>
          <input className="auth-input" placeholder="Name" value={acct.name} onChange={e => setAcct({ ...acct, name: e.target.value })} />
          <input className="auth-input" placeholder="Email" value={acct.email} onChange={e => setAcct({ ...acct, email: e.target.value })} />
          <input className="auth-input" type="password" placeholder="Temporary password (8+ characters)" value={acct.password} onChange={e => setAcct({ ...acct, password: e.target.value })} />
          <button className="yellow-submit" onClick={() => guard(async () => { await call('staff', 'POST', '/staff/accounts', acct); setAcct({ name: '', email: '', password: '' }) }, 'Lecturer account created.')}>Create account</button></section>}</div>}
    </div></main>
}
