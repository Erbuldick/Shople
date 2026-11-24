import { NextResponse } from 'next/server'

export async function GET() {
  return NextResponse.json({
    URL: process.env.NEXT_PUBLIC_SUPABASE_URL || '(not set)',
    KeySet: !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  })
}
