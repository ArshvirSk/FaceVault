"""
Batch Video Processing Module

Provides batch processing capabilities for multiple videos including:
- Queue management for video processing jobs
- Progress tracking and status updates
- Resource management and optimization
- Error handling and retry logic
- Parallel processing support
- Processing statistics and reporting
"""

import os
import time
import json
import threading
from concurrent.futures import ThreadPoolExecutor, as_completed
from typing import Dict, List, Optional, Callable
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from queue import Queue, Empty
import logging
from pathlib import Path

from video_worker import VideoWorker
from database import Database
from detector import FaceDetector

logger = logging.getLogger(__name__)


@dataclass
class BatchJob:
    """Represents a batch processing job"""
    job_id: str
    video_paths: List[str]
    album_id: int
    status: str = 'pending'  # pending, processing, completed, failed, cancelled
    created_at: datetime = field(default_factory=datetime.now)
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    total_videos: int = 0
    processed_videos: int = 0
    failed_videos: int = 0
    current_video: Optional[str] = None
    progress_percentage: float = 0.0
    error_message: Optional[str] = None
    results: Dict = field(default_factory=dict)
    settings: Dict = field(default_factory=dict)

    def __post_init__(self):
        if self.total_videos == 0:
            self.total_videos = len(self.video_paths)


@dataclass
class ProcessingResult:
    """Result of processing a single video"""
    video_path: str
    success: bool
    video_id: Optional[int] = None
    processing_time: float = 0.0
    error_message: Optional[str] = None
    quality_score: Optional[float] = None
    faces_detected: int = 0
    scenes_detected: int = 0
    moments_discovered: int = 0


class BatchVideoProcessor:
    def __init__(self, db: Database, face_detector: FaceDetector, max_workers: int = 2):
        """
        Initialize batch processor

        Args:
            db: Database instance
            face_detector: Face detection model
            max_workers: Maximum concurrent video processing threads
        """
        self.db = db
        self.face_detector = face_detector
        self.max_workers = max_workers

        # Job management
        self.jobs: Dict[str, BatchJob] = {}
        self.job_queue = Queue()
        self.processing_lock = threading.Lock()
        self.is_processing = False

        # Worker pool
        self.executor = ThreadPoolExecutor(max_workers=max_workers)
        self.video_worker = VideoWorker(db, face_detector)

        # Progress callbacks
        self.progress_callbacks: List[Callable] = []

        # Start background processor
        self.processor_thread = threading.Thread(
            target=self._process_queue, daemon=True)
        self.processor_thread.start()

        logger.info(f"Batch processor initialized with {max_workers} workers")

    def create_batch_job(self, video_paths: List[str], album_id: int,
                         settings: Dict = None) -> str:
        """
        Create a new batch processing job

        Args:
            video_paths: List of video file paths to process
            album_id: Album ID to associate videos with
            settings: Optional processing settings

        Returns:
            Job ID for tracking progress
        """
        # Generate unique job ID
        job_id = f"batch_{int(time.time() * 1000)}"

        # Filter valid video paths
        valid_paths = []
        for path in video_paths:
            if os.path.exists(path) and self._is_video_file(path):
                valid_paths.append(path)
            else:
                logger.warning(f"Invalid video path: {path}")

        if not valid_paths:
            raise ValueError("No valid video files provided")

        # Create job
        job = BatchJob(
            job_id=job_id,
            video_paths=valid_paths,
            album_id=album_id,
            total_videos=len(valid_paths),
            settings=settings or {}
        )

        self.jobs[job_id] = job
        self.job_queue.put(job_id)

        logger.info(
            f"Created batch job {job_id} with {len(valid_paths)} videos")
        return job_id

    def get_job_status(self, job_id: str) -> Optional[Dict]:
        """Get current status of a batch job"""
        job = self.jobs.get(job_id)
        if not job:
            return None

        return {
            'job_id': job.job_id,
            'status': job.status,
            'total_videos': job.total_videos,
            'processed_videos': job.processed_videos,
            'failed_videos': job.failed_videos,
            'progress_percentage': job.progress_percentage,
            'current_video': job.current_video,
            'created_at': job.created_at.isoformat(),
            'started_at': job.started_at.isoformat() if job.started_at else None,
            'completed_at': job.completed_at.isoformat() if job.completed_at else None,
            'error_message': job.error_message,
            'results': job.results
        }

    def cancel_job(self, job_id: str) -> bool:
        """Cancel a batch job"""
        job = self.jobs.get(job_id)
        if not job:
            return False

        if job.status in ['completed', 'failed']:
            return False

        job.status = 'cancelled'
        job.completed_at = datetime.now()

        logger.info(f"Cancelled batch job {job_id}")
        return True

    def get_all_jobs(self) -> List[Dict]:
        """Get status of all batch jobs"""
        return [self.get_job_status(job_id) for job_id in self.jobs.keys()]

    def add_progress_callback(self, callback: Callable[[str, Dict], None]):
        """Add a callback function for progress updates"""
        self.progress_callbacks.append(callback)

    def _process_queue(self):
        """Background thread to process job queue"""
        while True:
            try:
                # Get next job from queue (blocking)
                job_id = self.job_queue.get(timeout=1.0)

                if job_id in self.jobs:
                    self._process_batch_job(job_id)

                self.job_queue.task_done()

            except Empty:
                # No jobs in queue, continue waiting
                continue
            except Exception as e:
                logger.error(f"Error in batch processor queue: {e}")

    def _process_batch_job(self, job_id: str):
        """Process a single batch job"""
        job = self.jobs[job_id]

        if job.status != 'pending':
            return

        try:
            job.status = 'processing'
            job.started_at = datetime.now()
            self._notify_progress(job_id)

            logger.info(
                f"Starting batch job {job_id} with {job.total_videos} videos")

            # Process videos with thread pool
            results = []
            futures = {}

            # Submit all videos for processing
            for video_path in job.video_paths:
                if job.status == 'cancelled':
                    break

                future = self.executor.submit(
                    self._process_single_video, video_path, job.album_id)
                futures[future] = video_path

            # Collect results as they complete
            for future in as_completed(futures):
                if job.status == 'cancelled':
                    # Cancel remaining futures
                    for f in futures:
                        if not f.done():
                            f.cancel()
                    break

                video_path = futures[future]

                try:
                    result = future.result()
                    results.append(result)

                    if result.success:
                        job.processed_videos += 1
                    else:
                        job.failed_videos += 1
                        logger.error(
                            f"Failed to process {video_path}: {result.error_message}")

                except Exception as e:
                    job.failed_videos += 1
                    error_result = ProcessingResult(
                        video_path=video_path,
                        success=False,
                        error_message=str(e)
                    )
                    results.append(error_result)
                    logger.error(f"Exception processing {video_path}: {e}")

                # Update progress
                job.current_video = os.path.basename(video_path)
                completed_count = job.processed_videos + job.failed_videos
                job.progress_percentage = (
                    completed_count / job.total_videos) * 100

                self._notify_progress(job_id)

            # Job completion
            if job.status != 'cancelled':
                if job.failed_videos == 0:
                    job.status = 'completed'
                elif job.processed_videos == 0:
                    job.status = 'failed'
                    job.error_message = "All videos failed to process"
                else:
                    job.status = 'completed'  # Partial success

                # Compile results summary
                job.results = self._compile_results_summary(results)

            job.completed_at = datetime.now()
            job.current_video = None

            processing_time = (job.completed_at -
                               job.started_at).total_seconds()

            logger.info(f"Batch job {job_id} {job.status} in {processing_time:.1f}s: "
                        f"{job.processed_videos}/{job.total_videos} videos processed, "
                        f"{job.failed_videos} failed")

            self._notify_progress(job_id)

        except Exception as e:
            job.status = 'failed'
            job.error_message = str(e)
            job.completed_at = datetime.now()
            job.current_video = None

            logger.error(f"Batch job {job_id} failed: {e}")
            self._notify_progress(job_id)

    def _process_single_video(self, video_path: str, album_id: int) -> ProcessingResult:
        """Process a single video and return result"""
        start_time = time.time()

        try:
            # Process the video
            result = self.video_worker.process_video(video_path, album_id)

            processing_time = time.time() - start_time

            if result['success']:
                return ProcessingResult(
                    video_path=video_path,
                    success=True,
                    video_id=result.get('video_id'),
                    processing_time=processing_time,
                    quality_score=result.get('quality_score'),
                    faces_detected=result.get('total_faces', 0),
                    scenes_detected=result.get('scenes_count', 0),
                    moments_discovered=result.get('moments_count', 0)
                )
            else:
                return ProcessingResult(
                    video_path=video_path,
                    success=False,
                    processing_time=processing_time,
                    error_message=result.get('error', 'Unknown error')
                )

        except Exception as e:
            processing_time = time.time() - start_time
            return ProcessingResult(
                video_path=video_path,
                success=False,
                processing_time=processing_time,
                error_message=str(e)
            )

    def _compile_results_summary(self, results: List[ProcessingResult]) -> Dict:
        """Compile summary statistics from processing results"""
        successful_results = [r for r in results if r.success]
        failed_results = [r for r in results if not r.success]

        summary = {
            'total_videos': len(results),
            'successful': len(successful_results),
            'failed': len(failed_results),
            'total_processing_time': sum(r.processing_time for r in results),
            'average_processing_time': sum(r.processing_time for r in results) / len(results) if results else 0,
            'total_faces_detected': sum(r.faces_detected for r in successful_results),
            'total_scenes_detected': sum(r.scenes_detected for r in successful_results),
            'total_moments_discovered': sum(r.moments_discovered for r in successful_results),
            'average_quality_score': None,
            'quality_distribution': {},
            'failed_videos': [{'path': r.video_path, 'error': r.error_message} for r in failed_results],
            'successful_video_ids': [r.video_id for r in successful_results if r.video_id]
        }

        # Calculate quality statistics
        quality_scores = [
            r.quality_score for r in successful_results if r.quality_score is not None]
        if quality_scores:
            summary['average_quality_score'] = sum(
                quality_scores) / len(quality_scores)

            # Quality distribution
            excellent = sum(1 for q in quality_scores if q >= 0.9)
            good = sum(1 for q in quality_scores if 0.75 <= q < 0.9)
            average = sum(1 for q in quality_scores if 0.6 <= q < 0.75)
            poor = sum(1 for q in quality_scores if q < 0.6)

            summary['quality_distribution'] = {
                'excellent': excellent,
                'good': good,
                'average': average,
                'poor': poor
            }

        return summary

    def _notify_progress(self, job_id: str):
        """Notify all registered callbacks of progress update"""
        if self.progress_callbacks:
            job_status = self.get_job_status(job_id)
            if job_status:
                for callback in self.progress_callbacks:
                    try:
                        callback(job_id, job_status)
                    except Exception as e:
                        logger.error(f"Progress callback error: {e}")

    def _is_video_file(self, file_path: str) -> bool:
        """Check if file is a supported video format"""
        video_extensions = {'.mp4', '.avi', '.mov', '.mkv', '.wmv', '.flv',
                            '.webm', '.m4v', '.3gp', '.ogv', '.mpg', '.mpeg'}

        return Path(file_path).suffix.lower() in video_extensions

    def get_processing_statistics(self) -> Dict:
        """Get overall processing statistics"""
        total_jobs = len(self.jobs)
        completed_jobs = sum(1 for job in self.jobs.values()
                             if job.status == 'completed')
        failed_jobs = sum(1 for job in self.jobs.values()
                          if job.status == 'failed')
        processing_jobs = sum(1 for job in self.jobs.values()
                              if job.status == 'processing')

        total_videos = sum(job.total_videos for job in self.jobs.values())
        processed_videos = sum(
            job.processed_videos for job in self.jobs.values())
        failed_videos = sum(job.failed_videos for job in self.jobs.values())

        return {
            'total_jobs': total_jobs,
            'completed_jobs': completed_jobs,
            'failed_jobs': failed_jobs,
            'processing_jobs': processing_jobs,
            'pending_jobs': total_jobs - completed_jobs - failed_jobs - processing_jobs,
            'total_videos': total_videos,
            'processed_videos': processed_videos,
            'failed_videos': failed_videos,
            'success_rate': (processed_videos / total_videos * 100) if total_videos > 0 else 0,
            'queue_size': self.job_queue.qsize(),
            'max_workers': self.max_workers
        }

    def cleanup_old_jobs(self, older_than_hours: int = 24):
        """Remove old completed/failed jobs from memory"""
        cutoff_time = datetime.now() - timedelta(hours=older_than_hours)

        jobs_to_remove = []
        for job_id, job in self.jobs.items():
            if (job.status in ['completed', 'failed', 'cancelled'] and
                    job.completed_at and job.completed_at < cutoff_time):
                jobs_to_remove.append(job_id)

        for job_id in jobs_to_remove:
            del self.jobs[job_id]

        logger.info(f"Cleaned up {len(jobs_to_remove)} old batch jobs")

    def shutdown(self):
        """Shutdown the batch processor"""
        logger.info("Shutting down batch processor...")

        # Cancel all pending jobs
        for job in self.jobs.values():
            if job.status == 'pending':
                job.status = 'cancelled'

        # Shutdown thread pool
        self.executor.shutdown(wait=True)

        logger.info("Batch processor shutdown complete")
