import cv2
import numpy as np
import ffmpeg
import os
import tempfile
from pathlib import Path
from typing import List, Tuple, Optional, Dict, Any
from datetime import datetime, timedelta
import json

class VideoProcessor:
    """Video processing utility for face detection and frame extraction"""
    
    # Supported video formats
    SUPPORTED_FORMATS = {'.mp4', '.avi', '.mov', '.mkv', '.wmv', '.flv', '.webm', '.m4v', '.3gp', '.ogv'}
    
    def __init__(self, frames_per_second: float = 1.0, max_frames: int = 300):
        """
        Initialize video processor
        
        Args:
            frames_per_second: How many frames to extract per second of video
            max_frames: Maximum number of frames to extract from a single video
        """
        self.fps = frames_per_second
        self.max_frames = max_frames
    
    def get_video_info(self, video_path: str) -> Optional[Dict[str, Any]]:
        """Extract video metadata using ffmpeg"""
        try:
            probe = ffmpeg.probe(video_path)
            video_stream = next((stream for stream in probe['streams'] if stream['codec_type'] == 'video'), None)
            
            if not video_stream:
                return None
            
            # Extract duration
            duration = float(probe['format'].get('duration', 0))
            
            # Extract frame rate
            fps_str = video_stream.get('avg_frame_rate', '0/1')
            if '/' in fps_str:
                num, denom = fps_str.split('/')
                original_fps = float(num) / float(denom) if float(denom) > 0 else 0
            else:
                original_fps = float(fps_str)
            
            # Extract resolution
            width = int(video_stream.get('width', 0))
            height = int(video_stream.get('height', 0))
            
            # Extract creation date if available
            creation_time = probe['format'].get('tags', {}).get('creation_time')
            if creation_time:
                try:
                    creation_time = datetime.fromisoformat(creation_time.replace('Z', '+00:00'))
                except:
                    creation_time = None
            
            return {
                'duration': duration,
                'fps': original_fps,
                'width': width,
                'height': height,
                'creation_time': creation_time,
                'frame_count': int(duration * original_fps) if original_fps > 0 else 0,
                'file_size': os.path.getsize(video_path),
                'format': probe['format'].get('format_name', ''),
                'codec': video_stream.get('codec_name', '')
            }
        except Exception as e:
            print(f"Error extracting video info for {video_path}: {e}")
            return None
    
    def extract_frames(self, video_path: str, output_dir: str = None) -> List[Tuple[str, float]]:
        """
        Extract frames from video for face detection
        
        Args:
            video_path: Path to video file
            output_dir: Directory to save extracted frames (temp dir if None)
            
        Returns:
            List of (frame_path, timestamp) tuples
        """
        if output_dir is None:
            output_dir = tempfile.mkdtemp(prefix='facevault_frames_')
        
        os.makedirs(output_dir, exist_ok=True)
        
        video_info = self.get_video_info(video_path)
        if not video_info:
            return []
        
        duration = video_info['duration']
        original_fps = video_info['fps']
        
        # Calculate frame extraction interval
        if original_fps > 0:
            interval = max(1.0 / self.fps, 1.0 / original_fps)  # Don't extract faster than video FPS
            total_frames_to_extract = min(int(duration * self.fps), self.max_frames)
        else:
            # Fallback if FPS detection failed
            interval = duration / self.max_frames if duration > 0 else 1.0
            total_frames_to_extract = min(self.max_frames, int(duration))
        
        extracted_frames = []
        cap = cv2.VideoCapture(video_path)
        
        try:
            if not cap.isOpened():
                return []
            
            frame_number = 0
            while frame_number < total_frames_to_extract:
                timestamp = frame_number * interval
                
                # Seek to timestamp
                cap.set(cv2.CAP_PROP_POS_MSEC, timestamp * 1000)
                ret, frame = cap.read()
                
                if not ret:
                    break
                
                # Save frame
                frame_filename = f"frame_{frame_number:06d}_{timestamp:.2f}s.jpg"
                frame_path = os.path.join(output_dir, frame_filename)
                
                cv2.imwrite(frame_path, frame)
                extracted_frames.append((frame_path, timestamp))
                
                frame_number += 1
                
        finally:
            cap.release()
        
        return extracted_frames
    
    def generate_video_thumbnail(self, video_path: str, timestamp: float = None) -> Optional[str]:
        """
        Generate a thumbnail from video at specified timestamp
        
        Args:
            video_path: Path to video file
            timestamp: Time in seconds (if None, uses middle of video)
            
        Returns:
            Path to generated thumbnail or None
        """
        try:
            video_info = self.get_video_info(video_path)
            if not video_info:
                return None
            
            if timestamp is None:
                timestamp = video_info['duration'] / 2  # Middle of video
            
            # Create thumbnail path
            video_name = Path(video_path).stem
            thumbnail_dir = os.path.join(os.path.dirname(video_path), '.thumbnails')
            os.makedirs(thumbnail_dir, exist_ok=True)
            thumbnail_path = os.path.join(thumbnail_dir, f"{video_name}_thumb.jpg")
            
            cap = cv2.VideoCapture(video_path)
            try:
                cap.set(cv2.CAP_PROP_POS_MSEC, timestamp * 1000)
                ret, frame = cap.read()
                
                if ret:
                    # Resize to thumbnail size
                    height, width = frame.shape[:2]
                    thumbnail_width = 320
                    thumbnail_height = int(height * thumbnail_width / width)
                    
                    thumbnail = cv2.resize(frame, (thumbnail_width, thumbnail_height))
                    cv2.imwrite(thumbnail_path, thumbnail)
                    return thumbnail_path
                    
            finally:
                cap.release()
                
        except Exception as e:
            print(f"Error generating thumbnail for {video_path}: {e}")
        
        return None
    
    def extract_frames_with_faces(self, video_path: str, face_detector, output_dir: str = None) -> List[Dict[str, Any]]:
        """
        Extract frames and immediately detect faces
        
        Args:
            video_path: Path to video file
            face_detector: FaceDetector instance
            output_dir: Directory to save frames
            
        Returns:
            List of frame data with faces detected
        """
        frames = self.extract_frames(video_path, output_dir)
        
        frame_data = []
        for frame_path, timestamp in frames:
            faces = face_detector.detect_faces(frame_path)
            
            frame_data.append({
                'frame_path': frame_path,
                'timestamp': timestamp,
                'faces': faces,
                'face_count': len(faces)
            })
        
        return frame_data
    
    def create_face_timeline(self, frame_data: List[Dict[str, Any]]) -> Dict[str, List[float]]:
        """
        Create a timeline showing when each person appears in the video
        
        Args:
            frame_data: Output from extract_frames_with_faces
            
        Returns:
            Dictionary mapping person IDs to list of timestamps they appear
        """
        # This would need to be integrated with the face clustering system
        # For now, return raw face data
        timeline = {}
        
        for frame in frame_data:
            timestamp = frame['timestamp']
            for i, face in enumerate(frame['faces']):
                face_id = f"face_{i}"  # Temporary ID - would be replaced by clustering
                if face_id not in timeline:
                    timeline[face_id] = []
                timeline[face_id].append(timestamp)
        
        return timeline
    
    @staticmethod
    def is_video_file(file_path: str) -> bool:
        """Check if file is a supported video format"""
        return Path(file_path).suffix.lower() in VideoProcessor.SUPPORTED_FORMATS
    
    def cleanup_frames(self, frame_paths: List[str]):
        """Clean up extracted frame files"""
        for frame_path in frame_paths:
            try:
                if os.path.exists(frame_path):
                    os.remove(frame_path)
            except Exception as e:
                print(f"Error cleaning up frame {frame_path}: {e}")