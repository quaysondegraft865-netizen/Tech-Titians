import { useEffect, useState } from 'react'
import './partner-slideshow.css'

const slides = [
  { image: '/partner-developer-1.png', name: 'DE-GRAFT', phone: '0248614163', alt: 'DE-GRAFT, partner developer' },
  { image: '/quizsnap-team-banner-reference.jpg', name: 'CHARLES', alt: 'CHARLES, partner developer' }
]

export default function PartnerDeveloperSlideshow() {
  const [activeSlide, setActiveSlide] = useState(0)

  useEffect(() => {
    const timer = window.setInterval(() => {
      setActiveSlide(current => (current + 1) % slides.length)
    }, 30000)
    return () => window.clearInterval(timer)
  }, [])

  return <section className="partner-slideshow" aria-label="Partner developers">
    <article className="partner-slide" key={activeSlide} aria-live="polite">
      <img src={slides[activeSlide].image} alt={slides[activeSlide].alt} />
      <div className="partner-slide-copy">
        <small>ClassPal learn app partner developers</small>
        <h2>{slides[activeSlide].name}</h2>
        <p>Meet the people collaborating with ClassPal learn app.</p>
        {'phone' in slides[activeSlide] && <p>Phone: {slides[activeSlide].phone}</p>}
      </div>
    </article>
    <div className="partner-slide-dots" aria-label="Choose a developer">
      {slides.map((slide, index) => <button
        key={slide.image}
        type="button"
        className={index === activeSlide ? 'active' : ''}
        aria-label={`Show ${slide.name}`}
        aria-pressed={index === activeSlide}
        onClick={() => setActiveSlide(index)}
      />)}
    </div>
  </section>
}
