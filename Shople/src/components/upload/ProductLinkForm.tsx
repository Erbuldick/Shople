'use client'

import { useState } from 'react'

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
        <label className="block text-sm font-medium text-gray-300 mb-1">
          Маркетплейс
        </label>
        <select
          value={marketplace}
          onChange={(e) => setMarketplace(e.target.value)}
          className="w-full px-4 py-2.5 bg-gray-800 border border-gray-700 rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="wb">Wildberries</option>
          <option value="ozon">Ozon</option>
          <option value="yandex">Яндекс Маркет</option>
          <option value="kaspi">Kaspi</option>
        </select>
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
