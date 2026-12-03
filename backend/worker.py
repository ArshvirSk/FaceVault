"""
Background worker for processing photos and faces asynchronously.
Run this script separately from the main FastAPI server.

Usage:
    python worker.py
"""

import time
import os
import sys
from datetime import datetime
from concurrent.futures import ProcessPoolExecutor, as_completed
from multiprocessing import cpu_count
from typing import List, Dict, Optional
import traceback

from database import Database
from scanner import Scanner
from detector import FaceDetector
from cluster import FaceClusterer
from search import FaceSearch

# Initialize components
db = Database()
detector = FaceDetector()
clusterer = FaceClusterer()
search_engine = FaceSearch()

# Get optimal number of workers (leave 1 core for system)
NUM_WORKERS = max(1, cpu_count() - 1)

print(f"🚀 FaceVault Background Worker Starting...")
print(f"👷 Using {NUM_WORKERS} parallel workers (CPU cores: {cpu_count()})")


def process_single_image(args: tuple) -> Dict:
    """Process a single image - designed for multiprocessing"""
    image_path, album_id = args

    try:
        # Re-initialize detector in worker process
        worker_detector = FaceDetector()

        # Compute hash
        file_hash = Scanner.compute_hash(image_path)

        # Extract EXIF date
        taken_at = extract_exif_date(image_path)

        # Add photo to database
        photo_id = db.add_photo(image_path, file_hash, album_id, taken_at)

        # Detect faces
        faces = worker_detector.detect_faces(image_path)

        # Add faces to database
        face_ids = []
        for face in faces:
            face_id = db.add_face(
                photo_id=photo_id,
                bbox=face['bbox'],
                embedding=face['embedding'],
                confidence=face['confidence']
            )
            face_ids.append(face_id)

        return {
            "success": True,
            "photo_id": photo_id,
            "faces_count": len(faces),
            "path": image_path
        }

    except Exception as e:
        return {
            "success": False,
            "error": str(e),
            "path": image_path
        }


def extract_exif_date(image_path: str) -> Optional[str]:
    """Extract EXIF DateTimeOriginal from image"""
    try:
        from PIL import Image
        from PIL.ExifTags import TAGS

        image = Image.open(image_path)
        exifdata = image.getexif()

        if exifdata is not None:
            for tag_id, value in exifdata.items():
                tag = TAGS.get(tag_id, tag_id)
                if tag == "DateTimeOriginal":
                    # Convert EXIF format to ISO format
                    dt_str = str(value)
                    dt = datetime.strptime(dt_str, "%Y:%m:%d %H:%M:%S")
                    return dt.isoformat()
        return None
    except Exception:
        return None


def process_scan_job(job: Dict):
    """Process a folder scan job with parallel processing"""
    job_id = job['job_id']
    album_id = job['album_id']

    try:
        print(f"\n📁 Processing job {job_id} for album {album_id}")

        # Update status to processing
        db.update_job_status(job_id, 'processing',
                             message="Scanning folder...")

        # Get album folder path
        album = db.get_album(album_id)
        folder_path = album['folder_path']

        # Scan folder for images
        print(f"🔍 Scanning folder: {folder_path}")
        image_files = Scanner.scan_folder(folder_path)
        total_images = len(image_files)

        print(f"📸 Found {total_images} images")
        db.update_job_status(
            job_id, 'processing',
            progress=0,
            message=f"Found {total_images} images. Processing..."
        )

        if total_images == 0:
            db.update_job_status(
                job_id, 'completed', progress=0, message="No images found in folder")
            return

        # Update total count
        import sqlite3
        conn = sqlite3.connect(db.db_path)
        cursor = conn.cursor()
        cursor.execute(
            "UPDATE processing_queue SET total = ? WHERE job_id = ?", (total_images, job_id))
        conn.commit()
        conn.close()

        # Prepare arguments for parallel processing
        process_args = [(img_path, album_id) for img_path in image_files]

        # Process images in parallel
        processed_count = 0
        faces_detected = 0
        failed_count = 0

        print(f"🔄 Processing images with {NUM_WORKERS} workers...")

        with ProcessPoolExecutor(max_workers=NUM_WORKERS) as executor:
            # Submit all tasks
            future_to_image = {executor.submit(process_single_image, args): args[0]
                               for args in process_args}

            # Process results as they complete
            for future in as_completed(future_to_image):
                result = future.result()
                processed_count += 1

                if result['success']:
                    faces_detected += result['faces_count']
                else:
                    failed_count += 1
                    print(
                        f"⚠️  Failed to process {result['path']}: {result['error']}")

                # Update progress every 5 images or at the end
                if processed_count % 5 == 0 or processed_count == total_images:
                    progress_pct = int((processed_count / total_images) * 100)
                    db.update_job_status(
                        job_id, 'processing',
                        progress=processed_count,
                        message=f"Processed {processed_count}/{total_images} images, {faces_detected} faces detected"
                    )
                    print(
                        f"📊 Progress: {processed_count}/{total_images} ({progress_pct}%) - {faces_detected} faces")

        print(f"✅ Completed processing {processed_count} images")
        print(f"👤 Detected {faces_detected} faces total")

        if failed_count > 0:
            print(f"⚠️  {failed_count} images failed to process")

        # Update status to clustering
        db.update_job_status(
            job_id, 'processing',
            progress=processed_count,
            message="Clustering faces by person..."
        )

        print(f"🧠 Clustering faces...")

        # Get embeddings for this album
        embeddings, face_ids = db.get_embeddings_for_album(album_id)

        if len(embeddings) > 0:
            # Cluster faces
            labels = clusterer.cluster(embeddings)

            # Create persons and update faces
            unique_labels = set(labels)
            person_count = len([l for l in unique_labels if l != -1])

            print(
                f"👥 Found {person_count} unique people (plus {labels.tolist().count(-1)} unidentified faces)")

            for label in unique_labels:
                if label == -1:
                    continue
                person_id = db.add_person(
                    cluster_id=int(label), album_id=album_id)
                face_indices = [i for i, l in enumerate(labels) if l == label]
                for idx in face_indices:
                    db.update_face_person(face_ids[idx], person_id)

        # Rebuild search index
        print(f"🔍 Rebuilding search index...")
        all_embeddings, all_face_ids = db.get_all_embeddings()
        if len(all_embeddings) > 0:
            search_engine.build_index(all_embeddings, all_face_ids)

        # Mark job as completed
        db.update_job_status(
            job_id, 'completed',
            progress=total_images,
            message=f"Completed! Processed {total_images} images, found {faces_detected} faces in {person_count} people"
        )

        print(f"✨ Job {job_id} completed successfully!\n")

    except Exception as e:
        error_msg = f"{str(e)}\n{traceback.format_exc()}"
        print(f"❌ Job {job_id} failed: {error_msg}")
        db.update_job_status(job_id, 'failed', error=error_msg)


def run_worker():
    """Main worker loop - continuously process pending jobs"""
    print("✅ Worker ready and waiting for jobs...")

    consecutive_empty_checks = 0

    while True:
        try:
            # Get next pending job
            job = db.get_next_pending_job()

            if job:
                consecutive_empty_checks = 0

                # Process based on job type
                if job['job_type'] == 'scan':
                    process_scan_job(job)
                else:
                    print(f"⚠️  Unknown job type: {job['job_type']}")
                    db.update_job_status(
                        job['job_id'], 'failed', error=f"Unknown job type: {job['job_type']}")

            else:
                consecutive_empty_checks += 1

                # Only print waiting message every 12 checks (1 minute)
                if consecutive_empty_checks % 12 == 1:
                    print(
                        f"⏳ No jobs in queue. Waiting... (checked {consecutive_empty_checks} times)")

                # Sleep for 5 seconds when no jobs
                time.sleep(5)

        except KeyboardInterrupt:
            print("\n🛑 Worker shutting down...")
            break

        except Exception as e:
            print(f"❌ Worker error: {e}")
            traceback.print_exc()
            time.sleep(5)  # Wait before retrying


if __name__ == "__main__":
    try:
        run_worker()
    except KeyboardInterrupt:
        print("\n👋 Worker stopped.")
        sys.exit(0)
