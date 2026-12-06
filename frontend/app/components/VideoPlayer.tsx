'use client'

import { useState, useRef, useEffect } from 'react'
import { API_URL } from '@/lib/config'

interface VideoFace {
  face_id: number
  person_id: number
  person_name?: string
  timestamp_seconds: number
  bbox_x: number
  bbox_y: number
  bbox_w: number
  bbox_h: number
  confidence: number
}

interface VideoTimeline {
  person_id: number
  person_name?: string
  timestamps: number[]
  segments: Array<{
    start_time: number
    end_time: number
    duration: number
  }>
}

interface VideoPlayerProps {
  videoId: number
  videoInfo: {
    duration_seconds: number
    width: number
    height: number
    file_path: string
  }
  faces?: VideoFace[]
  timeline?: VideoTimeline[]
  onTimeUpdate?: (currentTime: number) => void
}

export default function VideoPlayer({
  videoId,
  videoInfo,
  faces = [],
  timeline = [],
  onTimeUpdate
}: VideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(videoInfo.duration_seconds || 0)
  const [isPlaying, setIsPlaying] = useState(false)
  const [volume, setVolume] = useState(1)
  const [selectedPerson, setSelectedPerson] = useState<number | null>(null)
  const [showFaceOverlay, setShowFaceOverlay] = useState(true)

  const videoStreamUrl = `${API_URL}/video/${videoId}/stream`

  useEffect(() => {
    const video = videoRef.current
    if (!video) return

    const handleTimeUpdate = () => {
      const time = video.currentTime
      setCurrentTime(time)
      onTimeUpdate?.(time)
    }

    const handleDurationChange = () => {
      setDuration(video.duration)
    }

    const handlePlay = () => setIsPlaying(true)
    const handlePause = () => setIsPlaying(false)

    video.addEventListener('timeupdate', handleTimeUpdate)
    video.addEventListener('durationchange', handleDurationChange)
    video.addEventListener('play', handlePlay)
    video.addEventListener('pause', handlePause)

    return () => {
      video.removeEventListener('timeupdate', handleTimeUpdate)
      video.removeEventListener('durationchange', handleDurationChange)
      video.removeEventListener('play', handlePlay)
      video.removeEventListener('pause', handlePause)
    }
  }, [onTimeUpdate])

  const togglePlay = () => {
    const video = videoRef.current
    if (!video) return

    if (isPlaying) {
      video.pause()
    } else {
      video.play()
    }
  }

  const handleSeek = (time: number) => {
    const video = videoRef.current
    if (!video) return
    video.currentTime = time
    setCurrentTime(time)
  }

  const handleTimelineClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const timeline = e.currentTarget
    const rect = timeline.getBoundingClientRect()
    const x = e.clientX - rect.left
    const percentage = x / rect.width
    const time = percentage * duration
    handleSeek(time)
  }

  const jumpToPersonSegment = (personId: number, segmentIndex = 0) => {
    const personTimeline = timeline.find(t => t.person_id === personId)
    if (personTimeline && personTimeline.segments[segmentIndex]) {
      handleSeek(personTimeline.segments[segmentIndex].start_time)
      setSelectedPerson(personId)
    }
  }

  // Get faces visible at current time (within 0.5 seconds)
  const currentFaces = faces.filter(face => 
    Math.abs(face.timestamp_seconds - currentTime) <= 0.5
  )

  // Format time as MM:SS
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60)
    const secs = Math.floor(seconds % 60)
    return `${mins}:${secs.toString().padStart(2, '0')}`
  }

  return (
    <div className="video-player bg-black rounded-lg overflow-hidden">
      {/* Video Container */}
      <div className="relative aspect-video bg-black">
        <video
          ref={videoRef}
          className="w-full h-full object-contain"
          src={videoStreamUrl}
          onLoadedMetadata={() => {
            if (videoRef.current) {
              setDuration(videoRef.current.duration)
            }
          }}
        />

        {/* Face Overlay */}
        {showFaceOverlay && currentFaces.map(face => (
          <div
            key={face.face_id}
            className="absolute border-2 border-red-500 bg-red-500/20"
            style={{
              left: `${(face.bbox_x / videoInfo.width) * 100}%`,
              top: `${(face.bbox_y / videoInfo.height) * 100}%`,
              width: `${(face.bbox_w / videoInfo.width) * 100}%`,
              height: `${(face.bbox_h / videoInfo.height) * 100}%`,
            }}
          >
            {face.person_name && (
              <div className="absolute -top-6 left-0 bg-red-500 text-white text-xs px-1 rounded">
                {face.person_name}
              </div>
            )}
          </div>
        ))}

        {/* Play/Pause Overlay */}
        <div
          className="absolute inset-0 flex items-center justify-center bg-black/20 opacity-0 hover:opacity-100 transition-opacity cursor-pointer"
          onClick={togglePlay}
        >
          <button className="bg-white/20 hover:bg-white/30 rounded-full p-4">
            {isPlaying ? (
              <svg className="w-8 h-8 text-white" fill="currentColor" viewBox="0 0 24 24">
                <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/>
              </svg>
            ) : (
              <svg className="w-8 h-8 text-white" fill="currentColor" viewBox="0 0 24 24">
                <path d="m7 4 12 8-12 8V4z"/>
              </svg>
            )}
          </button>
        </div>
      </div>

      {/* Controls */}
      <div className="p-4 bg-gray-900 text-white">
        {/* Timeline with Face Markers */}
        <div className="mb-4">
          <div
            className="relative h-2 bg-gray-600 rounded cursor-pointer"
            onClick={handleTimelineClick}
          >
            {/* Progress Bar */}
            <div
              className="absolute top-0 left-0 h-full bg-zinc-200 rounded"
              style={{ width: `${(currentTime / duration) * 100}%` }}
            />

            {/* Face Markers */}
            {timeline.map(personTimeline => (
              <div key={personTimeline.person_id}>
                {personTimeline.segments.map((segment, idx) => (
                  <div
                    key={idx}
                    className={`absolute top-0 h-full rounded opacity-60 hover:opacity-80 cursor-pointer ${
                      selectedPerson === personTimeline.person_id 
                        ? 'bg-yellow-400' 
                        : 'bg-green-400'
                    }`}
                    style={{
                      left: `${(segment.start_time / duration) * 100}%`,
                      width: `${(segment.duration / duration) * 100}%`,
                    }}
                    title={`${personTimeline.person_name || 'Unknown'} appears here`}
                    onClick={(e) => {
                      e.stopPropagation()
                      jumpToPersonSegment(personTimeline.person_id, idx)
                    }}
                  />
                ))}
              </div>
            ))}

            {/* Playhead */}
            <div
              className="absolute top-0 w-1 h-full bg-white shadow-lg"
              style={{ left: `${(currentTime / duration) * 100}%` }}
            />
          </div>

          {/* Time Display */}
          <div className="flex justify-between text-sm text-gray-300 mt-1">
            <span>{formatTime(currentTime)}</span>
            <span>{formatTime(duration)}</span>
          </div>
        </div>

        {/* Control Buttons */}
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-4">
            <button
              onClick={togglePlay}
              className="bg-zinc-900 hover:bg-zinc-800 px-4 py-2 rounded-lg font-medium"
            >
              {isPlaying ? 'Pause' : 'Play'}
            </button>

            <div className="flex items-center space-x-2">
              <span className="text-sm">Volume</span>
              <input
                type="range"
                min="0"
                max="1"
                step="0.1"
                value={volume}
                onChange={(e) => {
                  const vol = parseFloat(e.target.value)
                  setVolume(vol)
                  if (videoRef.current) {
                    videoRef.current.volume = vol
                  }
                }}
                className="w-20"
              />
            </div>
          </div>

          <div className="flex items-center space-x-4">
            <label className="flex items-center space-x-2">
              <input
                type="checkbox"
                checked={showFaceOverlay}
                onChange={(e) => setShowFaceOverlay(e.target.checked)}
              />
              <span className="text-sm">Show Faces</span>
            </label>

            <button
              onClick={() => setSelectedPerson(null)}
              className="text-sm text-gray-300 hover:text-white"
            >
              Clear Selection
            </button>
          </div>
        </div>

        {/* Person Timeline Controls */}
        {timeline.length > 0 && (
          <div className="mt-4 border-t border-gray-700 pt-4">
            <h4 className="text-sm font-medium mb-2">People in this video:</h4>
            <div className="flex flex-wrap gap-2">
              {timeline.map(personTimeline => (
                <button
                  key={personTimeline.person_id}
                  onClick={() => jumpToPersonSegment(personTimeline.person_id)}
                  className={`px-3 py-1 rounded text-sm ${
                    selectedPerson === personTimeline.person_id
                      ? 'bg-yellow-600 text-white'
                      : 'bg-gray-700 hover:bg-gray-600'
                  }`}
                >
                  {personTimeline.person_name || `Person ${personTimeline.person_id}`}
                  <span className="ml-1 text-xs">
                    ({personTimeline.segments.length} segments)
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}