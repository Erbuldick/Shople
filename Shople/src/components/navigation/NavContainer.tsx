'use client'

import Sidebar from './Sidebar'
import BottomBar from './BottomBar'

interface NavContainerProps {
  children: React.ReactNode
  user: { name: string; id: string } | null
}

export default function NavContainer({
  children,
  user,
}: NavContainerProps) {
  const isLoggedIn = !!user

  const handleUpload = () => {
    if (typeof window !== 'undefined') {
      window.location.href = '/profile/uploads'
    }
  }

  const handleLogout = () => {
    if (typeof window !== 'undefined') {
      const form = document.createElement('form')
      form.method = 'POST'
      form.action = '/api/auth/logout'
      document.body.appendChild(form)
      form.submit()
    }
  }

  return (
    <div className="min-h-screen bg-[var(--background)]">
      <div className="flex">
        {/* Sidebar — только на desktop */}
        {isLoggedIn ? (
          <Sidebar
            user={user}
            onUpload={handleUpload}
            onLogout={handleLogout}
          />
        ) : (
          <Sidebar
            onUpload={handleUpload}
            onLogout={handleLogout}
          />
        )}

        {/* Main content */}
        <main className="flex-1 lg:pb-0 pb-16">
          {children}
        </main>
      </div>

      {/* Bottom Bar — только на mobile */}
      <BottomBar
        user={user ? { name: user.name, id: user.id } : undefined}
        onUpload={handleUpload}
      />
    </div>
  )
}
