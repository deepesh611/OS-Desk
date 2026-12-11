import { useEffect, useRef } from 'react'
import 'sakura-js/dist/sakura.css'
import sakuraSource from 'sakura-js/dist/sakura.js?raw'

type SakuraInstance = {
  start: () => void
  stop: (graceful?: boolean) => void
}

type SakuraConstructor = new (
  selector: string,
  options?: {
    className?: string
    fallSpeed?: number
    maxSize?: number
    minSize?: number
    delay?: number
    colors?: Array<{
      gradientColorStart: string
      gradientColorEnd: string
      gradientColorDegree: number
    }>
    lifeTime?: number
    position?: 'auto' | 'fixed' | 'absolute'
    hideScrollbars?: boolean
  },
) => SakuraInstance

type PetalState = {
  ox: number
  oy: number
  vx: number
  vy: number
  stackedOn: Element | null
  stackJitterY: number
  windSlideFactor: number
  flipAngle: number
  flipSpeed: number
  flipAxis: string
  hopPhase: number
  hopSpeed: number
  hopHeight: number
  lift: number
  cooldownUntil: number
}

const OBSTACLE_SELECTOR =
  'main .glass, main button, main .btn-primary, main .btn-ghost, main .btn-icon, main input, main select, main textarea'
const MAX_STACKED_PER_BLOCK = 5
const MAX_STACKED_TOTAL = 36
const GUST_DURATION_MS = 2800
const GUST_MIN_INTERVAL_MS = 10000
const GUST_MAX_INTERVAL_MS = 15000
const VELOCITY_DAMPING = 0.96

let cachedSakuraCtor: SakuraConstructor | null = null

function getSakuraConstructor(): SakuraConstructor {
  if (!cachedSakuraCtor) {
    const loader = new Function(`${sakuraSource}; return Sakura;`) as () => SakuraConstructor
    cachedSakuraCtor = loader()
  }
  return cachedSakuraCtor
}

function nextGustDelay(): number {
  return GUST_MIN_INTERVAL_MS + Math.random() * (GUST_MAX_INTERVAL_MS - GUST_MIN_INTERVAL_MS)
}

const FLIP_AXES = ['0.35 1 0.25', '0.25 1 -0.3', '0.5 0.9 0.4', '-0.3 1 0.2']

function randomFlipAxis(): string {
  return FLIP_AXES[Math.floor(Math.random() * FLIP_AXES.length)]
}

type Props = {
  paused: boolean
}

export default function SakuraOverlay({ paused }: Props) {
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const container = containerRef.current
    if (!container || paused) return

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (motionQuery.matches) return

    const Sakura = getSakuraConstructor()
    const sakura = new Sakura('[data-sakura-layer]', {
      fallSpeed: 1.2,
      minSize: 9,
      maxSize: 15,
      delay: 320,
      position: 'fixed',
      hideScrollbars: false,
      colors: [
        {
          gradientColorStart: 'rgba(255, 183, 197, 0.85)',
          gradientColorEnd: 'rgba(255, 197, 208, 0.85)',
          gradientColorDegree: 120,
        },
        {
          gradientColorStart: 'rgba(251, 166, 187, 0.8)',
          gradientColorEnd: 'rgba(255, 214, 224, 0.8)',
          gradientColorDegree: 140,
        },
      ],
    })

    const states = new WeakMap<HTMLElement, PetalState>()
    let obstacles: Element[] = Array.from(document.querySelectorAll(OBSTACLE_SELECTOR))
    let frameCount = 0
    let lastScrollY = window.scrollY
    let gustStartAt = performance.now() + nextGustDelay()
    let gustEndAt = 0
    let rafId = 0

    const refreshObstacles = () => {
      obstacles = Array.from(document.querySelectorAll(OBSTACLE_SELECTOR))
    }

    const tick = (now: number) => {
      frameCount += 1
      if (frameCount % 20 === 0) {
        refreshObstacles()
      }

      // Periodic circular/arc wind gust every 10-15s: bottom-left -> right wall -> top-left.
      if (gustEndAt === 0 && now >= gustStartAt) {
        gustEndAt = now + GUST_DURATION_MS
      } else if (gustEndAt > 0 && now >= gustEndAt) {
        gustStartAt = now + nextGustDelay()
        gustEndAt = 0
      }

      let windStrength = 0
      let windX = 0
      let windY = 0
      if (gustEndAt > 0) {
        const progress = Math.min(1, Math.max(0, (now - gustStartAt) / GUST_DURATION_MS))
        windStrength = Math.sin(progress * Math.PI)
        const theta = (0.15 + progress * 0.77) * Math.PI
        windX = Math.cos(theta) * windStrength
        windY = -Math.sin(theta) * windStrength
      }

      const scrollY = window.scrollY
      const scrollDelta = scrollY - lastScrollY
      lastScrollY = scrollY
      const scrollSpeed = Math.abs(scrollDelta)
      const vh = window.innerHeight

      const petals = Array.from(container.getElementsByClassName('sakura')) as HTMLElement[]

      // Batch DOM reads before writes to avoid layout thrashing.
      const obstacleRects = new Map<Element, DOMRect>()
      for (const el of obstacles) {
        const r = el.getBoundingClientRect()
        if (r.width >= 24 && r.height >= 20 && r.bottom > 0 && r.top < vh) {
          obstacleRects.set(el, r)
        }
      }
      const petalRects = petals.map((petal) => petal.getBoundingClientRect())

      // Count currently stacked petals per obstacle.
      const stackCounts = new Map<Element, number>()
      let totalStacked = 0
      for (const petal of petals) {
        const s = states.get(petal)
        if (s?.stackedOn && obstacleRects.has(s.stackedOn)) {
          stackCounts.set(s.stackedOn, (stackCounts.get(s.stackedOn) ?? 0) + 1)
          totalStacked += 1
        }
      }

      const scrollShakeChance =
        scrollSpeed <= 0
          ? 0
          : scrollSpeed > 20
            ? Math.min(0.45, scrollSpeed * 0.008)
            : 0.03

      for (let i = 0; i < petals.length; i += 1) {
        const petal = petals[i]
        const rect = petalRects[i]
        let state = states.get(petal)
        if (!state) {
          const canHop = Math.random() < 0.55
          state = {
            ox: 0,
            oy: 0,
            vx: 0,
            vy: 0,
            stackedOn: null,
            stackJitterY: 0,
            windSlideFactor: 0.9 + Math.random() * 1.1,
            flipAngle: 0,
            flipSpeed: (Math.random() < 0.5 ? -1 : 1) * (5 + Math.random() * 7),
            flipAxis: randomFlipAxis(),
            hopPhase: Math.random() * Math.PI,
            hopSpeed: 0.09 + Math.random() * 0.08,
            hopHeight: canHop ? 6 + Math.random() * 14 : 0,
            lift: 0,
            cooldownUntil: 0,
          }
          states.set(petal, state)
        }

        if (state.stackedOn) {
          const obsRect = obstacleRects.get(state.stackedOn)
          const shakenByScroll = scrollShakeChance > 0 && Math.random() < scrollShakeChance
          const liftedByWind = windStrength > 0.35 && Math.random() < 0.03 * windStrength
          const cx = rect.left + rect.width * 0.5
          const clearedEdge =
            obsRect != null && (cx > obsRect.right + 4 || cx < obsRect.left - 4)

          if (!obsRect || shakenByScroll || liftedByWind || clearedEdge) {
            state.stackedOn = null
            state.cooldownUntil = now + 1200
            state.lift = 0
            petal.style.animationPlayState = 'running'

            if ((liftedByWind || clearedEdge) && windStrength > 0) {
              const boost = 0.9 + Math.random() * 0.8
              state.vx += windX * boost
              state.vy += windY * boost
            }
          } else {
            // Flow along the top edge in the wind's direction, flipping/turning and hopping slightly up.
            if (windStrength > 0) {
              state.ox += windX * 1.5 * state.windSlideFactor
              state.flipAngle += state.flipSpeed * windStrength
              petal.style.rotate = `${state.flipAxis} ${state.flipAngle.toFixed(1)}deg`

              if (state.hopHeight > 0) {
                state.hopPhase += state.hopSpeed * (0.6 + windStrength)
                state.lift = Math.max(0, Math.sin(state.hopPhase)) * state.hopHeight * windStrength
              }
            } else {
              state.lift *= 0.85
            }

            const cy = rect.top + rect.height * 0.5
            const targetY = obsRect.top + state.stackJitterY - state.lift
            state.oy += targetY - cy
            petal.style.translate = `${state.ox.toFixed(1)}px ${state.oy.toFixed(1)}px`
            continue
          }
        }

        if (windStrength > 0) {
          state.vx += windX * 0.2
          state.vy += windY * 0.16
          state.flipAngle += state.flipSpeed * 0.5 * windStrength
          petal.style.rotate = `${state.flipAxis} ${state.flipAngle.toFixed(1)}deg`
        }

        state.ox += state.vx
        state.oy += state.vy
        state.vx *= VELOCITY_DAMPING
        state.vy *= VELOCITY_DAMPING

        if (now >= state.cooldownUntil && rect.width > 0 && rect.height > 0) {
          const cx = rect.left + rect.width * 0.5 + state.vx
          const cy = rect.top + rect.height * 0.5 + state.vy

          for (const [obs, obsRect] of obstacleRects) {
            if (
              cx >= obsRect.left + 6 &&
              cx <= obsRect.right - 6 &&
              cy >= obsRect.top - 5 &&
              cy <= obsRect.top + 8
            ) {
              const count = stackCounts.get(obs) ?? 0
              if (count < MAX_STACKED_PER_BLOCK && totalStacked < MAX_STACKED_TOTAL) {
                state.stackedOn = obs
                state.stackJitterY = (Math.random() - 0.5) * 3
                state.vx = 0
                state.vy = 0
                state.oy += obsRect.top + state.stackJitterY - (rect.top + rect.height * 0.5)
                petal.style.animationPlayState = 'paused'
                stackCounts.set(obs, count + 1)
                totalStacked += 1
              }
              break
            }
          }
        }

        petal.style.translate = `${state.ox.toFixed(1)}px ${state.oy.toFixed(1)}px`
      }

      rafId = window.requestAnimationFrame(tick)
    }

    rafId = window.requestAnimationFrame(tick)

    const onMotionChange = (event: MediaQueryListEvent) => {
      if (event.matches) {
        sakura.stop(false)
        window.cancelAnimationFrame(rafId)
      }
    }
    motionQuery.addEventListener('change', onMotionChange)

    return () => {
      motionQuery.removeEventListener('change', onMotionChange)
      window.cancelAnimationFrame(rafId)
      sakura.stop(false)
    }
  }, [paused])

  return (
    <div
      ref={containerRef}
      data-sakura-layer=""
      className="fixed inset-0 pointer-events-none overflow-hidden z-0"
      aria-hidden="true"
    />
  )
}
