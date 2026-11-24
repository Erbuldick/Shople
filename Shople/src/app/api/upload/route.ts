import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData()
    const file = formData.get('video') as File
    const title = formData.get('title') as string
    const productUrl = formData.get('productUrl') as string
    const marketplace = formData.get('marketplace') as string

    if (!file || !title) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      )
    }

    const supabase = await createClient()
    if (!supabase) {
      return NextResponse.json(
        { error: 'Supabase not configured' },
        { status: 500 }
      )
    }

    // Get user ID BEFORE upload (для policies storage)
    const { data: { user }, error: userError } = await supabase.auth.getUser()
    
    if (userError) {
      console.error('getUser error:', userError)
    }
    
    console.log('Upload API - user:', user?.id || 'NULL')
    
    if (!user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      )
    }

    if (!file || !title) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      )
    }

    // Upload with user.id in path (для policies storage)
    const safeFileName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_')
    const uniqueSuffix = `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`
    const storagePath = `${user.id}/${Date.now()}-${safeFileName}`
    const fileBuffer = Buffer.from(await file.arrayBuffer())

    const { data: uploadData, error: uploadError } = await supabase.storage
      .from('Videos')
      .upload(storagePath, fileBuffer, {
        cacheControl: '3600',
        upsert: false,
        contentType: file.type || 'video/mp4',
      })

    if (uploadError) {
      console.error('Storage upload error:', uploadError)
      return NextResponse.json(
        { error: uploadError.message },
        { status: 500 }
      )
    }

    // Get public URL
    const { data: urlData } = supabase.storage
      .from('Videos')
      .getPublicUrl(storagePath)

    if (!urlData?.publicUrl) {
      return NextResponse.json(
        { error: 'Failed to get public URL' },
        { status: 500 }
      )
    }

    const creatorId = user.id

    // Create video record (без возврата строки — чтобы не ломался RLS)
    const { error: videoError } = await supabase
      .from('videos')
      .insert({
        creator_id: creatorId,
        title,
        hls_url: urlData.publicUrl,
        status: 'published',
      })

    if (videoError) {
      console.error('Video creation error:', videoError)
      return NextResponse.json(
        { error: videoError.message },
        { status: 500 }
      )
    }

    // Создаём простой объект video для возврата клиенту
    const videoData = {
      id: crypto.randomUUID(),
      title,
      status: 'published',
      hls_url: urlData.publicUrl,
    }

    // Create product record (если есть productUrl)
    if (productUrl) {
      const productPath = productUrl?.split('/').filter(Boolean) || []
      let productId = productPath[productPath.length - 1] || Date.now().toString()
      const catalogIndex = productPath.findIndex(p => p === 'catalog' || p === 'product')
      if (catalogIndex !== -1 && productPath[catalogIndex + 1]) {
        productId = productPath[catalogIndex + 1]
      }

      const { error: productError } = await supabase
        .from('products')
        .insert({
          marketplace: marketplace || 'wb',
          product_id: productId,
          title,
          deeplink: productUrl,
        })

      if (productError) {
        console.error('Product creation error:', productError)
      }
    }

    return NextResponse.json({
      success: true,
      videoId: videoData.id,
      video: videoData,
    })
  } catch (error: unknown) {
    console.error('Upload error:', error)
    return NextResponse.json(
      { error: (error as Error).message || 'Internal server error' },
      { status: 500 }
    )
  }
}
