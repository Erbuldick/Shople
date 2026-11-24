'use client'

import { useState, useEffect } from 'react'

export default function EnvDebug() {
  const [env, setEnv] = useState<Record<string, string>>({})

  useEffect(() => {
    setEnv({
      NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL || '(not set)',
      NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ? '✓ set' : '(not set)',
    })
  }, [])

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#0a0a0a] p-4">
      <div className="max-w-2xl w-full bg-gray-900 rounded-2xl p-8">
        <h1 className="text-3xl text-white mb-6">Env Debug</h1>
        
        <div className="space-y-4">
          <div className="bg-gray-800 rounded-xl p-4">
            <h3 className="text-white/60 text-sm mb-1">NEXT_PUBLIC_SUPABASE_URL</h3>
            <p className="text-green-400 font-mono text-sm break-all">{env.NEXT_PUBLIC_SUPABASE_URL}</p>
          </div>
          
          <div className="bg-gray-800 rounded-xl p-4">
            <h3 className="text-white/60 text-sm mb-1">NEXT_PUBLIC_SUPABASE_ANON_KEY</h3>
            <p className="text-green-400 font-mono text-sm break-all">{env.NEXT_PUBLIC_SUPABASE_ANON_KEY}</p>
          </div>
        </div>

        <div className="mt-8 text-white/40 text-sm">
          <p>Попробуйте:</p>
          <ol className="list-decimal list-inside mt-2 space-y-1">
            <li>Убедитесь что .env.local в папке Shople</li>
            <li>Полностью остановите dev-сервер (Ctrl+C)</li>
            <li>Запустите: <code className="bg-gray-800 px-2 py-0.5 rounded">npm run dev</code></li>
          </ol>
        </div>
      </div>
    </div>
  )
}
