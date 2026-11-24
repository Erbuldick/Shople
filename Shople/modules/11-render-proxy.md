# Модуль 11: Render Proxy

## Цель
Создать Node.js-прокси на Render для API VdoHide и обработки вебхуков.

### Структура
```
proxy/
├── package.json
├── src/
│   ├── index.ts          ← Express/Fastify сервер
│   ├── upload.ts         ← POST /api/upload
│   ├── webhooks.ts       ← POST /webhooks/vdohide
│   └── vdohide.ts        ← Обёртка над VdoHide API
└── render.yaml           ← Конфиг деплоя
```

### endpoints
```typescript
// POST /api/upload — проксирует видео на VdoHide
async function handleUpload(req, res) {
  const formData = req.files
  const apiKey = process.env.VDOHIDE_API_KEY
  const response = await fetch('https://api.vdohide.com/v1/videos', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${apiKey}` },
    body: formData,
  })
  const result = await response.json()
  // result.video_id → сохранить в Supabase
  res.json({ video_id: result.id })
}

// POST /webhooks/vdohide — обработка вебхуков
async function handleWebhook(req, res) {
  const { video_id, status } = req.body
  // Обновить статус видео в Supabase
  const supabase = createClient(supabaseUrl, supabaseKey)
  await supabase
    .from('videos')
    .update({ status, updated_at: new Date() })
    .eq('vdohide_video_id', video_id)
  res.status(200).send('OK')
}
```

### .env (Render secrets)
```
VDOHIDE_API_KEY=your-vdohide-key
SUPABASE_URL=your-supabase-url
SUPABASE_SERVICE_KEY=your-service-key
```

### Проверка
- [ ] POST /api/upload возвращает video_id
- [ ] POST /webhooks/vdohide обновляет статус в БД
- [ ] API-ключ VdoHide не виден в браузере
- [ ] Render деплой проходит успешно

## Ссылки
- [Render Docs](https://render.com/docs)
