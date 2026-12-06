'use client'

import { API_URL } from '@/lib/config'
import axios from 'axios'
import Link from 'next/link'
import { useRef, useState } from 'react'
import { Toast, type ToastData } from '../components/Toast'

interface SearchResult {
  photo_id: number
  file_path: string
  person_id: number
  person_name: string
  album_id: number | null
  album_name: string
  similarity: number
  distance: number
}

export default function SearchPage() {
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [searching, setSearching] = useState(false)
  const [results, setResults] = useState<SearchResult[]>([])
  const [noResults, setNoResults] = useState(false)
  const [toast, setToast] = useState<ToastData | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      setSelectedFile(file)
      const reader = new FileReader()
      reader.onloadend = () => {
        setPreviewUrl(reader.result as string)
      }
      reader.readAsDataURL(file)
    }
  }

  const handleSearch = async () => {
    if (!selectedFile) return

    setSearching(true)
    setResults([])
    setNoResults(false)

    try {
      const formData = new FormData()
      formData.append('file', selectedFile)

      const response = await axios.post(`${API_URL}/search-face`, formData, {
        withCredentials: true,
        headers: {
          'Content-Type': 'multipart/form-data'
        },
        timeout: 30000
      })

      const photos = response.data.photos || []
      setResults(photos)

      if (photos.length === 0) {
        setNoResults(true)
      }
    } catch (error: any) {
      console.error('Search error:', error)
      if (error.response?.status === 400) {
        setToast({ message: error.response.data.detail || 'No face detected. Please upload a clear photo with a visible face.', type: 'error' })
      } else if (error.code === 'ECONNABORTED') {
        setToast({ message: 'Search timed out. Please try again.', type: 'error' })
      } else {
        setToast({ message: 'Search failed: ' + (error.response?.data?.detail || error.message), type: 'error' })
      }
    } finally {
      setSearching(false)
    }
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    const file = e.dataTransfer.files[0]
    if (file && file.type.startsWith('image/')) {
      setSelectedFile(file)
      const reader = new FileReader()
      reader.onloadend = () => {
        setPreviewUrl(reader.result as string)
      }
      reader.readAsDataURL(file)
    }
  }

  const clearSelection = () => {
    setSelectedFile(null)
    setPreviewUrl(null)
    setResults([])
    setNoResults(false)
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  return (
    <div>
      {toast && <Toast {...toast} onDismiss={() => setToast(null)} />}

      <div className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight text-zinc-900 dark:text-white">Face Search</h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
          Upload any reference photo to find matching faces across your entire library in milliseconds
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
        {/* Upload Section */}
        <div className="bg-white dark:bg-zinc-900 p-6 rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-sm">
          <h2 className="text-lg font-semibold text-zinc-900 dark:text-white mb-4">Upload Reference Photo</h2>

          {!previewUrl ? (
            <div
              onDrop={handleDrop}
              onDragOver={(e) => e.preventDefault()}
              className="border-2 border-dashed border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/50 rounded-2xl p-10 text-center hover:border-zinc-500 hover:bg-zinc-100/70 dark:hover:border-zinc-500 transition-all cursor-pointer"
              onClick={() => fileInputRef.current?.click()}
            >
              <div className="w-12 h-12 rounded-2xl bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 flex items-center justify-center mx-auto mb-4 text-zinc-900 dark:text-white shadow-xs">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                </svg>
              </div>
              <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1">Click to upload or drag and drop</p>
              <p className="text-xs text-zinc-400 dark:text-zinc-500">PNG, JPG, WEBP up to 10MB</p>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />
            </div>
          ) : (
            <div className="space-y-4">
              <div className="relative rounded-xl overflow-hidden bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700">
                <img
                  src={previewUrl}
                  alt="Preview"
                  className="w-full h-64 object-contain"
                />
                <button
                  onClick={clearSelection}
                  className="absolute top-3 right-3 bg-white/95 dark:bg-zinc-900/95 text-zinc-600 dark:text-zinc-300 hover:text-red-600 p-2 rounded-xl shadow-sm border border-zinc-200 dark:border-zinc-700 transition-colors"
                  title="Remove"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400 px-1">
                <span className="truncate font-medium">{selectedFile?.name}</span>
                <button onClick={clearSelection} className="text-zinc-900 dark:text-white hover:underline font-medium ml-2">
                  Change photo
                </button>
              </div>

              <button
                onClick={handleSearch}
                disabled={searching}
                className="w-full px-6 py-3 bg-zinc-900 text-white dark:bg-white dark:text-zinc-900 rounded-xl font-semibold text-sm hover:bg-zinc-800 dark:hover:bg-zinc-200 disabled:bg-zinc-300 disabled:cursor-not-allowed flex items-center justify-center gap-2 shadow-sm transition-all"
              >
                {searching ? (
                  <>
                    <div className="animate-spin rounded-full h-4 w-4 border-2 border-white/30 border-t-white"></div>
                    Searching…
                  </>
                ) : (
                  <>
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                    </svg>
                    Search for Similar Faces
                  </>
                )}
              </button>
            </div>
          )}
        </div>

        {/* Info Section */}
        <div className="bg-white dark:bg-zinc-900 p-6 rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-sm flex flex-col justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-xs font-semibold border border-zinc-200 dark:border-zinc-700 mb-4">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              FAISS Vector Search
            </span>
            <h3 className="text-lg font-semibold text-zinc-900 dark:text-white mb-4">How local face search works</h3>
            <ul className="space-y-3 text-sm text-zinc-600 dark:text-zinc-300">
              {[
                'Upload any photo containing a visible face',
                'RetinaFace & ArcFace extract a 512-D face embedding locally',
                'FAISS L2 index queries thousands of faces in under 100 ms',
                'Results are ranked by similarity score with album context',
              ].map((step, i) => (
                <li key={i} className="flex items-start gap-3">
                  <span className="w-5 h-5 rounded-full bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 text-xs font-semibold flex items-center justify-center flex-shrink-0 mt-0.5">
                    {i + 1}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ul>
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-6 pt-4 border-t border-zinc-100 dark:border-zinc-800">
            All embeddings stay on your machine — uploaded query photos are processed in memory and deleted immediately.
          </p>
        </div>
      </div>

      {/* No Results Message */}
      {noResults && !searching && results.length === 0 && (
        <div className="bg-white dark:bg-zinc-900 p-10 rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-sm text-center">
          <svg className="mx-auto h-10 w-10 text-zinc-300 dark:text-zinc-600 mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.6} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <p className="text-zinc-700 dark:text-zinc-300 text-base font-medium">No similar faces found</p>
          <p className="text-zinc-400 dark:text-zinc-500 text-sm mt-1">This person may not be in your collection yet, or try a clearer photo.</p>
        </div>
      )}

      {/* Results Section */}
      {results.length > 0 && (
        <div className="bg-white dark:bg-zinc-900 p-6 rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-sm">
          <div className="flex items-center justify-between mb-5">
            <h2 className="text-xl font-bold tracking-tight text-zinc-900 dark:text-white">
              Found {results.length} matching {results.length === 1 ? 'photo' : 'photos'}
            </h2>
            <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700">
              Sorted by similarity
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
            {results.map((result) => (
              <Link
                key={result.photo_id}
                href={`/person/${result.person_id}`}
                className="group"
              >
                <div className="bg-white dark:bg-zinc-800 rounded-2xl border border-zinc-200 dark:border-zinc-700 shadow-sm hover:shadow-md hover:border-zinc-300 dark:hover:border-zinc-600 transition-all overflow-hidden">
                  <div className="aspect-square bg-zinc-100 dark:bg-zinc-700 relative overflow-hidden">
                    <img
                      src={`/api/photo/${result.photo_id}?size=300`}
                      alt={result.person_name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      loading="lazy"
                    />
                    <div className="absolute top-2 right-2 bg-zinc-900/90 backdrop-blur-sm text-white text-[11px] px-2 py-0.5 rounded-full font-semibold shadow-sm">
                      {Math.round(result.similarity)}%
                    </div>
                  </div>
                  <div className="p-3 text-center">
                    <div className="font-semibold text-sm text-zinc-900 dark:text-white truncate">
                      {result.person_name}
                    </div>
                    {result.album_name && (
                      <div
                        className="text-xs text-zinc-500 dark:text-zinc-400 truncate mt-0.5 hover:text-zinc-900"
                        title={result.album_name}
                        onClick={e => {
                          e.preventDefault()
                          if (result.album_id) window.location.href = `/albums/${result.album_id}`
                        }}
                      >
                        {result.album_name}
                      </div>
                    )}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
