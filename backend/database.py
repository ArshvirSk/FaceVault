import sqlite3
import json
from typing import List, Optional, Tuple
import numpy as np
import bcrypt
import secrets as py_secrets


class Database:
    def __init__(self, db_path: str = "../data/facevault.db"):
        self.db_path = db_path
        self.init_db()

    def init_db(self):
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()

        # Users table
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS users (
                user_id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                profile_photo_path TEXT,
                profile_face_embedding BLOB,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        """)

        # Albums table
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS albums (
                album_id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                folder_path TEXT,
                admin_user_id INTEGER,
                privacy_mode TEXT DEFAULT 'public',
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (admin_user_id) REFERENCES users(user_id)
            )
        """)

        # Album members junction table
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS album_members (
                album_id INTEGER,
                user_id INTEGER,
                added_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (album_id, user_id),
                FOREIGN KEY (album_id) REFERENCES albums(album_id) ON DELETE CASCADE,
                FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
            )
        """)

        # Album invite links table
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS album_invites (
                invite_id INTEGER PRIMARY KEY AUTOINCREMENT,
                album_id INTEGER NOT NULL,
                invite_token TEXT UNIQUE NOT NULL,
                created_by INTEGER NOT NULL,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                expires_at DATETIME,
                max_uses INTEGER,
                use_count INTEGER DEFAULT 0,
                is_active INTEGER DEFAULT 1,
                FOREIGN KEY (album_id) REFERENCES albums(album_id) ON DELETE CASCADE,
                FOREIGN KEY (created_by) REFERENCES users(user_id)
            )
        """)

        cursor.execute("""
            CREATE TABLE IF NOT EXISTS album_blocked_members (
                album_id INTEGER NOT NULL,
                blocked_user_id INTEGER NOT NULL,
                blocked_by INTEGER NOT NULL,
                blocked_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (album_id, blocked_user_id),
                FOREIGN KEY (album_id) REFERENCES albums(album_id) ON DELETE CASCADE,
                FOREIGN KEY (blocked_user_id) REFERENCES users(user_id) ON DELETE CASCADE
            )
        """)

        # Sessions table for persistent auth
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS sessions (
                token TEXT PRIMARY KEY,
                user_id INTEGER NOT NULL,
                expires_at DATETIME NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
            )
        """)

        # Processing queue table for background jobs
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS processing_queue (
                job_id INTEGER PRIMARY KEY AUTOINCREMENT,
                album_id INTEGER NOT NULL,
                job_type TEXT NOT NULL,
                status TEXT DEFAULT 'pending',
                progress INTEGER DEFAULT 0,
                total INTEGER DEFAULT 0,
                message TEXT,
                error TEXT,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                started_at DATETIME,
                completed_at DATETIME,
                FOREIGN KEY (album_id) REFERENCES albums(album_id) ON DELETE CASCADE
            )
        """)

        # Watch folders table for auto-scanning
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS watch_folders (
                watch_id INTEGER PRIMARY KEY AUTOINCREMENT,
                folder_path TEXT UNIQUE NOT NULL,
                album_id INTEGER NOT NULL,
                is_active INTEGER DEFAULT 1,
                last_scan DATETIME,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (album_id) REFERENCES albums(album_id) ON DELETE CASCADE
            )
        """)

        cursor.execute("""
            CREATE TABLE IF NOT EXISTS photos (
                photo_id INTEGER PRIMARY KEY AUTOINCREMENT,
                album_id INTEGER,
                file_path TEXT UNIQUE NOT NULL,
                file_hash TEXT,
                file_type TEXT DEFAULT 'image',
                timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
                exif_datetime DATETIME,
                FOREIGN KEY (album_id) REFERENCES albums(album_id)
            )
        """)

        # Videos table for video-specific metadata
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS videos (
                video_id INTEGER PRIMARY KEY AUTOINCREMENT,
                photo_id INTEGER UNIQUE,
                duration_seconds REAL,
                fps REAL,
                width INTEGER,
                height INTEGER,
                frame_count INTEGER,
                file_size_bytes INTEGER,
                video_format TEXT,
                video_codec TEXT,
                thumbnail_path TEXT,
                creation_time DATETIME,
                processing_status TEXT DEFAULT 'pending',
                frames_extracted INTEGER DEFAULT 0,
                total_faces_detected INTEGER DEFAULT 0,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                processed_at DATETIME,
                FOREIGN KEY (photo_id) REFERENCES photos(photo_id) ON DELETE CASCADE
            )
        """)

        # Video frames table for extracted frames
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS video_frames (
                frame_id INTEGER PRIMARY KEY AUTOINCREMENT,
                video_id INTEGER,
                frame_path TEXT,
                timestamp_seconds REAL,
                frame_number INTEGER,
                face_count INTEGER DEFAULT 0,
                is_keyframe INTEGER DEFAULT 0,
                quality_score REAL,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (video_id) REFERENCES videos(video_id) ON DELETE CASCADE
            )
        """)

        cursor.execute("""
            CREATE TABLE IF NOT EXISTS persons (
                person_id INTEGER PRIMARY KEY AUTOINCREMENT,
                album_id INTEGER,
                cluster_id INTEGER,
                name TEXT,
                user_id INTEGER,
                FOREIGN KEY (album_id) REFERENCES albums(album_id),
                FOREIGN KEY (user_id) REFERENCES users(user_id)
            )
        """)

        cursor.execute("""
            CREATE TABLE IF NOT EXISTS faces (
                face_id INTEGER PRIMARY KEY AUTOINCREMENT,
                photo_id INTEGER,
                video_frame_id INTEGER,
                person_id INTEGER,
                bbox_x INTEGER,
                bbox_y INTEGER,
                bbox_w INTEGER,
                bbox_h INTEGER,
                embedding BLOB,
                confidence REAL,
                timestamp_seconds REAL,
                FOREIGN KEY (photo_id) REFERENCES photos(photo_id),
                FOREIGN KEY (video_frame_id) REFERENCES video_frames(frame_id) ON DELETE CASCADE,
                FOREIGN KEY (person_id) REFERENCES persons(person_id)
            )
        """)

        # Migration: Add album_id columns if they don't exist
        try:
            cursor.execute("SELECT album_id FROM photos LIMIT 1")
        except sqlite3.OperationalError:
            cursor.execute("ALTER TABLE photos ADD COLUMN album_id INTEGER")
            print("✓ Migrated photos table: added album_id column")

        try:
            cursor.execute("SELECT album_id FROM persons LIMIT 1")
        except sqlite3.OperationalError:
            cursor.execute("ALTER TABLE persons ADD COLUMN album_id INTEGER")
            print("✓ Migrated persons table: added album_id column")

        # Migration: Add multi-user columns
        try:
            cursor.execute("SELECT admin_user_id FROM albums LIMIT 1")
        except sqlite3.OperationalError:
            cursor.execute(
                "ALTER TABLE albums ADD COLUMN admin_user_id INTEGER")
            print("✓ Migrated albums table: added admin_user_id column")

        try:
            cursor.execute("SELECT privacy_mode FROM albums LIMIT 1")
        except sqlite3.OperationalError:
            cursor.execute(
                "ALTER TABLE albums ADD COLUMN privacy_mode TEXT DEFAULT 'public'")
            print("✓ Migrated albums table: added privacy_mode column")

        try:
            cursor.execute("SELECT user_id FROM persons LIMIT 1")
        except sqlite3.OperationalError:
            cursor.execute("ALTER TABLE persons ADD COLUMN user_id INTEGER")
            print("✓ Migrated persons table: added user_id column")

        try:
            cursor.execute("SELECT access_level FROM album_invites LIMIT 1")
        except sqlite3.OperationalError:
            cursor.execute(
                "ALTER TABLE album_invites ADD COLUMN access_level TEXT DEFAULT 'full'")
            print("✓ Migrated album_invites table: added access_level column")

        try:
            cursor.execute("SELECT taken_at FROM photos LIMIT 1")
        except sqlite3.OperationalError:
            cursor.execute("ALTER TABLE photos ADD COLUMN taken_at DATETIME")
            print("✓ Migrated photos table: added taken_at column")

        # Migration: Add exif_datetime column if it doesn't exist
        try:
            cursor.execute("SELECT exif_datetime FROM photos LIMIT 1")
        except sqlite3.OperationalError:
            cursor.execute("ALTER TABLE photos ADD COLUMN exif_datetime DATETIME")
            print("✓ Migrated photos table: added exif_datetime column")

        # Migration: Add file_type column if it doesn't exist
        try:
            cursor.execute("SELECT file_type FROM photos LIMIT 1")
        except sqlite3.OperationalError:
            cursor.execute("ALTER TABLE photos ADD COLUMN file_type TEXT DEFAULT 'image'")
            print("✓ Migrated photos table: added file_type column")

        conn.commit()
        conn.close()

    def add_album(self, name: str, folder_path: str, admin_user_id: Optional[int] = None) -> int:
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute("INSERT INTO albums (name, folder_path, admin_user_id) VALUES (?, ?, ?)",
                       (name, folder_path, admin_user_id))
        album_id = cursor.lastrowid
        conn.commit()
        conn.close()
        return album_id

    def get_all_albums(self) -> List[dict]:
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute("""
            SELECT a.album_id, a.name, a.folder_path, a.created_at,
                   COUNT(DISTINCT ph.photo_id) as photo_count,
                   COUNT(DISTINCT p.person_id) as person_count
            FROM albums a
            LEFT JOIN photos ph ON a.album_id = ph.album_id
            LEFT JOIN persons p ON a.album_id = p.album_id
            GROUP BY a.album_id
            ORDER BY a.created_at DESC
        """)
        albums = [{
            "album_id": row[0],
            "name": row[1],
            "folder_path": row[2],
            "created_at": row[3],
            "photo_count": row[4],
            "person_count": row[5]
        } for row in cursor.fetchall()]
        conn.close()
        return albums

    def get_album(self, album_id: int) -> Optional[dict]:
        """Get a single album by ID"""
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute("""
            SELECT album_id, name, folder_path, created_at, admin_user_id, privacy_mode
            FROM albums
            WHERE album_id = ?
        """, (album_id,))
        row = cursor.fetchone()
        conn.close()
        if not row:
            return None
        return {
            "album_id": row[0],
            "name": row[1],
            "folder_path": row[2],
            "created_at": row[3],
            "admin_user_id": row[4],
            "privacy_mode": row[5]
        }

    def update_album_folder_path(self, album_id: int, folder_path: str):
        """Update an album's folder path"""
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute("""
            UPDATE albums SET folder_path = ? WHERE album_id = ?
        """, (folder_path, album_id))
        conn.commit()
        conn.close()

    def add_photo(self, file_path: str, file_hash: str, album_id: Optional[int] = None, 
                  taken_at: Optional[str] = None, file_type: str = 'image') -> int:
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute("INSERT OR IGNORE INTO photos (file_path, file_hash, album_id, exif_datetime, file_type) VALUES (?, ?, ?, ?, ?)",
                       (file_path, file_hash, album_id, taken_at, file_type))
        photo_id = cursor.lastrowid
        if photo_id == 0:
            cursor.execute(
                "SELECT photo_id FROM photos WHERE file_path = ?", (file_path,))
            photo_id = cursor.fetchone()[0]
        conn.commit()
        conn.close()
        return photo_id

    def add_face(self, photo_id: int, bbox: Tuple[int, int, int, int],
                 embedding: np.ndarray, confidence: float, person_id: Optional[int] = None) -> int:
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        embedding_blob = embedding.tobytes()
        cursor.execute("""
            INSERT INTO faces (photo_id, person_id, bbox_x, bbox_y, bbox_w, bbox_h, embedding, confidence)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """, (photo_id, person_id, bbox[0], bbox[1], bbox[2], bbox[3], embedding_blob, confidence))
        face_id = cursor.lastrowid
        conn.commit()
        conn.close()
        return face_id

    def add_person(self, cluster_id: int, name: Optional[str] = None, album_id: Optional[int] = None,
                   user_id: Optional[int] = None) -> int:
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        if name is None:
            name = f"Person_{cluster_id}"
        cursor.execute("INSERT INTO persons (cluster_id, name, album_id, user_id) VALUES (?, ?, ?, ?)",
                       (cluster_id, name, album_id, user_id))
        person_id = cursor.lastrowid
        conn.commit()
        conn.close()
        return person_id

    def update_face_person(self, face_id: int, person_id: int):
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute(
            "UPDATE faces SET person_id = ? WHERE face_id = ?", (person_id, face_id))
        conn.commit()
        conn.close()

    def get_all_persons(self, album_id: Optional[int] = None, user_id: Optional[int] = None,
                        privacy_mode: str = 'public', is_admin: bool = False) -> List[dict]:
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()

        if album_id is not None:
            if privacy_mode == 'private' and user_id is not None and not is_admin:
                # Private mode (non-admin): only show user's own person cluster
                cursor.execute("""
                    SELECT p.person_id, p.name, p.album_id, p.user_id, COUNT(DISTINCT f.photo_id) as photo_count
                    FROM persons p
                    INNER JOIN faces f ON p.person_id = f.person_id
                    WHERE p.album_id = ? AND p.user_id = ?
                    GROUP BY p.person_id
                    HAVING COUNT(DISTINCT f.photo_id) > 0
                """, (album_id, user_id))
            else:
                # Public mode: show all person clusters
                cursor.execute("""
                    SELECT p.person_id, p.name, p.album_id, p.user_id, COUNT(DISTINCT f.photo_id) as photo_count
                    FROM persons p
                    INNER JOIN faces f ON p.person_id = f.person_id
                    WHERE p.album_id = ?
                    GROUP BY p.person_id
                    HAVING COUNT(DISTINCT f.photo_id) > 0
                """, (album_id,))
        else:
            cursor.execute("""
                SELECT p.person_id, p.name, p.album_id, p.user_id, COUNT(DISTINCT f.photo_id) as photo_count
                FROM persons p
                INNER JOIN faces f ON p.person_id = f.person_id
                GROUP BY p.person_id
                HAVING COUNT(DISTINCT f.photo_id) > 0
            """)

        persons = [{"person_id": row[0], "name": row[1], "album_id": row[2],
                   "user_id": row[3], "photo_count": row[4]}
                   for row in cursor.fetchall()]
        conn.close()
        return persons

    def get_photos_for_person(self, person_id: int) -> List[dict]:
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute("""
            SELECT DISTINCT ph.photo_id, ph.file_path
            FROM photos ph
            JOIN faces f ON ph.photo_id = f.photo_id
            WHERE f.person_id = ?
            ORDER BY ph.taken_at ASC, ph.photo_id ASC
        """, (person_id,))
        photos = [{"photo_id": row[0], "file_path": row[1]}
                  for row in cursor.fetchall()]
        conn.close()
        return photos

    def rename_person(self, person_id: int, new_name: str):
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute(
            "UPDATE persons SET name = ? WHERE person_id = ?", (new_name, person_id))
        conn.commit()
        conn.close()

    def assign_person_to_user(self, person_id: int, user_id: int):
        """Link a person cluster to a specific user (used for auto face-matching)"""
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute(
            "UPDATE persons SET user_id = ? WHERE person_id = ?", (user_id, person_id))
        conn.commit()
        conn.close()

    def get_all_embeddings(self) -> Tuple[List[np.ndarray], List[int]]:
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute(
            "SELECT face_id, embedding FROM faces WHERE embedding IS NOT NULL")
        rows = cursor.fetchall()
        conn.close()

        face_ids = [row[0] for row in rows]
        embeddings = [np.frombuffer(row[1], dtype=np.float32) for row in rows]
        return embeddings, face_ids

    def get_embeddings_for_album(self, album_id: int) -> Tuple[List[np.ndarray], List[int]]:
        """Get all face embeddings for a specific album"""
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute("""
            SELECT f.face_id, f.embedding
            FROM faces f
            JOIN photos ph ON f.photo_id = ph.photo_id
            WHERE ph.album_id = ? AND f.embedding IS NOT NULL
        """, (album_id,))
        rows = cursor.fetchall()
        conn.close()

        face_ids = [row[0] for row in rows]
        embeddings = [np.frombuffer(row[1], dtype=np.float32) for row in rows]
        return embeddings, face_ids

    def get_person_thumbnail(self, person_id: int) -> Optional[dict]:
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute("""
            SELECT f.bbox_x, f.bbox_y, f.bbox_w, f.bbox_h, ph.file_path, ph.photo_id
            FROM faces f
            JOIN photos ph ON f.photo_id = ph.photo_id
            WHERE f.person_id = ?
            LIMIT 1
        """, (person_id,))
        row = cursor.fetchone()
        conn.close()
        if row:
            return {"bbox": (row[0], row[1], row[2], row[3]), "file_path": row[4], "photo_id": row[5]}
        return None

    # User management methods
    def create_user(self, username: str, password: str, profile_photo_path: Optional[str] = None,
                    profile_face_embedding: Optional[np.ndarray] = None) -> int:
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        password_hash = bcrypt.hashpw(password.encode(
            'utf-8'), bcrypt.gensalt()).decode('utf-8')
        embedding_blob = profile_face_embedding.tobytes(
        ) if profile_face_embedding is not None else None
        cursor.execute("""
            INSERT INTO users (username, password_hash, profile_photo_path, profile_face_embedding)
            VALUES (?, ?, ?, ?)
        """, (username, password_hash, profile_photo_path, embedding_blob))
        user_id = cursor.lastrowid
        conn.commit()
        conn.close()
        return user_id

    def verify_user(self, username: str, password: str) -> Optional[int]:
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute(
            "SELECT user_id, password_hash FROM users WHERE username = ?", (username,))
        row = cursor.fetchone()
        conn.close()
        if row and bcrypt.checkpw(password.encode('utf-8'), row[1].encode('utf-8')):
            return row[0]
        return None

    def get_user_by_id(self, user_id: int) -> Optional[dict]:
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute("""
            SELECT user_id, username, profile_photo_path, created_at
            FROM users WHERE user_id = ?
        """, (user_id,))
        row = cursor.fetchone()
        conn.close()
        if row:
            return {"user_id": row[0], "username": row[1], "profile_photo_path": row[2], "created_at": row[3]}
        return None

    def get_all_users(self) -> List[dict]:
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute(
            "SELECT user_id, username, profile_photo_path, created_at FROM users")
        users = [{"user_id": row[0], "username": row[1], "profile_photo_path": row[2], "created_at": row[3]}
                 for row in cursor.fetchall()]
        conn.close()
        return users

    def get_user_profile_embedding(self, user_id: int) -> Optional[np.ndarray]:
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute(
            "SELECT profile_face_embedding FROM users WHERE user_id = ?", (user_id,))
        row = cursor.fetchone()
        conn.close()
        if row and row[0]:
            return np.frombuffer(row[0], dtype=np.float32)
        return None

    def update_user_profile_photo(self, user_id: int, profile_photo_path: str,
                                  profile_face_embedding: np.ndarray):
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        embedding_blob = profile_face_embedding.tobytes()
        cursor.execute("""
            UPDATE users SET profile_photo_path = ?, profile_face_embedding = ?
            WHERE user_id = ?
        """, (profile_photo_path, embedding_blob, user_id))
        conn.commit()
        conn.close()

    # Album membership methods
    def add_album_member(self, album_id: int, user_id: int):
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute("INSERT OR IGNORE INTO album_members (album_id, user_id) VALUES (?, ?)",
                       (album_id, user_id))
        conn.commit()
        conn.close()

    def remove_album_member(self, album_id: int, user_id: int):
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute("DELETE FROM album_members WHERE album_id = ? AND user_id = ?",
                       (album_id, user_id))
        conn.commit()
        conn.close()

    def get_album_members(self, album_id: int) -> List[dict]:
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        # Include admin (stored in albums.admin_user_id) even if not in album_members table,
        # then union with regular members — deduplicated by user_id.
        cursor.execute("""
            SELECT u.user_id, u.username, u.profile_photo_path, a.created_at as added_at
            FROM albums a
            JOIN users u ON a.admin_user_id = u.user_id
            WHERE a.album_id = ?
            UNION
            SELECT u.user_id, u.username, u.profile_photo_path, am.added_at
            FROM album_members am
            JOIN users u ON am.user_id = u.user_id
            WHERE am.album_id = ?
        """, (album_id, album_id))
        members = [{"user_id": row[0], "username": row[1], "profile_photo_path": row[2], "added_at": row[3]}
                   for row in cursor.fetchall()]
        conn.close()
        return members

    def is_album_member(self, album_id: int, user_id: int) -> bool:
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute("""
            SELECT 1 FROM album_members WHERE album_id = ? AND user_id = ?
        """, (album_id, user_id))
        result = cursor.fetchone() is not None
        conn.close()
        return result

    def is_album_admin(self, album_id: int, user_id: int) -> bool:
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute(
            "SELECT admin_user_id FROM albums WHERE album_id = ?", (album_id,))
        row = cursor.fetchone()
        conn.close()
        return row and row[0] == user_id

    def get_user_albums(self, user_id: int) -> List[dict]:
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute("""
            SELECT a.album_id, a.name, a.folder_path, a.admin_user_id, a.privacy_mode, a.created_at,
                   COUNT(DISTINCT ph.photo_id) as photo_count,
                   COUNT(DISTINCT p.person_id) as person_count,
                   CASE WHEN a.admin_user_id = ? THEN 1 ELSE 0 END as is_admin
            FROM albums a
            LEFT JOIN album_members am ON a.album_id = am.album_id
            LEFT JOIN photos ph ON a.album_id = ph.album_id
            LEFT JOIN persons p ON a.album_id = p.album_id
            WHERE a.admin_user_id = ? OR am.user_id = ?
            GROUP BY a.album_id
            ORDER BY a.created_at DESC
        """, (user_id, user_id, user_id))
        albums = [{
            "album_id": row[0],
            "name": row[1],
            "folder_path": row[2],
            "admin_user_id": row[3],
            "privacy_mode": row[4],
            "created_at": row[5],
            "photo_count": row[6],
            "person_count": row[7],
            "is_admin": bool(row[8])
        } for row in cursor.fetchall()]
        conn.close()
        return albums

    def update_album_privacy_mode(self, album_id: int, privacy_mode: str):
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute("UPDATE albums SET privacy_mode = ? WHERE album_id = ?",
                       (privacy_mode, album_id))
        conn.commit()
        conn.close()

    # Album invite methods
    def create_album_invite(self, album_id: int, created_by: int, expires_days: Optional[int] = None,
                            max_uses: Optional[int] = None, access_level: str = 'full') -> dict:
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()

        invite_token = py_secrets.token_urlsafe(32)
        expires_at = None
        if expires_days:
            from datetime import datetime, timedelta
            expires_at = (datetime.now() +
                          timedelta(days=expires_days)).isoformat()

        cursor.execute("""
            INSERT INTO album_invites (album_id, invite_token, created_by, expires_at, max_uses, access_level)
            VALUES (?, ?, ?, ?, ?, ?)
        """, (album_id, invite_token, created_by, expires_at, max_uses, access_level))

        invite_id = cursor.lastrowid
        conn.commit()
        conn.close()

        return {
            "invite_id": invite_id,
            "invite_token": invite_token,
            "expires_at": expires_at,
            "max_uses": max_uses,
            "access_level": access_level
        }

    def get_album_invite(self, invite_token: str) -> Optional[dict]:
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute("""
            SELECT invite_id, album_id, invite_token, created_by, created_at, 
                   expires_at, max_uses, use_count, is_active, access_level
            FROM album_invites
            WHERE invite_token = ?
        """, (invite_token,))
        row = cursor.fetchone()
        conn.close()

        if row:
            return {
                "invite_id": row[0],
                "album_id": row[1],
                "invite_token": row[2],
                "created_by": row[3],
                "created_at": row[4],
                "expires_at": row[5],
                "max_uses": row[6],
                "use_count": row[7],
                "is_active": bool(row[8]),
                "access_level": row[9] or 'full'
            }
        return None

    def use_album_invite(self, invite_token: str, user_id: int) -> bool:
        from datetime import datetime

        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()

        # Get invite details
        invite = self.get_album_invite(invite_token)
        if not invite:
            conn.close()
            return False

        # Check if invite is valid
        if not invite["is_active"]:
            conn.close()
            return False

        # Check expiration
        if invite["expires_at"]:
            expires = datetime.fromisoformat(invite["expires_at"])
            if datetime.now() > expires:
                conn.close()
                return False

        # Check max uses
        if invite["max_uses"] and invite["use_count"] >= invite["max_uses"]:
            conn.close()
            return False

        # Check if user is already a member
        if self.is_album_member(invite["album_id"], user_id):
            conn.close()
            return True  # Already a member, consider it success

        # Add user to album
        self.add_album_member(invite["album_id"], user_id)

        # Increment use count
        cursor.execute("""
            UPDATE album_invites SET use_count = use_count + 1
            WHERE invite_token = ?
        """, (invite_token,))

        conn.commit()
        conn.close()
        return True

    def get_album_invites(self, album_id: int) -> List[dict]:
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute("""
            SELECT i.invite_id, i.invite_token, i.created_at, i.expires_at, 
                   i.max_uses, i.use_count, i.is_active, u.username, i.access_level
            FROM album_invites i
            JOIN users u ON i.created_by = u.user_id
            WHERE i.album_id = ?
            ORDER BY i.created_at DESC
        """, (album_id,))

        invites = [{
            "invite_id": row[0],
            "invite_token": row[1],
            "created_at": row[2],
            "expires_at": row[3],
            "max_uses": row[4],
            "use_count": row[5],
            "is_active": bool(row[6]),
            "created_by_username": row[7],
            "access_level": row[8] or 'full'
        } for row in cursor.fetchall()]

        conn.close()
        return invites

    def deactivate_invite(self, invite_id: int):
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute(
            "UPDATE album_invites SET is_active = 0 WHERE invite_id = ?", (invite_id,))
        conn.commit()
        conn.close()

    # Block/unblock methods
    def block_member(self, album_id: int, blocked_user_id: int, blocked_by: int):
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute("""
            INSERT OR REPLACE INTO album_blocked_members (album_id, blocked_user_id, blocked_by)
            VALUES (?, ?, ?)
        """, (album_id, blocked_user_id, blocked_by))
        conn.commit()
        conn.close()

    def unblock_member(self, album_id: int, blocked_user_id: int):
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute(
            "DELETE FROM album_blocked_members WHERE album_id = ? AND blocked_user_id = ?",
            (album_id, blocked_user_id))
        conn.commit()
        conn.close()

    def get_blocked_members(self, album_id: int) -> List[dict]:
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute("""
            SELECT b.blocked_user_id, u.username, b.blocked_at
            FROM album_blocked_members b
            JOIN users u ON b.blocked_user_id = u.user_id
            WHERE b.album_id = ?
            ORDER BY b.blocked_at DESC
        """, (album_id,))
        blocked = [{"user_id": row[0], "username": row[1], "blocked_at": row[2]}
                   for row in cursor.fetchall()]
        conn.close()
        return blocked

    def is_blocked(self, album_id: int, user_id: int) -> bool:
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute(
            "SELECT 1 FROM album_blocked_members WHERE album_id = ? AND blocked_user_id = ?",
            (album_id, user_id))
        result = cursor.fetchone() is not None
        conn.close()
        return result

    # Photo deletion
    def delete_photo(self, photo_id: int) -> Optional[str]:
        """Delete a photo and its faces. Returns file_path for cleanup."""
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute(
            "SELECT file_path FROM photos WHERE photo_id = ?", (photo_id,))
        row = cursor.fetchone()
        if not row:
            conn.close()
            return None
        file_path = row[0]
        cursor.execute("DELETE FROM faces WHERE photo_id = ?", (photo_id,))
        cursor.execute("DELETE FROM photos WHERE photo_id = ?", (photo_id,))
        # Remove empty persons (no faces left)
        cursor.execute("""
            DELETE FROM persons WHERE person_id NOT IN (
                SELECT DISTINCT person_id FROM faces WHERE person_id IS NOT NULL
            ) AND album_id IN (
                SELECT album_id FROM photos WHERE photo_id = ?
            )
        """, (photo_id,))
        conn.commit()
        conn.close()
        return file_path

    # Account deletion
    def delete_user(self, user_id: int) -> Optional[str]:
        """Delete a user account. Returns profile_photo_path for cleanup."""
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute(
            "SELECT profile_photo_path FROM users WHERE user_id = ?", (user_id,))
        row = cursor.fetchone()
        profile_path = row[0] if row else None
        # Orphan albums where user is admin (set admin to NULL)
        cursor.execute(
            "UPDATE albums SET admin_user_id = NULL WHERE admin_user_id = ?", (user_id,))
        # Cascade: album_members and album_blocked_members use ON DELETE CASCADE
        cursor.execute("DELETE FROM users WHERE user_id = ?", (user_id,))
        conn.commit()
        conn.close()
        return profile_path

    # Session management (persistent SQLite sessions)
    def create_session(self, token: str, user_id: int, expires_at) -> None:
        """Persist a new session token."""
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute(
            "INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)",
            (token, user_id, expires_at.isoformat())
        )
        conn.commit()
        conn.close()

    def get_session(self, token: str) -> Optional[dict]:
        """Return session dict if token exists and is not expired, else None."""
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute(
            "SELECT user_id, expires_at FROM sessions WHERE token = ?", (token,))
        row = cursor.fetchone()
        conn.close()
        if not row:
            return None
        from datetime import datetime
        expires_at = datetime.fromisoformat(row[1])
        if datetime.now() > expires_at:
            self.delete_session(token)
            return None
        return {"user_id": row[0], "expires_at": expires_at}

    def delete_session(self, token: str) -> None:
        """Remove a specific session (logout)."""
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute("DELETE FROM sessions WHERE token = ?", (token,))
        conn.commit()
        conn.close()

    def delete_expired_sessions(self) -> int:
        """Remove all expired sessions. Returns count of deleted rows."""
        from datetime import datetime
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute(
            "DELETE FROM sessions WHERE expires_at < ?",
            (datetime.now().isoformat(),)
        )
        deleted = cursor.rowcount
        conn.commit()
        conn.close()
        return deleted

    # ===== Processing Queue Methods =====

    def add_job(self, album_id: int, job_type: str, total: int = 0) -> int:
        """Add a new processing job to the queue"""
        from datetime import datetime
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute("""
            INSERT INTO processing_queue (album_id, job_type, total, created_at)
            VALUES (?, ?, ?, ?)
        """, (album_id, job_type, total, datetime.now().isoformat()))
        job_id = cursor.lastrowid
        conn.commit()
        conn.close()
        return job_id

    def get_next_pending_job(self) -> Optional[dict]:
        """Get the next pending job from the queue"""
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute("""
            SELECT job_id, album_id, job_type, total
            FROM processing_queue
            WHERE status = 'pending'
            ORDER BY created_at ASC
            LIMIT 1
        """)
        row = cursor.fetchone()
        conn.close()
        if not row:
            return None
        return {
            "job_id": row[0],
            "album_id": row[1],
            "job_type": row[2],
            "total": row[3]
        }

    def update_job_status(self, job_id: int, status: str, progress: int = 0,
                          message: str = None, error: str = None):
        """Update job status and progress"""
        from datetime import datetime
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()

        updates = ["status = ?", "progress = ?"]
        params = [status, progress]

        if status == 'processing' and message is None:
            updates.append("started_at = ?")
            params.append(datetime.now().isoformat())

        if status in ['completed', 'failed']:
            updates.append("completed_at = ?")
            params.append(datetime.now().isoformat())

        if message is not None:
            updates.append("message = ?")
            params.append(message)

        if error is not None:
            updates.append("error = ?")
            params.append(error)

        params.append(job_id)

        query = f"UPDATE processing_queue SET {', '.join(updates)} WHERE job_id = ?"
        cursor.execute(query, tuple(params))
        conn.commit()
        conn.close()

    def get_job_status(self, job_id: int) -> Optional[dict]:
        """Get current job status and progress"""
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute("""
            SELECT job_id, album_id, job_type, status, progress, total,
                   message, error, created_at, started_at, completed_at
            FROM processing_queue
            WHERE job_id = ?
        """, (job_id,))
        row = cursor.fetchone()
        conn.close()
        if not row:
            return None
        return {
            "job_id": row[0],
            "album_id": row[1],
            "job_type": row[2],
            "status": row[3],
            "progress": row[4],
            "total": row[5],
            "message": row[6],
            "error": row[7],
            "created_at": row[8],
            "started_at": row[9],
            "completed_at": row[10]
        }

    def get_album_jobs(self, album_id: int) -> List[dict]:
        """Get all jobs for an album"""
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute("""
            SELECT job_id, job_type, status, progress, total, message, created_at
            FROM processing_queue
            WHERE album_id = ?
            ORDER BY created_at DESC
        """, (album_id,))
        jobs = []
        for row in cursor.fetchall():
            jobs.append({
                "job_id": row[0],
                "job_type": row[1],
                "status": row[2],
                "progress": row[3],
                "total": row[4],
                "message": row[5],
                "created_at": row[6]
            })
        conn.close()
        return jobs

    # ===== Watch Folder Methods =====

    def add_watch_folder(self, folder_path: str, album_id: int) -> int:
        """Add a folder to watch for new photos"""
        from datetime import datetime
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute("""
            INSERT OR REPLACE INTO watch_folders (folder_path, album_id, created_at)
            VALUES (?, ?, ?)
        """, (folder_path, album_id, datetime.now().isoformat()))
        watch_id = cursor.lastrowid
        conn.commit()
        conn.close()
        return watch_id

    def get_active_watch_folders(self) -> List[dict]:
        """Get all active watch folders"""
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute("""
            SELECT watch_id, folder_path, album_id, last_scan
            FROM watch_folders
            WHERE is_active = 1
        """)
        folders = []
        for row in cursor.fetchall():
            folders.append({
                "watch_id": row[0],
                "folder_path": row[1],
                "album_id": row[2],
                "last_scan": row[3]
            })
        conn.close()
        return folders

    def update_watch_folder_scan_time(self, watch_id: int):
        """Update the last scan time for a watch folder"""
        from datetime import datetime
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute("""
            UPDATE watch_folders SET last_scan = ? WHERE watch_id = ?
        """, (datetime.now().isoformat(), watch_id))
        conn.commit()
        conn.close()

    def deactivate_watch_folder(self, watch_id: int):
        """Deactivate a watch folder"""
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute("""
            UPDATE watch_folders SET is_active = 0 WHERE watch_id = ?
        """, (watch_id,))
        conn.commit()
        conn.close()

    # ===== Video Methods =====

    def add_video(self, photo_id: int, duration: float, fps: float, width: int, height: int,
                  frame_count: int, file_size: int, video_format: str, codec: str,
                  thumbnail_path: str = None, creation_time: str = None) -> int:
        """Add video metadata"""
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute("""
            INSERT OR REPLACE INTO videos (
                photo_id, duration_seconds, fps, width, height, frame_count,
                file_size_bytes, video_format, video_codec, thumbnail_path, creation_time
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (photo_id, duration, fps, width, height, frame_count, file_size, 
              video_format, codec, thumbnail_path, creation_time))
        video_id = cursor.lastrowid
        conn.commit()
        conn.close()
        return video_id

    def add_video_frame(self, video_id: int, frame_path: str, timestamp: float,
                       frame_number: int, face_count: int = 0, is_keyframe: bool = False,
                       quality_score: float = None) -> int:
        """Add extracted video frame"""
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute("""
            INSERT INTO video_frames (
                video_id, frame_path, timestamp_seconds, frame_number,
                face_count, is_keyframe, quality_score
            ) VALUES (?, ?, ?, ?, ?, ?, ?)
        """, (video_id, frame_path, timestamp, frame_number, face_count,
              1 if is_keyframe else 0, quality_score))
        frame_id = cursor.lastrowid
        conn.commit()
        conn.close()
        return frame_id

    def add_video_face(self, video_frame_id: int, bbox: Tuple[int, int, int, int],
                      embedding: np.ndarray, confidence: float, timestamp: float,
                      person_id: Optional[int] = None) -> int:
        """Add face detected in video frame"""
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        embedding_blob = embedding.tobytes()
        cursor.execute("""
            INSERT INTO faces (video_frame_id, person_id, bbox_x, bbox_y, bbox_w, bbox_h, 
                             embedding, confidence, timestamp_seconds)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (video_frame_id, person_id, bbox[0], bbox[1], bbox[2], bbox[3], 
              embedding_blob, confidence, timestamp))
        face_id = cursor.lastrowid
        conn.commit()
        conn.close()
        return face_id

    def get_video_info(self, photo_id: int) -> Optional[dict]:
        """Get video metadata"""
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute("""
            SELECT v.video_id, v.duration_seconds, v.fps, v.width, v.height,
                   v.frame_count, v.file_size_bytes, v.video_format, v.video_codec,
                   v.thumbnail_path, v.creation_time, v.processing_status,
                   v.frames_extracted, v.total_faces_detected, p.file_path
            FROM videos v
            JOIN photos p ON v.photo_id = p.photo_id
            WHERE v.photo_id = ?
        """, (photo_id,))
        row = cursor.fetchone()
        conn.close()
        
        if not row:
            return None
            
        return {
            'video_id': row[0],
            'duration_seconds': row[1],
            'fps': row[2],
            'width': row[3],
            'height': row[4],
            'frame_count': row[5],
            'file_size_bytes': row[6],
            'video_format': row[7],
            'video_codec': row[8],
            'thumbnail_path': row[9],
            'creation_time': row[10],
            'processing_status': row[11],
            'frames_extracted': row[12],
            'total_faces_detected': row[13],
            'file_path': row[14]
        }

    def get_video_frames(self, video_id: int) -> List[dict]:
        """Get all frames for a video"""
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute("""
            SELECT frame_id, frame_path, timestamp_seconds, frame_number,
                   face_count, is_keyframe, quality_score
            FROM video_frames
            WHERE video_id = ?
            ORDER BY timestamp_seconds
        """, (video_id,))
        
        frames = []
        for row in cursor.fetchall():
            frames.append({
                'frame_id': row[0],
                'frame_path': row[1],
                'timestamp_seconds': row[2],
                'frame_number': row[3],
                'face_count': row[4],
                'is_keyframe': bool(row[5]),
                'quality_score': row[6]
            })
        conn.close()
        return frames

    def get_video_timeline_by_person(self, video_id: int, person_id: int) -> List[float]:
        """Get timestamps where a specific person appears in video"""
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute("""
            SELECT DISTINCT f.timestamp_seconds
            FROM faces f
            JOIN video_frames vf ON f.video_frame_id = vf.frame_id
            WHERE vf.video_id = ? AND f.person_id = ?
            ORDER BY f.timestamp_seconds
        """, (video_id, person_id))
        
        timestamps = [row[0] for row in cursor.fetchall()]
        conn.close()
        return timestamps

    def search_videos_by_person(self, person_id: int, album_id: int = None) -> List[dict]:
        """Find all videos containing a specific person"""
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        
        query = """
            SELECT DISTINCT v.video_id, p.file_path, v.thumbnail_path, 
                   v.duration_seconds, COUNT(DISTINCT f.face_id) as face_count,
                   MIN(f.timestamp_seconds) as first_appearance,
                   MAX(f.timestamp_seconds) as last_appearance
            FROM videos v
            JOIN photos p ON v.photo_id = p.photo_id
            JOIN video_frames vf ON v.video_id = vf.video_id
            JOIN faces f ON vf.frame_id = f.video_frame_id
            WHERE f.person_id = ?
        """
        params = [person_id]
        
        if album_id:
            query += " AND p.album_id = ?"
            params.append(album_id)
            
        query += """
            GROUP BY v.video_id
            ORDER BY v.creation_time DESC
        """
        
        cursor.execute(query, params)
        
        videos = []
        for row in cursor.fetchall():
            videos.append({
                'video_id': row[0],
                'file_path': row[1],
                'thumbnail_path': row[2],
                'duration_seconds': row[3],
                'face_count': row[4],
                'first_appearance': row[5],
                'last_appearance': row[6]
            })
        conn.close()
        return videos

    def update_video_processing_status(self, video_id: int, status: str, 
                                     frames_extracted: int = None, faces_detected: int = None):
        """Update video processing status"""
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        
        updates = ["processing_status = ?"]
        params = [status]
        
        if frames_extracted is not None:
            updates.append("frames_extracted = ?")
            params.append(frames_extracted)
            
        if faces_detected is not None:
            updates.append("total_faces_detected = ?")
            params.append(faces_detected)
            
        updates.append("processed_at = CURRENT_TIMESTAMP")
        params.append(video_id)
        
        query = f"UPDATE videos SET {', '.join(updates)} WHERE video_id = ?"
        cursor.execute(query, params)
        conn.commit()
        conn.close()

    def get_album_videos(self, album_id: int, limit: int = 50) -> List[dict]:
        """Get all videos in an album"""
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute("""
            SELECT p.photo_id, p.file_path, v.video_id, v.thumbnail_path,
                   v.duration_seconds, v.fps, v.width, v.height, v.processing_status,
                   v.total_faces_detected, p.timestamp as uploaded_at
            FROM photos p
            JOIN videos v ON p.photo_id = v.photo_id
            WHERE p.album_id = ? AND p.file_type = 'video'
            ORDER BY p.timestamp DESC
            LIMIT ?
        """, (album_id, limit))
        
        videos = []
        for row in cursor.fetchall():
            videos.append({
                'photo_id': row[0],
                'file_path': row[1],
                'video_id': row[2],
                'thumbnail_path': row[3],
                'duration_seconds': row[4],
                'fps': row[5],
                'width': row[6],
                'height': row[7],
                'processing_status': row[8],
                'total_faces_detected': row[9],
                'uploaded_at': row[10]
            })
        conn.close()
        return videos

    def get_video_info_by_id(self, video_id: int) -> Optional[dict]:
        """Get video info by video_id"""
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()
        cursor.execute("""
            SELECT v.video_id, v.duration_seconds, v.fps, v.width, v.height,
                   v.frame_count, v.file_size_bytes, v.video_format, v.video_codec,
                   v.thumbnail_path, v.creation_time, v.processing_status,
                   v.frames_extracted, v.total_faces_detected, p.file_path, p.album_id
            FROM videos v
            JOIN photos p ON v.photo_id = p.photo_id
            WHERE v.video_id = ?
        """, (video_id,))
        row = cursor.fetchone()
        conn.close()
        
        if not row:
            return None
            
        return {
            'video_id': row[0],
            'duration_seconds': row[1],
            'fps': row[2],
            'width': row[3],
            'height': row[4],
            'frame_count': row[5],
            'file_size_bytes': row[6],
            'video_format': row[7],
            'video_codec': row[8],
            'thumbnail_path': row[9],
            'creation_time': row[10],
            'processing_status': row[11],
            'frames_extracted': row[12],
            'total_faces_detected': row[13],
            'file_path': row[14],
            'album_id': row[15]
        }
