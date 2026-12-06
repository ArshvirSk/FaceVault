'use client'

import { checkAuth, logout } from '@/lib/auth'
import { API_URL } from '@/lib/config'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { ReactNode, useEffect, useState } from 'react'

function useDarkMode() {
  const [dark, setDark] = useState(false)

  useEffect(() => {
    setDark(document.documentElement.classList.contains('dark'))
  }, [])

  const toggle = () => {
    const next = !dark
    setDark(next)
    if (next) {
      document.documentElement.classList.add('dark')
      localStorage.setItem('fv-theme', 'dark')
    } else {
      document.documentElement.classList.remove('dark')
      localStorage.setItem('fv-theme', 'light')
    }
  }

  return { dark, toggle }
}

export default function Navigation({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const isLandingPage = pathname === '/'
  const isAuthPage = pathname?.startsWith('/auth/') || pathname?.startsWith('/invite/')
  const [user, setUser] = useState<any>(null)
  const { dark, toggle } = useDarkMode()

  useEffect(() => {
    if (!isLandingPage && !pathname?.startsWith('/auth/')) {
      checkAuth().then(setUser)
    }
  }, [isLandingPage, pathname])

  const handleLogout = async () => {
    await logout()
    router.push('/auth/login')
  }

  const initial = user?.username?.[0]?.toUpperCase() ?? '?'

  if (isLandingPage) {
    return <>{children}</>
  }

  const navLinkClass = (active: boolean) =>
    `px-3.5 py-1.5 rounded-xl text-sm font-medium transition-all ${
      active
        ? 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-900'
        : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800'
    }`

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950">
      <nav className="bg-white/85 dark:bg-zinc-900/85 backdrop-blur-xl border-b border-zinc-200 dark:border-zinc-800 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <Link href="/" className="flex items-center gap-2.5 group">
              <img src="/logo-black.png" alt="FaceVault" className="w-7 h-7 object-contain dark:hidden transition-transform group-hover:scale-105" />
              <img src="/logo-white.png" alt="FaceVault" className="w-7 h-7 object-contain hidden dark:block transition-transform group-hover:scale-105" />
              <span className="text-xl font-bold tracking-tight text-zinc-900 dark:text-white">
                FaceVault
              </span>
            </Link>

            {!isAuthPage && (
              <div className="flex items-center gap-2 sm:gap-3">
                <Link
                  href="/albums"
                  className={navLinkClass(pathname === '/albums' || pathname?.startsWith('/albums/'))}
                >
                  Albums
                </Link>
                <Link
                  href="/search"
                  className={navLinkClass(pathname === '/search')}
                >
                  Search
                </Link>

                {/* Dark mode toggle */}
                <button
                  onClick={toggle}
                  aria-label="Toggle dark mode"
                  className="p-2 rounded-xl text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-white transition-colors"
                >
                  {dark ? (
                    <svg className="w-[18px] h-[18px]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 3v1m0 16v1m8.66-9h-1M4.34 12h-1m15.07-6.36l-.71.71M5.64 18.36l-.71.71M18.36 18.36l-.71-.71M5.64 5.64l-.71-.71M12 7a5 5 0 100 10A5 5 0 0012 7z" />
                    </svg>
                  ) : (
                    <svg className="w-[18px] h-[18px]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z" />
                    </svg>
                  )}
                </button>

                {user && (
                  <div className="flex items-center gap-3 ml-1 pl-3 border-l border-zinc-200 dark:border-zinc-800">
                    <Link
                      href="/profile"
                      className="flex items-center gap-2 px-2 py-1 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors group"
                    >
                      <div className="relative w-8 h-8 rounded-full overflow-hidden bg-zinc-900 dark:bg-zinc-700 ring-1 ring-zinc-200 dark:ring-zinc-700 flex items-center justify-center text-white text-xs font-semibold flex-shrink-0">
                        <span className="text-xs font-semibold text-white">{initial}</span>
                        <img
                          src={`${API_URL}/profile-photo/${user.user_id}`}
                          alt={user.username}
                          className="absolute inset-0 w-full h-full object-cover"
                          onError={(e) => { (e.target as HTMLImageElement).style.display = 'none' }}
                        />
                      </div>
                      <span className="hidden sm:inline text-sm text-zinc-700 dark:text-zinc-200 group-hover:text-zinc-900 dark:group-hover:text-white transition-colors font-medium">
                        {user.username}
                      </span>
                    </Link>
                    <button
                      onClick={handleLogout}
                      className="px-3 py-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 rounded-lg transition-colors"
                    >
                      Logout
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {children}
      </main>
    </div>
  )
}
