import { useEffect, useState } from 'react'
import { Outlet } from 'react-router-dom'
import Navbar from './Navbar'
import SakuraOverlay from './SakuraOverlay'
import { FRONTEND_VERSION, fetchBackendVersion } from '../api/version'

export default function Layout() {
  const [backendVersion, setBackendVersion] = useState('…')
  const [petalsPaused, setPetalsPaused] = useState(false)

  useEffect(() => {
    fetchBackendVersion().then(setBackendVersion)
  }, [])

  return (
    <div className="app-shell min-h-screen flex flex-col">
      <div className="bg-scene" aria-hidden="true">
        <div className="bg-ring bg-ring-a" />
        <div className="bg-ring bg-ring-b" />
      </div>
      <SakuraOverlay paused={petalsPaused} />
      <Navbar />
      <main className="relative z-10 flex-1 container mx-auto max-w-7xl px-6 sm:px-8 py-12 sm:py-16">
        <Outlet />
      </main>
      <footer className="relative z-10 border-t border-white/[0.05] py-8 text-center">
        <div className="flex items-center justify-center gap-4 text-micro text-white/25 font-mono tracking-wider">
          <p>
            frontend {FRONTEND_VERSION} · backend {backendVersion}
          </p>
          <button
            type="button"
            onClick={() => setPetalsPaused((prev) => !prev)}
            className="hover:text-white/60 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-400/50 rounded px-1.5 py-0.5"
          >
            {petalsPaused ? 'Resume petals' : 'Pause petals'}
          </button>
        </div>
      </footer>
    </div>
  )
}
