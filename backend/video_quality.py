"""
Video Quality Assessment Module

Provides comprehensive video quality analysis including:
- Visual quality metrics (blur, brightness, contrast)
- Technical quality (resolution, bitrate, compression)
- Content quality (face detection, motion analysis)
- Overall quality scoring for smart filtering
"""

import cv2
import numpy as np
from typing import Dict, List, Optional, Tuple
import logging
from pathlib import Path
import math

logger = logging.getLogger(__name__)


class VideoQualityAssessment:
    def __init__(self):
        self.quality_metrics = {
            'blur_threshold': 100,      # Laplacian variance threshold
            'brightness_range': (50, 200),  # Optimal brightness range
            'contrast_min': 40,         # Minimum contrast
            'resolution_tiers': {       # Resolution quality tiers
                (1920, 1080): 1.0,     # Full HD = 100%
                (1280, 720): 0.8,      # HD = 80%
                (854, 480): 0.6,       # SD = 60%
                (640, 360): 0.4,       # Low = 40%
            }
        }

    def assess_video_quality(self, video_path: str, frames: List[np.ndarray]) -> Dict:
        """
        Comprehensive video quality assessment

        Args:
            video_path: Path to video file
            frames: List of extracted frames for analysis

        Returns:
            Dictionary containing quality metrics and overall score
        """
        try:
            # Basic video info
            cap = cv2.VideoCapture(video_path)
            width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
            height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
            fps = cap.get(cv2.CAP_PROP_FPS)
            total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
            cap.release()

            # File size and bitrate
            file_size = Path(video_path).stat().st_size
            duration = total_frames / fps if fps > 0 else 0
            bitrate = (file_size * 8) / (duration *
                                         1000) if duration > 0 else 0  # kbps

            # Analyze sample frames
            frame_metrics = self._analyze_frames(frames)

            # Calculate individual quality components
            technical_quality = self._calculate_technical_quality(
                width, height, fps, bitrate, file_size
            )

            visual_quality = self._calculate_visual_quality(frame_metrics)

            content_quality = self._calculate_content_quality(frame_metrics)

            # Overall quality score (weighted average)
            overall_score = (
                technical_quality * 0.3 +
                visual_quality * 0.5 +
                content_quality * 0.2
            )

            return {
                'overall_score': round(overall_score, 2),
                'technical_quality': round(technical_quality, 2),
                'visual_quality': round(visual_quality, 2),
                'content_quality': round(content_quality, 2),
                'resolution': {'width': width, 'height': height},
                'fps': round(fps, 2),
                'bitrate_kbps': round(bitrate, 2),
                'file_size_mb': round(file_size / (1024 * 1024), 2),
                'duration_seconds': round(duration, 2),
                'frame_analysis': frame_metrics,
                'quality_tier': self._get_quality_tier(overall_score),
                'recommendations': self._generate_recommendations(
                    overall_score, technical_quality, visual_quality, content_quality
                )
            }

        except Exception as e:
            logger.error(
                f"Error assessing video quality for {video_path}: {e}")
            return self._get_default_quality_assessment()

    def _analyze_frames(self, frames: List[np.ndarray]) -> Dict:
        """Analyze visual quality of individual frames"""
        if not frames:
            return self._get_default_frame_metrics()

        blur_scores = []
        brightness_scores = []
        contrast_scores = []
        noise_scores = []

        # Sample frames for analysis (max 10 to avoid performance issues)
        sample_frames = frames[:10] if len(frames) > 10 else frames

        for frame in sample_frames:
            # Convert to grayscale for analysis
            gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY) if len(
                frame.shape) == 3 else frame

            # Blur detection using Laplacian variance
            blur_score = cv2.Laplacian(gray, cv2.CV_64F).var()
            blur_scores.append(blur_score)

            # Brightness analysis
            brightness = np.mean(gray)
            brightness_scores.append(brightness)

            # Contrast analysis
            contrast = gray.std()
            contrast_scores.append(contrast)

            # Noise estimation using high-frequency content
            noise_score = np.mean(np.abs(cv2.Laplacian(gray, cv2.CV_64F)))
            noise_scores.append(noise_score)

        return {
            'blur': {
                'average': np.mean(blur_scores),
                'min': np.min(blur_scores),
                'max': np.max(blur_scores),
                'std': np.std(blur_scores)
            },
            'brightness': {
                'average': np.mean(brightness_scores),
                'min': np.min(brightness_scores),
                'max': np.max(brightness_scores),
                'std': np.std(brightness_scores)
            },
            'contrast': {
                'average': np.mean(contrast_scores),
                'min': np.min(contrast_scores),
                'max': np.max(contrast_scores),
                'std': np.std(contrast_scores)
            },
            'noise': {
                'average': np.mean(noise_scores),
                'min': np.min(noise_scores),
                'max': np.max(noise_scores),
                'std': np.std(noise_scores)
            },
            'frames_analyzed': len(sample_frames)
        }

    def _calculate_technical_quality(self, width: int, height: int, fps: float,
                                     bitrate: float, file_size: int) -> float:
        """Calculate technical quality score based on resolution, FPS, bitrate"""
        score = 0.0

        # Resolution score (0-1)
        resolution_score = self._get_resolution_score(width, height)
        score += resolution_score * 0.4

        # FPS score (0-1) - optimal range 24-60 FPS
        if fps >= 24:
            fps_score = min(1.0, fps / 60.0)
        else:
            fps_score = fps / 24.0
        score += fps_score * 0.3

        # Bitrate score (0-1) - relative to resolution
        expected_bitrate = self._get_expected_bitrate(width, height)
        if expected_bitrate > 0:
            bitrate_score = min(1.0, bitrate / expected_bitrate)
        else:
            bitrate_score = 0.5
        score += bitrate_score * 0.3

        return min(1.0, score)

    def _calculate_visual_quality(self, frame_metrics: Dict) -> float:
        """Calculate visual quality score based on frame analysis"""
        score = 0.0

        # Blur score (higher Laplacian variance = less blur = better)
        blur_score = min(
            1.0, frame_metrics['blur']['average'] / self.quality_metrics['blur_threshold'])
        score += blur_score * 0.4

        # Brightness score (optimal range)
        brightness = frame_metrics['brightness']['average']
        brightness_range = self.quality_metrics['brightness_range']
        if brightness_range[0] <= brightness <= brightness_range[1]:
            brightness_score = 1.0
        else:
            # Penalty for being outside optimal range
            distance = min(
                abs(brightness - brightness_range[0]),
                abs(brightness - brightness_range[1])
            )
            brightness_score = max(0.0, 1.0 - distance / 100.0)
        score += brightness_score * 0.3

        # Contrast score
        contrast = frame_metrics['contrast']['average']
        contrast_score = min(
            1.0, contrast / self.quality_metrics['contrast_min'])
        score += contrast_score * 0.2

        # Consistency score (low std = more consistent = better)
        brightness_consistency = max(
            0.0, 1.0 - frame_metrics['brightness']['std'] / 50.0)
        contrast_consistency = max(
            0.0, 1.0 - frame_metrics['contrast']['std'] / 20.0)
        consistency_score = (brightness_consistency + contrast_consistency) / 2
        score += consistency_score * 0.1

        return min(1.0, score)

    def _calculate_content_quality(self, frame_metrics: Dict) -> float:
        """Calculate content quality score"""
        # For now, base on noise levels and frame consistency
        # This could be expanded to include face detection quality, motion smoothness, etc.

        # Low noise is better
        noise_score = max(0.0, 1.0 - frame_metrics['noise']['average'] / 100.0)

        # Frame consistency (less variation = smoother video)
        blur_consistency = max(0.0, 1.0 - frame_metrics['blur']['std'] / 50.0)

        content_score = (noise_score + blur_consistency) / 2
        return content_score

    def _get_resolution_score(self, width: int, height: int) -> float:
        """Get resolution quality score"""
        # Find the closest resolution tier
        current_pixels = width * height
        best_score = 0.0

        for (ref_width, ref_height), tier_score in self.quality_metrics['resolution_tiers'].items():
            ref_pixels = ref_width * ref_height
            if current_pixels >= ref_pixels:
                best_score = max(best_score, tier_score)
            else:
                # Partial score for resolutions between tiers
                ratio = current_pixels / ref_pixels
                partial_score = tier_score * ratio
                best_score = max(best_score, partial_score)

        return best_score

    def _get_expected_bitrate(self, width: int, height: int) -> float:
        """Get expected bitrate for given resolution (in kbps)"""
        pixels = width * height

        # Rough bitrate expectations based on resolution
        if pixels >= 1920 * 1080:   # Full HD+
            return 8000
        elif pixels >= 1280 * 720:  # HD
            return 5000
        elif pixels >= 854 * 480:   # SD
            return 2500
        else:                       # Low resolution
            return 1000

    def _get_quality_tier(self, overall_score: float) -> str:
        """Get human-readable quality tier"""
        if overall_score >= 0.9:
            return "Excellent"
        elif overall_score >= 0.75:
            return "Good"
        elif overall_score >= 0.6:
            return "Average"
        elif overall_score >= 0.4:
            return "Poor"
        else:
            return "Very Poor"

    def _generate_recommendations(self, overall: float, technical: float,
                                  visual: float, content: float) -> List[str]:
        """Generate improvement recommendations based on quality scores"""
        recommendations = []

        if technical < 0.6:
            recommendations.append(
                "Consider higher resolution or bitrate for better technical quality")

        if visual < 0.6:
            recommendations.append(
                "Video appears to have focus or lighting issues")

        if content < 0.6:
            recommendations.append("Video may have noise or stability issues")

        if overall < 0.5:
            recommendations.append(
                "Consider reprocessing or using a different source")

        if not recommendations:
            recommendations.append("Video quality is acceptable")

        return recommendations

    def _get_default_quality_assessment(self) -> Dict:
        """Return default quality assessment when analysis fails"""
        return {
            'overall_score': 0.5,
            'technical_quality': 0.5,
            'visual_quality': 0.5,
            'content_quality': 0.5,
            'resolution': {'width': 0, 'height': 0},
            'fps': 0.0,
            'bitrate_kbps': 0.0,
            'file_size_mb': 0.0,
            'duration_seconds': 0.0,
            'frame_analysis': self._get_default_frame_metrics(),
            'quality_tier': "Unknown",
            'recommendations': ["Quality analysis failed"]
        }

    def _get_default_frame_metrics(self) -> Dict:
        """Return default frame metrics when analysis fails"""
        return {
            'blur': {'average': 0, 'min': 0, 'max': 0, 'std': 0},
            'brightness': {'average': 0, 'min': 0, 'max': 0, 'std': 0},
            'contrast': {'average': 0, 'min': 0, 'max': 0, 'std': 0},
            'noise': {'average': 0, 'min': 0, 'max': 0, 'std': 0},
            'frames_analyzed': 0
        }

    def assess_single_frame(self, frame: np.ndarray) -> Dict:
        """Assess quality of a single frame"""
        try:
            gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY) if len(
                frame.shape) == 3 else frame

            blur_score = cv2.Laplacian(gray, cv2.CV_64F).var()
            brightness = np.mean(gray)
            contrast = gray.std()
            noise_score = np.mean(np.abs(cv2.Laplacian(gray, cv2.CV_64F)))

            # Normalize scores to 0-1 range
            blur_quality = min(1.0, blur_score /
                               self.quality_metrics['blur_threshold'])

            brightness_range = self.quality_metrics['brightness_range']
            if brightness_range[0] <= brightness <= brightness_range[1]:
                brightness_quality = 1.0
            else:
                distance = min(
                    abs(brightness - brightness_range[0]),
                    abs(brightness - brightness_range[1])
                )
                brightness_quality = max(0.0, 1.0 - distance / 100.0)

            contrast_quality = min(
                1.0, contrast / self.quality_metrics['contrast_min'])

            overall_frame_quality = (
                blur_quality * 0.5 + brightness_quality * 0.3 + contrast_quality * 0.2)

            return {
                'overall_quality': round(overall_frame_quality, 3),
                'blur_score': round(blur_score, 2),
                'blur_quality': round(blur_quality, 3),
                'brightness': round(brightness, 2),
                'brightness_quality': round(brightness_quality, 3),
                'contrast': round(contrast, 2),
                'contrast_quality': round(contrast_quality, 3),
                'noise_score': round(noise_score, 2),
                'is_good_quality': overall_frame_quality >= 0.7
            }

        except Exception as e:
            logger.error(f"Error assessing frame quality: {e}")
            return {
                'overall_quality': 0.0,
                'blur_score': 0.0,
                'blur_quality': 0.0,
                'brightness': 0.0,
                'brightness_quality': 0.0,
                'contrast': 0.0,
                'contrast_quality': 0.0,
                'noise_score': 0.0,
                'is_good_quality': False
            }


def assess_video_quality(video_path: str, frames: List[np.ndarray] = None) -> Dict:
    """
    Convenience function for video quality assessment

    Args:
        video_path: Path to video file
        frames: Optional list of frames to analyze

    Returns:
        Quality assessment results
    """
    assessor = VideoQualityAssessment()

    if frames is None:
        # Extract some frames for analysis if not provided
        cap = cv2.VideoCapture(video_path)
        frames = []
        total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))

        # Extract up to 10 frames evenly distributed
        for i in range(min(10, total_frames)):
            frame_idx = int(i * total_frames / 10)
            cap.set(cv2.CAP_PROP_POS_FRAMES, frame_idx)
            ret, frame = cap.read()
            if ret:
                frames.append(frame)

        cap.release()

    return assessor.assess_video_quality(video_path, frames)
