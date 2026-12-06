'use client'

import VideoPlayer from '@/app/components/VideoPlayer'
import { API_URL } from '@/lib/config'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import axios from 'axios'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { useState } from 'react'

interface VideoInfo {
  video_id: number
  duration_seconds: number
  fps: number
  width: number
  height: number
  frame_count: number
  file_size_bytes: number
  video_format: string
  video_codec: string
  thumbnail_path?: string
  creation_time?: string
  processing_status: string
  frames_extracted: number
  total_faces_detected: number
  file_path: string
  album_id: number
}

interface VideoFrame {
  frame_id: number
  frame_path: string
  timestamp_seconds: number
  frame_number: number
  face_count: number
  is_keyframe: boolean
  quality_score?: number
}

const fetchVideoInfo = async (videoId: string): Promise<VideoInfo> => {
  const response = await axios.get(`${API_URL}/video/${videoId}/info`, {
    withCredentials: true
  })
  return response.data
}

const fetchVideoFrames = async (videoId: string): Promise<VideoFrame[]> => {
  const response = await axios.get(`${API_URL}/video/${videoId}/frames`, {
    withCredentials: true
  })
  return response.data.frames
}

export default function VideoPage() {
  const params = useParams()
  const router = useRouter()
  const queryClient = useQueryClient()
  const videoId = params?.id as string

  const [currentTime, setCurrentTime] = useState(0)
  const [showFrameDetails, setShowFrameDetails] = useState(false)

  // Fetch video info
  const { data: videoInfo, isLoading: videoLoading, error: videoError } = useQuery({
    queryKey: ['video', videoId],
    queryFn: () => fetchVideoInfo(videoId),
    enabled: !!videoId
  })

  // Fetch video frames
  const { data: frames = [], isLoading: framesLoading } = useQuery({
    queryKey: ['video-frames', videoId],
    queryFn: () => fetchVideoFrames(videoId),
    enabled: !!videoId
  })

  // Get current frame based on time
  const currentFrame = frames.find(frame =>
    Math.abs(frame.timestamp_seconds - currentTime) < 0.5
  )

  const formatFileSize = (bytes: number) => {
    const sizes = ['Bytes', 'KB', 'MB', 'GB']
    if (bytes === 0) return '0 Bytes'
    const i = Math.floor(Math.log(bytes) / Math.log(1024))
    return Math.round(bytes / Math.pow(1024, i) * 100) / 100 + ' ' + sizes[i]
  }

  const formatDuration = (seconds: number) => {
    const hours = Math.floor(seconds / 3600)
    const minutes = Math.floor((seconds % 3600) / 60)
    const secs = Math.floor(seconds % 60)

    if (hours > 0) {
      return `${hours}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
    }
    return `${minutes}:${secs.toString().padStart(2, '0')}`
  }

  const reprocessVideo = async () => {
    try {
      await axios.post(`${API_URL}/video/${videoId}/reprocess`, {}, {
        withCredentials: true
      })
      // Refresh data
      queryClient.invalidateQueries({ queryKey: ['video', videoId] })
      queryClient.invalidateQueries({ queryKey: ['video-frames', videoId] })
      alert('Video reprocessing started!')
    } catch (error) {
      alert('Error starting reprocessing')
    }
  }

  if (videoLoading) {
    return (
      <div className="flex justify-center items-center h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-zinc-900"></div>
      </div>
    )
  }

  if (videoError || !videoInfo) {
    return (
      <div className="flex flex-col items-center justify-center h-screen">
        <h1 className="text-2xl font-bold text-red-600 mb-4">Video Not Found</h1>
        <p className="text-gray-600 mb-4">The requested video could not be loaded.</p>
        <button
          onClick={() => router.back()}
          className="px-4 py-2 bg-zinc-900 text-white rounded-xl hover:bg-zinc-800"
        >
          Go Back
        </button>
      </div>
    )
  }

  const fileName = videoInfo.file_path.split('/').pop() || 'Unknown Video'

  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center space-x-4">
              <button
                onClick={() => router.back()}
                className="flex items-center text-gray-600 hover:text-gray-900"
              >
                <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                </svg>
                Back
              </button>
              <h1 className="text-2xl font-bold text-gray-900 truncate">
                {fileName}
              </h1>
            </div>

            <div className="flex items-center space-x-3">
              <Link
                href={`/albums/${videoInfo.album_id}`}
                className="px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50"
              >
                View Album
              </Link>
              <button
                onClick={reprocessVideo}
                className="px-4 py-2 bg-zinc-900 text-white rounded-xl hover:bg-zinc-800"
                disabled={videoInfo.processing_status === 'processing'}
              >
                {videoInfo.processing_status === 'processing' ? 'Processing...' : 'Reprocess'}
              </button>
            </div>
          </div>

          {/* Video Stats */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4 bg-white rounded-lg p-4 shadow-sm">
            <div>
              <div className="text-sm text-gray-500">Duration</div>
              <div className="font-medium">{formatDuration(videoInfo.duration_seconds)}</div>
            </div>
            <div>
              <div className="text-sm text-gray-500">Resolution</div>
              <div className="font-medium">{videoInfo.width} × {videoInfo.height}</div>
            </div>
            <div>
              <div className="text-sm text-gray-500">Frame Rate</div>
              <div className="font-medium">{videoInfo.fps.toFixed(1)} FPS</div>
            </div>
            <div>
              <div className="text-sm text-gray-500">File Size</div>
              <div className="font-medium">{formatFileSize(videoInfo.file_size_bytes)}</div>
            </div>
            <div>
              <div className="text-sm text-gray-500">Faces Detected</div>
              <div className="font-medium">{videoInfo.total_faces_detected}</div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
          {/* Video Player - Main Content */}
          <div className="lg:col-span-3">
            <VideoPlayer
              videoId={videoInfo.video_id}
              videoInfo={{
                duration_seconds: videoInfo.duration_seconds,
                width: videoInfo.width,
                height: videoInfo.height,
                file_path: videoInfo.file_path
              }}
              faces={[]} // Would be populated from API
              timeline={[]} // Would be populated from API  
              onTimeUpdate={setCurrentTime}
            />

            {/* Frame Details */}
            {showFrameDetails && currentFrame && (
              <div className="mt-6 bg-white rounded-lg p-6 shadow-sm">
                <h3 className="text-lg font-medium mb-4">Current Frame Details</h3>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div>
                    <div className="text-sm text-gray-500">Frame Number</div>
                    <div className="font-medium">{currentFrame.frame_number}</div>
                  </div>
                  <div>
                    <div className="text-sm text-gray-500">Timestamp</div>
                    <div className="font-medium">{formatDuration(currentFrame.timestamp_seconds)}</div>
                  </div>
                  <div>
                    <div className="text-sm text-gray-500">Faces in Frame</div>
                    <div className="font-medium">{currentFrame.face_count}</div>
                  </div>
                  <div>
                    <div className="text-sm text-gray-500">Key Frame</div>
                    <div className="font-medium">{currentFrame.is_keyframe ? 'Yes' : 'No'}</div>
                  </div>
                  {currentFrame.quality_score && (
                    <div>
                      <div className="text-sm text-gray-500">Quality Score</div>
                      <div className="font-medium">{(currentFrame.quality_score * 100).toFixed(1)}%</div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Sidebar */}
          <div className="lg:col-span-1">
            {/* Processing Status */}
            <div className="bg-white rounded-lg p-6 shadow-sm mb-6">
              <h3 className="text-lg font-medium mb-4">Processing Status</h3>
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-gray-500">Status</span>
                  <span className={`px-2 py-1 rounded text-xs font-medium ${videoInfo.processing_status === 'completed' ? 'bg-green-100 text-green-800' :
                      videoInfo.processing_status === 'processing' ? 'bg-zinc-100 text-zinc-800' :
                        videoInfo.processing_status === 'failed' ? 'bg-red-100 text-red-800' :
                          'bg-yellow-100 text-yellow-800'
                    }`}>
                    {videoInfo.processing_status}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-gray-500">Frames Extracted</span>
                  <span className="text-sm font-medium">{videoInfo.frames_extracted}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-gray-500">Total Frames</span>
                  <span className="text-sm font-medium">{videoInfo.frame_count}</span>
                </div>
              </div>
            </div>

            {/* Video Details */}
            <div className="bg-white rounded-lg p-6 shadow-sm mb-6">
              <h3 className="text-lg font-medium mb-4">Video Details</h3>
              <div className="space-y-3 text-sm">
                <div>
                  <div className="text-gray-500">Format</div>
                  <div className="font-medium">{videoInfo.video_format}</div>
                </div>
                <div>
                  <div className="text-gray-500">Codec</div>
                  <div className="font-medium">{videoInfo.video_codec}</div>
                </div>
                {videoInfo.creation_time && (
                  <div>
                    <div className="text-gray-500">Created</div>
                    <div className="font-medium">
                      {new Date(videoInfo.creation_time).toLocaleDateString()}
                    </div>
                  </div>
                )}
                <div>
                  <div className="text-gray-500">File Path</div>
                  <div className="font-medium text-xs break-all">{videoInfo.file_path}</div>
                </div>
              </div>
            </div>

            {/* Controls */}
            <div className="bg-white rounded-lg p-6 shadow-sm">
              <h3 className="text-lg font-medium mb-4">Controls</h3>
              <div className="space-y-3">
                <label className="flex items-center space-x-2">
                  <input
                    type="checkbox"
                    checked={showFrameDetails}
                    onChange={(e) => setShowFrameDetails(e.target.checked)}
                  />
                  <span className="text-sm">Show Frame Details</span>
                </label>

                <div className="border-t pt-3 mt-3">
                  <div className="text-sm text-gray-500 mb-2">Current Time</div>
                  <div className="font-medium">{formatDuration(currentTime)}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}