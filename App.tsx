import { useEffect, useState } from 'react'
import { call, setToken, getToken, quizTokenFrom } from './api'
import Staff from './Staff'
import Quiz from './Quiz'
import Profile from './Profile'
import MyQuizzes from './MyQuizzes'
import Materials from './Materials'
import Register from './Register'
import StudentLearning from './StudentLearning'
import PartnerDeveloperSlideshow from './PartnerDeveloperSlideshow'
import Splash from './Splash'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { ArrowLeft, ArrowRight, BookOpen, CalendarDays, ChartNoAxesColumn, ChevronDown, ClipboardList, Clock3, FileText, GraduationCap, Home, LogOut, ShieldCheck, UserCircle, X } from 'lucide-react'

type Page = 'home' | 'index' | 'code' | 'staff' | 'dashboard' | 'staffdash' | 'quiz' | 'reset' | 'register'
function Brand(){ return <div className="brand"><img className="brand-mark" src="/quizsnap-logo.svg" alt=""/><span>ClassPal learn app</span></div> }
function App(){
  const [page,setPage]=useState<Page>('home')
  const [indexNo,setIndexNo]=useState('')
  const [code,setCode]=useState('')
  const [staffOpen,setStaffOpen]=useState(false)
  const [profileOpen,setProfileOpen]=useState(false)
  const [active,setActive]=useState('Overview')
  const [quizCode,setQuizCode]=useState('')
  const [notice,setNotice]=useState('')
  const [staffEmail,setStaffEmail]=useState('')
  const [staffPw,setStaffPw]=useState('')
  const [staffUser,setStaffUser]=useState<any>(null)
  const [student,setStudent]=useState<any>(null)
  const [pending,setPending]=useState('')
  const [attempts,setAttempts]=useState<any[]>([])
  const [schedule,setSchedule]=useState<any[]>([])
  const [materials,setMaterials]=useState<any[]>([])
  const [courses,setCourses]=useState<any[]>([])
  const [resetToken,setResetToken]=useState('')
  const [newCode,setNewCode]=useState('')
  const [splash,setSplash]=useState(true)
  const loadAttempts=()=>{call('student','GET','/student/attempts').then(setAttempts).catch(()=>{});call('student','GET','/student/schedule').then(setSchedule).catch(()=>{});call('student','GET','/student/materials').then(setMaterials).catch(()=>{});call('student','GET','/student/courses').then(setCourses).catch(()=>{})}
  const fmt=(t?:number)=>t?new Date(t).toLocaleString([], {dateStyle:'medium',timeStyle:'short'}):''
  const startFrom=(t:string)=>{setPending(t);go('quiz')}
  const doReset=async()=>{if(newCode.length!==4){setNotice('Choose a 4-digit code.');return}try{await call(null,'POST','/student/reset',{token:resetToken,code:newCode});history.replaceState({},'','/');setResetToken('');setNewCode('');go('index');setNotice('Code updated. Sign in with your new code.')}catch(e:any){setNotice(e.message)}}
  useEffect(()=>{
    const sp=new URLSearchParams(location.search),q=sp.get('quiz'); if(q)setPending(q)
    const rt=sp.get('reset'); if(rt){setResetToken(rt);setPage('reset');return}
    if(getToken('staff'))call('staff','GET','/staff/me').then(u=>{setStaffUser(u);setPage('staffdash')}).catch(()=>setToken('staff',''))
    else if(getToken('student')){try{const u=JSON.parse(sessionStorage.getItem('qs_student_user')||'null');if(u){setStudent(u);setPage('dashboard');loadAttempts()}}catch{}}
  },[])
  const go=(p:Page)=>{setPage(p);setNotice('');window.scrollTo(0,0)}
  const navItems=['Overview','Quizzes','Calendar','Learning','Courses','Materials','Profile','Results']
  const latest=[...attempts].sort((a,b)=>b.submittedAt-a.submittedAt)[0]
  const hr=new Date().getHours(),hello=hr<12?'Good morning':hr<17?'Good afternoon':'Good evening'
  const continueLogin=()=>{if(!indexNo.trim()){setNotice('Enter your index / admission number to continue.');return}go('code')}
  const signIn=async()=>{if(code.length!==4){setNotice('Enter your 4-digit login code.');return}
    try{const d=await call(null,'POST','/student/login',{index:indexNo,code});setToken('student',d.token);sessionStorage.setItem('qs_student_user',JSON.stringify(d.user));setStudent(d.user);setCode('');loadAttempts();go(pending?'quiz':'dashboard')}catch(e:any){setNotice(e.message)}}
  const staffSignIn=async()=>{try{const d=await call(null,'POST','/staff/login',{email:staffEmail,password:staffPw});setToken('staff',d.token);setStaffUser(d.user);setStaffPw('');go('staffdash')}catch(e:any){setNotice(e.message)}}
  const studentLogout=()=>{setToken('student','');sessionStorage.removeItem('qs_student_user');setStudent(null);setAttempts([]);go('home')}
  const staffLogout=()=>{setToken('staff','');setStaffUser(null);go('home')}
  const startQuiz=()=>{if(!quizCode.trim()){setNotice('Paste a quiz link or code to continue.');return}setPending(quizTokenFrom(quizCode));if(getToken('student')){go('quiz')}else{go('index');setNotice('Sign in with your index number to start the quiz.')}}
  return <div className="app">
    {splash && <Splash onComplete={()=>setSplash(false)}/>}
    {!splash && page==='home' && (
      <>
      <header className="landing-header"><Brand/><div className="header-actions"><button className="text-button" onClick={()=>go('index')}>Student login</button><button className="staff-button" onClick={()=>go('staff')}>Staff login <ArrowRight size={15}/></button></div></header>
      <section className="hero">
        <div className="hero-copy"><span className="eyebrow">Secure · Proctored · Reliable</span><h1>Secure online<br/>assessments.<br/><em>Built for your<br/>institution.</em></h1><p>ClassPal learn app is a secure assessment platform for proctored quizzes and student dashboards. Enter your quiz token from your lecturer to begin.</p>
          <div className="quiz-entry"><input value={quizCode} onChange={e=>setQuizCode(e.target.value)} placeholder="Paste quiz link or code"/><button onClick={startQuiz}>Start quiz</button></div>
          <small>Paste the full quiz link or just the code (e.g. KTDie54-3Sx9i)</small>
          {notice && <div className="notice">{notice}</div>}
          <div className="hero-links"><button onClick={()=>go('index')}>Student sign in</button><span>·</span><button onClick={()=>go('staff')}>Staff login</button><span>·</span><button onClick={()=>go('register')}>Create account</button></div>
        </div>
        <div className="hero-visual"><div className="visual-window"><div className="window-top"><i/><i/><i/></div><div className="window-content"><div className="sun"></div><div className="plant">♧</div><div className="desk-logo"><img className="brand-mark" src="/quizsnap-logo.svg" alt=""/> ClassPal learn app</div></div></div></div>
      </section>
      <section className="landing-feature"><img className="feature-img" src="/graduation-portrait.png" alt="Young Scholars’ Graduation Portrait"/><p className="feature-caption">Young Scholars’ Graduation</p></section>
      <footer className="landing-footer"><span>© ClassPal learn app</span><span>Secure online assessments</span></footer>
      </>
    )}

    {page==='register' && <Register onBack={()=>go('index')}/>}

    {(page==='index'||page==='code'||page==='staff'||page==='reset') && <main className="auth-page">
      <div className="auth-top"><button onClick={()=>go('home')} className="back-link"><ArrowLeft size={16}/> Back to home</button>{page!=='staff'&&page!=='reset'&&<button className="staff-link" onClick={()=>go('staff')}>Staff login</button>}</div>
      <section className="auth-card">
        <div className="auth-brand"><Brand/><p>{page==='staff'?'Staff access to ClassPal learn app': 'Student sign-in with your index number'}</p></div>
        {page==='index' && <><h3>Student sign in</h3><label>INDEX / ADMISSION NUMBER</label><input className="auth-input" value={indexNo} onChange={e=>setIndexNo(e.target.value)} placeholder="E.g. BEC/TS/23/..." onKeyDown={e=>e.key==='Enter'&&continueLogin()}/><button className="yellow-submit" onClick={continueLogin}>Continue</button><p className="auth-help">Not in a class yet? <button onClick={()=>go('register')}>Create an account</button> · Already have one? <button onClick={()=>setNotice('Ask your lecturer to add your index number and issue a 4-digit login code.')}>Get added to a class</button></p></>}
        {page==='code' && <><h3>Enter your 4-digit login code.</h3><p className="field-hint">Enter your 4-digit login code</p><label>4-DIGIT CODE</label><input className="auth-input code-input" inputMode="numeric" maxLength={4} value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,'').slice(0,4))} placeholder="••••" onKeyDown={e=>e.key==='Enter'&&signIn()}/><button className="yellow-submit" onClick={signIn}>Sign in</button><div className="auth-options"><button onClick={async()=>{try{const d=await call(null,'POST','/student/reset-request',{index:indexNo});setNotice(d.message)}catch(e:any){setNotice(e.message)}}}>Forgot code? Reset by email</button><span>·</span><button onClick={()=>go('index')}>Different index</button></div></>}
        {page==='reset' && <><h3>Choose a new login code</h3><label>NEW 4-DIGIT CODE</label><input className="auth-input code-input" inputMode="numeric" maxLength={4} value={newCode} onChange={e=>setNewCode(e.target.value.replace(/\D/g,'').slice(0,4))} placeholder="••••" onKeyDown={e=>e.key==='Enter'&&doReset()}/><button className="yellow-submit" onClick={doReset}>Save new code</button></>}
        {page==='staff' && <><h3>Staff login</h3><label>STAFF EMAIL</label><input className="auth-input" type="email" autoComplete="username" value={staffEmail} onChange={e=>setStaffEmail(e.target.value)} placeholder="Enter your staff email"/><label>PASSWORD</label><input className="auth-input" type="password" autoComplete="current-password" value={staffPw} onChange={e=>setStaffPw(e.target.value)} onKeyDown={e=>e.key==='Enter'&&staffSignIn()} placeholder="Enter your password"/><button className="yellow-submit" onClick={staffSignIn}>Sign in</button><p className="auth-help"><button onClick={()=>go('index')}>Student login</button></p></>}
        {notice&&<div className="notice">{notice}</div>}
        <p className="auth-bottom">Have a quiz link or code? <button onClick={()=>go('home')}>Start from the home page</button></p>
      </section>
    </main>}

    {page==='staffdash' && staffUser && <Staff user={staffUser} onLogout={staffLogout}/>}
    {page==='quiz' && <Quiz token={pending} onExit={()=>{setPending('');history.replaceState({},'','/');loadAttempts();setActive('Quizzes');go('dashboard')}}/>}
    {page==='dashboard' && <main className="dashboard">
      <header className="dash-header"><Brand/><div className="dash-profile-wrap"><button className="profile-pill" onClick={()=>setProfileOpen(!profileOpen)}><span className="avatar">{student?.name?.split(' ').map((w:string)=>w[0]).slice(0,2).join('').toUpperCase()}</span><span><b>{student?.name}</b><small>{student?.index}</small></span><ChevronDown size={16}/></button>{profileOpen&&<div className="profile-menu"><b>{student?.name}</b><button onClick={()=>{setActive('Profile');setProfileOpen(false)}}><UserCircle size={15}/> Profile</button><button onClick={studentLogout}><LogOut size={15}/> Log out</button></div>}</div></header>
      <nav className="top-navbar"><div className="top-navbar-inner"><div className="navbar-brand"><Brand/></div><div className="navbar-tabs">{navItems.map((n,i)=><button key={n} className={active===n?'active':''} onClick={()=>setActive(n)}>{[<Home/>,<ClipboardList/>,<CalendarDays/>,<GraduationCap/>,<BookOpen/>,<FileText/>,<UserCircle/>,<ChartNoAxesColumn/>][i]}{n}</button>)}</div></div></nav>
      <div className="dash-content"><div className="greeting"><div><h1>{hello}, {student?.name?.split(' ')[0]}</h1><p>Your quiz history and quick actions.</p></div></div>
{active==='Overview'?<div className="dash-grid"><section className="activity-panel"><div className="section-heading"><h2>Latest result</h2></div>
          {latest?<div className="activity-card"><div className="activity-icon"><ClipboardList/></div><div style={{flex:1}}><b>{latest.quiz}</b><p>Score: {(latest.total?Math.round(latest.score/latest.total*1000)/10:0).toFixed(1)}%</p></div><button className="link-btn" onClick={()=>setActive('Quizzes')}>View result</button></div>:<div className="empty-state"><ClipboardList/><p>No results yet</p></div>}
          <div className="section-heading upcoming"><h2>Upcoming</h2></div>{schedule.filter(x=>!x.done).length?schedule.filter(x=>!x.done).slice(0,4).map(x=><div className="activity-card" key={x.id} style={{marginBottom:8}}><div className="activity-icon"><CalendarDays/></div><div style={{flex:1}}><b>{x.title}</b><p>{x.status==='open'?(x.closesAt?'Open until '+fmt(x.closesAt):'Open now'):'Opens '+fmt(x.opensAt)}</p></div>{x.token&&<button className="link-btn" onClick={()=>startFrom(x.token)}>Start</button>}</div>):<div className="empty-state"><CalendarDays/><p>No upcoming examinations</p></div>}</section>
          <section className="main-dash"><PartnerDeveloperSlideshow/><div className="section-heading" style={{margin:'20px 0 10px'}}><h2>At a glance</h2></div><div className="quick-links glance"><button onClick={()=>setActive('Quizzes')}><ClipboardList/><b>{attempts.length}</b><small>Quizzes taken</small></button><button onClick={()=>setActive('Calendar')}><CalendarDays/><b>Calendar</b><small>Exam schedule</small></button><button onClick={()=>setActive('Profile')}><UserCircle/><b>Profile</b><small>Account & settings</small></button></div></section></div>
        :active==='Learning'?<StudentLearning/>:active==='Courses'?<section className="simple-panel"><h2>My courses</h2>{courses.length?courses.map(c=><div className="row-card" key={c.id}><div><b>{c.name}</b><p>{c.code?'Code: '+c.code+' · ':''}{c.groupName}</p></div><button className="link-btn" onClick={async()=>{try{await call('student','POST','/student/courses/'+encodeURIComponent(c.id)+'/enroll',{});setCourses(courses.map(x=>x.id===c.id?{...x,enrolled:true}:x))}catch(e:any){setNotice(e.message)}}}>{c.enrolled?'Enrolled':'Enroll'}</button></div>):<p>No courses are available in your class groups yet.</p>}</section>:active==='Materials'?<Materials materials={materials}/>:(active==='Quizzes'||active==='Results')?<MyQuizzes schedule={schedule} attempts={attempts} onStart={startFrom}/>:active==='Profile'?<Profile onLogout={studentLogout} onName={n=>{const u={...student,name:n};setStudent(u);sessionStorage.setItem('qs_student_user',JSON.stringify(u))}}/>:<section className="simple-panel"><h2>{active}</h2>{(active==='Scores'||active==='Results')&&(attempts.length?<table className="tbl"><thead><tr><th>Quiz</th><th>Score</th><th>%</th><th>Date</th></tr></thead><tbody>{attempts.map(a=><tr key={a.id}><td>{a.quiz}</td><td>{a.score}/{a.total}</td><td>{Math.round(a.score/a.total*100)}%</td><td>{new Date(a.submittedAt).toLocaleDateString()}</td></tr>)}</tbody></table>:null)}{active==='Calendar'&&(schedule.length?schedule.map(x=>{const d=new Date(x.opensAt||x.closesAt||Date.now());return <div className="cal-item" key={x.id}><div className="cal-date">{d.toLocaleDateString([], {month:'short'})}<br/><span style={{fontSize:18}}>{d.getDate()}</span></div><div style={{flex:1}}><b>{x.title}</b><p>{x.minutes} min · {x.done?'Completed':x.status==='open'?'Open now'+(x.closesAt?' until '+fmt(x.closesAt):''):'Opens '+fmt(x.opensAt)}</p></div>{x.token&&<button className="link-btn" onClick={()=>startFrom(x.token)}>Start</button>}</div>}):null)}{active==='Materials'&&(materials.length?materials.map(m=><div className="cal-item" key={m.id}><div style={{flex:1}}><b>{m.title}</b><p>{m.note||(Array.isArray(m.className)?m.className.join(', '):m.className)||'All classes'}</p></div><a className="link-btn" href={m.url} target="_blank" rel="noopener noreferrer">Open</a></div>):null)}{active==='Profile'&&<p>{student?.name} · {student?.index}{student?.className?.length?' · '+(Array.isArray(student.className)?student.className.join(', '):student.className):''}</p>}<p>{active==='Scores'?(attempts.length?'':'Your assessment scores will appear here.'):active==='Calendar'?(schedule.length?'':'No scheduled examinations.'):active==='Materials'?(materials.length?'':'No learning materials yet.'):active==='Profile'?'Your student account and settings.':'Your examination results will appear here.'}</p></section>}
      </div>
    </main>}
  </div>
}
export default App