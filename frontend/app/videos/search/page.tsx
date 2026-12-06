'use client'

import VideoGallery from '@/app/components/VideoGallery'
import { API_URL } from '@/lib/config'
import { useQuery } from '@tanstack/react-query'
import axios from 'axios'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useCallback, useMemo, useState } from 'react'

interface SearchFilters {
  query: string
  personId?: number
  albumId?: number
  minDuration?: number
  maxDuration?: number
  format?: string
  dateFrom?: string
  dateTo?: string
  qualityMin?: number
  hasFaces?: boolean
}

interface VideoSearchResult {
  video_id: number
  title: string
  duration_seconds: number
  thumbnail_path: string
  file_path: string
  album_id: number
  album_name: string
  total_faces_detected: number
  processing_status: string
  creation_time: string
  file_size_bytes: number
  video_format: string
  width: number
  height: number
  relevance_score?: number
  matching_people?: Array<{
    person_id: number
    person_name: string
    appearance_count: number
  }>
}

interface Person {
  person_id: number
  name: string
  face_count: number
  thumbnail_path?: string
}

interface Album {
  album_id: number
  name: string
  video_count: number
}

const searchVideos = async (filters: SearchFilters): Promise<VideoSearchResult[]> => {
  const params = new URLSearchParams()

  if (filters.query) params.append('q', filters.query)
  if (filters.personId) params.append('person_id', filters.personId.toString())
  if (filters.albumId) params.append('album_id', filters.albumId.toString())
  if (filters.minDuration) params.append('min_duration', filters.minDuration.toString())
  if (filters.maxDuration) params.append('max_duration', filters.maxDuration.toString())
  if (filters.format) params.append('format', filters.format)
  if (filters.dateFrom) params.append('date_from', filters.dateFrom)
  if (filters.dateTo) params.append('date_to', filters.dateTo)
  if (filters.qualityMin) params.append('quality_min', filters.qualityMin.toString())
  if (filters.hasFaces !== undefined) params.append('has_faces', filters.hasFaces.toString())

  const response = await axios.get(`${API_URL}/videos/search?${params.toString()}`, {
    withCredentials: true
  })
  return response.data.videos
}

const fetchPeople = async (): Promise<Person[]> => {
  const response = await axios.get(`${API_URL}/people`, {
    withCredentials: true
  })
  return response.data.people
}

const fetchAlbums = async (): Promise<Album[]> => {
  const response = await axios.get(`${API_URL}/albums`, {
    withCredentials: true
  })
  return response.data.albums.map((album: any) => ({
    album_id: album.album_id,
    name: album.name,
    video_count: album.video_count || 0
  }))
}

const formatDuration = (seconds: number) => {
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const secs = Math.floor(seconds % 60)

  if (hours > 0) {
    return `${hours}h ${minutes}m`
  }
  if (minutes > 0) {
    return `${minutes}m ${secs}s`
  }
  return `${secs}s`
}

export default function VideoSearchPage() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()

  const [filters, setFilters] = useState<SearchFilters>({
    query: searchParams?.get('q') || '',
    personId: searchParams?.get('person_id') ? parseInt(searchParams.get('person_id')!) : undefined,
    albumId: searchParams?.get('album_id') ? parseInt(searchParams.get('album_id')!) : undefined,
    minDuration: searchParams?.get('min_duration') ? parseInt(searchParams.get('min_duration')!) : undefined,
    maxDuration: searchParams?.get('max_duration') ? parseInt(searchParams.get('max_duration')!) : undefined,
    format: searchParams?.get('format') || undefined,
    dateFrom: searchParams?.get('date_from') || undefined,
    dateTo: searchParams?.get('date_to') || undefined,
    qualityMin: searchParams?.get('quality_min') ? parseInt(searchParams.get('quality_min')!) : undefined,
    hasFaces: searchParams?.get('has_faces') ? searchParams.get('has_faces') === 'true' : undefined
  })

  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false)
  const [sortBy, setSortBy] = useState<'relevance' | 'duration' | 'date' | 'name'>('relevance')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc')

  // Fetch data
  const { data: videos = [], isLoading: videosLoading, error: videosError } = useQuery({
    queryKey: ['video-search', filters],
    queryFn: () => searchVideos(filters),
    enabled: true
  })

  const { data: people = [] } = useQuery({
    queryKey: ['people'],
    queryFn: fetchPeople
  })

  const { data: albums = [] } = useQuery({
    queryKey: ['albums'],
    queryFn: fetchAlbums
  })

  // Update URL when filters change
  const updateURL = useCallback((newFilters: SearchFilters) => {
    const params = new URLSearchParams()

    Object.entries(newFilters).forEach(([key, value]) => {
      if (value !== undefined && value !== '') {
        params.append(key.replace(/([A-Z])/g, '_$1').toLowerCase(), value.toString())
      }
    })

    const newURL = `${pathname}?${params.toString()}`
    router.replace(newURL)
  }, [pathname, router])

  // Handle filter changes
  const updateFilter = useCallback((key: keyof SearchFilters, value: any) => {
    const newFilters = { ...filters, [key]: value }
    setFilters(newFilters)
    updateURL(newFilters)
  }, [filters, updateURL])

  // Sort videos
  const sortedVideos = useMemo(() => {
    if (!videos.length) return videos

    return [...videos].sort((a, b) => {
      let aValue: any, bValue: any

      switch (sortBy) {
        case 'relevance':
          aValue = a.relevance_score || 0
          bValue = b.relevance_score || 0
          break
        case 'duration':
          aValue = a.duration_seconds
          bValue = b.duration_seconds
          break
        case 'date':
          aValue = new Date(a.creation_time).getTime()
          bValue = new Date(b.creation_time).getTime()
          break
        case 'name':
          aValue = a.title.toLowerCase()
          bValue = b.title.toLowerCase()
          break
        default:
          return 0
      }

      if (sortOrder === 'asc') {
        return aValue < bValue ? -1 : aValue > bValue ? 1 : 0
      } else {
        return aValue > bValue ? -1 : aValue < bValue ? 1 : 0
      }
    })
  }, [videos, sortBy, sortOrder])

  // Clear all filters
  const clearFilters = () => {
    const newFilters: SearchFilters = { query: '' }
    setFilters(newFilters)
    updateURL(newFilters)
  }

  // Predefined quick filters
  const quickFilters = [
    { label: 'All Videos', filters: {} },
    { label: 'With People', filters: { hasFaces: true } },
    { label: 'Short (<1min)', filters: { maxDuration: 60 } },
    { label: 'Medium (1-5min)', filters: { minDuration: 60, maxDuration: 300 } },
    { label: 'Long (>5min)', filters: { minDuration: 300 } },
    { label: 'Recent (7 days)', filters: { dateFrom: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0] } },
  ]

  const activeFilterCount = Object.values(filters).filter(v => v !== undefined && v !== '').length

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-4">Video Search</h1>

          {/* Search Bar */}
          <div className="relative mb-4">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <svg className="h-5 w-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </div>
            <input
              type="text"
              value={filters.query}
              onChange={(e) => updateFilter('query', e.target.value)}
              placeholder="Search videos by name, description, or content..."
              className="block w-full pl-10 pr-3 py-3 border border-zinc-200 rounded-2xl leading-5 bg-white placeholder-zinc-400 focus:outline-none focus:placeholder-zinc-400 focus:ring-2 focus:ring-zinc-900/15 focus:border-zinc-900"
            />
          </div>

          {/* Quick Filters */}
          <div className="flex flex-wrap gap-2 mb-4">
            {quickFilters.map((filter, index) => {
              const isActive = JSON.stringify(filter.filters) === JSON.stringify(Object.fromEntries(
                Object.entries(filters).filter(([_, v]) => v !== undefined && v !== '')
              ))

              return (
                <button
                  key={index}
                  onClick={() => {
                    setFilters({ query: filters.query, ...filter.filters })
                    updateURL({ query: filters.query, ...filter.filters })
                  }}
                  className={`px-3 py-1 rounded-full text-sm font-medium transition-colors ${isActive
                      ? 'bg-zinc-900 text-white ring-2 ring-zinc-900'
                      : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                    }`}
                >
                  {filter.label}
                </button>
              )
            })}
          </div>

          {/* Advanced Filters Toggle */}
          <div className="flex items-center justify-between">
            <button
              onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
              className="flex items-center text-sm text-gray-600 hover:text-gray-900"
            >
              <svg
                className={`w-4 h-4 mr-1 transition-transform ${showAdvancedFilters ? 'rotate-90' : ''}`}
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
              Advanced Filters
              {activeFilterCount > 0 && (
                <span className="ml-2 px-2 py-1 bg-zinc-900 text-white text-xs rounded-full">
                  {activeFilterCount}
                </span>
              )}
            </button>

            {activeFilterCount > 0 && (
              <button
                onClick={clearFilters}
                className="text-sm text-gray-600 hover:text-red-600"
              >
                Clear All Filters
              </button>
            )}
          </div>
        </div>

        {/* Advanced Filters */}
        {showAdvancedFilters && (
          <div className="bg-white rounded-lg p-6 mb-8 shadow-sm">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {/* Person Filter */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Person</label>
                <select
                  value={filters.personId || ''}
                  onChange={(e) => updateFilter('personId', e.target.value ? parseInt(e.target.value) : undefined)}
                  className="block w-full px-3 py-2 border border-zinc-200 rounded-xl shadow-sm focus:outline-none focus:ring-2 focus:ring-zinc-900/15 focus:border-zinc-900"
                >
                  <option value="">All People</option>
                  {people.map(person => (
                    <option key={person.person_id} value={person.person_id}>
                      {person.name} ({person.face_count} videos)
                    </option>
                  ))}
                </select>
              </div>

              {/* Album Filter */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Album</label>
                <select
                  value={filters.albumId || ''}
                  onChange={(e) => updateFilter('albumId', e.target.value ? parseInt(e.target.value) : undefined)}
                  className="block w-full px-3 py-2 border border-zinc-200 rounded-xl shadow-sm focus:outline-none focus:ring-2 focus:ring-zinc-900/15 focus:border-zinc-900"
                >
                  <option value="">All Albums</option>
                  {albums.map(album => (
                    <option key={album.album_id} value={album.album_id}>
                      {album.name} ({album.video_count} videos)
                    </option>
                  ))}
                </select>
              </div>

              {/* Format Filter */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Format</label>
                <select
                  value={filters.format || ''}
                  onChange={(e) => updateFilter('format', e.target.value || undefined)}
                  className="block w-full px-3 py-2 border border-zinc-200 rounded-xl shadow-sm focus:outline-none focus:ring-2 focus:ring-zinc-900/15 focus:border-zinc-900"
                >
                  <option value="">All Formats</option>
                  <option value="mp4">MP4</option>
                  <option value="avi">AVI</option>
                  <option value="mov">MOV</option>
                  <option value="mkv">MKV</option>
                  <option value="wmv">WMV</option>
                </select>
              </div>

              {/* Duration Range */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Min Duration</label>
                <input
                  type="number"
                  value={filters.minDuration || ''}
                  onChange={(e) => updateFilter('minDuration', e.target.value ? parseInt(e.target.value) : undefined)}
                  placeholder="Seconds"
                  className="block w-full px-3 py-2 border border-zinc-200 rounded-xl shadow-sm focus:outline-none focus:ring-2 focus:ring-zinc-900/15 focus:border-zinc-900"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Max Duration</label>
                <input
                  type="number"
                  value={filters.maxDuration || ''}
                  onChange={(e) => updateFilter('maxDuration', e.target.value ? parseInt(e.target.value) : undefined)}
                  placeholder="Seconds"
                  className="block w-full px-3 py-2 border border-zinc-200 rounded-xl shadow-sm focus:outline-none focus:ring-2 focus:ring-zinc-900/15 focus:border-zinc-900"
                />
              </div>

              {/* Date Range */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Date From</label>
                <input
                  type="date"
                  value={filters.dateFrom || ''}
                  onChange={(e) => updateFilter('dateFrom', e.target.value || undefined)}
                  className="block w-full px-3 py-2 border border-zinc-200 rounded-xl shadow-sm focus:outline-none focus:ring-2 focus:ring-zinc-900/15 focus:border-zinc-900"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Date To</label>
                <input
                  type="date"
                  value={filters.dateTo || ''}
                  onChange={(e) => updateFilter('dateTo', e.target.value || undefined)}
                  className="block w-full px-3 py-2 border border-zinc-200 rounded-xl shadow-sm focus:outline-none focus:ring-2 focus:ring-zinc-900/15 focus:border-zinc-900"
                />
              </div>

              {/* Has Faces Toggle */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Face Detection</label>
                <select
                  value={filters.hasFaces === undefined ? '' : filters.hasFaces.toString()}
                  onChange={(e) => {
                    const value = e.target.value
                    updateFilter('hasFaces', value === '' ? undefined : value === 'true')
                  }}
                  className="block w-full px-3 py-2 border border-zinc-200 rounded-xl shadow-sm focus:outline-none focus:ring-2 focus:ring-zinc-900/15 focus:border-zinc-900"
                >
                  <option value="">All Videos</option>
                  <option value="true">With Faces Only</option>
                  <option value="false">Without Faces Only</option>
                </select>
              </div>
            </div>
          </div>
        )}

        {/* Results Header */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center space-x-4">
            <h2 className="text-lg font-medium text-gray-900">
              {videosLoading ? 'Searching...' : `${videos.length} video${videos.length !== 1 ? 's' : ''} found`}
            </h2>

            {videos.length > 0 && (
              <div className="text-sm text-gray-500">
                Total duration: {formatDuration(videos.reduce((sum, v) => sum + v.duration_seconds, 0))}
              </div>
            )}
          </div>

          {/* Sort Controls */}
          {videos.length > 0 && (
            <div className="flex items-center space-x-4">
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="px-3 py-1 border border-zinc-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900/15"
              >
                <option value="relevance">Relevance</option>
                <option value="date">Date</option>
                <option value="duration">Duration</option>
                <option value="name">Name</option>
              </select>

              <button
                onClick={() => setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')}
                className="p-1 text-gray-400 hover:text-gray-600"
                title={`Sort ${sortOrder === 'asc' ? 'Descending' : 'Ascending'}`}
              >
                <svg className={`w-4 h-4 transition-transform ${sortOrder === 'desc' ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 11l5-5m0 0l5 5m-5-5v12" />
                </svg>
              </button>
            </div>
          )}
        </div>

        {/* Results */}
        {videosLoading ? (
          <div className="flex justify-center items-center h-64">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-zinc-900"></div>
          </div>
        ) : videosError ? (
          <div className="text-center py-12">
            <h3 className="text-lg font-medium text-gray-900 mb-2">Error Loading Videos</h3>
            <p className="text-gray-600">Please try again later.</p>
          </div>
        ) : sortedVideos.length === 0 ? (
          <div className="text-center py-12">
            <svg className="mx-auto h-12 w-12 text-gray-400 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
            </svg>
            <h3 className="text-lg font-medium text-gray-900 mb-2">No videos found</h3>
            <p className="text-gray-600 mb-4">Try adjusting your search criteria or clear some filters.</p>
            {activeFilterCount > 0 && (
              <button
                onClick={clearFilters}
                className="px-4 py-2 bg-zinc-900 text-white rounded-xl hover:bg-zinc-800"
              >
                Clear All Filters
              </button>
            )}
          </div>
        ) : (
          <VideoGallery videos={sortedVideos} />
        )}
      </div>
    </div>
  )
}