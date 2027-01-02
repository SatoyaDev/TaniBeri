import { useEffect, useRef, useState } from 'react'

function getInitialPhase() {
  if (typeof window === 'undefined') {
    return 'done'
  }
  if (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    return 'done'
  }
  if (typeof window.IntersectionObserver !== 'function') {
    return 'done'
  }
  return 'hidden'
}

/**
 * Pembungkus animasi scroll Fade Up ringan berbasis IntersectionObserver.
 * - Muncul sekali saja saat pertama masuk viewport (`unobserve` setelah tampil).
 * - Menghormati `prefers-reduced-motion: reduce`.
 * - Setelah transisi selesai (`done`), transform dilepas agar tidak menyisakan stacking context.
 */
export default function FadeUp({
  children,
  className = '',
  delay = 0,
  style,
}) {
  const containerRef = useRef(null)
  const [phase, setPhase] = useState(getInitialPhase)

  useEffect(() => {
    if (phase !== 'hidden') {
      return undefined
    }
    const el = containerRef.current
    if (!el) {
      return undefined
    }

    let rafId = null
    const triggerEnter = () => {
      rafId = window.requestAnimationFrame(() => {
        setPhase((prev) => (prev === 'hidden' ? 'entering' : prev))
      })
    }

    const observer = new window.IntersectionObserver(
      (entries) => {
        const isVisible = entries.some((entry) => entry.isIntersecting)
        if (isVisible) {
          observer.unobserve(el)
          triggerEnter()
        }
      },
      {
        threshold: 0.01,
        rootMargin: '0px',
      }
    )

    observer.observe(el)

    return () => {
      observer.disconnect()
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId)
      }
    }
  }, [phase])

  useEffect(() => {
    if (phase !== 'entering') {
      return undefined
    }
    const settleMs = Math.max(0, Number(delay) || 0) + 540
    const timer = window.setTimeout(() => {
      setPhase('done')
    }, settleMs)

    return () => window.clearTimeout(timer)
  }, [phase, delay])

  const phaseClass =
    phase === 'hidden'
      ? 'tb-fade-up-hidden'
      : phase === 'entering'
        ? 'tb-fade-up-entering'
        : 'tb-fade-up-done'

  const mergedStyle =
    phase === 'entering' && delay > 0
      ? { ...style, transitionDelay: `${delay}ms` }
      : style

  return (
    <div
      ref={containerRef}
      style={mergedStyle}
      className={[phaseClass, className].filter(Boolean).join(' ')}
    >
      {children}
    </div>
  )
}
