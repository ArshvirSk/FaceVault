import os
import hashlib
from pathlib import Path
from typing import List

SUPPORTED_FORMATS = {'.jpg', '.jpeg', '.png', '.webp'}
SUPPORTED_VIDEO_FORMATS = {'.mp4', '.avi', '.mov',
                           '.mkv', '.wmv', '.flv', '.webm', '.m4v', '.3gp', '.ogv'}


class Scanner:
    @staticmethod
    def scan_folder(folder_path: str, include_videos: bool = True) -> List[str]:
        """Recursively scan folder for image and video files"""
        media_files = []
        folder = Path(folder_path)

        if not folder.exists():
            raise ValueError(f"Folder does not exist: {folder_path}")

        supported_formats = SUPPORTED_FORMATS.copy()
        if include_videos:
            supported_formats.update(SUPPORTED_VIDEO_FORMATS)

        for file_path in folder.rglob('*'):
            if file_path.is_file() and file_path.suffix.lower() in supported_formats:
                media_files.append(str(file_path.absolute()))

        return media_files

    @staticmethod
    def scan_folder_images_only(folder_path: str) -> List[str]:
        """Recursively scan folder for image files only"""
        return Scanner.scan_folder(folder_path, include_videos=False)

    @staticmethod
    def scan_folder_videos_only(folder_path: str) -> List[str]:
        """Recursively scan folder for video files only"""
        video_files = []
        folder = Path(folder_path)

        if not folder.exists():
            raise ValueError(f"Folder does not exist: {folder_path}")

        for file_path in folder.rglob('*'):
            if file_path.is_file() and file_path.suffix.lower() in SUPPORTED_VIDEO_FORMATS:
                video_files.append(str(file_path.absolute()))

        return video_files

    @staticmethod
    def is_image_file(file_path: str) -> bool:
        """Check if file is a supported image format"""
        return Path(file_path).suffix.lower() in SUPPORTED_FORMATS

    @staticmethod
    def is_video_file(file_path: str) -> bool:
        """Check if file is a supported video format"""
        return Path(file_path).suffix.lower() in SUPPORTED_VIDEO_FORMATS

    @staticmethod
    def compute_hash(file_path: str) -> str:
        """Compute SHA256 hash of file"""
        sha256_hash = hashlib.sha256()
        with open(file_path, "rb") as f:
            for byte_block in iter(lambda: f.read(4096), b""):
                sha256_hash.update(byte_block)
        return sha256_hash.hexdigest()
