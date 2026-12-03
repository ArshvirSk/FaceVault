"""
Video Scene Detection Module

Provides automatic scene detection capabilities including:
- Shot boundary detection using histogram differences
- Motion-based scene detection
- Face appearance/disappearance based scenes
- Content-based scene transitions
- Smart scene summarization and keyframe extraction
"""

import cv2
import numpy as np
from typing import Dict, List, Tuple, Optional
import logging
from dataclasses import dataclass
import math

logger = logging.getLogger(__name__)


@dataclass
class Scene:
    """Represents a detected scene in a video"""
    start_frame: int
    end_frame: int
    start_time: float
    end_time: float
    duration: float
    keyframe_indices: List[int]
    scene_type: str  # 'motion', 'content', 'face', 'manual'
    confidence: float
    summary: str
    face_count: int = 0
    dominant_faces: List[int] = None  # person IDs
    motion_score: float = 0.0
    color_variance: float = 0.0

    def __post_init__(self):
        if self.dominant_faces is None:
            self.dominant_faces = []


class VideoSceneDetector:
    def __init__(self):
        self.config = {
            # Histogram-based detection
            'histogram_threshold': 0.7,        # Correlation threshold for scene change
            'histogram_bins': 32,              # Number of histogram bins

            # Motion-based detection
            'motion_threshold': 50.0,          # Motion magnitude threshold
            'motion_window': 5,                # Frames to analyze for motion

            # Face-based detection
            'face_appearance_threshold': 0.5,  # Face appearance change threshold

            # Scene filtering
            'min_scene_duration': 2.0,         # Minimum scene duration in seconds
            'max_scene_duration': 60.0,        # Maximum scene duration in seconds

            # Keyframe selection
            'keyframes_per_scene': 3,          # Number of keyframes per scene
        }

    def detect_scenes(self, video_path: str, frames: List[np.ndarray],
                      fps: float, face_data: List[Dict] = None) -> List[Scene]:
        """
        Detect scenes in video using multiple methods

        Args:
            video_path: Path to video file
            frames: List of video frames
            fps: Video frame rate
            face_data: Optional face detection data per frame

        Returns:
            List of detected scenes
        """
        if not frames or len(frames) < 2:
            return []

        try:
            # Detect scene boundaries using different methods
            histogram_boundaries = self._detect_histogram_boundaries(frames)
            motion_boundaries = self._detect_motion_boundaries(frames)

            if face_data:
                face_boundaries = self._detect_face_boundaries(face_data)
            else:
                face_boundaries = []

            # Combine and filter boundaries
            all_boundaries = self._combine_boundaries(
                histogram_boundaries, motion_boundaries, face_boundaries
            )

            # Create scenes from boundaries
            scenes = self._create_scenes(
                all_boundaries, frames, fps, face_data)

            # Post-process scenes
            scenes = self._filter_scenes(scenes)
            scenes = self._select_keyframes(scenes, frames)
            scenes = self._generate_summaries(scenes, face_data)

            logger.info(f"Detected {len(scenes)} scenes in video")
            return scenes

        except Exception as e:
            logger.error(f"Error detecting scenes in {video_path}: {e}")
            return []

    def _detect_histogram_boundaries(self, frames: List[np.ndarray]) -> List[Dict]:
        """Detect scene boundaries using histogram comparison"""
        boundaries = []

        if len(frames) < 2:
            return boundaries

        # Calculate histograms for all frames
        histograms = []
        for frame in frames:
            # Convert to HSV for better color representation
            hsv = cv2.cvtColor(frame, cv2.COLOR_BGR2HSV)
            hist = cv2.calcHist([hsv], [0, 1, 2], None,
                                [self.config['histogram_bins']] * 3,
                                [0, 180, 0, 256, 0, 256])
            hist = cv2.normalize(hist, hist).flatten()
            histograms.append(hist)

        # Compare consecutive histograms
        for i in range(1, len(histograms)):
            correlation = cv2.compareHist(
                histograms[i-1], histograms[i], cv2.HISTCMP_CORREL)

            if correlation < self.config['histogram_threshold']:
                boundaries.append({
                    'frame_idx': i,
                    'type': 'histogram',
                    'confidence': 1.0 - correlation,
                    'correlation': correlation
                })

        return boundaries

    def _detect_motion_boundaries(self, frames: List[np.ndarray]) -> List[Dict]:
        """Detect scene boundaries using motion analysis"""
        boundaries = []

        if len(frames) < self.config['motion_window']:
            return boundaries

        # Calculate optical flow between consecutive frames
        motion_scores = []
        for i in range(1, len(frames)):
            prev_gray = cv2.cvtColor(frames[i-1], cv2.COLOR_BGR2GRAY)
            curr_gray = cv2.cvtColor(frames[i], cv2.COLOR_BGR2GRAY)

            # Calculate optical flow
            flow = cv2.calcOpticalFlowPyrLK(
                prev_gray, curr_gray,
                np.array([[x, y] for x in range(0, prev_gray.shape[1], 20)
                         for y in range(0, prev_gray.shape[0], 20)], dtype=np.float32),
                None
            )[0]

            if flow is not None and len(flow) > 0:
                # Calculate motion magnitude
                motion_magnitude = np.mean(np.sqrt(np.sum(flow**2, axis=1)))
                motion_scores.append(motion_magnitude)
            else:
                motion_scores.append(0.0)

        # Detect sudden changes in motion
        window = self.config['motion_window']
        for i in range(window, len(motion_scores) - window):
            before_avg = np.mean(motion_scores[i-window:i])
            after_avg = np.mean(motion_scores[i:i+window])

            motion_change = abs(after_avg - before_avg)

            if motion_change > self.config['motion_threshold']:
                boundaries.append({
                    'frame_idx': i + 1,  # +1 because motion_scores is 1 frame shorter
                    'type': 'motion',
                    'confidence': min(1.0, motion_change / (self.config['motion_threshold'] * 2)),
                    'motion_change': motion_change
                })

        return boundaries

    def _detect_face_boundaries(self, face_data: List[Dict]) -> List[Dict]:
        """Detect scene boundaries based on face appearances/disappearances"""
        boundaries = []

        if not face_data:
            return boundaries

        # Track face appearances per frame
        face_appearances = []
        for frame_data in face_data:
            # Count unique people in this frame
            people_in_frame = set()
            if 'faces' in frame_data:
                for face in frame_data['faces']:
                    if 'person_id' in face:
                        people_in_frame.add(face['person_id'])
            face_appearances.append(people_in_frame)

        # Detect significant changes in face composition
        for i in range(1, len(face_appearances)):
            prev_faces = face_appearances[i-1]
            curr_faces = face_appearances[i]

            # Calculate Jaccard similarity
            if len(prev_faces) == 0 and len(curr_faces) == 0:
                similarity = 1.0
            elif len(prev_faces) == 0 or len(curr_faces) == 0:
                similarity = 0.0
            else:
                intersection = len(prev_faces.intersection(curr_faces))
                union = len(prev_faces.union(curr_faces))
                similarity = intersection / union if union > 0 else 0.0

            if similarity < self.config['face_appearance_threshold']:
                boundaries.append({
                    'frame_idx': i,
                    'type': 'face',
                    'confidence': 1.0 - similarity,
                    'face_similarity': similarity,
                    'faces_before': len(prev_faces),
                    'faces_after': len(curr_faces)
                })

        return boundaries

    def _combine_boundaries(self, histogram_boundaries: List[Dict],
                            motion_boundaries: List[Dict],
                            face_boundaries: List[Dict]) -> List[Dict]:
        """Combine boundaries from different detection methods"""
        all_boundaries = histogram_boundaries + motion_boundaries + face_boundaries

        # Sort by frame index
        all_boundaries.sort(key=lambda x: x['frame_idx'])

        # Merge boundaries that are very close together
        merged_boundaries = []
        merge_distance = 5  # frames

        for boundary in all_boundaries:
            if not merged_boundaries:
                merged_boundaries.append(boundary)
                continue

            last_boundary = merged_boundaries[-1]
            if boundary['frame_idx'] - last_boundary['frame_idx'] <= merge_distance:
                # Merge boundaries - keep the one with higher confidence
                if boundary['confidence'] > last_boundary['confidence']:
                    merged_boundaries[-1] = boundary
                # Combine types if different
                if boundary['type'] != last_boundary['type']:
                    merged_boundaries[-1]['type'] = f"{last_boundary['type']}+{boundary['type']}"
            else:
                merged_boundaries.append(boundary)

        return merged_boundaries

    def _create_scenes(self, boundaries: List[Dict], frames: List[np.ndarray],
                       fps: float, face_data: List[Dict] = None) -> List[Scene]:
        """Create scene objects from detected boundaries"""
        scenes = []

        if not boundaries:
            # Single scene for entire video
            duration = len(frames) / fps
            scene = Scene(
                start_frame=0,
                end_frame=len(frames) - 1,
                start_time=0.0,
                end_time=duration,
                duration=duration,
                keyframe_indices=[],
                scene_type='single',
                confidence=1.0,
                summary="Complete video"
            )
            scenes.append(scene)
            return scenes

        # Create scenes between boundaries
        start_frame = 0

        for i, boundary in enumerate(boundaries):
            end_frame = boundary['frame_idx'] - 1

            if end_frame > start_frame:
                start_time = start_frame / fps
                end_time = end_frame / fps
                duration = end_time - start_time

                # Get face information for this scene
                face_count = 0
                dominant_faces = []
                if face_data:
                    face_stats = self._analyze_scene_faces(
                        face_data[start_frame:end_frame+1]
                    )
                    face_count = face_stats['unique_faces']
                    dominant_faces = face_stats['dominant_faces']

                scene = Scene(
                    start_frame=start_frame,
                    end_frame=end_frame,
                    start_time=start_time,
                    end_time=end_time,
                    duration=duration,
                    keyframe_indices=[],
                    scene_type=boundary['type'],
                    confidence=boundary['confidence'],
                    summary=f"Scene {i+1}",
                    face_count=face_count,
                    dominant_faces=dominant_faces
                )
                scenes.append(scene)

            start_frame = boundary['frame_idx']

        # Final scene
        if start_frame < len(frames):
            end_frame = len(frames) - 1
            start_time = start_frame / fps
            end_time = end_frame / fps
            duration = end_time - start_time

            face_count = 0
            dominant_faces = []
            if face_data:
                face_stats = self._analyze_scene_faces(
                    face_data[start_frame:end_frame+1]
                )
                face_count = face_stats['unique_faces']
                dominant_faces = face_stats['dominant_faces']

            scene = Scene(
                start_frame=start_frame,
                end_frame=end_frame,
                start_time=start_time,
                end_time=end_time,
                duration=duration,
                keyframe_indices=[],
                scene_type='final',
                confidence=1.0,
                summary=f"Scene {len(scenes)+1}",
                face_count=face_count,
                dominant_faces=dominant_faces
            )
            scenes.append(scene)

        return scenes

    def _analyze_scene_faces(self, scene_face_data: List[Dict]) -> Dict:
        """Analyze face composition within a scene"""
        face_counts = {}
        total_faces = 0

        for frame_data in scene_face_data:
            if 'faces' in frame_data:
                for face in frame_data['faces']:
                    if 'person_id' in face:
                        person_id = face['person_id']
                        face_counts[person_id] = face_counts.get(
                            person_id, 0) + 1
                        total_faces += 1

        # Find dominant faces (appear in more than 30% of frames)
        threshold = len(scene_face_data) * 0.3
        dominant_faces = [
            person_id for person_id, count in face_counts.items()
            if count >= threshold
        ]

        # Sort by appearance frequency
        dominant_faces.sort(key=lambda x: face_counts[x], reverse=True)

        return {
            'unique_faces': len(face_counts),
            'total_detections': total_faces,
            'dominant_faces': dominant_faces[:5],  # Top 5
            'face_counts': face_counts
        }

    def _filter_scenes(self, scenes: List[Scene]) -> List[Scene]:
        """Filter scenes based on duration and quality criteria"""
        filtered_scenes = []

        for scene in scenes:
            # Skip scenes that are too short
            if scene.duration < self.config['min_scene_duration']:
                continue

            # Split scenes that are too long
            if scene.duration > self.config['max_scene_duration']:
                # Split long scene into smaller chunks
                chunk_duration = self.config['max_scene_duration']
                chunks = math.ceil(scene.duration / chunk_duration)

                for i in range(chunks):
                    start_time = scene.start_time + i * chunk_duration
                    end_time = min(scene.start_time + (i + 1) *
                                   chunk_duration, scene.end_time)

                    # Calculate frame indices
                    fps = (scene.end_frame - scene.start_frame) / \
                        scene.duration
                    start_frame = int(scene.start_frame +
                                      i * chunk_duration * fps)
                    end_frame = int(scene.start_frame + (i + 1)
                                    * chunk_duration * fps)
                    end_frame = min(end_frame, scene.end_frame)

                    chunk_scene = Scene(
                        start_frame=start_frame,
                        end_frame=end_frame,
                        start_time=start_time,
                        end_time=end_time,
                        duration=end_time - start_time,
                        keyframe_indices=[],
                        scene_type=f"{scene.scene_type}_chunk",
                        confidence=scene.confidence,
                        summary=f"{scene.summary} (Part {i+1})",
                        face_count=scene.face_count,
                        dominant_faces=scene.dominant_faces
                    )
                    filtered_scenes.append(chunk_scene)
            else:
                filtered_scenes.append(scene)

        return filtered_scenes

    def _select_keyframes(self, scenes: List[Scene], frames: List[np.ndarray]) -> List[Scene]:
        """Select representative keyframes for each scene"""
        for scene in scenes:
            scene_frames = frames[scene.start_frame:scene.end_frame+1]

            if len(scene_frames) == 0:
                continue

            keyframe_count = min(
                self.config['keyframes_per_scene'], len(scene_frames))

            if keyframe_count == 1:
                # Single keyframe - use middle frame
                mid_idx = len(scene_frames) // 2
                scene.keyframe_indices = [scene.start_frame + mid_idx]
            else:
                # Multiple keyframes - distribute evenly
                keyframes = []
                step = len(scene_frames) / keyframe_count

                for i in range(keyframe_count):
                    frame_idx = int(i * step)
                    keyframes.append(scene.start_frame + frame_idx)

                scene.keyframe_indices = keyframes

        return scenes

    def _generate_summaries(self, scenes: List[Scene], face_data: List[Dict] = None) -> List[Scene]:
        """Generate descriptive summaries for each scene"""
        for i, scene in enumerate(scenes):
            summary_parts = []

            # Duration description
            if scene.duration < 5:
                summary_parts.append("Brief")
            elif scene.duration < 30:
                summary_parts.append("Short")
            elif scene.duration < 120:
                summary_parts.append("Medium")
            else:
                summary_parts.append("Long")

            # Scene type description
            if 'motion' in scene.scene_type:
                summary_parts.append("motion")
            if 'face' in scene.scene_type:
                summary_parts.append("people change")
            if 'histogram' in scene.scene_type:
                summary_parts.append("content change")

            # Face description
            if scene.face_count == 0:
                summary_parts.append("no people")
            elif scene.face_count == 1:
                summary_parts.append("single person")
            elif scene.face_count <= 3:
                summary_parts.append("few people")
            else:
                summary_parts.append("many people")

            scene.summary = f"Scene {i+1}: {' '.join(summary_parts)} ({scene.duration:.1f}s)"

        return scenes


def detect_video_scenes(video_path: str, frames: List[np.ndarray],
                        fps: float, face_data: List[Dict] = None) -> List[Scene]:
    """
    Convenience function for scene detection

    Args:
        video_path: Path to video file
        frames: List of video frames
        fps: Video frame rate
        face_data: Optional face detection data per frame

    Returns:
        List of detected scenes
    """
    detector = VideoSceneDetector()
    return detector.detect_scenes(video_path, frames, fps, face_data)
