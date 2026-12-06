'use client'

import { API_URL } from '@/lib/config'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import axios from 'axios'
import Link from 'next/link'
import { useState } from 'react'
import { ConfirmDialog, Toast, type ToastData } from '../components/Toast'

interface Album {
  album_id: number
  name: string
  folder_path: string
  created_at: string
  photo_count: number
  person_count: number
  is_admin: boolean
}

const fetchAlbums = async (): Promise<Album[]> => {
  const response = await axios.get(`${API_URL}/albums`, { withCredentials: true })
  return response.data.albums
}

// ─── Scan Modal ───────────────────────────────────────────────────────────────
function ScanModal({ onClose, onComplete }: { onClose: () => void; onComplete: () => void }) {
  const [folderPath, setFolderPath] = useState('')
  const [albumName, setAlbumName] = useState('')
  const [scanning, setScanning] = useState(false)
  const [progress, setProgress] = useState<any>(null)
  const [toast, setToast] = useState<ToastData | null>(null)

  const handleScan = async () => {
    if (!folderPath.trim()) return
    setScanning(true)
    setProgress(null)
    try {
      const response = await fetch(`${API_URL}/scan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ folder_path: folderPath.trim(), album_name: albumName.trim() || undefined }),
      })
      if (!response.ok) throw new Error('Scan failed')
      const reader = response.body?.getReader()
      const decoder = new TextDecoder()
      if (reader) {
        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          const chunk = decoder.decode(value)
          for (const line of chunk.split('\n')) {
            if (!line.startsWith('data: ')) continue
            const data = JSON.parse(line.slice(6))
            setProgress(data)
            if (data.stage === 'complete') { onComplete(); setScanning(false); return }
            if (data.stage === 'error') { setToast({ message: 'Error: ' + data.message, type: 'error' }); setScanning(false); return }
          }
        }
      }
    } catch (err: any) {
      setToast({ message: 'Error: ' + err.message, type: 'error' })
    } finally {
      setScanning(false)
    }
  }

  const progressLabel = () => {
    if (!progress) return null
    if (progress.stage === 'scanning') return `Found ${progress.total} images`
    if (progress.stage === 'processing') return `Processing ${progress.processed} / ${progress.total} images • ${progress.faces} faces detected`
    if (progress.stage === 'clustering') return 'Grouping faces by person…'
    if (progress.stage === 'indexing') return 'Building search index…'
    return null
  }

  return (
    <div className="fixed inset-0 bg-zinc-950/50 backdrop-blur-sm z-50 flex items-center justify-center p-4" onClick={onClose}>
      {toast && <Toast {...toast} onDismiss={() => setToast(null)} />}
      <div
        className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-2xl w-full max-w-lg p-7 sm:p-8"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-start justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 flex items-center justify-center text-zinc-900 dark:text-white">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V7z" />
              </svg>
            </div>
            <div>
              <h2 className="text-xl font-bold tracking-tight text-zinc-900 dark:text-white">New Album</h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">Scan a local folder to detect and group faces</p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={scanning}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 transition-colors"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">Folder Path</label>
            <input
              type="text"
              value={folderPath}
              onChange={e => setFolderPath(e.target.value)}
              placeholder="C:\Users\You\Pictures\Vacation2026"
              className="w-full px-3.5 py-2.5 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-zinc-900/15 focus:border-zinc-900 text-sm text-zinc-900 dark:text-white placeholder:text-zinc-400 transition-all"
              disabled={scanning}
              autoFocus
              onKeyDown={e => e.key === 'Enter' && !scanning && handleScan()}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
              Album Name <span className="text-zinc-400 font-normal">(optional)</span>
            </label>
            <input
              type="text"
              value={albumName}
              onChange={e => setAlbumName(e.target.value)}
              placeholder="Uses folder name if left blank"
              className="w-full px-3.5 py-2.5 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-zinc-900/15 focus:border-zinc-900 text-sm text-zinc-900 dark:text-white placeholder:text-zinc-400 transition-all"
              disabled={scanning}
            />
          </div>

          {scanning && progress && (
            <div className="bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl p-4">
              <div className="flex items-center gap-3 mb-2">
                <svg className="animate-spin w-5 h-5 text-zinc-900 dark:text-white flex-shrink-0" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                </svg>
                <p className="text-sm text-zinc-900 dark:text-zinc-200 font-medium">{progressLabel()}</p>
              </div>
              {progress.stage === 'processing' && progress.total > 0 && (
                <div className="w-full bg-zinc-200 dark:bg-zinc-700 rounded-full h-1.5 overflow-hidden">
                  <div
                    className="bg-zinc-900 dark:bg-white h-1.5 rounded-full transition-all"
                    style={{ width: `${(progress.processed / progress.total) * 100}%` }}
                  />
                </div>
              )}
            </div>
          )}

          <button
            onClick={handleScan}
            disabled={scanning || !folderPath.trim()}
            className="w-full py-3 bg-zinc-900 text-white rounded-xl font-semibold hover:bg-zinc-800 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2 shadow-sm transition-all"
          >
            {scanning ? (
              <>
                <svg className="animate-spin w-5 h-5" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                </svg>
                Scanning…
              </>
            ) : (
              <>
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
                Scan &amp; Create Album
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  )
}

export default function AlbumsPage() {
  const queryClient = useQueryClient()
  const [showScanModal, setShowScanModal] = useState(false)
  const [filter, setFilter] = useState('')

  const { data: albums = [], isLoading, error } = useQuery({
    queryKey: ['albums'],
    queryFn: fetchAlbums,
  })

  const filtered = filter.trim()
    ? albums.filter(a => a.name.toLowerCase().includes(filter.toLowerCase()))
    : albums

  const handleScanComplete = () => {
    queryClient.invalidateQueries({ queryKey: ['albums'] })
    setShowScanModal(false)
  }

  if (isLoading) {
    return (
      <div className="text-center py-24">
        <div className="inline-block animate-spin rounded-full h-8 w-8 border-2 border-zinc-200 border-t-zinc-900" />
        <p className="mt-3 text-sm text-zinc-500">Loading albums…</p>
      </div>
    )
  }

  if (error) {
    return (
      <div className="text-center py-24">
        <h2 className="text-2xl font-semibold text-red-600 mb-2">Error Loading Albums</h2>
        <p className="text-zinc-500">Please try again later</p>
      </div>
    )
  }

  return (
    <>
      {showScanModal && (
        <ScanModal onClose={() => setShowScanModal(false)} onComplete={handleScanComplete} />
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-zinc-900 dark:text-white">Albums</h1>
          {albums.length > 0 && (
            <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
              {albums.length} album{albums.length !== 1 ? 's' : ''} · Organized locally by faces
            </p>
          )}
        </div>
        <button
          onClick={() => setShowScanModal(true)}
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-zinc-900 text-white dark:bg-white dark:text-zinc-900 rounded-xl hover:bg-zinc-800 dark:hover:bg-zinc-200 font-semibold text-sm shadow-sm transition-all self-start sm:self-auto"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M12 4v16m8-8H4" />
          </svg>
          New Album
        </button>
      </div>

      {albums.length === 0 ? (
        <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-sm text-center py-20 px-6">
          <div className="w-16 h-16 bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-2xl flex items-center justify-center mx-auto mb-5">
            <svg className="w-8 h-8 text-zinc-900 dark:text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.6} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.6} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
          </div>
          <h2 className="text-xl font-semibold text-zinc-900 dark:text-white mb-2">No albums yet</h2>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mb-7 max-w-sm mx-auto">
            Scan a folder of photos to create your first album — AI will detect and group faces automatically.
          </p>
          <button
            onClick={() => setShowScanModal(true)}
            className="inline-flex items-center gap-2 px-6 py-3 bg-zinc-900 text-white rounded-xl hover:bg-zinc-800 font-semibold text-sm shadow-sm"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            Scan Your First Folder
          </button>
        </div>
      ) : (
        <>
          {albums.length > 3 && (
            <div className="relative mb-6 max-w-sm">
              <svg className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
              <input
                type="text"
                value={filter}
                onChange={e => setFilter(e.target.value)}
                placeholder="Filter albums…"
                className="w-full pl-10 pr-4 py-2.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900/15 focus:border-zinc-900 shadow-xs"
              />
            </div>
          )}

          {filtered.length === 0 ? (
            <p className="text-zinc-500 py-12 text-center">No albums match &ldquo;{filter}&rdquo;</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
              {filtered.map(album => (
                <AlbumCard key={album.album_id} album={album} />
              ))}
            </div>
          )}
        </>
      )}
    </>
  )
}

function AlbumCard({ album }: { album: Album }) {
  const [editing, setEditing] = useState(false)
  const [newName, setNewName] = useState(album.name)
  const [coverError, setCoverError] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [toast, setToast] = useState<ToastData | null>(null)
  const queryClient = useQueryClient()

  const formattedDate = new Date(album.created_at).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })

  const handleRename = async () => {
    if (!newName.trim()) return
    try {
      await axios.post(`${API_URL}/album/${album.album_id}/rename`, { name: newName }, { withCredentials: true })
      queryClient.invalidateQueries({ queryKey: ['albums'] })
      setEditing(false)
    } catch {
      setToast({ message: 'Failed to rename album', type: 'error' })
    }
  }

  const handleDelete = async () => {
    setConfirmDelete(false)
    try {
      await axios.delete(`${API_URL}/album/${album.album_id}`, { withCredentials: true })
      queryClient.invalidateQueries({ queryKey: ['albums'] })
    } catch (error: any) {
      setToast({ message: error.response?.data?.detail || 'Failed to delete album', type: 'error' })
    }
  }

  if (editing) {
    return (
      <div className="bg-white dark:bg-zinc-900 rounded-2xl shadow-sm overflow-hidden border border-zinc-300 dark:border-zinc-700 p-5">
        {toast && <Toast {...toast} onDismiss={() => setToast(null)} />}
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">Album Name</label>
            <input
              type="text"
              value={newName}
              onChange={e => setNewName(e.target.value)}
              className="w-full px-3 py-2 border border-zinc-200 dark:border-zinc-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-zinc-900/15 focus:border-zinc-900 bg-zinc-50 dark:bg-zinc-800 dark:text-white text-sm"
              placeholder="Enter album name"
              autoFocus
              onKeyDown={e => {
                if (e.key === 'Enter') handleRename()
                if (e.key === 'Escape') { setNewName(album.name); setEditing(false) }
              }}
            />
          </div>
          <div className="flex gap-2">
            <button onClick={handleRename} className="flex-1 px-4 py-2 bg-zinc-900 text-white rounded-xl hover:bg-zinc-800 text-sm font-medium">Save</button>
            <button onClick={() => { setNewName(album.name); setEditing(false) }} className="flex-1 px-4 py-2 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 rounded-xl hover:bg-zinc-50 text-sm font-medium">Cancel</button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="bg-white dark:bg-zinc-900 rounded-2xl shadow-sm hover:shadow-md transition-all overflow-hidden border border-zinc-200 hover:border-zinc-300 dark:border-zinc-800 dark:hover:border-zinc-700 group flex flex-col">
      {toast && <Toast {...toast} onDismiss={() => setToast(null)} />}
      {confirmDelete && (
        <ConfirmDialog
          title={`Delete "${album.name}"?`}
          message="This will permanently remove all photos and people data in this album."
          confirmLabel="Delete"
          danger
          onConfirm={handleDelete}
          onCancel={() => setConfirmDelete(false)}
        />
      )}
      {/* Cover image */}
      <Link href={`/albums/${album.album_id}`} className="block">
        <div className="aspect-[16/10] bg-zinc-100 dark:bg-zinc-800 overflow-hidden relative">
          {album.photo_count > 0 && !coverError ? (
            <img
              src={`${API_URL}/album/${album.album_id}/cover?size=500`}
              alt={album.name}
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              onError={() => setCoverError(true)}
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              <div className="bg-white dark:bg-zinc-800 rounded-2xl p-4 shadow-sm border border-zinc-200 group-hover:scale-105 transition-transform">
                <svg className="w-9 h-9 text-zinc-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
              </div>
            </div>
          )}
          {album.is_admin && (
            <div className="absolute top-3 left-3 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-sm text-zinc-900 dark:text-white border border-zinc-200 dark:border-zinc-700 text-[11px] px-2.5 py-0.5 rounded-full font-semibold shadow-sm">
              Admin
            </div>
          )}
        </div>
      </Link>

      {/* Card body */}
      <div className="p-5 flex flex-col flex-1">
        <div className="flex items-start justify-between gap-2 mb-1">
          <Link href={`/albums/${album.album_id}`} className="flex-1 min-w-0">
            <h3 className="font-semibold text-base text-zinc-900 dark:text-white truncate group-hover:text-zinc-700 dark:group-hover:text-zinc-200 transition-colors" title={album.name}>
              {album.name}
            </h3>
          </Link>
          <div className="flex items-center gap-0.5 flex-shrink-0">
            <button
              onClick={e => { e.preventDefault(); setEditing(true) }}
              className="p-1.5 text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg transition-colors"
              title="Rename"
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
              </svg>
            </button>
            {album.is_admin && (
              <>
                <Link
                  href={`/albums/${album.album_id}/settings`}
                  className="p-1.5 text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg transition-colors"
                  title="Settings"
                  onClick={e => e.stopPropagation()}
                >
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                  </svg>
                </Link>
                <button
                  onClick={e => { e.preventDefault(); setConfirmDelete(true) }}
                  className="p-1.5 text-zinc-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-zinc-800 rounded-lg transition-colors"
                  title="Delete"
                >
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                  </svg>
                </button>
              </>
            )}
          </div>
        </div>

        <p className="text-xs text-zinc-400 dark:text-zinc-500 mb-4 truncate" title={album.folder_path}>{album.folder_path}</p>

        {/* Stats */}
        <div className="flex items-center gap-2.5 pt-3 border-t border-zinc-100 dark:border-zinc-800 text-xs text-zinc-600 dark:text-zinc-400 mt-auto">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 font-medium">
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
            {album.photo_count}
          </span>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 font-medium">
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
            </svg>
            {album.person_count}
          </span>
          <span className="ml-auto text-zinc-400">{formattedDate}</span>
        </div>
      </div>
    </div>
  )
}
