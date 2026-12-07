import { useEffect, useRef, useState } from 'react'
import { call, getToken } from './api'

export default function Profile({ onLogout, onName }: { onLogout: () => void; onName: (n: string) => void }) {
  const [p, setP] = useState<any>(null); const [name, setName] = useState(''); const [msg, setMsg] = useState(''); const [photo, setPhoto] = useState('')
  const file = useRef<HTMLInputElement>(null)
  const loadPhoto = () => fetch('/api/student/photo', { headers: { Authorization: 'Bearer ' + getToken('student') } }).then(r => r.ok ? r.blob() : null).then(b => setPhoto(b ? URL.createObjectURL(b) : ''))
  useEffect(() => { call('student', 'GET', '/student/profile').then(d => { setP(d); setName(d.preferredName); if (d.hasPhoto) loadPhoto() }).catch(e => setMsg(e.message)) }, [])
  const save = async () => { try { const d = await call('student', 'PUT', '/student/profile', { preferredName: name }); onName(d.name); setMsg('Profile updated.') } catch (e: any) { setMsg(e.message) } }
  const upload = (f?: File) => {
    if (!f) return
    if (!/^image\/(jpeg|png|webp)$/.test(f.type)) return setMsg('Use a JPG, PNG or WebP image.')
    if (f.size > 4 * 1024 * 1024) return setMsg('Photo must be 4 MB or smaller.')
    const fr = new FileReader()
    fr.onload = async () => { try { await call('student', 'POST', '/student/photo', { image: fr.result }); setMsg('Photo saved.'); setP({ ...p, hasPhoto: true }); loadPhoto() } catch (e: any) { setMsg(e.message) } }
    fr.readAsDataURL(f)
  }
  if (!p) return <section className="simple-panel"><h2>Profile</h2>{msg ? <div className="notice">{msg}</div> : <p>Loading…</p>}</section>
  const a = p.academic, rows: [string, string][] = [['Institution', a.institution], ['Faculty', a.faculty], ['Department', a.department], ['Academic year', a.academicYear], ['Level', a.level], ['Qualification', a.qualification], ['Semester', a.semester]]
  return <div className="profile">
    <section className="simple-panel"><h2>Profile</h2><p>Update your name. Phone is tied to your account for login.</p>{msg && <div className="notice">{msg}</div>}</section>
    <section className="simple-panel"><h2>Academic info</h2><p>From your class groups (institution, faculty, department, and academic year).</p>
      {rows.some(r => r[1]) ? <dl className="kv">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v || '—'}</dd></div>)}</dl> : <p>Your lecturer has not assigned you to a class group yet.</p>}</section>
    <section className="simple-panel"><h2>Account</h2>
      <div className="photo-row"><div className="photo">{photo ? <img src={photo} alt="Your profile" /> : <span>{(p.preferredName || p.officialName).slice(0, 2).toUpperCase()}</span>}</div>
        <div><b>Profile photo</b><p>A clear, recent photo is required for exams outside testing mode.</p><p>Face the camera in good light. JPG, PNG or WebP, up to 4 MB.</p>
          <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={e => { upload(e.target.files?.[0]); e.target.value = '' }} />
          <button className="ghost-btn" style={{ width: 'auto', padding: '0 20px' }} onClick={() => file.current?.click()}>{p.hasPhoto ? 'Replace photo' : 'Upload photo'}</button></div></div>
      <label className="lbl">INDEX NUMBER</label><input className="auth-input" value={p.index} disabled /><small className="hint">Your index cannot be changed.</small>
      <label className="lbl">PHONE</label><input className="auth-input" value={p.phone || 'Not on file'} disabled /><small className="hint">Phone is used for login codes and cannot be edited here.</small>
      <label className="lbl">YOUR NAME (OPTIONAL)</label><input className="auth-input" value={name} maxLength={80} placeholder={p.officialName} onChange={e => setName(e.target.value)} />
      <button className="yellow-submit" onClick={save}>Save changes</button></section>
    <section className="simple-panel"><h2>My groups</h2><p>Your account is tied to these class groups.</p>{p.groups.length ? <ul className="plain">{p.groups.map((g: string, i: number) => <li key={i}>{g}</li>)}</ul> : <p>No groups yet.</p>}</section>
    <section className="simple-panel"><h2>Courses being offered</h2><p>Courses assigned to your class group(s).</p>{p.courses.length ? <ul className="plain">{p.courses.map((c: any, i: number) => <li key={i}>{c.name}{c.code ? ` (${c.code})` : ''}</li>)}</ul> : <p>No courses assigned yet.</p>}</section>
    <section className="simple-panel"><h2>Session</h2><p>Sign out on this phone or computer when you are finished.</p><button className="yellow-submit" style={{ width: 'auto', padding: '0 28px' }} onClick={onLogout}>Log out</button></section>
  </div>
}
