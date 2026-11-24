import { createBrowserClient } from '@/lib/supabase/client'

export async function generateMobzioDeeplink(
  marketplace: 'wb' | 'ozon' | 'yandex' | 'kaspi',
  productId: string
): Promise<string> {
  const supabase = createBrowserClient()
  if (!supabase) {
    console.warn('Supabase not configured — Mobzio disabled')
    return '#'
  }

  try {
    const { data: product } = await supabase
      .from('products')
      .select('deeplink')
      .eq('marketplace', marketplace)
      .eq('product_id', productId)
      .single()

    return product?.deeplink || '#'
  } catch (error) {
    console.error('Mobzio deeplink error:', error)
    return '#'
  }
}

export async function createProductWithDeeplink(
  marketplace: 'wb' | 'ozon' | 'yandex' | 'kaspi',
  productId: string,
  title: string,
  price: number,
  imageUrl: string,
  productUrl: string
): Promise<string | null> {
  const supabase = createBrowserClient()
  if (!supabase) return null

  try {
    // Generate Mobzio deeplink via proxy
    const PROXY_URL = process.env.NEXT_PUBLIC_PROXY_URL || ''
    const response = await fetch(`${PROXY_URL}/api/mobzio/deeplink`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ marketplace, productId, productUrl }),
    })

    const data = await response.json()
    const deeplink = data.deeplink || productUrl

    // Save product to Supabase
    const { data: product } = await supabase
      .from('products')
      .insert({
        marketplace,
        product_id: productId,
        title,
        price,
        image_url: imageUrl,
        deeplink,
      })
      .select()
      .single()

    return product?.id || null
  } catch (error) {
    console.error('Create product error:', error)
    return null
  }
}
