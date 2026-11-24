# Модуль 10: Creator Studio — Загрузка Видео

## Цель
Создать форму загрузки видео с drag-and-drop и привязкой товара.

### Компоненты
1. `src/app/creatorstudio/upload/page.tsx` — страница загрузки
2. `src/components/upload/DropZone.tsx` — drag-and-drop зона
3. `src/components/upload/UploadPreview.tsx` — превью перед загрузкой
4. `src/components/upload/UploadProgress.tsx` — прогресс-бар
5. `src/components/upload/ProductLinkForm.tsx` — форма привязки товара

### Логика
```typescript
// src/components/upload/DropZone.tsx
function handleDrop(files: File[]) {
  const formData = new FormData()
  formData.append('video', files[0])
  formData.append('title', title)
  formData.append('product_url', productUrl)

  // Отправка на Render-прокси
  const response = await fetch(`${NEXT_PUBLIC_PROXY_URL}/api/upload`, {
    method: 'POST',
    body: formData,
  })
  const result = await response.json()
  // result.vdohide_video_id → сохранить в БД
}
```

### UI
- Зона drag-and-drop (подсветка при перетаскивании)
- Превью загруженного файла (пиктограмма)
- Поля: название видео, ссылка на товар (WB/Ozon/ЯМ)
- Прогресс-бар (0–100%)
- Статус: "Загрузка...", "Отправка на транскодинг..."

### Проверка
- [ ] Drag-and-drop работает
- [ ] Превью файла показывается
- [ ] Прогресс-бар обновляется
- [ ] Видео загружается на VdoHide через прокси

## Ссылки
- [react-dropzone](https://react-dropzone.js.org)
