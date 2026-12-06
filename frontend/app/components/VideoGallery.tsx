'use client'

import { API_URL } from '@/lib/config'
import { useQuery } from '@tanstack/react-query'
import axios from 'axios'
import Link from 'next/link'
import { useMemo, useState } from 'react'

interface VideoInfo {
  video_id: number
  photo_id: number
  file_path: string
  thumbnail_path?: string
  duration_seconds: number
  fps: number
  width: number
  height: number
  processing_status: string
  total_faces_detected: number
  uploaded_at: string
}

interface VideoGalleryProps {
  albumId: number
  searchQuery?: string
  personFilter?: number
  sortBy?: 'date' | 'duration' | 'faces'
  onVideoSelect?: (video: VideoInfo) => void
}

const fetchAlbumVideos = async (albumId: number): Promise<VideoInfo[]> => {
  const response = await axios.get(`${API_URL}/album/${albumId}/videos`, {
    withCredentials: true
  })
  return response.data.videos
}

const fetchPersonVideos = async (personId: number, albumId?: number): Promise<VideoInfo[]> => {
  const params = albumId ? `?album_id=${albumId}` : ''
  const response = await axios.get(`${API_URL}/person/${personId}/videos${params}`, {
    withCredentials: true
  })
  return response.data.videos
}

export default function VideoGallery({
  albumId,
  searchQuery = '',
  personFilter,
  sortBy = 'date',
  onVideoSelect
}: VideoGalleryProps) {
  const [selectedVideos, setSelectedVideos] = useState<Set<number>>(new Set())
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')

  // Fetch videos based on filters
  const { data: videos = [], isLoading, error } = useQuery({
    queryKey: ['videos', albumId, personFilter],
    queryFn: () => {
      if (personFilter) {
        return fetchPersonVideos(personFilter, albumId)
      }
      return fetchAlbumVideos(albumId)
    }
  })

  // Filter and sort videos
  const filteredVideos = useMemo(() => {
    let filtered = videos

    // Apply search filter
    if (searchQuery) {
      const query = searchQuery.toLowerCase()
      filtered = filtered.filter(video =>
        video.file_path.toLowerCase().includes(query)
      )
    }

    // Sort videos
    return filtered.sort((a, b) => {
      switch (sortBy) {
        case 'date':
          return new Date(b.uploaded_at).getTime() - new Date(a.uploaded_at).getTime()
        case 'duration':
          return b.duration_seconds - a.duration_seconds
        case 'faces':
          return b.total_faces_detected - a.total_faces_detected
        default:
          return 0
      }
    })
  }, [videos, searchQuery, sortBy])

  const formatDuration = (seconds: number) => {
    const hours = Math.floor(seconds / 3600)
    const minutes = Math.floor((seconds % 3600) / 60)
    const secs = Math.floor(seconds % 60)

    if (hours > 0) {
      return `${hours}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
    }
    return `${minutes}:${secs.toString().padStart(2, '0')}`
  }

  const getProcessingStatusColor = (status: string) => {
    switch (status) {
      case 'completed':
        return 'bg-green-500'
      case 'pending':
        return 'bg-yellow-500'
      case 'processing':
        return 'bg-zinc-700'
      case 'failed':
        return 'bg-red-500'
      default:
        return 'bg-gray-500'
    }
  }

  const toggleVideoSelection = (videoId: number) => {
    const newSelection = new Set(selectedVideos)
    if (newSelection.has(videoId)) {
      newSelection.delete(videoId)
    } else {
      newSelection.add(videoId)
    }
    setSelectedVideos(newSelection)
  }

  if (isLoading) {
    return (
      <div className="flex justify-center items-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-zinc-900"></div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="text-center py-8 text-red-600">
        Error loading videos. Please try again.
      </div>
    )
  }

  if (filteredVideos.length === 0) {
    return (
      <div className="text-center py-12">
        <div className="text-gray-500 mb-4">
          <svg className="w-16 h-16 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
          </svg>
          <h3 className="text-lg font-medium text-gray-900 mb-2">No videos found</h3>
          <p className="text-sm text-gray-500">
            {searchQuery || personFilter
              ? 'Try adjusting your search or filters'
              : 'No videos have been added to this album yet'
            }
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="video-gallery">
      {/* Gallery Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center space-x-4">
          <h2 className="text-xl font-semibold">
            Videos ({filteredVideos.length})
          </h2>
          {selectedVideos.size > 0 && (
            <span className="text-sm text-gray-500">
              {selectedVideos.size} selected
            </span>
          )}
        </div>

        <div className="flex items-center space-x-4">
          {/* View Mode Toggle */}
          <div className="flex border border-zinc-200 rounded-xl overflow-hidden bg-white">
            <button
              onClick={() => setViewMode('grid')}
              className={`px-3 py-1.5 text-sm font-medium transition ${viewMode === 'grid' ? 'bg-zinc-900 text-white' : 'text-zinc-600 hover:bg-zinc-50'}`}
            >
              Grid
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={`px-3 py-1.5 text-sm font-medium transition ${viewMode === 'list' ? 'bg-zinc-900 text-white' : 'text-zinc-600 hover:bg-zinc-50'}`}
            >
              List
            </button>
          </div>
        </div>
      </div>

      {/* Batch Actions */}
      {selectedVideos.size > 0 && (
        <div className="bg-zinc-100 border border-zinc-200 rounded-2xl p-4 mb-6">
          <div className="flex items-center justify-between">
            <span className="text-sm text-zinc-700 font-medium">
              {selectedVideos.size} video(s) selected
            </span>
            <div className="flex space-x-2">
              <button className="px-3 py-1.5 bg-zinc-900 text-white text-sm rounded-xl hover:bg-zinc-800">
                Reprocess
              </button>
              <button className="px-3 py-1.5 bg-red-600 text-white text-sm rounded-xl hover:bg-red-700">
                Delete
              </button>
              <button
                onClick={() => setSelectedVideos(new Set())}
                className="px-3 py-1.5 border border-zinc-300 bg-white text-zinc-700 text-sm rounded-xl hover:bg-zinc-50"
              >
                Clear
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Video Grid */}
      {viewMode === 'grid' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {filteredVideos.map((video) => (
            <div
              key={video.video_id}
              className={`bg-white rounded-2xl border border-zinc-200 shadow-sm overflow-hidden cursor-pointer transition-transform hover:scale-[1.02] ${selectedVideos.has(video.video_id) ? 'ring-2 ring-zinc-900' : ''
                }`}
              onClick={() => onVideoSelect?.(video)}
            >
              {/* Video Thumbnail */}
              <div className="relative aspect-video bg-gray-900">
                {video.thumbnail_path ? (
                  <img
                    src={`${API_URL}/video/${video.video_id}/thumbnail`}
                    alt="Video thumbnail"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="flex items-center justify-center h-full">
                    <svg className="w-12 h-12 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.828 14.828a4 4 0 01-5.656 0M9 10h1m4 0h1m-6 4h8m-6-10v.01M12 5v.01" />
                    </svg>
                  </div>
                )}

                {/* Duration Badge */}
                <div className="absolute top-2 right-2 bg-black/70 text-white text-xs px-2 py-1 rounded">
                  {formatDuration(video.duration_seconds)}
                </div>

                {/* Processing Status */}
                <div className={`absolute top-2 left-2 w-3 h-3 rounded-full ${getProcessingStatusColor(video.processing_status)}`} />

                {/* Selection Checkbox */}
                <div
                  className="absolute bottom-2 left-2"
                  onClick={(e) => {
                    e.stopPropagation()
                    toggleVideoSelection(video.video_id)
                  }}
                >
                  <input
                    type="checkbox"
                    checked={selectedVideos.has(video.video_id)}
                    onChange={() => { }}
                    className="w-4 h-4"
                  />
                </div>

                {/* Face Count Badge */}
                {video.total_faces_detected > 0 && (
                  <div className="absolute bottom-2 right-2 bg-green-600/80 text-white text-xs px-2 py-1 rounded">
                    {video.total_faces_detected} faces
                  </div>
                )}
              </div>

              {/* Video Info */}
              <div className="p-4">
                <h3 className="font-medium text-sm text-gray-900 truncate">
                  {video.file_path.split('/').pop() || 'Unknown'}
                </h3>
                <div className="mt-2 flex items-center justify-between text-xs text-gray-500">
                  <span>{video.width} × {video.height}</span>
                  <span>{video.fps.toFixed(1)} FPS</span>
                </div>
                <div className="mt-1 text-xs text-gray-400">
                  {new Date(video.uploaded_at).toLocaleDateString()}
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        /* List View */
        <div className="space-y-4">
          {filteredVideos.map((video) => (
            <div
              key={video.video_id}
              className={`bg-white rounded-2xl border border-zinc-200 shadow-sm p-4 cursor-pointer hover:shadow-md transition-shadow ${selectedVideos.has(video.video_id) ? 'ring-2 ring-zinc-900' : ''
                }`}
              onClick={() => onVideoSelect?.(video)}
            >
              <div className="flex items-center space-x-4">
                {/* Thumbnail */}
                <div className="relative w-24 h-16 bg-gray-900 rounded flex-shrink-0">
                  {video.thumbnail_path ? (
                    <img
                      src={`${API_URL}/video/${video.video_id}/thumbnail`}
                      alt="Video thumbnail"
                      className="w-full h-full object-cover rounded"
                    />
                  ) : (
                    <div className="flex items-center justify-center h-full">
                      <svg className="w-6 h-6 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.828 14.828a4 4 0 01-5.656 0M9 10h1m4 0h1m-6 4h8m-6-10v.01M12 5v.01" />
                      </svg>
                    </div>
                  )}
                  <div className={`absolute -top-1 -left-1 w-3 h-3 rounded-full ${getProcessingStatusColor(video.processing_status)}`} />
                </div>

                {/* Video Info */}
                <div className="flex-1 min-w-0">
                  <h3 className="font-medium text-gray-900 truncate">
                    {video.file_path.split('/').pop() || 'Unknown'}
                  </h3>
                  <div className="mt-1 flex items-center space-x-4 text-sm text-gray-500">
                    <span>{formatDuration(video.duration_seconds)}</span>
                    <span>{video.width} × {video.height}</span>
                    <span>{video.fps.toFixed(1)} FPS</span>
                    <span>{video.total_faces_detected} faces</span>
                  </div>
                  <div className="mt-1 text-xs text-gray-400">
                    Uploaded {new Date(video.uploaded_at).toLocaleDateString()}
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center space-x-2">
                  <input
                    type="checkbox"
                    checked={selectedVideos.has(video.video_id)}
                    onChange={() => toggleVideoSelection(video.video_id)}
                    onClick={(e) => e.stopPropagation()}
                    className="w-4 h-4"
                  />
                  <Link
                    href={`/video/${video.video_id}`}
                    className="px-3 py-1.5 bg-zinc-900 text-white text-sm rounded-xl hover:bg-zinc-800"
                    onClick={(e) => e.stopPropagation()}
                  >
                    View
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}