'use client'

import { useState } from 'react'
import Select from '@/components/ui/Select'

type ProductData = { marketplace: string; productUrl: string }

export default function ProductLinkForm({ onProductSelect }: { onProductSelect: (product: ProductData) => void }) {
  const [marketplace, setMarketplace] = useState('wb')
  const [productUrl, setProductUrl] = useState('')

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    onProductSelect({ marketplace, productUrl })
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label htmlFor="product-marketplace" className="block text-sm font-medium text-gray-300 mb-1">
          Маркетплейс
        </label>
        <Select
          id="product-marketplace"
          value={marketplace}
          onChange={setMarketplace}
          options={[
            { value: 'wb', label: 'Wildberries' },
            { value: 'ozon', label: 'Ozon' },
            { value: 'yandex', label: 'Яндекс Маркет' },
            { value: 'kaspi', label: 'Kaspi' },
          ]}
          ariaLabel="Маркетплейс"
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-300 mb-1">
          Ссылка на товар
        </label>
        <input
          type="url"
          value={productUrl}
          onChange={(e) => setProductUrl(e.target.value)}
          required
          placeholder="https://www.wildberries.ru/catalog/..."
          className="w-full px-4 py-2.5 bg-gray-800 border border-gray-700 rounded-xl text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>

      <button
        type="submit"
        className="w-full px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-xl transition-colors"
      >
        Привязать товар
      </button>
    </form>
  )
}
