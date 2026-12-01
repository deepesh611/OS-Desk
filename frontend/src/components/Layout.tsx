import { useEffect, useState } from 'react'
import { Outlet } from 'react-router-dom'
import Navbar from './Navbar'
import { FRONTEND_VERSION, fetchBackendVersion } from '../api/version'

export default function Layout() {
  const [backendVersion, setBackendVersion] = useState('…')

  useEffect(() => {
    fetchBackendVersion().then(setBackendVersion)
  }, [])

  return (
    <div className="app-shell min-h-screen flex flex-col">
      <div className="bg-scene" aria-hidden="true">
        <div className="bg-ring bg-ring-a" />
        <div className="bg-ring bg-ring-b" />
      </div>
      <Navbar />
      <main className="flex-1 container mx-auto max-w-7xl px-6 sm:px-8 py-12 sm:py-16">
        <Outlet />
      </main>
      <footer className="border-t border-white/[0.05] py-8 text-center">
        <p className="text-micro text-white/25 font-mono tracking-wider">
          frontend {FRONTEND_VERSION} · backend {backendVersion}
        </p>
      </footer>
    </div>
  )
}
