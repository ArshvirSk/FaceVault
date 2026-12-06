'use client'

import { API_URL } from '@/lib/config'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import axios from 'axios'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ConfirmDialog, Toast, type ToastData } from '../components/Toast'

interface Person {
  person_id: number
  name: string
  photo_count: number
  album_id: number | null
  thumbnail?: any
}

const fetchPeople = async (albumId?: string | null): Promise<Person[]> => {
  const url = albumId ? `${API_URL}/people?album_id=${albumId}` : `${API_URL}/people`
  const response = await axios.get(url, { withCredentials: true })
  return response.data.persons
}

export default function PeoplePage() {
  const searchParams = useSearchParams()
  const albumId = searchParams.get('album')

  const [mergeMode, setMergeMode] = useState(false)
  const [selectedPeople, setSelectedPeople] = useState<number[]>([])
  const [showThresholdSlider, setShowThresholdSlider] = useState(false)
  const [threshold, setThreshold] = useState(0.5)
  const [filterQuery, setFilterQuery] = useState('')
  const [sortBy, setSortBy] = useState<'photos' | 'az' | 'za'>('photos')
  const [toast, setToast] = useState<ToastData | null>(null)
  const [confirm, setConfirm] = useState<{ title: string; message: string; onConfirm: () => void } | null>(null)
  const queryClient = useQueryClient()

  const showToast = useCallback((message: string, type: ToastData['type']) => setToast({ message, type }), [])

  const { data: people = [], isLoading, error } = useQuery({
    queryKey: ['people', albumId],
    queryFn: () => fetchPeople(albumId),
  })

  const toggleSelection = (personId: number) => {
    setSelectedPeople(prev =>
      prev.includes(personId)
        ? prev.filter(id => id !== personId)
        : [...prev, personId]
    )
  }

  const handleMerge = async () => {
    if (selectedPeople.length < 2) {
      showToast('Please select at least 2 people to merge', 'error')
      return
    }

    const targetId = selectedPeople[0]
    const sourceIds = selectedPeople.slice(1)

    try {
      for (const sourceId of sourceIds) {
        await axios.post(`${API_URL}/person/${sourceId}/merge/${targetId}`, {}, { withCredentials: true })
      }
      showToast(`Merged ${sourceIds.length} ${sourceIds.length === 1 ? 'person' : 'people'} into ${people.find(p => p.person_id === targetId)?.name || 'Person ' + targetId}`, 'success')
      queryClient.invalidateQueries({ queryKey: ['people'] })
      setMergeMode(false)
      setSelectedPeople([])
    } catch {
      showToast('Failed to merge people', 'error')
    }
  }

  const handleAutoMerge = async () => {
    try {
      const response = await axios.post(`${API_URL}/auto-merge?threshold=${threshold}`, {}, { withCredentials: true })
      showToast(response.data.message, 'success')
      if (response.data.merged_count > 0) {
        await queryClient.invalidateQueries({ queryKey: ['people'] })
        await queryClient.refetchQueries({ queryKey: ['people'] })
      }
      setShowThresholdSlider(false)
    } catch {
      showToast('Failed to auto-merge people', 'error')
    }
  }

  const handleRecluster = () => {
    setConfirm({
      title: 'Re-cluster All Faces',
      message: 'This will re-cluster all faces and may find missing people. All person names will be reset. Continue?',
      onConfirm: async () => {
        setConfirm(null)
        try {
          const response = await axios.post(`${API_URL}/recluster`, {}, { withCredentials: true })
          showToast(response.data.message, 'success')
          queryClient.invalidateQueries({ queryKey: ['people'] })
        } catch {
          showToast('Failed to re-cluster faces', 'error')
        }
      },
    })
  }

  const cancelMerge = () => {
    setMergeMode(false)
    setSelectedPeople([])
  }

  const getThresholdLabel = (value: number) => {
    if (value <= 0.4) return 'Very Aggressive'
    if (value <= 0.5) return 'Balanced'
    if (value <= 0.6) return 'Conservative'
    return 'Very Conservative'
  }

  if (isLoading) {
    return (
      <div className="text-center py-12">
        <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-gray-900"></div>
        <p className="mt-2 text-gray-600">Loading people...</p>
      </div>
    )
  }

  if (error) {
    return (
      <div className="text-center py-12">
        <h2 className="text-2xl font-semibold text-red-600 mb-2">Error Loading People</h2>
        <p className="text-gray-600">Please try again later</p>
      </div>
    )
  }

  if (people.length === 0) {
    return (
      <div className="text-center py-12">
        <h2 className="text-2xl font-semibold text-gray-900 mb-2">No People Found</h2>
        <p className="text-gray-600">Scan a folder to detect faces</p>
      </div>
    )
  }

  return (
    <div>
      {toast && <Toast {...toast} onDismiss={() => setToast(null)} />}
      {confirm && (
        <ConfirmDialog
          title={confirm.title}
          message={confirm.message}
          confirmLabel="Confirm"
          danger
          onConfirm={confirm.onConfirm}
          onCancel={() => setConfirm(null)}
        />
      )}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-zinc-900 dark:text-white">People {albumId && '— Album View'}</h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">{people.length} {people.length === 1 ? 'person' : 'people'} found</p>
          {albumId && (
            <Link href="/people" className="text-xs font-medium text-zinc-900 hover:underline mt-1.5 inline-block">
              ← View all people
            </Link>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {!mergeMode ? (
            <>
              <button
                onClick={handleRecluster}
                className="px-3.5 py-2 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 rounded-xl hover:bg-zinc-100 text-sm font-medium shadow-xs transition-all"
              >
                Re-cluster All
              </button>
              <button
                onClick={() => setShowThresholdSlider(!showThresholdSlider)}
                className={`px-3.5 py-2 rounded-xl text-sm font-medium border shadow-xs transition-all ${showThresholdSlider ? 'bg-zinc-100 border-zinc-400 text-zinc-900' : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100'}`}
              >
                Auto-Merge
              </button>
              <button
                onClick={() => setMergeMode(true)}
                className="px-4 py-2 bg-zinc-900 text-white rounded-xl hover:bg-zinc-800 text-sm font-semibold shadow-sm transition-all"
              >
                Manual Merge
              </button>
            </>
          ) : (
            <>
              <button
                onClick={handleMerge}
                disabled={selectedPeople.length < 2}
                className="px-4 py-2 bg-zinc-900 text-white rounded-xl hover:bg-zinc-800 disabled:bg-zinc-300 disabled:cursor-not-allowed text-sm font-semibold"
              >
                Merge Selected ({selectedPeople.length})
              </button>
              <button
                onClick={cancelMerge}
                className="px-4 py-2 bg-white border border-zinc-200 text-zinc-700 rounded-xl hover:bg-zinc-50 text-sm font-medium"
              >
                Cancel
              </button>
            </>
          )}
        </div>
      </div>

      {mergeMode && (
        <div className="mb-5 p-4 bg-zinc-100 border border-zinc-200 rounded-2xl">
          <p className="text-zinc-900 font-semibold text-sm">Merge Mode Active</p>
          <p className="text-zinc-600 text-xs mt-1">
            Select 2 or more people to merge them together. All faces will be combined into the first selected person.
          </p>
        </div>
      )}

      {showThresholdSlider && (
        <div className="mb-6 p-6 bg-white dark:bg-zinc-900 border border-zinc-200 rounded-2xl shadow-sm">
          <div className="flex justify-between items-start mb-4">
            <div>
              <p className="text-zinc-900 dark:text-white font-semibold text-base">Auto-Merge Settings</p>
              <p className="text-zinc-500 text-xs mt-1">
                Adjust the similarity threshold to control how aggressively duplicates are merged.
              </p>
            </div>
            <button
              onClick={() => setShowThresholdSlider(false)}
              className="text-zinc-400 hover:text-zinc-700"
            >
              <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
              </svg>
            </button>
          </div>

          <div className="space-y-4">
            <div>
              <div className="flex justify-between items-center mb-2">
                <label className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
                  Similarity Threshold: {threshold.toFixed(2)}
                </label>
                <span className="text-xs font-semibold text-zinc-800 bg-zinc-100 border border-zinc-200 px-3 py-1 rounded-full">
                  {getThresholdLabel(threshold)}
                </span>
              </div>
              <input
                type="range"
                min="0.3"
                max="0.7"
                step="0.05"
                value={threshold}
                onChange={(e) => setThreshold(parseFloat(e.target.value))}
                className="w-full h-2 bg-zinc-200 rounded-lg appearance-none cursor-pointer accent-zinc-900"
              />
              <div className="flex justify-between text-xs text-zinc-400 mt-1">
                <span>More Merges</span>
                <span>Fewer Merges</span>
              </div>
            </div>

            <button
              onClick={handleAutoMerge}
              className="w-full px-4 py-2.5 bg-zinc-900 text-white rounded-xl hover:bg-zinc-800 font-semibold text-sm"
            >
              Run Auto-Merge ({getThresholdLabel(threshold)})
            </button>
          </div>
        </div>
      )}

      {/* Name filter + sort */}
      {people.length > 6 && (
        <div className="flex flex-wrap items-center gap-3 mb-6">
          <div className="relative max-w-sm flex-1">
            <svg className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
              type="text"
              value={filterQuery}
              onChange={e => setFilterQuery(e.target.value)}
              placeholder="Filter by name…"
              className="w-full pl-10 pr-4 py-2 border border-zinc-200 dark:border-zinc-700 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900/15 focus:border-zinc-900 bg-white dark:bg-zinc-900 dark:text-zinc-200"
            />
          </div>
          <select
            value={sortBy}
            onChange={e => setSortBy(e.target.value as typeof sortBy)}
            className="px-3 py-2 border border-zinc-200 dark:border-zinc-700 rounded-xl text-sm bg-white dark:bg-zinc-900 dark:text-zinc-200 focus:outline-none focus:ring-2 focus:ring-zinc-900/15"
          >
            <option value="photos">Most photos</option>
            <option value="az">A → Z</option>
            <option value="za">Z → A</option>
          </select>
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
        {(filterQuery.trim() ? people.filter(p => p.name.toLowerCase().includes(filterQuery.toLowerCase())) : people)
          .slice()
          .sort((a, b) => {
            if (sortBy === 'az') return a.name.localeCompare(b.name)
            if (sortBy === 'za') return b.name.localeCompare(a.name)
            return b.photo_count - a.photo_count // 'photos' default
          })
          .map((person) => (
            <PersonCard
              key={person.person_id}
              person={person}
              mergeMode={mergeMode}
              isSelected={selectedPeople.includes(person.person_id)}
              onToggleSelect={() => toggleSelection(person.person_id)}
            />
          ))}
      </div>
    </div>
  )
}

interface PersonCardProps {
  person: Person
  mergeMode: boolean
  isSelected: boolean
  onToggleSelect: () => void
}

function PersonCard({ person, mergeMode, isSelected, onToggleSelect }: PersonCardProps) {
  const [imageError, setImageError] = useState(false)
  const [imageLoaded, setImageLoaded] = useState(false)
  const [isVisible, setIsVisible] = useState(false)
  const cardRef = useRef<HTMLAnchorElement>(null)

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setIsVisible(true)
            observer.disconnect()
          }
        })
      },
      {
        rootMargin: '1000px',
        threshold: 0.01
      }
    )

    if (cardRef.current) {
      observer.observe(cardRef.current)
    }

    return () => observer.disconnect()
  }, [])

  const handleClick = (e: React.MouseEvent) => {
    if (mergeMode) {
      e.preventDefault()
      onToggleSelect()
    }
  }

  return (
    <Link
      ref={cardRef}
      href={mergeMode ? '#' : `/person/${person.person_id}`}
      className={`bg-white dark:bg-zinc-900 rounded-2xl border shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all p-3 block relative group ${isSelected ? 'border-zinc-900 ring-2 ring-zinc-900/25' : 'border-zinc-200 hover:border-zinc-300 dark:border-zinc-800'
        }`}
      prefetch={false}
      onClick={handleClick}
    >
      {mergeMode && (
        <div className="absolute top-2.5 right-2.5 z-10">
          <div className={`w-6 h-6 rounded-full border-2 flex items-center justify-center ${isSelected ? 'bg-zinc-900 border-zinc-900' : 'bg-white border-zinc-300'
            }`}>
            {isSelected && (
              <svg className="w-3.5 h-3.5 text-white" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
              </svg>
            )}
          </div>
        </div>
      )}

      <div className="aspect-square bg-zinc-100 dark:bg-zinc-800 rounded-xl mb-3 overflow-hidden relative">
        {!imageError ? (
          <>
            {!imageLoaded && (
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="animate-pulse bg-zinc-200 w-full h-full"></div>
              </div>
            )}
            {isVisible && (
              <img
                src={`/api/person/${person.person_id}/face-thumbnail?size=300`}
                alt={person.name}
                className={`w-full h-full object-cover group-hover:scale-105 transition-all duration-300 ${imageLoaded ? 'opacity-100' : 'opacity-0'
                  }`}
                loading="lazy"
                onLoad={() => setImageLoaded(true)}
                onError={() => setImageError(true)}
              />
            )}
          </>
        ) : (
          <div className="w-full h-full flex items-center justify-center text-zinc-300">
            <svg className="w-10 h-10" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" clipRule="evenodd" />
            </svg>
          </div>
        )}
      </div>
      <div className="text-center px-1">
        <div className="font-semibold text-sm text-zinc-900 dark:text-white truncate" title={person.name}>
          {person.name}
        </div>
        <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">{person.photo_count} photos</div>
      </div>
    </Link>
  )
}
