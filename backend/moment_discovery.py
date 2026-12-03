"""
Video Moment Discovery Module

Identifies and extracts meaningful moments from videos including:
- Best quality segments
- Key interactions between people
- Peak action/motion moments
- Emotional expressions and reactions
- Group photo opportunities
- Highlight reel generation
"""

import cv2
import numpy as np
from typing import Dict, List, Tuple, Optional
import logging
from dataclasses import dataclass, field
from datetime import timedelta
import json

logger = logging.getLogger(__name__)


@dataclass
class VideoMoment:
    """Represents a discovered moment in a video"""
    start_time: float
    end_time: float
    duration: float
    moment_type: str  # 'quality', 'interaction', 'action', 'expression', 'group'
    confidence: float
    quality_score: float
    description: str
    keyframe_time: float
    people_involved: List[int] = field(default_factory=list)
    emotion_scores: Dict[str, float] = field(default_factory=dict)
    motion_score: float = 0.0
    audio_score: float = 0.0  # For future audio analysis
    tags: List[str] = field(default_factory=list)

    @property
    def start_timecode(self) -> str:
        """Return formatted start time"""
        return str(timedelta(seconds=int(self.start_time)))

    @property
    def end_timecode(self) -> str:
        """Return formatted end time"""
        return str(timedelta(seconds=int(self.end_time)))


class VideoMomentDiscovery:
    def __init__(self):
        self.config = {
            # Quality moment detection
            'quality_threshold': 0.7,          # Minimum quality for quality moments
            # Window size for quality analysis (seconds)
            'quality_window': 3.0,

            # Interaction detection
            'interaction_distance_threshold': 0.3,  # Face distance for interaction
            'interaction_duration_min': 2.0,        # Minimum interaction duration

            # Action/motion detection
            'motion_threshold': 50.0,               # Motion magnitude threshold
            'action_duration_min': 1.0,             # Minimum action duration

            # Expression detection
            'smile_threshold': 0.6,                 # Smile detection confidence
            'expression_window': 1.0,               # Expression analysis window

            # Group moments
            'group_size_min': 3,                    # Minimum people for group moment
            'group_duration_min': 2.0,              # Minimum group moment duration

            # Moment filtering
            'moment_min_duration': 1.0,             # Minimum moment duration
            'moment_max_duration': 30.0,            # Maximum moment duration
            'overlap_threshold': 0.5,               # Maximum moment overlap allowed
        }

        # Emotion detection keywords (placeholder for future ML integration)
        self.emotion_keywords = {
            'happy': ['smile', 'laugh', 'joy', 'celebration'],
            'surprised': ['shock', 'wow', 'gasp'],
            'focused': ['concentration', 'attention', 'thinking'],
            'playful': ['play', 'game', 'fun', 'silly'],
            'calm': ['peaceful', 'relaxed', 'serene']
        }

    def discover_moments(self, video_path: str, frames: List[np.ndarray],
                         fps: float, face_data: List[Dict] = None,
                         quality_data: List[Dict] = None,
                         scene_data: List = None) -> List[VideoMoment]:
        """
        Discover meaningful moments in video

        Args:
            video_path: Path to video file
            frames: List of video frames
            fps: Video frame rate
            face_data: Face detection data per frame
            quality_data: Quality assessment data per frame
            scene_data: Scene detection data

        Returns:
            List of discovered moments
        """
        if not frames:
            return []

        try:
            moments = []

            # Discover different types of moments
            quality_moments = self._discover_quality_moments(
                frames, fps, quality_data)
            interaction_moments = self._discover_interaction_moments(
                frames, fps, face_data)
            action_moments = self._discover_action_moments(frames, fps)
            expression_moments = self._discover_expression_moments(
                frames, fps, face_data)
            group_moments = self._discover_group_moments(
                frames, fps, face_data)

            # Combine all moments
            all_moments = (quality_moments + interaction_moments + action_moments +
                           expression_moments + group_moments)

            # Filter and rank moments
            moments = self._filter_moments(all_moments)
            moments = self._rank_moments(moments)

            logger.info(f"Discovered {len(moments)} moments in video")
            return moments

        except Exception as e:
            logger.error(f"Error discovering moments in {video_path}: {e}")
            return []

    def _discover_quality_moments(self, frames: List[np.ndarray], fps: float,
                                  quality_data: List[Dict] = None) -> List[VideoMoment]:
        """Discover high-quality video segments"""
        moments = []

        if not quality_data:
            # Generate basic quality data if not provided
            quality_data = [{'overall_quality': 0.5} for _ in frames]

        window_frames = int(self.config['quality_window'] * fps)

        for i in range(0, len(quality_data) - window_frames, window_frames // 2):
            window_end = min(i + window_frames, len(quality_data))
            window_quality = quality_data[i:window_end]

            avg_quality = np.mean([q.get('overall_quality', 0)
                                  for q in window_quality])

            if avg_quality >= self.config['quality_threshold']:
                start_time = i / fps
                end_time = window_end / fps
                duration = end_time - start_time

                moment = VideoMoment(
                    start_time=start_time,
                    end_time=end_time,
                    duration=duration,
                    moment_type='quality',
                    confidence=avg_quality,
                    quality_score=avg_quality,
                    description=f"High quality segment ({avg_quality:.2f})",
                    keyframe_time=start_time + duration / 2,
                    tags=['quality', 'clear']
                )
                moments.append(moment)

        return moments

    def _discover_interaction_moments(self, frames: List[np.ndarray], fps: float,
                                      face_data: List[Dict] = None) -> List[VideoMoment]:
        """Discover moments where people are interacting"""
        moments = []

        if not face_data:
            return moments

        # Track interactions between people
        interactions = []
        for frame_idx, frame_data in enumerate(face_data):
            if 'faces' not in frame_data or len(frame_data['faces']) < 2:
                interactions.append([])
                continue

            frame_interactions = []
            faces = frame_data['faces']

            # Calculate distances between all face pairs
            for i, face1 in enumerate(faces):
                for j, face2 in enumerate(faces[i+1:], i+1):
                    if 'person_id' not in face1 or 'person_id' not in face2:
                        continue

                    # Calculate face center distance (normalized by frame size)
                    center1 = (face1.get('bbox_x', 0) + face1.get('bbox_w', 0) / 2,
                               face1.get('bbox_y', 0) + face1.get('bbox_h', 0) / 2)
                    center2 = (face2.get('bbox_x', 0) + face2.get('bbox_w', 0) / 2,
                               face2.get('bbox_y', 0) + face2.get('bbox_h', 0) / 2)

                    distance = np.sqrt(
                        (center1[0] - center2[0])**2 + (center1[1] - center2[1])**2)
                    normalized_distance = distance / max(frames[0].shape[:2])

                    if normalized_distance <= self.config['interaction_distance_threshold']:
                        frame_interactions.append({
                            'person1': face1['person_id'],
                            'person2': face2['person_id'],
                            'distance': normalized_distance,
                            'confidence': 1.0 - normalized_distance / self.config['interaction_distance_threshold']
                        })

            interactions.append(frame_interactions)

        # Find sustained interactions
        current_interactions = {}

        for frame_idx, frame_interactions in enumerate(interactions):
            frame_time = frame_idx / fps

            # Update current interactions
            active_pairs = set()
            for interaction in frame_interactions:
                pair = tuple(
                    sorted([interaction['person1'], interaction['person2']]))
                active_pairs.add(pair)

                if pair not in current_interactions:
                    current_interactions[pair] = {
                        'start_time': frame_time,
                        'end_time': frame_time,
                        'confidences': [interaction['confidence']],
                        'people': list(pair)
                    }
                else:
                    current_interactions[pair]['end_time'] = frame_time
                    current_interactions[pair]['confidences'].append(
                        interaction['confidence'])

            # End interactions that are no longer active
            ended_interactions = []
            for pair in list(current_interactions.keys()):
                if pair not in active_pairs:
                    interaction_data = current_interactions[pair]
                    duration = interaction_data['end_time'] - \
                        interaction_data['start_time']

                    if duration >= self.config['interaction_duration_min']:
                        avg_confidence = np.mean(
                            interaction_data['confidences'])

                        moment = VideoMoment(
                            start_time=interaction_data['start_time'],
                            end_time=interaction_data['end_time'],
                            duration=duration,
                            moment_type='interaction',
                            confidence=avg_confidence,
                            quality_score=avg_confidence,
                            description=f"People interaction ({duration:.1f}s)",
                            keyframe_time=interaction_data['start_time'] +
                            duration / 2,
                            people_involved=interaction_data['people'],
                            tags=['interaction', 'social']
                        )
                        moments.append(moment)

                    ended_interactions.append(pair)

            for pair in ended_interactions:
                del current_interactions[pair]

        # Handle interactions that last until the end
        for pair, interaction_data in current_interactions.items():
            duration = interaction_data['end_time'] - \
                interaction_data['start_time']
            if duration >= self.config['interaction_duration_min']:
                avg_confidence = np.mean(interaction_data['confidences'])

                moment = VideoMoment(
                    start_time=interaction_data['start_time'],
                    end_time=interaction_data['end_time'],
                    duration=duration,
                    moment_type='interaction',
                    confidence=avg_confidence,
                    quality_score=avg_confidence,
                    description=f"People interaction ({duration:.1f}s)",
                    keyframe_time=interaction_data['start_time'] +
                    duration / 2,
                    people_involved=interaction_data['people'],
                    tags=['interaction', 'social']
                )
                moments.append(moment)

        return moments

    def _discover_action_moments(self, frames: List[np.ndarray], fps: float) -> List[VideoMoment]:
        """Discover moments with significant motion/action"""
        moments = []

        if len(frames) < 2:
            return moments

        # Calculate motion between consecutive frames
        motion_scores = []
        for i in range(1, len(frames)):
            prev_gray = cv2.cvtColor(frames[i-1], cv2.COLOR_BGR2GRAY)
            curr_gray = cv2.cvtColor(frames[i], cv2.COLOR_BGR2GRAY)

            # Calculate frame difference
            diff = cv2.absdiff(prev_gray, curr_gray)
            motion_score = np.mean(diff)
            motion_scores.append(motion_score)

        # Find periods of high motion
        high_motion_segments = []
        in_motion = False
        start_idx = 0

        for i, score in enumerate(motion_scores):
            if score >= self.config['motion_threshold'] and not in_motion:
                in_motion = True
                start_idx = i
            elif score < self.config['motion_threshold'] and in_motion:
                in_motion = False
                duration = (i - start_idx) / fps

                if duration >= self.config['action_duration_min']:
                    start_time = start_idx / fps
                    end_time = i / fps
                    avg_motion = np.mean(motion_scores[start_idx:i])

                    moment = VideoMoment(
                        start_time=start_time,
                        end_time=end_time,
                        duration=duration,
                        moment_type='action',
                        confidence=min(1.0, avg_motion /
                                       (self.config['motion_threshold'] * 2)),
                        quality_score=0.7,  # Default quality for motion
                        description=f"High motion segment ({duration:.1f}s)",
                        keyframe_time=start_time + duration / 2,
                        motion_score=avg_motion,
                        tags=['action', 'motion', 'dynamic']
                    )
                    moments.append(moment)

        return moments

    def _discover_expression_moments(self, frames: List[np.ndarray], fps: float,
                                     face_data: List[Dict] = None) -> List[VideoMoment]:
        """Discover moments with interesting facial expressions"""
        moments = []

        if not face_data:
            return moments

        # Look for expression patterns
        expression_segments = []
        current_expressions = {}

        for frame_idx, frame_data in enumerate(face_data):
            frame_time = frame_idx / fps

            if 'faces' not in frame_data:
                continue

            for face in frame_data['faces']:
                person_id = face.get('person_id')
                if not person_id:
                    continue

                # Check for smile/expression indicators (placeholder - would need ML model)
                # For now, use face confidence as a proxy for clear expression
                confidence = face.get('confidence', 0)

                if confidence >= self.config['smile_threshold']:
                    if person_id not in current_expressions:
                        current_expressions[person_id] = {
                            'start_time': frame_time,
                            'confidences': [confidence],
                            'type': 'positive'
                        }
                    else:
                        current_expressions[person_id]['confidences'].append(
                            confidence)

            # Check for expression segments that have ended
            to_remove = []
            for person_id in current_expressions:
                expr_data = current_expressions[person_id]
                if frame_time - expr_data['start_time'] >= self.config['expression_window']:
                    duration = frame_time - expr_data['start_time']
                    avg_confidence = np.mean(expr_data['confidences'])

                    moment = VideoMoment(
                        start_time=expr_data['start_time'],
                        end_time=frame_time,
                        duration=duration,
                        moment_type='expression',
                        confidence=avg_confidence,
                        quality_score=avg_confidence,
                        description=f"Positive expression ({duration:.1f}s)",
                        keyframe_time=expr_data['start_time'] + duration / 2,
                        people_involved=[person_id],
                        emotion_scores={'positive': avg_confidence},
                        tags=['expression', 'positive', 'emotion']
                    )
                    moments.append(moment)
                    to_remove.append(person_id)

            for person_id in to_remove:
                del current_expressions[person_id]

        return moments

    def _discover_group_moments(self, frames: List[np.ndarray], fps: float,
                                face_data: List[Dict] = None) -> List[VideoMoment]:
        """Discover moments where groups of people are together"""
        moments = []

        if not face_data:
            return moments

        # Track group compositions
        group_segments = []
        current_groups = []

        for frame_idx, frame_data in enumerate(face_data):
            frame_time = frame_idx / fps

            people_in_frame = []
            if 'faces' in frame_data:
                for face in frame_data['faces']:
                    if 'person_id' in face:
                        people_in_frame.append(face['person_id'])

            people_in_frame = list(set(people_in_frame))  # Remove duplicates

            if len(people_in_frame) >= self.config['group_size_min']:
                if not current_groups or set(current_groups[-1]['people']) != set(people_in_frame):
                    # New group composition
                    if current_groups:
                        # End previous group
                        last_group = current_groups[-1]
                        duration = frame_time - last_group['start_time']

                        if duration >= self.config['group_duration_min']:
                            moment = VideoMoment(
                                start_time=last_group['start_time'],
                                end_time=frame_time,
                                duration=duration,
                                moment_type='group',
                                confidence=0.8,  # Group moments are generally reliable
                                quality_score=0.8,
                                description=f"Group of {len(last_group['people'])} people ({duration:.1f}s)",
                                keyframe_time=last_group['start_time'] +
                                duration / 2,
                                people_involved=last_group['people'],
                                tags=['group', 'social',
                                      f"{len(last_group['people'])}_people"]
                            )
                            moments.append(moment)

                    current_groups.append({
                        'start_time': frame_time,
                        'people': people_in_frame
                    })
                else:
                    # Same group composition continues
                    current_groups[-1]['end_time'] = frame_time
            else:
                # Group ended
                if current_groups:
                    last_group = current_groups[-1]
                    duration = frame_time - last_group['start_time']

                    if duration >= self.config['group_duration_min']:
                        moment = VideoMoment(
                            start_time=last_group['start_time'],
                            end_time=frame_time,
                            duration=duration,
                            moment_type='group',
                            confidence=0.8,
                            quality_score=0.8,
                            description=f"Group of {len(last_group['people'])} people ({duration:.1f}s)",
                            keyframe_time=last_group['start_time'] +
                            duration / 2,
                            people_involved=last_group['people'],
                            tags=['group', 'social',
                                  f"{len(last_group['people'])}_people"]
                        )
                        moments.append(moment)

                    current_groups.clear()

        # Handle group that lasts until the end
        if current_groups:
            last_group = current_groups[-1]
            duration = len(frames) / fps - last_group['start_time']

            if duration >= self.config['group_duration_min']:
                moment = VideoMoment(
                    start_time=last_group['start_time'],
                    end_time=len(frames) / fps,
                    duration=duration,
                    moment_type='group',
                    confidence=0.8,
                    quality_score=0.8,
                    description=f"Group of {len(last_group['people'])} people ({duration:.1f}s)",
                    keyframe_time=last_group['start_time'] + duration / 2,
                    people_involved=last_group['people'],
                    tags=['group', 'social',
                          f"{len(last_group['people'])}_people"]
                )
                moments.append(moment)

        return moments

    def _filter_moments(self, moments: List[VideoMoment]) -> List[VideoMoment]:
        """Filter moments based on duration and overlap criteria"""
        if not moments:
            return moments

        # Filter by duration
        filtered = [m for m in moments if
                    self.config['moment_min_duration'] <= m.duration <= self.config['moment_max_duration']]

        # Sort by start time
        filtered.sort(key=lambda x: x.start_time)

        # Remove overlapping moments (keep the one with higher confidence)
        non_overlapping = []

        for moment in filtered:
            overlaps = False

            for i, existing in enumerate(non_overlapping):
                # Check for overlap
                overlap_start = max(moment.start_time, existing.start_time)
                overlap_end = min(moment.end_time, existing.end_time)
                overlap_duration = max(0, overlap_end - overlap_start)

                # Calculate overlap percentage
                moment_overlap = overlap_duration / moment.duration
                existing_overlap = overlap_duration / existing.duration

                if (moment_overlap >= self.config['overlap_threshold'] or
                        existing_overlap >= self.config['overlap_threshold']):
                    overlaps = True

                    # Keep the moment with higher confidence
                    if moment.confidence > existing.confidence:
                        non_overlapping[i] = moment
                    break

            if not overlaps:
                non_overlapping.append(moment)

        return non_overlapping

    def _rank_moments(self, moments: List[VideoMoment]) -> List[VideoMoment]:
        """Rank moments by importance and quality"""
        if not moments:
            return moments

        # Calculate composite score for ranking
        for moment in moments:
            type_weights = {
                'quality': 0.8,
                'group': 1.0,
                'interaction': 0.9,
                'expression': 0.7,
                'action': 0.6
            }

            type_weight = type_weights.get(moment.moment_type, 0.5)
            # Prefer longer moments up to 10s
            duration_weight = min(1.0, moment.duration / 10.0)

            moment.composite_score = (moment.confidence * 0.4 +
                                      moment.quality_score * 0.3 +
                                      type_weight * 0.2 +
                                      duration_weight * 0.1)

        # Sort by composite score (descending)
        moments.sort(key=lambda x: getattr(
            x, 'composite_score', 0), reverse=True)

        return moments

    def generate_highlight_reel(self, moments: List[VideoMoment],
                                target_duration: float = 60.0,
                                max_moments: int = 10) -> List[VideoMoment]:
        """Generate a highlight reel from discovered moments"""
        if not moments:
            return []

        # Sort moments by composite score
        ranked_moments = self._rank_moments(moments.copy())

        # Select moments for highlight reel
        selected_moments = []
        total_duration = 0.0

        for moment in ranked_moments:
            if len(selected_moments) >= max_moments:
                break

            if total_duration + moment.duration <= target_duration:
                selected_moments.append(moment)
                total_duration += moment.duration
            elif total_duration < target_duration * 0.8:  # Allow slight overage
                # Trim moment to fit
                remaining_duration = target_duration - total_duration
                if remaining_duration >= self.config['moment_min_duration']:
                    trimmed_moment = VideoMoment(
                        start_time=moment.start_time,
                        end_time=moment.start_time + remaining_duration,
                        duration=remaining_duration,
                        moment_type=moment.moment_type,
                        confidence=moment.confidence,
                        quality_score=moment.quality_score,
                        description=f"{moment.description} (trimmed)",
                        keyframe_time=moment.start_time + remaining_duration / 2,
                        people_involved=moment.people_involved,
                        emotion_scores=moment.emotion_scores,
                        motion_score=moment.motion_score,
                        tags=moment.tags + ['trimmed']
                    )
                    selected_moments.append(trimmed_moment)
                    total_duration += remaining_duration
                break

        # Sort selected moments by time for playback order
        selected_moments.sort(key=lambda x: x.start_time)

        return selected_moments


def discover_video_moments(video_path: str, frames: List[np.ndarray], fps: float,
                           face_data: List[Dict] = None, quality_data: List[Dict] = None,
                           scene_data: List = None) -> List[VideoMoment]:
    """
    Convenience function for moment discovery

    Args:
        video_path: Path to video file
        frames: List of video frames
        fps: Video frame rate
        face_data: Face detection data per frame
        quality_data: Quality assessment data per frame
        scene_data: Scene detection data

    Returns:
        List of discovered moments
    """
    discovery = VideoMomentDiscovery()
    return discovery.discover_moments(video_path, frames, fps, face_data, quality_data, scene_data)
