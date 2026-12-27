import { useEffect, useId, useRef, useState } from 'react'
import { useAuthBearState } from './useAuthBear.ts'

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value))
}

export function AuthBearMascot() {
  const uid = useId().replace(/:/g, '')
  const { pose, readingProgress, errorShakeKey } = useAuthBearState()
  const svgRef = useRef<SVGSVGElement>(null)
  const headRef = useRef<SVGGElement>(null)
  const leftPupilRef = useRef<SVGGElement>(null)
  const rightPupilRef = useRef<SVGGElement>(null)
  const [blinking, setBlinking] = useState(false)
  const [earTwitch, setEarTwitch] = useState(false)

  const targetRef = useRef({ ex: 0, ey: 0, hx: 0, hy: 0, hrot: 0 })
  const currentRef = useRef({ ex: 0, ey: 0, hx: 0, hy: 0, hrot: 0 })
  const poseRef = useRef(pose)
  const readingRef = useRef(readingProgress)

  useEffect(() => {
    poseRef.current = pose
    readingRef.current = readingProgress
  }, [pose, readingProgress])

  // Natural periodic blinking and occasional subtle ear twitch
  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced) return

    let blinkTimeout: number | undefined
    let blinkCloseTimeout: number | undefined
    let twitchTimeout: number | undefined
    let twitchResetTimeout: number | undefined

    function scheduleBlink() {
      const delay = 2600 + Math.random() * 3400
      blinkTimeout = window.setTimeout(() => {
        if (poseRef.current !== 'password-covering') {
          setBlinking(true)
          blinkCloseTimeout = window.setTimeout(() => setBlinking(false), 145)
        }
        scheduleBlink()
      }, delay)
    }

    function scheduleTwitch() {
      const delay = 5200 + Math.random() * 5800
      twitchTimeout = window.setTimeout(() => {
        setEarTwitch(true)
        twitchResetTimeout = window.setTimeout(() => setEarTwitch(false), 380)
        scheduleTwitch()
      }, delay)
    }

    scheduleBlink()
    scheduleTwitch()

    return () => {
      if (blinkTimeout) window.clearTimeout(blinkTimeout)
      if (blinkCloseTimeout) window.clearTimeout(blinkCloseTimeout)
      if (twitchTimeout) window.clearTimeout(twitchTimeout)
      if (twitchResetTimeout) window.clearTimeout(twitchResetTimeout)
    }
  }, [])

  // Smooth 60fps pointer tracking + pose-driven gaze interpolation
  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    function handlePointerMove(event: PointerEvent) {
      const svg = svgRef.current
      if (!svg) return
      const rect = svg.getBoundingClientRect()
      const cx = rect.left + rect.width * 0.5
      const cy = rect.top + rect.height * 0.54
      const dx = event.clientX - cx
      const dy = event.clientY - cy
      const dist = Math.hypot(dx, dy)
      const angle = Math.atan2(dy, dx)
      const norm = clamp(dist / 260, 0, 1)

      targetRef.current = {
        ex: Math.cos(angle) * norm * 5.6,
        ey: Math.sin(angle) * norm * 3.8,
        hx: Math.cos(angle) * norm * 2.8,
        hy: Math.sin(angle) * norm * 1.8,
        hrot: clamp((dx / 320) * 3.2, -3.6, 3.6),
      }
    }

    function handlePointerLeave() {
      targetRef.current = { ex: 0, ey: 0, hx: 0, hy: 0, hrot: 0 }
    }

    window.addEventListener('pointermove', handlePointerMove, { passive: true })
    document.addEventListener('pointerleave', handlePointerLeave)

    let rafId = 0
    let lastEyeTransform = ''
    let lastHeadTransform = ''
    function tick() {
      if (document.hidden) {
        rafId = window.requestAnimationFrame(tick)
        return
      }
      const activePose = poseRef.current
      let desiredEx = targetRef.current.ex
      let desiredEy = targetRef.current.ey
      let desiredHx = targetRef.current.hx
      let desiredHy = targetRef.current.hy
      let desiredHrot = targetRef.current.hrot

      if (activePose === 'reading') {
        const sweep = (readingRef.current - 0.5) * 8.4
        desiredEx = clamp(sweep, -4.5, 4.5)
        desiredEy = 3.8
        desiredHx = clamp(sweep * 0.35, -2.2, 2.2)
        desiredHy = 2.0
        desiredHrot = clamp(sweep * 0.55, -2.6, 2.6)
      } else if (activePose === 'password-covering') {
        desiredEx = 0
        desiredEy = 1.0
        desiredHx = 0
        desiredHy = -0.8
        desiredHrot = 0
      } else if (activePose === 'password-peeping') {
        // Peeking right eye glances down toward the password box with a subtle cursor hint
        desiredEx = clamp(-1.2 + targetRef.current.ex * 0.25, -2.8, 2.4)
        desiredEy = 2.6
        desiredHx = 1.0
        desiredHy = 0.6
        desiredHrot = 2.4
      } else if (activePose === 'password-revealed') {
        // Watches the revealed password openly
        desiredEx = clamp(-0.8 + targetRef.current.ex * 0.3, -2.6, 2.6)
        desiredEy = 3.6
        desiredHx = 1.4
        desiredHy = 1.2
        desiredHrot = 3.4
      } else if (activePose === 'submitting') {
        desiredEx = 0
        desiredEy = 2.4
        desiredHx = 0
        desiredHy = 1.6
        desiredHrot = 0
      } else if (activePose === 'error') {
        desiredEx = -1.6
        desiredEy = -0.8
        desiredHx = -1.4
        desiredHy = 0.4
        desiredHrot = -5.5
      }

      const ease = reduced ? 1 : 0.16
      const c = currentRef.current
      c.ex += (desiredEx - c.ex) * ease
      c.ey += (desiredEy - c.ey) * ease
      c.hx += (desiredHx - c.hx) * ease
      c.hy += (desiredHy - c.hy) * ease
      c.hrot += (desiredHrot - c.hrot) * ease

      const eyeTransform = `translate(${c.ex.toFixed(2)} ${c.ey.toFixed(2)})`
      if (eyeTransform !== lastEyeTransform) {
        lastEyeTransform = eyeTransform
        leftPupilRef.current?.setAttribute('transform', eyeTransform)
        rightPupilRef.current?.setAttribute('transform', eyeTransform)
      }

      const headTransform = `translate(${c.hx.toFixed(2)} ${c.hy.toFixed(2)}) rotate(${c.hrot.toFixed(2)} 110 96)`
      if (headTransform !== lastHeadTransform) {
        lastHeadTransform = headTransform
        headRef.current?.setAttribute('transform', headTransform)
      }

      rafId = window.requestAnimationFrame(tick)
    }

    rafId = window.requestAnimationFrame(tick)

    return () => {
      window.cancelAnimationFrame(rafId)
      window.removeEventListener('pointermove', handlePointerMove)
      document.removeEventListener('pointerleave', handlePointerLeave)
    }
  }, [])

  const isCovering =
    pose === 'password-covering' || pose === 'password-peeping' || pose === 'password-revealed'
  const isPeeping = pose === 'password-peeping'
  const isRevealed = pose === 'password-revealed'
  const isError = pose === 'error'
  const isSubmitting = pose === 'submitting'
  const isReading = pose === 'reading'

  const furGrad = `bear-fur-${uid}`
  const earGrad = `bear-ear-${uid}`
  const innerEarGrad = `bear-inner-ear-${uid}`
  const muzzleGrad = `bear-muzzle-${uid}`
  const pawGrad = `bear-paw-${uid}`
  const blushGrad = `bear-blush-${uid}`
  const capGrad = `bear-cap-${uid}`

  // Left paw covers left eye completely (left eye at 83, 87; paw centered at 52, 149 -> +31, -40)
  const leftPawTransform = isCovering
    ? 'translate(31px, -40px) rotate(12deg)'
    : 'translate(0px, 0px) rotate(0deg)'

  // Right paw covers right eye tightly on focus (right eye at 137, 87; paw at 168, 149 -> -31, -40),
  // stays raised while parting fingers on typing, and drops slightly lower when password is revealed
  const rightPawTransform = isRevealed
    ? 'translate(-26px, -23px) rotate(-8deg)'
    : isPeeping
      ? 'translate(-31px, -39px) rotate(-8deg)'
      : isCovering
        ? 'translate(-31px, -40px) rotate(-12deg)'
        : 'translate(0px, 0px) rotate(0deg)'

  // Finger parting angles on right paw around palm base (y=144):
  // Closed when covering empty password; parted into a clear window over the right eye when peeping; wider when revealed
  const fingerLeftPart = isRevealed
    ? 'translate(-5.5px, 0px) rotate(-26deg)'
    : isPeeping
      ? 'translate(-4px, 0px) rotate(-21deg)'
      : 'translate(0px, 0px) rotate(0deg)'

  const fingerRightPart = isRevealed
    ? 'translate(5.5px, 0px) rotate(26deg)'
    : isPeeping
      ? 'translate(4px, 0px) rotate(21deg)'
      : 'translate(0px, 0px) rotate(0deg)'

  // Eyebrow transforms for plush personality
  const leftBrowTransform = isError
    ? 'translate(0px, 2.5px) rotate(14deg)'
    : isRevealed
      ? 'translate(0px, -3.5px) rotate(-4deg)'
      : isSubmitting
        ? 'translate(0px, 1px) rotate(4deg)'
        : isReading
          ? 'translate(0px, 1.2px) rotate(2deg)'
          : 'translate(0px, 0px) rotate(0deg)'

  const rightBrowTransform = isError
    ? 'translate(0px, -2px) rotate(-12deg)'
    : isRevealed
      ? 'translate(0px, -4.5px) rotate(7deg)'
      : isPeeping
        ? 'translate(0px, -3.2px) rotate(6deg)'
        : isSubmitting
          ? 'translate(0px, 1px) rotate(-4deg)'
          : isReading
            ? 'translate(0px, 1.2px) rotate(-2deg)'
            : 'translate(0px, 0px) rotate(0deg)'

  return (
    <div
      key={isError ? `shake-${errorShakeKey}` : 'steady'}
      className={`auth-bear-wrap pointer-events-none relative z-20 mx-auto -mb-[26px] w-[198px] select-none sm:w-[212px] ${
        isError ? 'auth-bear-shake' : ''
      }`}
      aria-hidden="true"
    >
      <svg
        ref={svgRef}
        viewBox="0 0 220 162"
        className="block h-auto w-full overflow-visible drop-shadow-[0_10px_20px_rgba(15,23,42,0.16)] dark:drop-shadow-[0_12px_24px_rgba(0,0,0,0.48)]"
      >
        <defs>
          <radialGradient id={furGrad} cx="46%" cy="32%" r="68%">
            <stop offset="0%" stopColor="#c98952" />
            <stop offset="52%" stopColor="#9e6234" />
            <stop offset="100%" stopColor="#6c3d1e" />
          </radialGradient>
          <radialGradient id={earGrad} cx="45%" cy="35%" r="65%">
            <stop offset="0%" stopColor="#b87843" />
            <stop offset="100%" stopColor="#6c3d1e" />
          </radialGradient>
          <radialGradient id={innerEarGrad} cx="50%" cy="45%" r="60%">
            <stop offset="0%" stopColor="#f9d8bc" />
            <stop offset="100%" stopColor="#dfa479" />
          </radialGradient>
          <radialGradient id={muzzleGrad} cx="50%" cy="32%" r="68%">
            <stop offset="0%" stopColor="#fff4e6" />
            <stop offset="68%" stopColor="#f2d5b8" />
            <stop offset="100%" stopColor="#d9af89" />
          </radialGradient>
          <linearGradient id={pawGrad} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#b87946" />
            <stop offset="65%" stopColor="#8c542b" />
            <stop offset="100%" stopColor="#673a1b" />
          </linearGradient>
          <radialGradient id={blushGrad} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#fb7185" stopOpacity="0.58" />
            <stop offset="65%" stopColor="#fb7185" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#fb7185" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={capGrad} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#334155" />
            <stop offset="55%" stopColor="#1e293b" />
            <stop offset="100%" stopColor="#0f172a" />
          </linearGradient>
        </defs>

        {/* Soft plush shoulders peeking behind the card top edge */}
        <path
          d="M 46 146 C 50 120, 74 114, 110 114 C 146 114, 170 120, 174 146 Z"
          fill={`url(#${furGrad})`}
        />
        <path
          d="M 88 144 C 92 128, 128 128, 132 144 Z"
          fill={`url(#${muzzleGrad})`}
          opacity="0.72"
        />

        {/* Animated Plush Head Group */}
        <g ref={headRef}>
          {/* Left Ear */}
          <g>
            <circle cx="56" cy="54" r="23" fill={`url(#${earGrad})`} />
            <circle cx="57" cy="55" r="13.5" fill={`url(#${innerEarGrad})`} />
          </g>

          {/* Right Ear (with occasional playful twitch) */}
          <g
            className="auth-bear-smooth"
            style={{
              transformOrigin: '164px 54px',
              transform: earTwitch ? 'rotate(10deg) translate(1px, -1px)' : 'rotate(0deg)',
            }}
          >
            <circle cx="164" cy="54" r="23" fill={`url(#${earGrad})`} />
            <circle cx="163" cy="55" r="13.5" fill={`url(#${innerEarGrad})`} />
          </g>

          {/* Chubby Plush Head Silhouette */}
          <path
            d="M 52 94
               C 50 61, 74 42, 110 42
               C 146 42, 170 61, 168 94
               C 172 119, 152 136, 110 136
               C 68 136, 48 119, 52 94 Z"
            fill={`url(#${furGrad})`}
            stroke="rgba(255,244,230,0.22)"
            strokeWidth="1.2"
          />

          {/* Soft forehead fur highlight & fluffy tuft */}
          <ellipse cx="102" cy="58" rx="28" ry="12" fill="#e5a973" opacity="0.22" />
          <path
            d="M 103 44 C 106 37, 112 37, 114 43 C 118 38, 123 41, 120 46"
            fill="none"
            stroke="#b77743"
            strokeWidth="3.2"
            strokeLinecap="round"
          />

          {/* Tiny Tilted Graduation Cap (synced to active accent) */}
          <g transform="translate(107 34) rotate(-8)">
            {/* Skullcap base */}
            <path
              d="M -21 4 C -19 14, 19 14, 21 4 L 18 -4 L -18 -4 Z"
              fill={`url(#${capGrad})`}
              stroke="rgba(255,255,255,0.14)"
              strokeWidth="0.9"
            />
            {/* Accent hatband */}
            <path
              d="M -19.5 6 C -11 11.5, 11 11.5, 19.5 6"
              fill="none"
              stroke="var(--brand-primary)"
              strokeWidth="2.8"
              strokeLinecap="round"
            />
            {/* Mortarboard diamond */}
            <polygon
              points="0,-16 37,-3 0,9 -37,-3"
              fill={`url(#${capGrad})`}
              stroke="rgba(255,255,255,0.2)"
              strokeWidth="1"
              strokeLinejoin="round"
            />
            {/* Top specular facet */}
            <polygon points="0,-15 33,-3 0,-2 -33,-3" fill="rgba(255,255,255,0.08)" />
            {/* Accent tassel cord & fringe */}
            <path
              d="M 0 -3 Q 19 -1 29 5 Q 32 11 31 19"
              fill="none"
              stroke="var(--brand-primary)"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            <circle cx="0" cy="-3" r="3" fill="var(--brand-primary)" />
            <path
              d="M 31 17 L 28.2 25.5 M 31 17 L 31 26.5 M 31 17 L 33.8 25.5"
              stroke="var(--brand-primary)"
              strokeWidth="1.9"
              strokeLinecap="round"
            />
          </g>

          {/* Expressive Plush Eyebrows */}
          <path
            d="M 69 72 Q 82 65 93 70"
            fill="none"
            stroke="#4e2912"
            strokeWidth="3.6"
            strokeLinecap="round"
            className="auth-bear-smooth"
            style={{ transformOrigin: '81px 70px', transform: leftBrowTransform }}
          />
          <path
            d="M 127 70 Q 138 65 151 72"
            fill="none"
            stroke="#4e2912"
            strokeWidth="3.6"
            strokeLinecap="round"
            className="auth-bear-smooth"
            style={{ transformOrigin: '139px 70px', transform: rightBrowTransform }}
          />

          {/* Soft Cheek Blush */}
          <ellipse cx="66" cy="106" rx="14" ry="9.5" fill={`url(#${blushGrad})`} />
          <ellipse cx="154" cy="106" rx="14" ry="9.5" fill={`url(#${blushGrad})`} />

          {/* Left Eye */}
          <g>
            <ellipse
              cx="83"
              cy="87"
              rx="12.2"
              ry={blinking ? 1.4 : 12.8}
              fill="#fffdf9"
              stroke="#5c3317"
              strokeWidth="1.4"
              className="auth-bear-blink"
            />
            {!blinking ? (
              <g ref={leftPupilRef}>
                <circle cx="83" cy="87" r="7.4" fill="#2a160a" />
                <circle cx="83" cy="87" r="4.1" fill="#0f0703" />
                <circle cx="80.3" cy="84" r="2.5" fill="#ffffff" />
                <circle cx="85.8" cy="89.4" r="1.15" fill="#ffffff" opacity="0.82" />
              </g>
            ) : null}
          </g>

          {/* Right Eye (peeps through the right paw's parted fingers!) */}
          <g>
            <ellipse
              cx="137"
              cy="87"
              rx="12.2"
              ry={blinking ? 1.4 : 12.8}
              fill="#fffdf9"
              stroke="#5c3317"
              strokeWidth="1.4"
              className="auth-bear-blink"
            />
            {!blinking ? (
              <g ref={rightPupilRef}>
                <circle cx="137" cy="87" r="7.4" fill="#2a160a" />
                <circle cx="137" cy="87" r="4.1" fill="#0f0703" />
                <circle cx="134.3" cy="84" r="2.5" fill="#ffffff" />
                <circle cx="139.8" cy="89.4" r="1.15" fill="#ffffff" opacity="0.82" />
              </g>
            ) : null}
          </g>

          {/* Warm Plush Muzzle */}
          <ellipse cx="110" cy="110" rx="27" ry="20" fill={`url(#${muzzleGrad})`} />

          {/* Glossy Nose */}
          <path
            d="M 101 101 C 101 97.5, 119 97.5, 119 101 C 119 106, 113.5 110, 110 110 C 106.5 110, 101 106, 101 101 Z"
            fill="#2b160b"
          />
          <ellipse cx="107" cy="100.8" rx="3.4" ry="1.5" fill="#ffffff" opacity="0.42" />

          {/* Expressive Mouth */}
          {isError ? (
            <path
              d="M 102 119 Q 106 115 110 118 Q 114 121 118 117"
              fill="none"
              stroke="#4a2612"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
          ) : isPeeping || isRevealed ? (
            <path
              d="M 104 117.5 Q 110 121.5 116.5 116.5"
              fill="none"
              stroke="#4a2612"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
          ) : isSubmitting ? (
            <path
              d="M 105 118 Q 110 119.5 115 118"
              fill="none"
              stroke="#4a2612"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
          ) : (
            <g fill="none" stroke="#4a2612" strokeWidth="2.4" strokeLinecap="round">
              <path d="M 110 110 L 110 115" />
              <path d="M 100.5 115.5 Q 105.5 121.5 110 115.5 Q 114.5 121.5 119.5 115.5" />
            </g>
          )}
        </g>

        {/* Left Paw — grips card top rim when idle, fully covers left eye when entering password */}
        <g
          className="auth-bear-paw"
          style={{ transformOrigin: '52px 149px', transform: leftPawTransform }}
        >
          {/* Plush closed fingers spanning directly over the eye when raised */}
          <rect
            x="33.5"
            y="117"
            width="9.5"
            height="28"
            rx="4.75"
            fill={`url(#${pawGrad})`}
            stroke="#593116"
            strokeWidth="1.1"
          />
          <rect
            x="42.5"
            y="113"
            width="9.5"
            height="32"
            rx="4.75"
            fill={`url(#${pawGrad})`}
            stroke="#593116"
            strokeWidth="1.1"
          />
          <rect
            x="51.5"
            y="113.5"
            width="9.5"
            height="32"
            rx="4.75"
            fill={`url(#${pawGrad})`}
            stroke="#593116"
            strokeWidth="1.1"
          />
          <rect
            x="60.5"
            y="117.5"
            width="9"
            height="27.5"
            rx="4.5"
            fill={`url(#${pawGrad})`}
            stroke="#593116"
            strokeWidth="1.1"
          />
          {/* Lower palm resting below eye line */}
          <ellipse
            cx="52"
            cy="149"
            rx="19.5"
            ry="11.5"
            fill={`url(#${pawGrad})`}
            stroke="#593116"
            strokeWidth="1.2"
          />
          <ellipse cx="52" cy="150.5" rx="9.5" ry="5" fill="#e8ba93" opacity={isCovering ? 0.16 : 0.72} />
        </g>

        {/* Right Paw — grips card rim when idle, covers eye when focused, parts fingers to peep on typing */}
        <g
          className="auth-bear-paw"
          style={{ transformOrigin: '168px 149px', transform: rightPawTransform }}
        >
          {/* Left half of right paw fingers (part left when peeping so right eye peeks cleanly through!) */}
          <g
            className="auth-bear-finger"
            style={{ transformOrigin: '158px 144px', transform: fingerLeftPart }}
          >
            <rect
              x="149.5"
              y="117.5"
              width="9"
              height="27.5"
              rx="4.5"
              fill={`url(#${pawGrad})`}
              stroke="#593116"
              strokeWidth="1.1"
            />
            <rect
              x="158.2"
              y="113.5"
              width="9.6"
              height="31.5"
              rx="4.8"
              fill={`url(#${pawGrad})`}
              stroke="#593116"
              strokeWidth="1.1"
            />
          </g>
          {/* Right half of right paw fingers (part right when peeping!) */}
          <g
            className="auth-bear-finger"
            style={{ transformOrigin: '177px 144px', transform: fingerRightPart }}
          >
            <rect
              x="167.8"
              y="113.5"
              width="9.6"
              height="31.5"
              rx="4.8"
              fill={`url(#${pawGrad})`}
              stroke="#593116"
              strokeWidth="1.1"
            />
            <rect
              x="176.8"
              y="117.5"
              width="9.2"
              height="27.5"
              rx="4.6"
              fill={`url(#${pawGrad})`}
              stroke="#593116"
              strokeWidth="1.1"
            />
          </g>
          {/* Lower palm stays below the eye so the parted-finger peep window is unobstructed */}
          <ellipse
            cx="168"
            cy="149"
            rx="19.5"
            ry="11.5"
            fill={`url(#${pawGrad})`}
            stroke="#593116"
            strokeWidth="1.2"
          />
          <ellipse cx="168" cy="150.5" rx="9.5" ry="5" fill="#e8ba93" opacity={isCovering ? 0.16 : 0.72} />
        </g>
      </svg>
    </div>
  )
}
