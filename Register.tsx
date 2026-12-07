import { useState } from 'react'
import { call } from './api'
import { ArrowLeft } from 'lucide-react'

type Props = {
  onBack: () => void
}

export default function Register({ onBack }: Props) {
  const [index, setIndex] = useState('')
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [confirm, setConfirm] = useState('')
  const [className, setClassName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(false)
  const [submitted, setSubmitted] = useState(false)

  const register = async () => {
    if (!index.trim()) { setNotice('Enter your index / admission number.'); return }
    if (!name.trim()) { setNotice('Enter your full name.'); return }
    if (!/^\d{4}$/.test(code)) { setNotice('Create a 4-digit login code (e.g. 1234).'); return }
    if (code !== confirm) { setNotice('Login codes do not match.'); return }
    setLoading(true); setNotice('')
    try {
      await call(null, 'POST', '/student/register', {
        index: index.trim().toUpperCase(),
        name: name.trim(),
        code,
        className: className.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim()
      })
      setSubmitted(true)
    } catch (e: any) {
      setNotice(e.message || 'Registration failed. Try again.')
    } finally { setLoading(false) }
  }

  if (submitted) return <main className="auth-page"><section className="auth-card">
    <div className="auth-brand"><div className="brand"><img className="brand-mark" src="/quizsnap-logo.svg" alt=""/><span>ClassPal learn app</span></div></div>
    <h3>Request received</h3>
    <p>Your registration request has been sent to staff for approval. You can sign in with your index number and chosen code after it is approved.</p>
    <button className="yellow-submit" onClick={onBack}>Return to sign in</button>
  </section></main>

  return (
    <main className="auth-page register-page">
      <div className="auth-top"><button onClick={onBack} className="back-link"><ArrowLeft size={16}/> Back to sign in</button></div>
      <section className="auth-card">
        <div className="auth-brand"><div className="brand"><img className="brand-mark" src="/quizsnap-logo.svg" alt=""/><span>ClassPal learn app</span></div><p>Create your student account</p></div>
        <h3>Student registration</h3>
        {notice && <div className="notice">{notice}</div>}
        <label>INDEX / ADMISSION NUMBER</label>
        <input className="auth-input" value={index} onChange={e => setIndex(e.target.value)} placeholder="E.g. BEC/TS/23/001" />
        <label>FULL NAME</label>
        <input className="auth-input" value={name} onChange={e => setName(e.target.value)} placeholder="E.g. Kwame Mensah" />
        <div className="quiz-entry" style={{ marginTop: 14 }}>
          <div style={{ flex: 1 }}>
            <label className="lbl">LOGIN CODE (4 DIGITS)</label>
            <input className="auth-input code-input" inputMode="numeric" maxLength={4} value={code} onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="••••" />
          </div>
          <div style={{ flex: 1, marginLeft: 8 }}>
            <label className="lbl">CONFIRM CODE</label>
            <input className="auth-input code-input" inputMode="numeric" maxLength={4} value={confirm} onChange={e => setConfirm(e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="••••" />
          </div>
        </div>
        <label>CLASS / COURSE (OPTIONAL, COMMA-SEPARATED FOR MULTIPLE)</label>
        <input className="auth-input" value={className} onChange={e => setClassName(e.target.value)} placeholder="E.g. BEC Level 200, HND Year 2" />
        <label>EMAIL (OPTIONAL)</label>
        <input className="auth-input" type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@school.edu" />
        <label>PHONE (OPTIONAL)</label>
        <input className="auth-input" value={phone} onChange={e => setPhone(e.target.value)} placeholder="+233 ..." />
        <button className="yellow-submit" onClick={register} disabled={loading}>{loading ? 'Sending request…' : 'Request account'}</button>
        <p className="auth-help">Already have an account? <button onClick={onBack}>Sign in</button></p>
      </section>
    </main>
  )
}
