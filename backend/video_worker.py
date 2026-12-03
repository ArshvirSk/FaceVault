import os
import tempfile
from typing import Dict, Any, List
from video_processor import VideoProcessor
from detector import FaceDetector
from video_quality import VideoQualityAssessment, assess_video_quality
from scene_detection import VideoSceneDetector, detect_video_scenes  
from moment_discovery import VideoMomentDiscovery, discover_video_moments
from database import Database
from scanner import Scanner
import time
import json
import logging

logger = logging.getLogger(__name__)


class VideoWorker:
    """Worker class for processing videos with face detection"""

    def __init__(self, db: Database, face_detector: FaceDetector):
        self.db = db
        self.face_detector = face_detector
        self.video_processor = VideoProcessor(
            frames_per_second=1.0, max_frames=300)

    def process_video(self, video_path: str, album_id: int) -> Dict[str, Any]:
        """
        Complete video processing pipeline

        Args:
            video_path: Path to video file
            album_id: Album to add video to

        Returns:
            Dictionary with processing results
        """
        try:
            # Step 1: Extract video metadata
            video_info = self.video_processor.get_video_info(video_path)
            if not video_info:
                return {'success': False, 'error': 'Could not extract video metadata'}

            # Step 2: Add video to database as photo entry
            file_hash = Scanner.compute_hash(video_path)
            photo_id = self.db.add_photo(
                file_path=video_path,
                file_hash=file_hash,
                album_id=album_id,
                taken_at=video_info.get('creation_time'),
                file_type='video'
            )

            # Step 3: Generate thumbnail
            thumbnail_path = self.video_processor.generate_video_thumbnail(
                video_path)

            # Step 4: Add video metadata
            video_id = self.db.add_video(
                photo_id=photo_id,
                duration=video_info['duration'],
                fps=video_info['fps'],
                width=video_info['width'],
                height=video_info['height'],
                frame_count=video_info['frame_count'],
                file_size=video_info['file_size'],
                video_format=video_info['format'],
                codec=video_info['codec'],
                thumbnail_path=thumbnail_path,
                creation_time=video_info.get('creation_time')
            )

            # Step 5: Extract frames for analysis
            with tempfile.TemporaryDirectory() as temp_dir:
                frame_data = self.video_processor.extract_frames_with_faces(
                    video_path, self.face_detector, temp_dir
                )

                total_faces = 0
                processed_frames = 0
                all_frames = []
                all_face_data = []
                quality_data = []

                # Process frames and collect data for advanced analysis
                for frame_info in frame_data:
                    frame_path = frame_info['frame_path']
                    timestamp = frame_info['timestamp']
                    faces = frame_info['faces']
                    
                    # Load frame for quality and scene analysis
                    import cv2
                    frame = cv2.imread(frame_path)
                    if frame is not None:
                        all_frames.append(frame)
                        
                        # Collect face data for moment discovery
                        frame_face_data = {
                            'timestamp': timestamp,
                            'faces': []
                        }
                        for face in faces:
                            frame_face_data['faces'].append({
                                'person_id': face.get('person_id'),
                                'bbox_x': face['bbox'][0],
                                'bbox_y': face['bbox'][1], 
                                'bbox_w': face['bbox'][2],
                                'bbox_h': face['bbox'][3],
                                'confidence': face['confidence']
                            })
                        all_face_data.append(frame_face_data)

                    # Assess frame quality
                    try:
                        quality_assessor = VideoQualityAssessment()
                        frame_quality = quality_assessor.assess_single_frame(frame)
                        quality_data.append(frame_quality)
                    except Exception as e:
                        logger.warning(f"Quality assessment failed for frame: {e}")
                        quality_data.append({'overall_quality': 0.5})

                    # Add frame to database
                    frame_id = self.db.add_video_frame(
                        video_id=video_id,
                        frame_path=frame_path,
                        timestamp=timestamp,
                        frame_number=processed_frames,
                        face_count=len(faces),
                        is_keyframe=False,
                        quality_score=frame_quality.get('overall_quality', 0.5) if 'frame_quality' in locals() else None
                    )

                    # Add detected faces
                    for face in faces:
                        self.db.add_video_face(
                            video_frame_id=frame_id,
                            bbox=face['bbox'],
                            embedding=face['embedding'],
                            confidence=face['confidence'],
                            timestamp=timestamp
                        )
                        total_faces += 1

                    processed_frames += 1

                # Step 6: Advanced Analysis
                advanced_results = {}
                
                # Video quality assessment
                try:
                    video_quality = assess_video_quality(video_path, all_frames)
                    advanced_results['quality'] = video_quality
                    logger.info(f"Video quality assessment: {video_quality['quality_tier']} ({video_quality['overall_score']:.2f})")
                except Exception as e:
                    logger.warning(f"Video quality assessment failed: {e}")
                    advanced_results['quality'] = None

                # Scene detection
                try:
                    scenes = detect_video_scenes(video_path, all_frames, video_info['fps'], all_face_data)
                    advanced_results['scenes'] = [
                        {
                            'start_time': scene.start_time,
                            'end_time': scene.end_time,
                            'duration': scene.duration,
                            'scene_type': scene.scene_type,
                            'confidence': scene.confidence,
                            'summary': scene.summary,
                            'face_count': scene.face_count,
                            'dominant_faces': scene.dominant_faces,
                            'keyframe_indices': scene.keyframe_indices
                        } for scene in scenes
                    ]
                    logger.info(f"Scene detection: {len(scenes)} scenes detected")
                except Exception as e:
                    logger.warning(f"Scene detection failed: {e}")
                    advanced_results['scenes'] = []

                # Moment discovery
                try:
                    moments = discover_video_moments(
                        video_path, all_frames, video_info['fps'], 
                        all_face_data, quality_data, advanced_results.get('scenes')
                    )
                    advanced_results['moments'] = [
                        {
                            'start_time': moment.start_time,
                            'end_time': moment.end_time,
                            'duration': moment.duration,
                            'moment_type': moment.moment_type,
                            'confidence': moment.confidence,
                            'quality_score': moment.quality_score,
                            'description': moment.description,
                            'keyframe_time': moment.keyframe_time,
                            'people_involved': moment.people_involved,
                            'emotion_scores': moment.emotion_scores,
                            'motion_score': moment.motion_score,
                            'tags': moment.tags
                        } for moment in moments
                    ]
                    logger.info(f"Moment discovery: {len(moments)} moments found")
                    
                    # Generate highlight reel
                    discovery = VideoMomentDiscovery()
                    highlights = discovery.generate_highlight_reel(moments, target_duration=60.0, max_moments=8)
                    advanced_results['highlights'] = [
                        {
                            'start_time': moment.start_time,
                            'end_time': moment.end_time,
                            'duration': moment.duration,
                            'moment_type': moment.moment_type,
                            'description': moment.description,
                            'confidence': moment.confidence
                        } for moment in highlights
                    ]
                    logger.info(f"Highlight reel: {len(highlights)} segments selected")
                    
                except Exception as e:
                    logger.warning(f"Moment discovery failed: {e}")
                    advanced_results['moments'] = []
                    advanced_results['highlights'] = []

                # Store advanced analysis results as JSON metadata
                try:
                    # You might want to add a new table for this or extend existing tables
                    # For now, we'll just log the results
                    analysis_summary = {
                        'quality_score': advanced_results.get('quality', {}).get('overall_score', 0.5),
                        'quality_tier': advanced_results.get('quality', {}).get('quality_tier', 'Unknown'),
                        'scenes_count': len(advanced_results.get('scenes', [])),
                        'moments_count': len(advanced_results.get('moments', [])),
                        'highlights_duration': sum(h['duration'] for h in advanced_results.get('highlights', []))
                    }
                    logger.info(f"Advanced analysis complete: {analysis_summary}")
                except Exception as e:
                    logger.error(f"Failed to summarize advanced analysis: {e}")

            # Step 7: Update processing status
            self.db.update_video_processing_status(
                video_id=video_id,
                status='completed',
                frames_extracted=processed_frames,
                faces_detected=total_faces
            )

            return {
                'success': True,
                'video_id': video_id,
                'photo_id': photo_id,
                'frames_extracted': processed_frames,
                'faces_detected': total_faces,
                'duration': video_info['duration'],
                'thumbnail_path': thumbnail_path
            }

        except Exception as e:
            # Update status to failed
            if 'video_id' in locals():
                self.db.update_video_processing_status(video_id, 'failed')

            return {
                'success': False,
                'error': str(e)
            }

    def batch_process_videos(self, video_paths: List[str], album_id: int,
                             progress_callback=None) -> Dict[str, Any]:
        """
        Process multiple videos in batch

        Args:
            video_paths: List of video file paths
            album_id: Album to add videos to
            progress_callback: Optional callback for progress updates

        Returns:
            Dictionary with batch processing results
        """
        results = {
            'total_videos': len(video_paths),
            'processed': 0,
            'failed': 0,
            'total_faces': 0,
            'total_frames': 0,
            'videos': []
        }

        for i, video_path in enumerate(video_paths):
            if progress_callback:
                progress_callback(i, len(video_paths),
                                  f"Processing {os.path.basename(video_path)}")

            result = self.process_video(video_path, album_id)

            if result['success']:
                results['processed'] += 1
                results['total_faces'] += result['faces_detected']
                results['total_frames'] += result['frames_extracted']
                results['videos'].append({
                    'path': video_path,
                    'video_id': result['video_id'],
                    'faces': result['faces_detected'],
                    'frames': result['frames_extracted']
                })
            else:
                results['failed'] += 1
                results['videos'].append({
                    'path': video_path,
                    'error': result['error']
                })

        if progress_callback:
            progress_callback(len(video_paths), len(
                video_paths), "Video processing complete")

        return results

    def reprocess_video_faces(self, video_id: int) -> Dict[str, Any]:
        """
        Reprocess faces in an existing video (useful after clustering updates)

        Args:
            video_id: Video ID to reprocess

        Returns:
            Dictionary with reprocessing results
        """
        try:
            # Get video info
            video_info = self.db.get_video_info_by_id(video_id)
            if not video_info:
                return {'success': False, 'error': 'Video not found'}

            # Get all frames
            frames = self.db.get_video_frames(video_id)

            total_faces = 0
            for frame in frames:
                # Re-detect faces in frame
                faces = self.face_detector.detect_faces(frame['frame_path'])

                # Clear existing faces for this frame
                # (This would need a delete method in the database)

                # Add new faces
                for face in faces:
                    self.db.add_video_face(
                        video_frame_id=frame['frame_id'],
                        bbox=face['bbox'],
                        embedding=face['embedding'],
                        confidence=face['confidence'],
                        timestamp=frame['timestamp_seconds']
                    )
                    total_faces += 1

            # Update face count
            self.db.update_video_processing_status(
                video_id=video_id,
                status='completed',
                faces_detected=total_faces
            )

            return {
                'success': True,
                'faces_detected': total_faces
            }

        except Exception as e:
            return {
                'success': False,
                'error': str(e)
            }

    def get_person_video_timeline(self, person_id: int, video_id: int) -> List[Dict[str, Any]]:
        """
        Get detailed timeline of when a person appears in a video

        Args:
            person_id: Person to search for
            video_id: Video to search in

        Returns:
            List of appearance segments with timestamps
        """
        timestamps = self.db.get_video_timeline_by_person(video_id, person_id)

        # Group consecutive timestamps into segments
        segments = []
        if timestamps:
            current_start = timestamps[0]
            current_end = timestamps[0]

            for timestamp in timestamps[1:]:
                # If gap is more than 2 seconds, start new segment
                if timestamp - current_end > 2.0:
                    segments.append({
                        'start_time': current_start,
                        'end_time': current_end,
                        'duration': current_end - current_start
                    })
                    current_start = timestamp

                current_end = timestamp

            # Add final segment
            segments.append({
                'start_time': current_start,
                'end_time': current_end,
                'duration': current_end - current_start
            })

        return segments

    def create_person_highlight_reel(self, person_id: int, video_id: int,
                                     output_path: str = None) -> str:
        """
        Create a highlight reel showing all appearances of a person in a video
        This is a placeholder - would need video editing libraries like moviepy

        Args:
            person_id: Person to create highlight for
            video_id: Source video
            output_path: Where to save the highlight reel

        Returns:
            Path to created highlight reel
        """
        # This would be implemented with moviepy or similar
        # For now, return the concept
        segments = self.get_person_video_timeline(person_id, video_id)

        if output_path is None:
            video_info = self.db.get_video_info_by_id(video_id)
            base_name = os.path.splitext(
                os.path.basename(video_info['file_path']))[0]
            output_path = f"{base_name}_person_{person_id}_highlights.mp4"

        # TODO: Implement with moviepy
        # from moviepy.editor import VideoFileClip, concatenate_videoclips
        # clips = []
        # for segment in segments:
        #     clip = VideoFileClip(video_path).subclip(segment['start_time'], segment['end_time'])
        #     clips.append(clip)
        #
        # final_video = concatenate_videoclips(clips)
        # final_video.write_videofile(output_path)

        return output_path
