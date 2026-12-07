import express from 'express'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import https from 'node:https'
import { DatabaseSync } from 'node:sqlite'
import nodemailer from 'nodemailer'
import PDFDocument from 'pdfkit'

const __dir = path.dirname(fileURLToPath(import.meta.url))
const PROD = process.env.NODE_ENV === 'production'
if (PROD && !process.env.SESSION_SECRET) { console.error('SESSION_SECRET must be set in production'); process.exit(1) }
const DB_FILE = process.env.DB_FILE || path.join(__dir, 'quizsnap.db')
const PHOTO_DIR = process.env.PHOTO_DIR || path.join(__dir, 'photos')
const MAT_DIR = process.env.MATERIAL_DIR || path.join(__dir, 'materials')
const SUBMISSION_DIR = process.env.SUBMISSION_DIR || path.join(__dir, 'submissions')
const SNAP_DIR = process.env.SNAP_DIR || path.join(__dir, 'snapshots')
const SECRET = process.env.SESSION_SECRET || (() => {
  const f = path.join(__dir, '.secret')
  if (!fs.existsSync(f)) fs.writeFileSync(f, crypto.randomBytes(32).toString('hex'))
  return fs.readFileSync(f, 'utf8')
})()

// ---------- SQLite document store (built-in node:sqlite) ----------
const sql = new DatabaseSync(DB_FILE)
sql.exec('PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS docs(coll TEXT, id TEXT, json TEXT, PRIMARY KEY(coll,id))')
const COLLS = ['staff', 'students', 'quizzes', 'attempts', 'sessions', 'materials', 'groups', 'lessons', 'liveClasses', 'assignments', 'submissions', 'announcements', 'messages', 'registrationRequests', 'lessonProgress', 'questionbanks', 'certificates', 'schools', 'subjects', 'subscriptions', 'courseEnrollments']
const db = Object.fromEntries(COLLS.map(c => [c, []])); const cache = new Map()
for (const r of sql.prepare('SELECT * FROM docs').all()) { db[r.coll]?.push(JSON.parse(r.json)); cache.set(r.coll + ':' + r.id, r.json) }
const legacy = path.join(__dir, 'data.json')   // one-time import from the old JSON prototype
if (!cache.size && fs.existsSync(legacy)) { Object.assign(db, JSON.parse(fs.readFileSync(legacy, 'utf8'))); for (const c of COLLS) db[c] ||= []; console.log('Imported data.json into SQLite') }
const up = sql.prepare('INSERT INTO docs VALUES(?,?,?) ON CONFLICT(coll,id) DO UPDATE SET json=excluded.json'), del = sql.prepare('DELETE FROM docs WHERE coll=? AND id=?')
const save = () => {
  const seen = new Set(); sql.exec('BEGIN')
  try {
    for (const c of COLLS) for (const d of db[c]) { const k = c + ':' + d.id; seen.add(k); const j = JSON.stringify(d); if (cache.get(k) !== j) { up.run(c, d.id, j); cache.set(k, j) } }
    for (const k of [...cache.keys()]) if (!seen.has(k)) { const i = k.indexOf(':'); del.run(k.slice(0, i), k.slice(i + 1)); cache.delete(k) }
    sql.exec('COMMIT')
  } catch (e) { sql.exec('ROLLBACK'); throw e }
}
const id = () => crypto.randomBytes(8).toString('hex')

// ---------- crypto helpers ----------
const hash = (pw) => { const s = crypto.randomBytes(16).toString('hex'); return s + ':' + crypto.scryptSync(pw, s, 32).toString('hex') }
const verify = (pw, h) => {
  const [s, k] = h.split(':'); const a = Buffer.from(k, 'hex'); const b = crypto.scryptSync(pw, s, 32)
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}
const sign = (p) => { const b = Buffer.from(JSON.stringify({ ...p, exp: Date.now() + 8 * 3600e3 })).toString('base64url'); return b + '.' + crypto.createHmac('sha256', SECRET).update(b).digest('base64url') }
const read = (t = '') => {
  const [b, s] = t.split('.'); if (!b || !s) return null
  const e = crypto.createHmac('sha256', SECRET).update(b).digest('base64url')
  if (s.length !== e.length || !crypto.timingSafeEqual(Buffer.from(s), Buffer.from(e))) return null
  const p = JSON.parse(Buffer.from(b, 'base64url').toString()); return p.exp > Date.now() ? p : null
}
const need = (role) => (req, res, next) => {
  const p = read((req.headers.authorization || '').replace('Bearer ', ''))
  if (!p || p.role !== role) return res.status(401).json({ error: 'Not authorised' })
  req.user = p; next()
}

// ---------- seed first staff account ----------
if (!db.staff.length) {
  const email = process.env.ADMIN_EMAIL || 'admin@quizsnap.local'
  const pw = process.env.ADMIN_PASSWORD || 'ChangeMe123!'
  db.staff.push({ id: id(), name: 'Administrator', email, role: 'admin', hash: hash(pw) }); save()
  console.log(`\n  First staff account created:\n    email:    ${email}\n    password: ${pw}\n  Change it after first login.\n`)
}

// ---------- throttling (IP rate limit + per-account lockout; 4-digit codes need this) ----------
const hits = new Map(), fails = new Map()
const limit = (req, res, next) => {
  const k = req.ip + req.path, n = (hits.get(k) || []).filter(t => Date.now() - t < 60e3)
  if (n.length >= 8) return res.status(429).json({ error: 'Too many attempts. Wait a minute.' })
  hits.set(k, [...n, Date.now()]); next()
}
const locked = (k) => (fails.get(k) || []).filter(t => Date.now() - t < 15 * 60e3).length >= 5
const fail = (k) => fails.set(k, [...(fails.get(k) || []).filter(t => Date.now() - t < 15 * 60e3), Date.now()])
const LOCKMSG = 'Too many failed attempts on this account. Try again in 15 minutes or reset your code.'
const sha = (v) => crypto.createHash('sha256').update(v).digest('hex')
const BASE_URL = process.env.BASE_URL || `http://localhost:${process.env.PORT || 3001}`
const mailer = process.env.SMTP_URL ? nodemailer.createTransport(process.env.SMTP_URL) : null
const mail = async (to, subject, text) => mailer ? mailer.sendMail({ from: process.env.SMTP_FROM || 'ClassPal learn app <no-reply@quizsnap.local>', to, subject, text }) : console.log(`\n[email not configured - would send to ${to}]\n${subject}\n${text}\n`)

const app = express()
app.set('trust proxy', process.env.TRUST_PROXY ? 1 : 0)
app.use((_q, res, next) => { res.set({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'X-Frame-Options': 'DENY', 'Permissions-Policy': 'camera=(self)' }); next() })
const sniff = (b) => b[0] === 0xff && b[1] === 0xd8 ? 'jpg' : b.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) ? 'png' : b.slice(0, 4).toString() === 'RIFF' && b.slice(8, 12).toString() === 'WEBP' ? 'webp' : null
app.post('/api/student/photo', express.json({ limit: '6mb' }), (req, res, next) => need('student')(req, res, next), (req, res) => {
  const m = /^data:image\/(?:jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(req.body?.image || '')); if (!m) return res.status(400).json({ error: 'Use a JPG, PNG or WebP image' })
  const buf = Buffer.from(m[1], 'base64'), ext = sniff(buf)
  if (buf.length > 4 * 1024 * 1024) return res.status(400).json({ error: 'Photo must be 4 MB or smaller' })
  if (!ext) return res.status(400).json({ error: 'That file is not a valid JPG, PNG or WebP image' })
  const st = db.students.find(x => x.id === req.user.id); if (!st) return res.sendStatus(401)
  fs.mkdirSync(PHOTO_DIR, { recursive: true }); if (st.photo) fs.rmSync(path.join(PHOTO_DIR, st.photo), { force: true })
  st.photo = `${st.id}.${ext}`; fs.writeFileSync(path.join(PHOTO_DIR, st.photo), buf); save(); res.json({ ok: true })
})
// ---------- staff profile photo ----------
app.post('/api/staff/photo', express.json({ limit: '6mb' }), (req, res, next) => need('staff')(req, res, next), (req, res) => {
  const m = /^data:image\/(?:jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(req.body?.image || '')); if (!m) return res.status(400).json({ error: 'Use a JPG, PNG or WebP image' })
  const buf = Buffer.from(m[1], 'base64'), ext = sniff(buf)
  if (buf.length > 4 * 1024 * 1024) return res.status(400).json({ error: 'Photo must be 4 MB or smaller' })
  if (!ext) return res.status(400).json({ error: 'That file is not a valid JPG, PNG or WebP image' })
  const st = db.staff.find(x => x.id === req.user.id); if (!st) return res.sendStatus(401)
  fs.mkdirSync(PHOTO_DIR, { recursive: true }); if (st.photo) fs.rmSync(path.join(PHOTO_DIR, st.photo), { force: true })
  st.photo = `${st.id}.${ext}`; fs.writeFileSync(path.join(PHOTO_DIR, st.photo), buf); save(); res.json({ ok: true })
})
app.get('/api/staff/photo', (req, res, next) => need('staff')(req, res, next), (req, res) => {
  const st = db.staff.find(x => x.id === req.user.id); st?.photo && fs.existsSync(path.join(PHOTO_DIR, st.photo)) ? res.sendFile(path.join(PHOTO_DIR, st.photo)) : res.sendStatus(404)
})
const MAT_TYPES = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', txt: 'text/plain', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }
const matOk = (ext, b) => ext === 'pdf' ? b.slice(0, 4).toString() === '%PDF' : ext === 'png' ? sniff(b) === 'png' : ext === 'jpg' || ext === 'jpeg' ? sniff(b) === 'jpg' : ['docx', 'pptx', 'xlsx'].includes(ext) ? b[0] === 0x50 && b[1] === 0x4b : ['doc', 'ppt', 'xls'].includes(ext) ? b.slice(0, 4).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0])) : ext === 'txt' ? !b.includes(0) : false
function matMeta(b) {
  const title = String(b.title || '').trim(), week = parseInt(b.week, 10)
  if (!title) return { error: 'A title is required' }
  if (!(week >= 1 && week <= 52)) return { error: 'Week must be a number from 1 to 52' }
  return { v: { title: title.slice(0, 150), week, course: String(b.course || '').trim().slice(0, 120), className: parseClasses(b.className) } }
}
app.post('/api/staff/materials/file', (req, res, next) => need('staff')(req, res, next), express.json({ limit: '22mb' }), (req, res) => {
  const m = matMeta(req.body); if (m.error) return res.status(400).json({ error: m.error })
  const name = String(req.body.fileName || '').replace(/[^\w.\- ]+/g, '_').slice(-100), ext = (name.split('.').pop() || '').toLowerCase()
  if (!MAT_TYPES[ext]) return res.status(400).json({ error: 'Allowed files: PDF, Word, PowerPoint, Excel, TXT, PNG, JPG' })
  const mm = /^data:[^;,]*;base64,([A-Za-z0-9+/=]+)$/.exec(String(req.body.data || '')); if (!mm) return res.status(400).json({ error: 'No file received' })
  const buf = Buffer.from(mm[1], 'base64')
  if (buf.length > 15 * 1024 * 1024) return res.status(400).json({ error: 'File must be 15 MB or smaller' })
  if (!buf.length || !matOk(ext, buf)) return res.status(400).json({ error: 'The file content does not match its type' })
  const mid = id(); fs.mkdirSync(MAT_DIR, { recursive: true }); fs.writeFileSync(path.join(MAT_DIR, mid + '.' + ext), buf)
  db.materials.push({ id: mid, ...m.v, kind: 'file', fileName: name, ext, size: buf.length, createdAt: Date.now(), by: req.user.id }); save(); res.json({ ok: true })
})
app.post('/api/student/assignments/:id/submit', express.json({ limit: '15mb' }), (req, res, next) => need('student')(req, res, next), (req, res) => {
  const assignment = db.assignments.find(x => x.id === req.params.id)
  const st = db.students.find(x => x.id === req.user.id)
  if (!assignment || !canSee(st, assignment)) return res.sendStatus(404)
  if (assignment.dueAt && Date.now() > assignment.dueAt) return res.status(403).json({ error: 'The submission deadline has passed.' })
  const answer = String(req.body.answer || '').trim()
  const answers = Array.isArray(req.body.answers) ? req.body.answers : []
  if (answer.length > 10000) return res.status(400).json({ error: 'Written answers must be 10,000 characters or fewer.' })
  let file = null
  if (req.body.data) {
    const name = String(req.body.fileName || '').replace(/[^\w.\- ]+/g, '_').slice(-100)
    const ext = (name.split('.').pop() || '').toLowerCase()
    const match = /^data:[^;,]*;base64,([A-Za-z0-9+/=]+)$/.exec(String(req.body.data))
    if (!MAT_TYPES[ext] || !match) return res.status(400).json({ error: 'Attach a supported PDF, Office, TXT, PNG or JPG file.' })
    const bytes = Buffer.from(match[1], 'base64')
    if (!bytes.length || bytes.length > 10 * 1024 * 1024 || !matOk(ext, bytes)) return res.status(400).json({ error: 'The attachment is invalid or exceeds the 10 MB limit.' })
    file = { name, ext, bytes }
  }
  if (!answer && !answers.length && !file) return res.status(400).json({ error: 'Write an answer, answer the questions, or attach a file before submitting.' })
  let submission = db.submissions.find(x => x.assignmentId === assignment.id && x.studentId === req.user.id)
  const previousFile = submission?.fileExt ? path.join(SUBMISSION_DIR, submission.id + '.' + submission.fileExt) : ''
  if (!submission) {
    submission = { id: id(), assignmentId: assignment.id, studentId: req.user.id }
    db.submissions.push(submission)
  }
  if (file) {
    fs.mkdirSync(SUBMISSION_DIR, { recursive: true })
    fs.writeFileSync(path.join(SUBMISSION_DIR, submission.id + '.' + file.ext), file.bytes)
    submission.fileName = file.name
    submission.fileExt = file.ext
  } else {
    delete submission.fileName
    delete submission.fileExt
  }
  if (previousFile && (!file || submission.fileExt !== path.extname(previousFile).slice(1))) fs.rmSync(previousFile, { force: true })
  submission.answer = answer
  submission.answers = answers
  submission.submittedAt = Date.now()
  if (assignment.questions && assignment.questions.length) {
    const qList = assignment.questions
    let score = 0
    qList.forEach((q, i) => { if (right(q, answers[i])) score++ })
    submission.score = score
    submission.total = qList.length
    submission.gradedAt = Date.now()
    submission.gradedBy = req.user.id
    delete submission.feedback
  } else {
    delete submission.score
    delete submission.total
    delete submission.feedback
    delete submission.gradedAt
    delete submission.gradedBy
  }
  save()
  res.json({ ok: true, submittedAt: submission.submittedAt, score: submission.score, total: submission.total })
})
app.use(express.json({ limit: '400kb' }))
const api = express.Router()

// ---------- STAFF ----------
api.post('/staff/login', limit, (req, res) => {
  const { email = '', password = '' } = req.body, k = 'staff:' + String(email).trim().toLowerCase()
  if (locked(k)) return res.status(429).json({ error: LOCKMSG })
  const u = db.staff.find(s => s.email.toLowerCase() === String(email).trim().toLowerCase())
  if (!u || !verify(String(password), u.hash)) { fail(k); return res.status(401).json({ error: 'Invalid email or password' }) }
  res.json({ token: sign({ role: 'staff', id: u.id }), user: { name: u.name, email: u.email, admin: u.role === 'admin', photo: !!u.photo } })
})
const staff = need('staff')
api.get('/staff/me', staff, (req, res) => { const u = db.staff.find(s => s.id === req.user.id); u ? res.json({ name: u.name, email: u.email, admin: u.role === 'admin' }) : res.status(401).json({ error: 'Not authorised' }) })
api.post('/staff/password', staff, (req, res) => {
  const u = db.staff.find(s => s.id === req.user.id), { current = '', next = '' } = req.body
  if (!verify(current, u.hash)) return res.status(400).json({ error: 'Current password is wrong' })
  if (next.length < 8) return res.status(400).json({ error: 'New password must be at least 8 characters' })
  u.hash = hash(next); save(); res.json({ ok: true })
})
api.post('/staff/accounts', staff, (req, res) => {
  const me = db.staff.find(s => s.id === req.user.id); if (me.role !== 'admin') return res.status(403).json({ error: 'Admins only' })
  const { name, email, password } = req.body
  if (!name || !email || !password || password.length < 8) return res.status(400).json({ error: 'Name, email and an 8+ character password are required' })
  if (db.staff.some(s => s.email.toLowerCase() === email.toLowerCase())) return res.status(409).json({ error: 'Email already exists' })
  db.staff.push({ id: id(), name, email, role: 'lecturer', hash: hash(password) }); save(); res.json({ ok: true })
})

api.get('/staff/students', staff, (_q, res) => res.json(db.students.map(({ code, reset, ...s }) => s)))
api.post('/staff/students', staff, (req, res) => {
  const { index = '', name = '', code = '', className = '', email = '', phone = '', groupIds = [] } = req.body
  if (!index.trim() || !name.trim() || !/^\d{4}$/.test(code)) return res.status(400).json({ error: 'Index, name and a 4-digit code are required' })
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return res.status(400).json({ error: 'Email looks invalid' })
  if (phone && !/^\+?\d[\d\s-]{6,15}$/.test(phone.trim())) return res.status(400).json({ error: 'Phone number looks invalid' })
  if (!Array.isArray(groupIds) || !groupIds.every(g => db.groups.some(x => x.id === g))) return res.status(400).json({ error: 'Unknown class group' })
  const i = index.trim().toUpperCase(); let s = db.students.find(x => x.index === i)
  const classes = String(className).split(',').map(x => x.trim()).filter(Boolean)
  const f = { name: name.trim(), className: classes, email: email.trim().toLowerCase(), phone: phone.trim(), groupIds, code: hash(code) }
  if (s) Object.assign(s, f); else db.students.push({ id: id(), index: i, ...f })
  fails.delete('stu:' + i); save(); res.json({ ok: true })
})
api.delete('/staff/students/:id', staff, (req, res) => { const d = db.students.find(s => s.id === req.params.id); if (d?.photo) fs.rmSync(path.join(PHOTO_DIR, d.photo), { force: true }); db.students = db.students.filter(s => s.id !== req.params.id); save(); res.json({ ok: true }) })

api.get('/staff/students/:id/photo', staff, (req, res) => { const st = db.students.find(x => x.id === req.params.id); st?.photo && fs.existsSync(path.join(PHOTO_DIR, st.photo)) ? res.sendFile(path.join(PHOTO_DIR, st.photo)) : res.sendStatus(404) })
api.get('/staff/groups', staff, (_q, res) => res.json(db.groups))
api.post('/staff/groups', staff, (req, res) => {
  const b = req.body, t = (k) => String(b[k] || '').trim(); if (!t('name')) return res.status(400).json({ error: 'Group name is required' })
  const courses = (Array.isArray(b.courses) ? b.courses : []).map(c => ({ name: String(c.name || '').trim(), code: String(c.code || '').trim() })).filter(c => c.name)
  db.groups.push({ id: id(), name: t('name'), institution: t('institution'), faculty: t('faculty'), department: t('department'), academicYear: t('academicYear'), level: t('level'), qualification: t('qualification'), semester: t('semester'), courses }); save(); res.json({ ok: true })
})
api.delete('/staff/groups/:id', staff, (req, res) => { db.groups = db.groups.filter(g => g.id !== req.params.id); for (const s of db.students) s.groupIds = (s.groupIds || []).filter(g => g !== req.params.id); save(); res.json({ ok: true }) })

const adminOnly = (req, res, next) => {
  const u = db.staff.find(x => x.id === req.user.id)
  if (u?.role !== 'admin') return res.status(403).json({ error: 'Administrator access required' })
  next()
}

api.get('/staff/schools', staff, adminOnly, (_q, res) => res.json(db.schools))
api.post('/staff/schools', staff, adminOnly, (req, res) => {
  const name = String(req.body.name || '').trim(), address = String(req.body.address || '').trim(), contact = String(req.body.contact || '').trim()
  if (!name || name.length > 150) return res.status(400).json({ error: 'A valid school name is required.' })
  db.schools.push({ id: id(), name, address, contact, createdAt: Date.now(), by: req.user.id }); save(); res.json({ ok: true })
})
api.delete('/staff/schools/:id', staff, adminOnly, (req, res) => { db.schools = db.schools.filter(x => x.id !== req.params.id); save(); res.json({ ok: true }) })

api.get('/staff/subjects', staff, adminOnly, (_q, res) => res.json(db.subjects))
api.post('/staff/subjects', staff, adminOnly, (req, res) => {
  const name = String(req.body.name || '').trim(), code = String(req.body.code || '').trim().toUpperCase()
  if (!name || name.length > 150) return res.status(400).json({ error: 'A valid subject name is required.' })
  db.subjects.push({ id: id(), name, code, createdAt: Date.now(), by: req.user.id }); save(); res.json({ ok: true })
})
api.delete('/staff/subjects/:id', staff, adminOnly, (req, res) => { db.subjects = db.subjects.filter(x => x.id !== req.params.id); save(); res.json({ ok: true }) })

api.get('/staff/subscriptions', staff, adminOnly, (_q, res) => res.json(db.subscriptions))
api.post('/staff/subscriptions', staff, adminOnly, (req, res) => {
  const name = String(req.body.name || '').trim(), status = String(req.body.status || 'active').trim().toLowerCase()
  const expiresAt = ts(req.body.expiresAt), amount = Number(req.body.amount)
  if (!name || name.length > 150) return res.status(400).json({ error: 'A subscription name is required.' })
  if (!['active', 'paused', 'cancelled', 'expired'].includes(status)) return res.status(400).json({ error: 'Unknown subscription status.' })
  if (req.body.expiresAt && expiresAt === null) return res.status(400).json({ error: 'Enter a valid expiry date.' })
  if (!Number.isFinite(amount) || amount < 0) return res.status(400).json({ error: 'Enter a valid subscription amount.' })
  db.subscriptions.push({ id: id(), name, status, expiresAt, amount, createdAt: Date.now(), by: req.user.id }); save(); res.json({ ok: true })
})
api.delete('/staff/subscriptions/:id', staff, adminOnly, (req, res) => { db.subscriptions = db.subscriptions.filter(x => x.id !== req.params.id); save(); res.json({ ok: true }) })

api.get('/staff/reports', staff, adminOnly, (_q, res) => {
  const report = {
    schools: db.schools.length,
    students: db.students.length,
    teachers: db.staff.filter(x => x.role !== 'admin').length,
    subjects: db.subjects.length,
    courses: db.groups.reduce((n, g) => n + (g.courses?.length || 0), 0),
    activeSubscriptions: db.subscriptions.filter(x => x.status === 'active').length,
    quizzes: db.quizzes.length,
    attempts: db.attempts.length,
    assignments: db.assignments.length,
    submissions: db.submissions.length,
    certificates: db.certificates.length
  }
  res.json(report)
})

// ---- question model: mcq (one correct), multi (several correct), tf, short (accepted answers) ----
const okQ = (q) => {
  if (!q?.text?.trim()) return false; const t = q.type || 'mcq'
  if (t === 'short') return Array.isArray(q.answers) && q.answers.some(a => String(a).trim())
  if (t === 'tf') return q.answer === 0 || q.answer === 1
  const o = q.options; if (!Array.isArray(o) || o.length < 2 || !o.every(x => String(x).trim())) return false
  if (t === 'multi') return Array.isArray(q.answer) && q.answer.length > 0 && q.answer.every(x => Number.isInteger(x) && x >= 0 && x < o.length)
  return t === 'mcq' && Number.isInteger(q.answer) && q.answer >= 0 && q.answer < o.length
}
const cleanQ = (q) => { const type = q.type || 'mcq', text = q.text.trim()
  return type === 'short' ? { type, text, answers: q.answers.map(a => String(a).trim()).filter(Boolean) } : type === 'tf' ? { type, text, options: ['True', 'False'], answer: q.answer } : { type, text, options: q.options.map(String), answer: q.answer } }
const norm = (s) => String(s ?? '').trim().toLowerCase().replace(/\s+/g, ' ')
const right = (q, a) => q.type === 'multi' ? Array.isArray(a) && a.length === q.answer.length && q.answer.every(x => a.includes(x)) : q.type === 'short' ? q.answers.map(norm).includes(norm(a)) : a === q.answer
const publicQ = ({ type, text, options }) => ({ type, text, ...(options ? { options } : {}) })
const ts = (v) => (v === '' || v == null) ? null : (Number.isFinite(+v) ? +v : null)
const parseClasses = (v) => { const arr = Array.isArray(v) ? v : String(v || '').split(','); return arr.map(x => String(x).trim()).filter(Boolean) }

api.get('/staff/quizzes', staff, (_q, res) => res.json(db.quizzes.map(q => ({ ...q, attempts: db.attempts.filter(a => a.quizId === q.id).length }))))
api.post('/staff/quizzes', staff, (req, res) => {
  const { title = '', minutes = 30, questions = [], opensAt, closesAt, webcam = false, maxViolations = 3, testing = false, allowReview = true, shuffleQuestions = false, shuffleOptions = false, passingScore = 0, bankId = '' } = req.body
  let sourceQuestions = questions
  if (bankId) {
    const bank = db.questionbanks.find(x => x.id === bankId)
    if (!bank) return res.status(400).json({ error: 'Question bank not found.' })
    sourceQuestions = bank.questions
  }
  if (!title.trim() || !Array.isArray(sourceQuestions) || !sourceQuestions.length || !sourceQuestions.every(okQ)) return res.status(400).json({ error: 'Title and at least one complete question are required (check options, correct answers and short-answer keys)' })
  const o = ts(opensAt), c = ts(closesAt); if (o && c && c <= o) return res.status(400).json({ error: 'Closing time must be after opening time' })
  const qs = shuffleQuestions ? [...sourceQuestions].sort(() => Math.random() - 0.5) : [...sourceQuestions]
  const processed = qs.map(q => {
    const cq = cleanQ(q)
    if (shuffleOptions && (cq.type === 'mcq' || cq.type === 'multi')) {
      const opts = cq.options.map((opt, i) => ({ opt, i })).sort(() => Math.random() - 0.5)
      const newOpts = opts.map(x => x.opt)
      let newAns
      if (cq.type === 'mcq') { const old = cq.answer; newAns = opts.findIndex(x => x.i === old) }
      else { const oldSet = new Set(cq.answer); newAns = opts.map((x, idx) => oldSet.has(x.i) ? idx : -1).filter(n => n >= 0) }
      return { ...cq, options: newOpts, answer: newAns }
    }
    return cq
  })
  const pass = Number(passingScore)
  const q = { id: id(), token: crypto.randomBytes(5).toString('base64url'), title: title.trim(), minutes: Math.max(1, +minutes || 30), open: true, opensAt: o, closesAt: c, webcam: !!webcam, testing: !!testing, allowReview: allowReview !== false, maxViolations: Math.min(10, Math.max(0, +maxViolations || 0)), createdBy: req.user.id, createdAt: Date.now(), questions: processed, shuffleQuestions: !!shuffleQuestions, shuffleOptions: !!shuffleOptions, passingScore: pass >= 0 && pass <= processed.length ? pass : 0, bankId: bankId || '' }
  db.quizzes.push(q); save(); res.json(q)
})
api.patch('/staff/quizzes/:id', staff, (req, res) => { const q = db.quizzes.find(x => x.id === req.params.id); if (!q) return res.sendStatus(404); q.open = !!req.body.open; save(); res.json(q) })
api.delete('/staff/quizzes/:id', staff, (req, res) => {
  for (const a of db.attempts.filter(a => a.quizId === req.params.id && a.sessionId)) fs.rmSync(path.join(SNAP_DIR, a.sessionId), { recursive: true, force: true })
  db.quizzes = db.quizzes.filter(q => q.id !== req.params.id); db.attempts = db.attempts.filter(a => a.quizId !== req.params.id); db.sessions = db.sessions.filter(x => x.quizId !== req.params.id); save(); res.json({ ok: true })
})
api.get('/staff/results', staff, (req, res) => {
  const rows = db.attempts.filter(a => !req.query.quizId || a.quizId === req.query.quizId).map(({ events, answers, questions, ...a }) => ({ ...a, quiz: db.quizzes.find(q => q.id === a.quizId)?.title || '(deleted)' }))
  if (req.query.format === 'csv') {
    const cell = (v) => { v = String(v); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return `"${v.replace(/"/g, '""')}"` }   // block spreadsheet formula injection
    res.type('text/csv').send(['Index,Name,Quiz,Score,Total,Violations,Late,Submitted'].concat(rows.map(a => [a.index, a.name, a.quiz, a.score, a.total, a.violations || 0, a.late ? 'yes' : '', new Date(a.submittedAt).toISOString()].map(cell).join(','))).join('\n'))
  } else res.json(rows)
})
api.get('/staff/attempts/:id', staff, (req, res) => { const a = db.attempts.find(x => x.id === req.params.id); a ? res.json({ events: a.events || [], snaps: a.snaps || 0 }) : res.sendStatus(404) })
api.get('/staff/attempts/:id/snap/:n', staff, (req, res) => {
  const a = db.attempts.find(x => x.id === req.params.id), n = parseInt(req.params.n, 10); if (!a?.sessionId || !(n >= 0)) return res.sendStatus(404)
  const f = path.join(SNAP_DIR, a.sessionId, n + '.jpg'); fs.existsSync(f) ? res.type('jpeg').sendFile(f) : res.sendStatus(404)
})

const sendMat = (m, res) => { const f = path.join(MAT_DIR, m.id + '.' + m.ext); if (!m.ext || !fs.existsSync(f)) return res.sendStatus(404); res.set({ 'Content-Type': MAT_TYPES[m.ext], 'Content-Disposition': `attachment; filename="${m.fileName.replace(/"/g, '')}"` }); res.sendFile(f) }
api.get('/staff/materials', staff, (_q, res) => res.json(db.materials))
api.get('/staff/materials/:id/file', staff, (req, res) => { const m = db.materials.find(x => x.id === req.params.id && x.kind === 'file'); m ? sendMat(m, res) : res.sendStatus(404) })
api.post('/staff/materials', staff, (req, res) => {
  const m = matMeta(req.body); if (m.error) return res.status(400).json({ error: m.error })
  const kind = req.body.kind === 'note' ? 'note' : 'link'; let extra
  if (kind === 'link') { const url = String(req.body.url || '').trim(); if (!/^https?:\/\/\S+$/i.test(url)) return res.status(400).json({ error: 'A valid http(s) link is required' }); extra = { url } }
  else { const body = String(req.body.body || '').trim(); if (!body || body.length > 5000) return res.status(400).json({ error: 'Write a note of up to 5000 characters' }); extra = { body } }
  db.materials.push({ id: id(), ...m.v, kind, ...extra, createdAt: Date.now(), by: req.user.id }); save(); res.json({ ok: true })
})
api.delete('/staff/materials/:id', staff, (req, res) => { const m = db.materials.find(x => x.id === req.params.id); if (m?.ext) fs.rmSync(path.join(MAT_DIR, m.id + '.' + m.ext), { force: true }); db.materials = db.materials.filter(x => x.id !== req.params.id); save(); res.json({ ok: true }) })

const webUrl = (value) => { try { return ['http:', 'https:'].includes(new URL(String(value)).protocol) } catch { return false } }
api.get('/staff/lessons', staff, (_q, res) => res.json(db.lessons))
api.post('/staff/lessons', staff, (req, res) => {
  const { title = '', course = '', week, videoUrl = '', body = '', className = '' } = req.body
  const w = Number(week), url = String(videoUrl).trim()
  if (!String(title).trim() || !String(course).trim() || !(w >= 1 && w <= 52) || !Number.isInteger(w)) return res.status(400).json({ error: 'Lesson title, course and a week from 1 to 52 are required.' })
  if (!url && !String(body).trim()) return res.status(400).json({ error: 'Add a lesson video link or written lesson content.' })
  if (url && !webUrl(url)) return res.status(400).json({ error: 'Use a valid http(s) video link.' })
  if (String(title).length > 150 || String(course).length > 120 || String(body).length > 10000 || String(className).length > 120) return res.status(400).json({ error: 'Lesson details are too long.' })
  db.lessons.push({ id: id(), title: String(title).trim(), course: String(course).trim(), week: w, videoUrl: url, body: String(body).trim(), className: parseClasses(className), createdAt: Date.now(), by: req.user.id })
  save(); res.json({ ok: true })
})
api.delete('/staff/lessons/:id', staff, (req, res) => {
  if (!db.lessons.some(x => x.id === req.params.id)) return res.sendStatus(404)
  db.lessons = db.lessons.filter(x => x.id !== req.params.id)
  db.lessonProgress = db.lessonProgress.filter(x => x.lessonId !== req.params.id)
  save(); res.json({ ok: true })
})

api.get('/staff/live-classes', staff, (_q, res) => res.json(db.liveClasses))
api.post('/staff/live-classes', staff, (req, res) => {
  const { title = '', course = '', startAt, endAt, url = '', youtubeUrl = '', description = '', className = '' } = req.body
  const start = ts(startAt), end = ts(endAt), link = String(url).trim(), youtube = String(youtubeUrl).trim()
  if (!String(title).trim() || !String(course).trim() || start === null || end === null || end <= start) return res.status(400).json({ error: 'Title, course and a valid start/end time are required.' })
  if (!link && !youtube) return res.status(400).json({ error: 'Add a meeting link or YouTube live URL.' })
  if (link && !webUrl(link)) return res.status(400).json({ error: 'Use a valid http(s) meeting link.' })
  if (youtube && !webUrl(youtube)) return res.status(400).json({ error: 'Use a valid http(s) YouTube live URL.' })
  if (String(title).length > 150 || String(course).length > 120 || link.length > 2000 || youtube.length > 2000 || String(description).length > 3000 || String(className).length > 120) return res.status(400).json({ error: 'Class details are too long.' })
  db.liveClasses.push({ id: id(), title: String(title).trim(), course: String(course).trim(), startAt: start, endAt: end, url: link, youtubeUrl: youtube, description: String(description).trim(), className: parseClasses(className), createdAt: Date.now(), by: req.user.id })
  save(); res.json({ ok: true })
})
api.delete('/staff/live-classes/:id', staff, (req, res) => { db.liveClasses = db.liveClasses.filter(x => x.id !== req.params.id); save(); res.json({ ok: true }) })

// ---------- Question banks ----------
api.get('/staff/questionbanks', staff, (_q, res) => res.json(db.questionbanks.map(qb => ({ ...qb, questionCount: qb.questions ? qb.questions.length : 0 }))))
api.post('/staff/questionbanks', staff, (req, res) => {
  const { title = '', course = '', questions = [], className = '' } = req.body
  if (!String(title).trim() || !String(course).trim()) return res.status(400).json({ error: 'Bank title and course are required.' })
  if (!Array.isArray(questions) || !questions.length || !questions.every(okQ)) return res.status(400).json({ error: 'Add at least one complete question.' })
  db.questionbanks.push({ id: id(), title: String(title).trim(), course: String(course).trim(), className: parseClasses(className), questions: questions.map(cleanQ), createdAt: Date.now(), by: req.user.id })
  save(); res.json({ ok: true })
})
api.get('/staff/questionbanks/:id', staff, (req, res) => { const qb = db.questionbanks.find(x => x.id === req.params.id); qb ? res.json(qb) : res.sendStatus(404) })
api.delete('/staff/questionbanks/:id', staff, (req, res) => { db.questionbanks = db.questionbanks.filter(x => x.id !== req.params.id); save(); res.json({ ok: true }) })

// ---------- Certificates ----------
api.get('/student/certificates', student, (req, res) => res.json(db.certificates.filter(c => c.studentId === req.user.id).sort((a, b) => b.createdAt - a.createdAt)))
api.get('/staff/certificates', staff, (_q, res) => res.json(db.certificates.map(c => { const st = db.students.find(x => x.id === c.studentId); return { ...c, studentName: st?.name || 'Removed student', index: st?.index || '' } }).sort((a, b) => b.createdAt - a.createdAt)))
api.get('/student/certificates/:id/pdf', student, (req, res) => {
  const cert = db.certificates.find(x => x.id === req.params.id && x.studentId === req.user.id)
  if (!cert) return res.sendStatus(404)
  const st = db.students.find(x => x.id === cert.studentId)
  const q = db.quizzes.find(x => x.id === cert.quizId)
  res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="classpal-certificate-${cert.id}.pdf"` })
  const d = new PDFDocument({ margin: 50 }); d.pipe(res)
  d.fontSize(26).fillColor('#d49d00').text('ClassPal learn app', { align: 'center' })
  d.fontSize(13).fillColor('#666').text('Certificate of Completion', { align: 'center' })
  d.moveDown(2)
  d.fontSize(16).fillColor('#000').text('This is awarded to', { align: 'center' })
  d.moveDown(0.5)
  d.fontSize(24).fillColor('#202124').text(st?.name || 'Student', { align: 'center' })
  d.moveDown(0.5)
  d.fontSize(12).fillColor('#666').text(`Index: ${st?.index || ''}`, { align: 'center' })
  d.moveDown(1.5)
  d.fontSize(14).fillColor('#000').text(`for successfully completing "${q?.title || cert.title}"`, { align: 'center' })
  d.moveDown(0.5)
  d.fontSize(12).fillColor('#666').text(`Score: ${cert.score} / ${cert.total} (${Math.round(cert.score / cert.total * 100)}%)  ·  ${new Date(cert.createdAt).toLocaleDateString()}`, { align: 'center' })
  d.moveDown(2)
  d.fontSize(10).fillColor('#999').text('ClassPal learn app · Secure online assessments', { align: 'center' })
  d.end()
})

api.get('/staff/assignments', staff, (_q, res) => res.json(db.assignments))
api.post('/staff/assignments', staff, (req, res) => {
  const { title = '', course = '', instructions = '', dueAt, maxPoints = 100, className = '', questions = [] } = req.body
  const due = dueAt === '' || dueAt == null ? null : ts(dueAt), points = Number(maxPoints)
  if (!String(title).trim() || !String(course).trim() || !String(instructions).trim()) return res.status(400).json({ error: 'Title, course and instructions are required.' })
  if (dueAt != null && dueAt !== '' && due === null) return res.status(400).json({ error: 'Enter a valid due date.' })
  if (!Number.isFinite(points) || points < 1 || points > 10000) return res.status(400).json({ error: 'Points must be between 1 and 10,000.' })
  if (!Array.isArray(questions) || !questions.every(okQ)) return res.status(400).json({ error: 'Assignment questions must each have text, options and a correct answer.' })
  if (String(title).length > 150 || String(course).length > 120 || String(instructions).length > 10000 || String(className).length > 120) return res.status(400).json({ error: 'Assignment details are too long.' })
  db.assignments.push({ id: id(), title: String(title).trim(), course: String(course).trim(), instructions: String(instructions).trim(), dueAt: due, maxPoints: points, className: parseClasses(className), createdAt: Date.now(), by: req.user.id, questions: questions.map(cleanQ) })
  save(); res.json({ ok: true })
})
api.get('/staff/assignments/:id/submissions', staff, (req, res) => {
  if (!db.assignments.some(x => x.id === req.params.id)) return res.sendStatus(404)
  res.json(db.submissions.filter(s => s.assignmentId === req.params.id).map(s => {
    const st = db.students.find(x => x.id === s.studentId)
    return { ...s, studentName: st?.name || 'Removed student', index: st?.index || '' }
  }))
})
api.patch('/staff/submissions/:id', staff, (req, res) => {
  const submission = db.submissions.find(x => x.id === req.params.id)
  if (!submission) return res.sendStatus(404)
  const assignment = db.assignments.find(x => x.id === submission.assignmentId), score = Number(req.body.score), feedback = String(req.body.feedback || '').trim()
  if (!assignment) return res.sendStatus(404)
  if (!Number.isFinite(score) || score < 0 || score > assignment.maxPoints) return res.status(400).json({ error: `Score must be from 0 to ${assignment.maxPoints}.` })
  if (feedback.length > 2000) return res.status(400).json({ error: 'Feedback must be 2,000 characters or fewer.' })
  submission.score = score; submission.feedback = feedback; submission.gradedAt = Date.now(); submission.gradedBy = req.user.id
  save(); res.json({ ok: true })
})
api.get('/staff/submissions/:id/file', staff, (req, res) => {
  const submission = db.submissions.find(x => x.id === req.params.id)
  if (!submission?.fileExt) return res.sendStatus(404)
  const file = path.join(SUBMISSION_DIR, submission.id + '.' + submission.fileExt)
  if (!fs.existsSync(file)) return res.sendStatus(404)
  res.download(file, submission.fileName.replace(/["\r\n]/g, ''))
})
api.delete('/staff/assignments/:id', staff, (req, res) => {
  const submissionIds = db.submissions.filter(x => x.assignmentId === req.params.id)
  for (const s of submissionIds) if (s.fileExt) fs.rmSync(path.join(SUBMISSION_DIR, s.id + '.' + s.fileExt), { force: true })
  db.submissions = db.submissions.filter(x => x.assignmentId !== req.params.id)
  db.assignments = db.assignments.filter(x => x.id !== req.params.id)
  save(); res.json({ ok: true })
})

api.get('/staff/announcements', staff, (_q, res) => res.json(db.announcements))
api.post('/staff/announcements', staff, (req, res) => {
  const { title = '', body = '', className = '' } = req.body
  if (!String(title).trim() || !String(body).trim()) return res.status(400).json({ error: 'Announcement title and message are required.' })
  if (String(title).length > 150 || String(body).length > 5000 || String(className).length > 120) return res.status(400).json({ error: 'Announcement is too long.' })
  db.announcements.push({ id: id(), title: String(title).trim(), body: String(body).trim(), className: parseClasses(className), createdAt: Date.now(), by: req.user.id })
  save(); res.json({ ok: true })
})
api.delete('/staff/announcements/:id', staff, (req, res) => { db.announcements = db.announcements.filter(x => x.id !== req.params.id); save(); res.json({ ok: true }) })

api.get('/staff/registration-requests', staff, (_q, res) => res.json(db.registrationRequests.map(({ codeHash, ...r }) => r)))
api.post('/staff/registration-requests/:id/approve', staff, (req, res) => {
  const request = db.registrationRequests.find(x => x.id === req.params.id)
  if (!request) return res.sendStatus(404)
  if (db.students.some(x => x.index === request.index)) return res.status(409).json({ error: 'A student account already exists for this index number.' })
  const groupIds = req.body.groupIds === undefined ? [] : req.body.groupIds
  if (!Array.isArray(groupIds) || !groupIds.every(g => db.groups.some(x => x.id === g))) return res.status(400).json({ error: 'Unknown class group.' })
  db.students.push({ id: id(), index: request.index, name: request.name, className: request.className, email: request.email, phone: request.phone, groupIds, code: request.codeHash, createdAt: Date.now() })
  db.registrationRequests = db.registrationRequests.filter(x => x.id !== request.id)
  save(); res.json({ ok: true })
})
api.delete('/staff/registration-requests/:id', staff, (req, res) => {
  db.registrationRequests = db.registrationRequests.filter(x => x.id !== req.params.id)
  save(); res.json({ ok: true })
})

// ---------- STUDENT ----------
api.post('/student/login', limit, (req, res) => {
  const { index = '', code = '' } = req.body, i = String(index).trim().toUpperCase(), k = 'stu:' + i
  if (locked(k)) return res.status(429).json({ error: LOCKMSG })
  const s = db.students.find(x => x.index === i)
  if (!s || !verify(String(code), s.code)) { fail(k); return res.status(401).json({ error: 'Invalid index number or login code' }) }
  res.json({ token: sign({ role: 'student', id: s.id }), user: { name: s.preferredName || s.name, index: s.index, className: s.className } })
})
api.post('/student/register', limit, (req, res) => {
  const { index = '', name = '', code = '', className = '', email = '', phone = '' } = req.body
  const i = String(index).trim().toUpperCase(), n = String(name).trim(), c = String(code), e = String(email).trim().toLowerCase(), p = String(phone).trim(), classes = String(className).split(',').map(x => x.trim()).filter(Boolean)
  if (!i || !n || !/^\d{4}$/.test(c)) return res.status(400).json({ error: 'Index number, full name and a 4-digit login code are required.' })
  if (e && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) return res.status(400).json({ error: 'Email looks invalid.' })
  if (p && !/^\+?\d[\d\s-]{6,15}$/.test(p)) return res.status(400).json({ error: 'Phone number looks invalid.' })
  if (i.length > 100 || n.length > 120 || classes.some(x => x.length > 120)) return res.status(400).json({ error: 'Registration details are too long.' })
  if (db.students.some(s => s.index === i) || db.registrationRequests.some(s => s.index === i)) return res.status(409).json({ error: 'An account or registration request already exists for this index number.' })
  db.registrationRequests.push({ id: id(), index: i, name: n, className: classes, email: e, phone: p, codeHash: hash(c), createdAt: Date.now() })
  save()
  res.status(202).json({ ok: true, status: 'pending' })
})
api.post('/student/reset-request', limit, async (req, res) => {
  const s = db.students.find(x => x.index === String(req.body.index || '').trim().toUpperCase())
  if (s?.email) {
    const raw = crypto.randomBytes(24).toString('base64url'); s.reset = { h: sha(raw), exp: Date.now() + 30 * 60e3 }; save()
    mail(s.email, 'Reset your ClassPal learn app login code', `Hello ${s.name},\n\nUse this link within 30 minutes to choose a new 4-digit login code:\n${BASE_URL}/?reset=${raw}\n\nIf you did not ask for this, ignore this email.`).catch(e => console.error('mail failed', e.message))
  }
  res.json({ message: 'If that index number has an email address on file, a reset link has been sent. Otherwise ask your lecturer to reset your code.' })   // same answer either way
})
api.post('/student/reset', limit, (req, res) => {
  const { token = '', code = '' } = req.body; if (!/^\d{4}$/.test(code)) return res.status(400).json({ error: 'Choose a 4-digit code' })
  const s = token && db.students.find(x => x.reset?.h === sha(String(token)) && x.reset.exp > Date.now())
  if (!s) return res.status(400).json({ error: 'This reset link is invalid or has expired' })
  s.code = hash(code); delete s.reset; fails.delete('stu:' + s.index); save(); res.json({ ok: true })
})
const student = need('student')
const me = (req) => db.students.find(s => s.id === req.user.id)
api.get('/student/courses', student, (req, res) => {
  const st = me(req)
  if (!st) return res.sendStatus(404)
  const groupIds = new Set(st.groupIds || [])
  const courses = []
  for (const group of db.groups.filter(g => groupIds.has(g.id))) {
    for (const [index, course] of (group.courses || []).entries()) {
      const courseId = `${group.id}:${index}`
      courses.push({ id: courseId, name: course.name, code: course.code, groupId: group.id, groupName: group.name, enrolled: db.courseEnrollments.some(e => e.studentId === st.id && e.courseId === courseId) })
    }
  }
  res.json(courses)
})
api.post('/student/courses/:courseId/enroll', student, (req, res) => {
  const st = me(req)
  const courseId = req.params.courseId
  const [groupId, indexText] = courseId.split(':')
  const index = Number(indexText)
  const group = db.groups.find(g => g.id === groupId && (st?.groupIds || []).includes(g.id))
  if (!st || !group || !Number.isInteger(index) || !group.courses?.[index]) return res.status(404).json({ error: 'Course not found or not available to this student.' })
  if (!db.courseEnrollments.some(e => e.studentId === st.id && e.courseId === courseId)) {
    db.courseEnrollments.push({ id: id(), studentId: st.id, courseId, groupId, enrolledAt: Date.now() })
    save()
  }
  res.json({ ok: true })
})
const REVIEW_MS = 21 * 24 * 3600e3
function reviewInfo(a) {   // marks are kept forever; question review lasts 21 days and (if set) waits until the quiz window has closed
  const q = db.quizzes.find(x => x.id === a.quizId)
  if (!a.questions) return { ok: false, reason: 'Question review is not available for this quiz.' }
  if (a.allowReview === false) return { ok: false, reason: 'Your lecturer has turned off question review for this quiz.' }
  if (Date.now() - a.submittedAt > REVIEW_MS) return { ok: false, reason: 'Question review expires 21 days after you submit. Your marks are kept.' }
  if (q?.closesAt && Date.now() < q.closesAt) return { ok: false, reason: `Review opens after the quiz closes (${new Date(q.closesAt).toLocaleString()}).` }
  return { ok: true }
}
const optLabel = (q, a) => q.type === 'short' ? String(a ?? '') : q.type === 'multi' ? (Array.isArray(a) ? a.map(i => q.options[i]).filter(Boolean).join(', ') : '') : (Number.isInteger(a) && q.options?.[a]) || ''
const correctLabel = (q) => q.type === 'short' ? q.answers.join(' / ') : q.type === 'multi' ? q.answer.map(i => q.options[i]).join(', ') : q.options[q.answer]
const reviewItems = (a) => a.questions.map((q, i) => ({ text: q.text, yours: optLabel(q, a.answers?.[i]) || '(no answer)', correct: correctLabel(q), isRight: right(q, a.answers?.[i]) }))
const myAttempt = (req) => db.attempts.find(x => x.id === req.params.id && x.studentId === req.user.id)
api.get('/student/attempts/:id/review', student, (req, res) => {
  const a = myAttempt(req); if (!a) return res.sendStatus(404)
  const info = reviewInfo(a); if (!info.ok) return res.status(403).json({ error: info.reason })
  res.json({ title: db.quizzes.find(q => q.id === a.quizId)?.title || '(deleted)', score: a.score, total: a.total, submittedAt: a.submittedAt, items: reviewItems(a) })
})
api.get('/student/attempts/:id/pdf', student, (req, res) => {
  const a = myAttempt(req); if (!a) return res.sendStatus(404)
  const st = me(req), title = db.quizzes.find(q => q.id === a.quizId)?.title || 'Quiz', pct = a.total ? Math.round(a.score / a.total * 1000) / 10 : 0
  res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="classpal-result-${a.id}.pdf"` })
  const d = new PDFDocument({ margin: 50 }); d.pipe(res)
  d.fontSize(20).text('ClassPal learn app - Result slip'); d.moveDown(.5)
  d.fontSize(12).text(`Student: ${st.name}`).text(`Index number: ${st.index}`).text(`Quiz: ${title}`).text(`Submitted: ${new Date(a.submittedAt).toLocaleString()}`)
  d.moveDown(.5).fontSize(16).text(`Score: ${a.score} of ${a.total} correct (${pct}%)`)
  const info = reviewInfo(a)
  if (info.ok) { d.moveDown().fontSize(14).text('Question review'); reviewItems(a).forEach((it, i) => { d.moveDown(.6).fontSize(11).fillColor('#000').text(`${i + 1}. ${it.text}`).fillColor(it.isRight ? '#1a7f37' : '#c0392b').text(`Your answer: ${it.yours}${it.isRight ? ' (correct)' : ''}`); if (!it.isRight) d.fillColor('#333').text(`Correct answer: ${it.correct}`) }); d.fillColor('#000') }
  else d.moveDown().fontSize(10).fillColor('#666').text(info.reason)
  d.end()
})
api.get('/student/attempts', student, (req, res) => res.json(db.attempts.filter(a => a.studentId === req.user.id).map(({ events, sessionId, answers, questions, ...a }) => ({ ...a, reviewable: reviewInfo(a).ok, quiz: db.quizzes.find(q => q.id === a.quizId)?.title || '(deleted)' }))))
const groupsOf = (s) => (s.groupIds || []).map(g => db.groups.find(x => x.id === g)).filter(Boolean)
api.get('/student/profile', student, (req, res) => {
  const s = me(req), gs = groupsOf(s), g = gs[0] || {}, seen = new Set()
  res.json({ officialName: s.name, preferredName: s.preferredName || '', index: s.index, phone: s.phone || '', hasPhoto: !!s.photo,
    academic: { institution: g.institution || '', faculty: g.faculty || '', department: g.department || '', academicYear: g.academicYear || '', level: g.level || '', qualification: g.qualification || '', semester: g.semester || '' },
    groups: gs.map(x => x.name), courses: gs.flatMap(x => x.courses || []).filter(c => { const k = c.name + c.code; return seen.has(k) ? false : seen.add(k) }) })
})
api.put('/student/profile', student, (req, res) => {
  const n = String(req.body.preferredName ?? '').trim(); if (n.length > 80) return res.status(400).json({ error: 'Name is too long' })
  const s = me(req); s.preferredName = n; save(); res.json({ name: n || s.name })
})
api.get('/student/photo', student, (req, res) => { const s = me(req); s?.photo && fs.existsSync(path.join(PHOTO_DIR, s.photo)) ? res.sendFile(path.join(PHOTO_DIR, s.photo)) : res.sendStatus(404) })
const avail = (q) => !q.open ? 'closed' : q.opensAt && Date.now() < q.opensAt ? 'not open yet' : q.closesAt && Date.now() > q.closesAt ? 'ended' : 'open'
api.get('/student/schedule', student, (req, res) => res.json(db.quizzes.filter(q => q.open && (!q.closesAt || q.closesAt > Date.now())).map(q => {
  const st = avail(q), done = db.attempts.some(a => a.quizId === q.id && a.studentId === req.user.id)
  return { id: q.id, title: q.title, minutes: q.minutes, opensAt: q.opensAt, closesAt: q.closesAt, status: st, done, token: st === 'open' && !done ? q.token : undefined }
}).sort((a, b) => (a.opensAt || 0) - (b.opensAt || 0))))
const canSee = (st, m) => { const cs = [st?.className, ...groupsOf(st).map(g => g.name)].filter(Boolean).map(x => String(x || '').trim().toLowerCase()); const cn = Array.isArray(m.className) ? m.className.filter(Boolean) : [m.className].filter(Boolean); return cn.length === 0 || cs.some(x => cn.includes(String(c || '').trim().toLowerCase())) }
const visibleLessons = (st) => db.lessons.filter(l => canSee(st, l))
const progressFor = (st) => {
  const lessons = visibleLessons(st), assignments = db.assignments.filter(a => canSee(st, a))
  const done = new Set(db.lessonProgress.filter(p => p.studentId === st.id).map(p => p.lessonId))
  const submitted = db.submissions.filter(s => s.studentId === st.id && assignments.some(a => a.id === s.assignmentId))
  const attempts = db.attempts.filter(a => a.studentId === st.id)
  const examAverage = attempts.length ? Math.round(attempts.reduce((sum, a) => sum + (a.total ? a.score / a.total * 100 : 0), 0) / attempts.length * 10) / 10 : null
  const completedLessons = lessons.filter(l => done.has(l.id)).length
  return {
    lessonsCompleted: completedLessons,
    lessonsTotal: lessons.length,
    lessonsPercent: lessons.length ? Math.round(completedLessons / lessons.length * 100) : 0,
    assignmentsSubmitted: submitted.length,
    assignmentsTotal: assignments.length,
    assignmentsGraded: submitted.filter(s => s.score != null).length,
    examAttempts: attempts.length,
    examAverage
  }
}
api.get('/staff/progress', staff, (_q, res) => res.json(db.students.map(st => ({ id: st.id, name: st.preferredName || st.name, index: st.index, className: st.className, ...progressFor(st) }))))
api.get('/student/progress', student, (req, res) => res.json(progressFor(me(req))))
api.get('/student/lessons', student, (req, res) => {
  const done = new Set(db.lessonProgress.filter(p => p.studentId === req.user.id).map(p => p.lessonId))
  res.json(visibleLessons(me(req)).map(({ by, ...l }) => ({ ...l, completed: done.has(l.id) })))
})
api.post('/student/lessons/:id/complete', student, (req, res) => {
  const lesson = db.lessons.find(x => x.id === req.params.id)
  if (!lesson || !canSee(me(req), lesson)) return res.sendStatus(404)
  let progress = db.lessonProgress.find(x => x.lessonId === lesson.id && x.studentId === req.user.id)
  if (!progress) {
    progress = { id: id(), lessonId: lesson.id, studentId: req.user.id, completedAt: Date.now() }
    db.lessonProgress.push(progress); save()
  }
  res.json({ ok: true, completedAt: progress.completedAt })
})
api.get('/student/live-classes', student, (req, res) => res.json(db.liveClasses.filter(x => canSee(me(req), x)).sort((a, b) => a.startAt - b.startAt)))
api.get('/student/assignments', student, (req, res) => res.json(db.assignments.filter(a => canSee(me(req), a)).map(a => ({
  ...a,
  submission: db.submissions.find(s => s.assignmentId === a.id && s.studentId === req.user.id) || null
}))))
api.get('/student/assignments/:id/review', student, (req, res) => {
  const assignment = db.assignments.find(x => x.id === req.params.id)
  if (!assignment || !canSee(me(req), assignment)) return res.sendStatus(404)
  const s = db.submissions.find(x => x.assignmentId === assignment.id && x.studentId === req.user.id)
  if (!s) return res.status(404).json({ error: 'No submission found.' })
  const items = (assignment.questions || []).map((q, i) => ({
    text: q.text,
    yours: q.type === 'short' ? String(s.answers?.[i] ?? '') : q.type === 'multi' ? (Array.isArray(s.answers?.[i]) ? s.answers[i].map(j => q.options[j]).filter(Boolean).join(', ') : '') : (Number.isInteger(s.answers?.[i]) && q.options?.[s.answers[i]]) || '',
    correct: q.type === 'short' ? q.answers.join(' / ') : q.type === 'multi' ? q.answer.map(j => q.options[j]).join(', ') : q.options[q.answer],
    isRight: right(q, s.answers?.[i])
  }))
  res.json({ title: assignment.title, score: s.score, total: s.total, submittedAt: s.submittedAt, instructions: assignment.instructions, items })
})
api.get('/student/submissions/:id/file', student, (req, res) => {
  const submission = db.submissions.find(x => x.id === req.params.id && x.studentId === req.user.id)
  if (!submission?.fileExt) return res.sendStatus(404)
  const file = path.join(SUBMISSION_DIR, submission.id + '.' + submission.fileExt)
  if (!fs.existsSync(file)) return res.sendStatus(404)
  res.download(file, submission.fileName.replace(/["\r\n]/g, ''))
})
api.get('/student/announcements', student, (req, res) => res.json(db.announcements.filter(a => canSee(me(req), a)).sort((a, b) => b.createdAt - a.createdAt)))
api.get('/student/messages', student, (req, res) => res.json(db.messages.filter(m => m.studentId === req.user.id).sort((a, b) => a.sentAt - b.sentAt)))
api.post('/student/messages', student, (req, res) => {
  const body = String(req.body.body || '').trim(), course = String(req.body.course || '').trim()
  if (!body || body.length > 2000 || course.length > 120) return res.status(400).json({ error: 'Message must be up to 2,000 characters and course name up to 120 characters.' })
  db.messages.push({ id: id(), studentId: req.user.id, from: 'student', course, body, sentAt: Date.now() })
  save(); res.json({ ok: true })
})
api.get('/staff/messages', staff, (_q, res) => res.json(db.messages.map(m => {
  const st = db.students.find(x => x.id === m.studentId)
  return { ...m, studentName: st?.preferredName || st?.name || 'Removed student', index: st?.index || '' }
}).sort((a, b) => a.sentAt - b.sentAt)))
api.post('/staff/messages/:studentId', staff, (req, res) => {
  if (!db.students.some(x => x.id === req.params.studentId)) return res.sendStatus(404)
  const body = String(req.body.body || '').trim(), course = String(req.body.course || '').trim()
  if (!body || body.length > 2000 || course.length > 120) return res.status(400).json({ error: 'Message must be up to 2,000 characters and course name up to 120 characters.' })
  db.messages.push({ id: id(), studentId: req.params.studentId, from: 'staff', staffId: req.user.id, course, body, sentAt: Date.now() })
  save(); res.json({ ok: true })
})
api.get('/student/materials', student, (req, res) => { const st = me(req); res.json(db.materials.filter(m => canSee(st, m)).map(({ by, ext, ...m }) => m)) })
api.get('/student/materials/:id/file', student, (req, res) => { const m = db.materials.find(x => x.id === req.params.id && x.kind === 'file'); m && canSee(me(req), m) ? sendMat(m, res) : res.sendStatus(404) })

// ---- proctored quiz sessions ----
const findQuiz = (t) => db.quizzes.find(q => q.token === String(t))
const VIOL = new Set(['tab_hidden', 'fullscreen_exit', 'copy_paste'])
const countV = (ev) => ev.filter(e => VIOL.has(e.type)).length
const deadline = (s, q) => s.startedAt + q.minutes * 60e3
function finish(s, q, answers, extra = {}) {
  const st = db.students.find(x => x.id === s.studentId), ans = Array.isArray(answers) ? answers : []
  const score = q.questions.reduce((n, x, i) => n + (right(x, ans[i]) ? 1 : 0), 0)
  const passed = q.passingScore > 0 && score >= q.passingScore
  const a = { id: id(), quizId: q.id, studentId: s.studentId, index: st?.index, name: st?.name, score, total: q.questions.length, submittedAt: Date.now(), startedAt: s.startedAt, violations: countV(s.events), events: s.events, snaps: s.snaps, sessionId: s.id, late: Date.now() > deadline(s, q) + 20e3, answers: ans, questions: q.questions, allowReview: q.allowReview !== false, passed, ...extra }
  db.attempts.push(a); db.sessions = db.sessions.filter(x => x.id !== s.id)
  if (passed && !db.certificates.some(c => c.quizId === q.id && c.studentId === s.studentId)) {
    db.certificates.push({ id: id(), quizId: q.id, title: q.title, studentId: s.studentId, score, total: q.questions.length, createdAt: Date.now() })
  }
  save(); return a
}
api.post('/quiz/:token/start', student, (req, res) => {
  const q = findQuiz(req.params.token); if (!q) return res.status(404).json({ error: 'Quiz not found. Check the link or code.' })
  const st = avail(q); if (st !== 'open') return res.status(403).json({ error: st === 'not open yet' ? `This quiz opens ${new Date(q.opensAt).toLocaleString()}.` : `This quiz is ${st}.` })
  if (db.attempts.some(a => a.quizId === q.id && a.studentId === req.user.id)) return res.status(409).json({ error: 'You have already taken this quiz.' })
  if (!q.testing && !me(req)?.photo) return res.status(403).json({ error: 'A clear, recent profile photo is required for this exam. Upload one under Profile, then try again.' })
  let s = db.sessions.find(x => x.quizId === q.id && x.studentId === req.user.id)
  if (s && Date.now() > deadline(s, q) + 20e3) { finish(s, q, [], { abandoned: true }); return res.status(409).json({ error: 'Your time for this quiz has expired.' }) }
  if (!s) { s = { id: id(), quizId: q.id, studentId: req.user.id, startedAt: Date.now(), events: [], snaps: 0 }; db.sessions.push(s); save() }
  res.json({ title: q.title, remaining: Math.max(0, Math.round((deadline(s, q) - Date.now()) / 1000)), webcam: q.webcam, maxViolations: q.maxViolations, violations: countV(s.events), questions: q.questions.map(publicQ) })
})
const sessionOf = (req, res) => { const q = findQuiz(req.params.token), s = q && db.sessions.find(x => x.quizId === q.id && x.studentId === req.user.id); if (!s) res.status(404).json({ error: 'No active attempt' }); return s ? { q, s } : null }
api.post('/quiz/:token/event', student, (req, res) => {
  const x = sessionOf(req, res); if (!x) return
  const type = String(req.body.type); if (!['tab_hidden', 'fullscreen_exit', 'copy_paste', 'webcam_denied', 'webcam_lost'].includes(type)) return res.status(400).json({ error: 'Bad event' })
  if (x.s.events.length < 200) x.s.events.push({ type, at: Date.now() }); save()
  const v = countV(x.s.events); res.json({ violations: v, autoSubmit: x.q.maxViolations > 0 && v >= x.q.maxViolations })
})
api.post('/quiz/:token/snapshot', student, (req, res) => {
  const x = sessionOf(req, res); if (!x) return
  const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(String(req.body.image || '')); if (!m || m[1].length > 200e3 || x.s.snaps >= 120) return res.status(400).json({ error: 'Bad snapshot' })
  const buf = Buffer.from(m[1], 'base64'); if (buf[0] !== 0xff || buf[1] !== 0xd8) return res.status(400).json({ error: 'Not a JPEG' })
  fs.mkdirSync(path.join(SNAP_DIR, x.s.id), { recursive: true }); fs.writeFileSync(path.join(SNAP_DIR, x.s.id, x.s.snaps + '.jpg'), buf); x.s.snaps++; save(); res.json({ ok: true })
})
api.post('/quiz/:token/submit', student, (req, res) => {
  const x = sessionOf(req, res); if (!x) return res.status(409).json({ error: 'No active attempt (already submitted?)' })
  const a = finish(x.s, x.q, req.body.answers); res.json({ score: a.score, total: a.total, late: a.late })
})

app.use('/api', api)
const dist = path.join(__dir, '..', 'dist')
if (fs.existsSync(dist)) { app.use(express.static(dist)); app.get('*', (_q, res) => res.sendFile(path.join(dist, 'index.html'))) }
const PORT = process.env.PORT || 3001
const server = process.env.TLS_KEY && process.env.TLS_CERT ? https.createServer({ key: fs.readFileSync(process.env.TLS_KEY), cert: fs.readFileSync(process.env.TLS_CERT) }, app) : app
server.listen(PORT, () => console.log(`ClassPal learn app on ${process.env.TLS_KEY ? 'https' : 'http'}://localhost:${PORT}`))
