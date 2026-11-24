'use client'

import { useCallback, useState } from 'react'
import { useDropzone } from 'react-dropzone'

interface VideoUploadZoneProps {
  onFileSelect: (file: File) => void
  acceptedFile?: File | null
}

export default function VideoUploadZone({
  onFileSelect,
  acceptedFile,
}: VideoUploadZoneProps) {
  const [isDragging, setIsDragging] = useState(false)

  const onDrop = useCallback((acceptedFiles: File[]) => {
    if (acceptedFiles.length > 0) {
      onFileSelect(acceptedFiles[0])
    }
  }, [onFileSelect])

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'video/*': ['.mp4', '.mov', '.avi', '.mkv', '.webm'],
    },
    maxFiles: 1,
    onDragEnter: () => setIsDragging(true),
    onDragLeave: () => setIsDragging(false),
  })

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      onFileSelect(file)
    }
  }

  if (acceptedFile) {
    return (
      <div className="relative border-2 border-dashed border-green-500/50 rounded-2xl p-8 bg-green-500/5">
        <div className="flex flex-col items-center gap-3">
          <div className="w-16 h-16 rounded-full bg-green-500/20 flex items-center justify-center">
            <svg className="w-8 h-8 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <div className="text-center">
            <p className="text-white font-medium">{acceptedFile.name}</p>
            <p className="text-sm text-gray-400">
              {(acceptedFile.size / 1024 / 1024).toFixed(2)} МБ
            </p>
          </div>
          <button
            onClick={() => onFileSelect(null as any)}
            className="mt-2 px-4 py-2 text-sm text-red-400 hover:text-red-300 transition-colors"
          >
            Удалить
          </button>
        </div>
      </div>
    )
  }

  return (
    <div
      {...getRootProps()}
      className={`
        relative border-2 border-dashed rounded-2xl p-8 text-center cursor-pointer
        transition-all duration-200
        ${isDragging
          ? 'border-blue-500 bg-blue-500/10'
          : 'border-gray-600 hover:border-gray-500 hover:bg-gray-800/50'
        }
      `}
    >
      <input {...getInputProps()} />
      <div className="flex flex-col items-center gap-3">
        <div className={`
          w-16 h-16 rounded-full flex items-center justify-center
          transition-colors duration-200
          ${isDragging ? 'bg-blue-500/20 text-blue-400' : 'bg-gray-700 text-gray-400'}
        `}>
          <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
          </svg>
        </div>
        <div>
          <p className="text-white font-medium mb-1">
            {isDragging ? 'Отпустите файл здесь' : 'Перетащите видео сюда'}
          </p>
          <p className="text-sm text-gray-400">
            или <span className="text-blue-400 underline">выберите файл</span>
          </p>
          <p className="text-xs text-gray-500 mt-2">
            MP4, MOV, AVI, MKV, WEBM • Макс. 500 МБ
          </p>
        </div>
      </div>
    </div>
  )
}
