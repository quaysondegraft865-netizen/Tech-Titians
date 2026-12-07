import { useEffect, useState } from 'react'
import { ArrowLeft } from 'lucide-react'

function Brand(){ return <div className="brand"><img className="brand-mark" src="/quizsnap-logo.svg" alt=""/><span>ClassPal learn app</span></div> }

export default function Splash({ onComplete }: { onComplete: () => void }) {
  const [done, setDone] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => { setDone(true); onComplete() }, 1800)
    return () => clearTimeout(t)
  }, [onComplete])
  if (done) return null
  return (
    <div className="splash">
      <div className="splash-inner">
        <Brand/>
        <h1 style={{ marginTop: 24, fontSize: 'clamp(32px, 7vw, 52px)', fontFamily: 'Manrope,sans-serif', fontWeight: 800, letterSpacing: '-2px' }}>ClassPal learn app</h1>
        <p style={{ marginTop: 10, color: '#858585', fontSize: '14px' }}>Secure online assessments</p>
        <div style={{ marginTop: 32, width: 200, height: 4, background: '#eee', borderRadius: 2, overflow: 'hidden' }}>
          <div className="splash-bar" style={{ width: '0%', height: '100%', background: '#f3b600', borderRadius: 2, transition: 'width 1.6s ease' }}></div>
        </div>
      </div>
    </div>
  )
}
