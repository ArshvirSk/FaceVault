"""
Folder watcher service for auto-scanning new photos.
Monitors configured folders and automatically queues processing jobs when new images are added.

Usage:
    python watcher.py
"""

import time
import os
import sys
from pathlib import Path
from datetime import datetime, timedelta
from typing import Set, Dict
from watchdog.observers import Observer
from watchdog.events import FileSystemEventHandler, FileCreatedEvent, FileModifiedEvent

from database import Database
from scanner import SUPPORTED_FORMATS

db = Database()

# Track recently processed files to avoid duplicates
_recently_processed: Dict[str, datetime] = {}
_DEBOUNCE_SECONDS = 5  # Wait 5 seconds before processing to handle bulk copies


class PhotoFolderHandler(FileSystemEventHandler):
    """Handle file system events for photo folders"""

    def __init__(self, album_id: int, watch_id: int):
        self.album_id = album_id
        self.watch_id = watch_id
        super().__init__()

    def on_created(self, event):
        """Handle file creation events"""
        if not event.is_directory:
            self._handle_file(event.src_path)

    def on_modified(self, event):
        """Handle file modification events"""
        if not event.is_directory:
            self._handle_file(event.src_path)

    def _handle_file(self, file_path: str):
        """Process a file if it's a supported image format"""
        path = Path(file_path)

        # Check if it's a supported format
        if path.suffix.lower() not in SUPPORTED_FORMATS:
            return

        # Check if we've recently processed this file
        abs_path = str(path.absolute())
        now = datetime.now()

        if abs_path in _recently_processed:
            last_processed = _recently_processed[abs_path]
            if (now - last_processed).total_seconds() < _DEBOUNCE_SECONDS:
                return  # Skip, too soon

        # Mark as recently processed
        _recently_processed[abs_path] = now

        print(f"📸 New image detected: {path.name}")

        # Queue processing job for this image
        # Note: For efficiency, we could batch multiple images into one job
        # For now, we'll just trigger a rescan of the album
        try:
            job_id = db.add_job(self.album_id, 'scan')
            print(
                f"✅ Queued processing job {job_id} for album {self.album_id}")
        except Exception as e:
            print(f"❌ Failed to queue job: {e}")


def cleanup_processed_cache():
    """Remove entries older than 1 hour from the processed cache"""
    now = datetime.now()
    to_remove = []

    for file_path, timestamp in _recently_processed.items():
        if (now - timestamp).total_seconds() > 3600:  # 1 hour
            to_remove.append(file_path)

    for file_path in to_remove:
        del _recently_processed[file_path]

    if to_remove:
        print(f"🧹 Cleaned up {len(to_remove)} old cache entries")


def run_watcher():
    """Main watcher loop"""
    print("👁️  FaceVault Folder Watcher Starting...")

    observer = Observer()
    watch_handlers = {}

    try:
        while True:
            # Get active watch folders
            watch_folders = db.get_active_watch_folders()

            # Add new watchers
            for watch in watch_folders:
                watch_id = watch['watch_id']
                folder_path = watch['folder_path']
                album_id = watch['album_id']

                if watch_id not in watch_handlers:
                    # Check if folder exists
                    if not os.path.exists(folder_path):
                        print(f"⚠️  Folder not found: {folder_path}")
                        continue

                    # Create event handler
                    event_handler = PhotoFolderHandler(album_id, watch_id)

                    # Start watching
                    observer.schedule(
                        event_handler, folder_path, recursive=True)
                    watch_handlers[watch_id] = folder_path

                    print(
                        f"👀 Watching folder: {folder_path} (Album {album_id})")

            # Remove watchers for folders that are no longer active
            # (This is simplified - in production, properly unschedule observers)

            if len(watch_handlers) == 0:
                print("⏳ No folders to watch. Checking again in 30 seconds...")
            else:
                print(f"✅ Currently watching {len(watch_handlers)} folder(s)")

            # Start observer if not running
            if not observer.is_alive():
                observer.start()

            # Cleanup old cache entries
            cleanup_processed_cache()

            # Sleep for 30 seconds before checking for new watch folders
            time.sleep(30)

    except KeyboardInterrupt:
        print("\n🛑 Watcher shutting down...")
        observer.stop()

    observer.join()


if __name__ == "__main__":
    # Check if watchdog is installed
    try:
        import watchdog
    except ImportError:
        print("❌ watchdog library not found!")
        print("Install it with: pip install watchdog")
        sys.exit(1)

    try:
        run_watcher()
    except KeyboardInterrupt:
        print("\n👋 Watcher stopped.")
        sys.exit(0)
