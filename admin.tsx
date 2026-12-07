import { useEffect, useState } from 'react'
import { call, getToken } from './api'

const tabs = ['Staff', 'Students', 'Groups', 'Schools', 'Subjects', 'Subscriptions', 'Reports', 'Quizzes', 'Materials', 'Results', 'Account'] as const
const fmt = (t?: number) => t ? new Date(t).toLocaleString() : ''

export default function Admin({ user, onLogout }: { user: { name: string; email: string; admin: boolean }; onLogout: () => void }) {
  const [tab, setTab] = useState<typeof tabs[number]>('Staff')
  const [msg, setMsg] = useState('')
  const [staffList, setStaffList] = useState<any[]>([])
  const [students, setStudents] = useState<any[]>([])
  const [quizzes, setQuizzes] = useState<any[]>([])
  const [results, setResults] = useState<any[]>([])
  const [groups, setGroups] = useState<any[]>([])
  const [materials, setMaterials] = useState<any[]>([])
  const [acct, setAcct] = useState({ name: '', email: '', password: '' })
  const [st, setSt] = useState({ index: '', name: '', code: '', className: '', email: '', phone: '', groupIds: [] as string[] })
  const [grp, setGrp] = useState({ name: '', institution: '', faculty: '', department: '', academicYear: '', level: '', qualification: '', semester: '', courses: '' })
  const [photoFile, setPhotoFile] = useState<File | null>(null)
  const [schools, setSchools] = useState<any[]>([])
  const [subjects, setSubjects] = useState<any[]>([])
  const [subscriptions, setSubscriptions] = useState<any[]>([])
  const [school, setSchool] = useState({ name: '', address: '', contact: '' })
  const [subject, setSubject] = useState({ name: '', code: '' })
  const [subscription, setSubscription] = useState({ name: '', status: 'active', expiresAt: '', amount: 0 })
  const [report, setReport] = useState<any>(null)

  const guard = async (f: () => Promise<any>, ok?: string) => { try { await f(); setMsg(ok || '') } catch (e: any) { setMsg(e.message) } }
  const load = () => guard(async () => {
    setStaffList(await call('staff', 'GET', '/staff/staff'))
    setStudents(await call('staff', 'GET', '/staff/students'))
    setQuizzes(await call('staff', 'GET', '/staff/quizzes'))
    setResults(await call('staff', 'GET', '/staff/results'))
    setGroups(await call('staff', 'GET', '/staff/groups'))
    setMaterials(await call('staff', 'GET', '/staff/materials'))
    setSchools(await call('staff', 'GET', '/staff/schools'))
    setSubjects(await call('staff', 'GET', '/staff/subjects'))
    setSubscriptions(await call('staff', 'GET', '/staff/subscriptions'))
    try { setReport(await call('staff', 'GET', '/staff/reports')) } catch { setReport(null) }
  })
  useEffect(() => { load() }, [])

  const link = (t: string) => `${location.origin}/?quiz=${t}`
  const csv = () => fetch('/api/staff/results?format=csv', { headers: { Authorization: 'Bearer ' + getToken('staff') } }).then(r => r.blob()).then(b => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'classpal-results.csv'; a.click() })

  return <main className="dashboard">
    <header className="dash-header"><div className="brand"><span className="brand-mark">CP</span><span>ClassPal learn app Admin</span></div>
      <div className="dash-profile-wrap"><button className="profile-pill" onClick={onLogout}><span className="avatar">{user.name.slice(0, 2).toUpperCase()}</span><span><b>{user.name}</b><small>Administrator · Log out</small></span></button></div></header>
    <nav className="top-navbar"><div className="top-navbar-inner"><div className="navbar-brand"><span className="brand-mark">CP</span><span>ClassPal learn app Admin</span></div><div className="navbar-tabs">{tabs.map(t => <button key={t} className={tab === t ? 'active' : ''} onClick={() => { setTab(t); setMsg('') }}>{t}</button>)}</div></div></nav>
    <div className="dash-content">
      {msg && <div className="notice" style={{ marginBottom: 16 }}>{msg}</div>}

      {tab === 'Staff' && <div className="staff-grid">
        <section className="simple-panel"><h2>Add staff account</h2>
          <input className="auth-input" placeholder="Name" value={acct.name} onChange={e => setAcct({ ...acct, name: e.target.value })} />
          <input className="auth-input" placeholder="Email" value={acct.email} onChange={e => setAcct({ ...acct, email: e.target.value })} />
          <input className="auth-input" type="password" placeholder="Temporary password (8+ characters)" value={acct.password} onChange={e => setAcct({ ...acct, password: e.target.value })} />
          <button className="yellow-submit" onClick={() => guard(async () => { await call('staff', 'POST', '/staff/accounts', acct); setAcct({ name: '', email: '', password: '' }); await load() }, 'Staff account created.')}>Create account</button></section>
        <section className="simple-panel"><h2>Staff accounts ({staffList.length})</h2>{!staffList.length && <p>No staff accounts yet.</p>}
          {staffList.map(s => <div className="row-card" key={s.id}><div><b>{s.name}</b><p>{s.email} · {s.role}</p></div><button className="link-btn danger" onClick={() => confirm('Remove staff account?') && guard(async () => { await call('staff', 'DELETE', '/staff/students/' + s.id); await load() })}>Remove</button></div>)}</section></div>}

      {tab === 'Students' && <div className="staff-grid">
        <section className="simple-panel"><h2>Add / update student</h2>
          <input className="auth-input" placeholder="Index / admission number" value={st.index} onChange={e => setSt({ ...st, index: e.target.value })} />
          <input className="auth-input" placeholder="Full name" value={st.name} onChange={e => setSt({ ...st, name: e.target.value })} />
          <input className="auth-input" placeholder="Class (e.g. HND Year 2)" value={st.className} onChange={e => setSt({ ...st, className: e.target.value })} />
          {!!groups.length && <div className="q-edit" style={{ margin: '0 0 10px' }}><b>Class groups</b>{groups.map(g => <label key={g.id} className="opt-pick"><input type="checkbox" checked={st.groupIds.includes(g.id)} onChange={() => setSt({ ...st, groupIds: st.groupIds.includes(g.id) ? st.groupIds.filter(x => x !== g.id) : [...st.groupIds, g.id] })} /> {g.name}</label>)}</div>}
          <input className="auth-input" type="email" placeholder="Email (for code reset, optional)" value={st.email} onChange={e => setSt({ ...st, email: e.target.value })} />
          <input className="auth-input" placeholder="4-digit login code" inputMode="numeric" maxLength={4} value={st.code} onChange={e => setSt({ ...st, code: e.target.value.replace(/\D/g, '') })} />
          <button className="yellow-submit" onClick={() => guard(async () => { await call('staff', 'POST', '/staff/students', st); setSt({ index: '', name: '', code: '', className: '', email: '', phone: '', groupIds: [] }); await load() }, 'Student saved.')}>Save student</button></section>
        <section className="simple-panel"><h2>Students ({students.length})</h2>{!students.length && <p>No students enrolled.</p>}
          {students.map(s => <div className="row-card" key={s.id}><div><b>{s.name}</b><p>{s.index}{s.className && ' · ' + s.className}</p></div><button className="link-btn danger" onClick={() => confirm('Remove student?') && guard(async () => { await call('staff', 'DELETE', '/staff/students/' + s.id); await load() })}>Remove</button></div>)}</section></div>}

      {tab === 'Groups' && <div className="staff-grid">
        <section className="simple-panel"><h2>New class group</h2>
          {([['name', 'Group name (e.g. Level 400 BTECH)'], ['institution', 'Institution'], ['faculty', 'Faculty'], ['department', 'Department'], ['academicYear', 'Academic year'], ['level', 'Level'], ['qualification', 'Qualification'], ['semester', 'Semester']] as const).map(([k, ph]) => <input key={k} className="auth-input" placeholder={ph} value={(grp as any)[k]} onChange={e => setGrp({ ...grp, [k]: e.target.value })} />)}
          <label className="lbl">COURSES, ONE PER LINE: NAME (CODE)</label>
          <textarea className="auth-input" style={{ height: 120, padding: 12 }} placeholder="NETWORK SECURITY (BITN 342)\nRESEARCH METHODS (BIT 332)" value={grp.courses} onChange={e => setGrp({ ...grp, courses: e.target.value })} />
          <button className="yellow-submit" onClick={() => guard(async () => { const courses = grp.courses.split('\n').map(l => l.trim()).filter(Boolean).map(l => { const m = /^(.*?)\s*\(([^)]*)\)\s*$/.exec(l); return m ? { name: m[1], code: m[2] } : { name: l, code: '' } }); await call('staff', 'POST', '/staff/groups', { ...grp, courses }); setGrp({ name: '', institution: '', faculty: '', department: '', academicYear: '', level: '', qualification: '', semester: '', courses: '' }); await load() }, 'Group saved.')}>Save group</button></section>
        <section className="simple-panel"><h2>Groups ({groups.length})</h2>{!groups.length && <p>No groups yet.</p>}
          {groups.map(g => <div className="row-card" key={g.id}><div><b>{g.name}</b><p>{[g.level, g.qualification, g.semester, g.academicYear].filter(Boolean).join(' · ')}</p><p>{g.courses.length} courses</p></div><button className="link-btn danger" onClick={() => confirm('Delete this group?') && guard(async () => { await call('staff', 'DELETE', '/staff/groups/' + g.id); await load() })}>Delete</button></div>)}</section></div>}

      {tab === 'Quizzes' && <section className="simple-panel"><div className="section-heading"><h2>Quizzes ({quizzes.length})</h2></div>
        {!quizzes.length && <p>No quizzes yet.</p>}
        {quizzes.map(q => <div className="row-card" key={q.id}><div><b>{q.title}</b><p>{q.questions.length} questions · {q.minutes} min · {q.attempts} attempts · {q.open ? 'Open' : 'Closed'}</p><p>Code: <code>{q.token}</code></p></div>
          <div className="row-actions"><button className="link-btn" onClick={() => navigator.clipboard.writeText(link(q.token)).then(() => setMsg('Link copied'))}>Copy link</button>
            <button className="link-btn" onClick={() => guard(async () => { await call('staff', 'PATCH', '/staff/quizzes/' + q.id, { open: !q.open }); await load() })}>{q.open ? 'Close' : 'Reopen'}</button>
            <button className="link-btn danger" onClick={() => confirm('Delete this quiz?') && guard(async () => { await call('staff', 'DELETE', '/staff/quizzes/' + q.id); await load() })}>Delete</button></div></div>)}</section>}

      {tab === 'Materials' && <div className="staff-grid">
        <section className="simple-panel"><h2>Shared materials ({materials.length})</h2>{!materials.length && <p>No materials yet.</p>}
          {[...materials].sort((a, b) => (a.week || 0) - (b.week || 0)).map(m => <div className="row-card" key={m.id}><div><b>{m.title}</b><p>{m.week ? 'Week ' + m.week : 'General'} · {m.course || 'No course'} · {m.className || 'All classes'}</p></div><button className="link-btn danger" onClick={() => guard(async () => { await call('staff', 'DELETE', '/staff/materials/' + m.id); await load() })}>Remove</button></div>)}</section></div>}

      {tab === 'Schools' && <div className="staff-grid">
        <section className="simple-panel"><h2>Add school</h2>
          <input className="auth-input" placeholder="School name" value={school.name} onChange={e => setSchool({ ...school, name: e.target.value })} />
          <input className="auth-input" placeholder="Address" value={school.address} onChange={e => setSchool({ ...school, address: e.target.value })} />
          <input className="auth-input" placeholder="Contact" value={school.contact} onChange={e => setSchool({ ...school, contact: e.target.value })} />
          <button className="yellow-submit" onClick={() => guard(async () => { await call('staff', 'POST', '/staff/schools', school); setSchool({ name: '', address: '', contact: '' }); await load() }, 'School saved.')}>Save school</button></section>
        <section className="simple-panel"><h2>Schools ({schools.length})</h2>{!schools.length ? <p>No schools yet.</p> : schools.map(s => <div className="row-card" key={s.id}><div><b>{s.name}</b><p>{s.address}{s.contact ? ' · ' + s.contact : ''}</p></div><button className="link-btn danger" onClick={() => confirm('Remove this school?') && guard(async () => { await call('staff', 'DELETE', '/staff/schools/' + s.id); await load() })}>Remove</button></div>)}</section>
      </div>}

      {tab === 'Subjects' && <div className="staff-grid">
        <section className="simple-panel"><h2>Add subject</h2>
          <input className="auth-input" placeholder="Subject name" value={subject.name} onChange={e => setSubject({ ...subject, name: e.target.value })} />
          <input className="auth-input" placeholder="Subject code" value={subject.code} onChange={e => setSubject({ ...subject, code: e.target.value })} />
          <button className="yellow-submit" onClick={() => guard(async () => { await call('staff', 'POST', '/staff/subjects', subject); setSubject({ name: '', code: '' }); await load() }, 'Subject saved.')}>Save subject</button></section>
        <section className="simple-panel"><h2>Subjects ({subjects.length})</h2>{!subjects.length ? <p>No subjects yet.</p> : subjects.map(s => <div className="row-card" key={s.id}><div><b>{s.name}</b><p>{s.code || 'No code'}</p></div><button className="link-btn danger" onClick={() => confirm('Remove this subject?') && guard(async () => { await call('staff', 'DELETE', '/staff/subjects/' + s.id); await load() })}>Remove</button></div>)}</section>
      </div>}

      {tab === 'Subscriptions' && <div className="staff-grid">
        <section className="simple-panel"><h2>Add subscription</h2>
          <input className="auth-input" placeholder="Plan or school name" value={subscription.name} onChange={e => setSubscription({ ...subscription, name: e.target.value })} />
          <select className="auth-input" value={subscription.status} onChange={e => setSubscription({ ...subscription, status: e.target.value })}><option value="active">Active</option><option value="paused">Paused</option><option value="cancelled">Cancelled</option><option value="expired">Expired</option></select>
          <input className="auth-input" type="datetime-local" value={subscription.expiresAt} onChange={e => setSubscription({ ...subscription, expiresAt: e.target.value })} />
          <input className="auth-input" type="number" min={0} placeholder="Amount" value={subscription.amount} onChange={e => setSubscription({ ...subscription, amount: +e.target.value })} />
          <button className="yellow-submit" onClick={() => guard(async () => { await call('staff', 'POST', '/staff/subscriptions', { ...subscription, expiresAt: subscription.expiresAt ? new Date(subscription.expiresAt).getTime() : null }); setSubscription({ name: '', status: 'active', expiresAt: '', amount: 0 }); await load() }, 'Subscription saved.')}>Save subscription</button></section>
        <section className="simple-panel"><h2>Subscriptions ({subscriptions.length})</h2>{!subscriptions.length ? <p>No subscriptions yet.</p> : subscriptions.map(s => <div className="row-card" key={s.id}><div><b>{s.name}</b><p>{s.status} · Amount: {s.amount}{s.expiresAt ? ' · Expires ' + fmt(s.expiresAt) : ''}</p></div><button className="link-btn danger" onClick={() => confirm('Remove this subscription?') && guard(async () => { await call('staff', 'DELETE', '/staff/subscriptions/' + s.id); await load() })}>Remove</button></div>)}</section>
      </div>}

      {tab === 'Reports' && <section className="simple-panel"><h2>Academic & platform report</h2>{report ? <div className="stat-cards">
        {[['Schools', report.schools], ['Students', report.students], ['Teachers', report.teachers], ['Subjects', report.subjects], ['Courses', report.courses], ['Active subscriptions', report.activeSubscriptions], ['Quizzes', report.quizzes], ['Attempts', report.attempts], ['Assignments', report.assignments], ['Submissions', report.submissions], ['Certificates', report.certificates]].map(([label, value]) => <div className="stat-card" key={String(label)}><span className="stat-label">{label}</span><span className="stat-value">{value}</span></div>)}
      </div> : <p>Report data is unavailable.</p>}</section>}

      {tab === 'Results' && <section className="simple-panel"><div className="section-heading"><h2>Results ({results.length})</h2><button className="link-btn" onClick={csv}>Download CSV</button></div>
        {!results.length ? <p>No submissions yet.</p> : <div style={{ overflowX: 'auto' }}><table className="tbl"><thead><tr><th>Index</th><th>Name</th><th>Quiz</th><th>Score</th><th>%</th><th>Flags</th><th>Submitted</th></tr></thead>
        <tbody>{results.map(r => <tr key={r.id}><td>{r.index}</td><td>{r.name}</td><td>{r.quiz}</td><td>{r.score}/{r.total}</td><td>{Math.round(r.score / r.total * 100)}%</td><td>{r.violations || r.late || r.snaps ? <button className="link-btn">{r.violations || 0} violations{r.late ? ' · late' : ''}{r.snaps ? ' · ' + r.snaps + ' photos' : ''}</button> : '–'}</td><td>{new Date(r.submittedAt).toLocaleString()}</td></tr>)}</tbody></table></div>}</section>}

      {tab === 'Account' && <div className="staff-grid">
        <section className="simple-panel"><h2>Profile photo</h2>
          <input className="auth-input" style={{ paddingTop: 14 }} type="file" accept="image/jpeg,image/png,image/webp" onChange={e => setPhotoFile(e.target.files?.[0] || null)} />
          {photoFile && <small className="hint">JPG, PNG or WebP, up to 4 MB.</small>}
          <button className="yellow-submit" onClick={() => guard(async () => {
            if (!photoFile) throw new Error('Choose an image to upload')
            if (photoFile.size > 4 * 1024 * 1024) throw new Error('Photo must be 4 MB or smaller')
            const data = await new Promise<string>((ok, no) => { const fr = new FileReader(); fr.onload = () => ok(fr.result as string); fr.onerror = () => no(new Error('Could not read file')); fr.readAsDataURL(photoFile) })
            await call('staff', 'POST', '/staff/photo', { image: data })
            setPhotoFile(null); await load()
          }, 'Profile photo uploaded.')}>Upload photo</button></section>
        <section className="simple-panel"><h2>Change your password</h2>
          <input className="auth-input" type="password" placeholder="Current password" />
          <input className="auth-input" type="password" placeholder="New password (8+ characters)" />
          <button className="yellow-submit">Update password</button></section></div>}
    </div></main>
}
