# Background Processing System

**Version 1.0** - Autonomous photo processing with job queue and folder watching

---

## Overview

FaceVault now supports **background processing** for photo scanning and face detection. This means:

- ✅ **No more waiting** - Scanning returns immediately
- 🚀 **4-8x faster** - Uses all CPU cores in parallel
- 👀 **Auto-scan** - Watch folders for new photos
- 📊 **Track progress** - Real-time job status updates
- 🔄 **Queue multiple albums** - Process them one by one

---

## Architecture

```
┌──────────────┐
│   Frontend   │
└──────┬───────┘
       │
       ▼
┌──────────────┐         ┌──────────────┐
│  FastAPI     │────────▶│   SQLite     │
│  (main.py)   │         │  (job queue) │
└──────────────┘         └──────┬───────┘
                                │
                                ▼
                         ┌──────────────┐
                         │   Worker     │
                         │  (worker.py) │
                         └──────────────┘
                                │
                                ▼
                         [Multi-core processing]
```

---

## Components

### 1. Job Queue (SQLite)

New `processing_queue` table tracks all processing jobs:

| Column | Type | Description |
|--------|------|-------------|
| job_id | INT | Unique job identifier |
| album_id | INT | Album being processed |
| job_type | TEXT | 'scan', 'recluster', etc. |
| status | TEXT | 'pending', 'processing', 'completed', 'failed' |
| progress | INT | Current progress (0-total) |
| total | INT | Total items to process |
| message | TEXT | Current status message |
| error | TEXT | Error message if failed |
| created_at | DATETIME | When job was queued |
| started_at | DATETIME | When processing started |
| completed_at | DATETIME | When processing finished |

### 2. Background Worker (`worker.py`)

Continuously runs and:

- Polls database for pending jobs every 5 seconds
- Processes images in parallel using all CPU cores - 1
- Updates progress in database in real-time
- Handles clustering and search index rebuilding

**Start worker:**

```bash
cd backend
python worker.py
```

**Worker output:**

```
🚀 FaceVault Background Worker Starting...
👷 Using 7 parallel workers (CPU cores: 8)
✅ Worker ready and waiting for jobs...

📁 Processing job 1 for album 5
🔍 Scanning folder: C:\Photos\Vacation
📸 Found 342 images
🔄 Processing images with 7 workers...
📊 Progress: 100/342 (29%) - 147 faces
📊 Progress: 200/342 (58%) - 294 faces
📊 Progress: 342/342 (100%) - 487 faces
✅ Completed processing 342 images
👤 Detected 487 faces total
🧠 Clustering faces...
👥 Found 12 unique people (plus 3 unidentified faces)
🔍 Rebuilding search index...
✨ Job 1 completed successfully!
```

### 3. Folder Watcher (`watcher.py`)

Monitors folders for new photos and auto-queues processing:

- Uses `watchdog` library for filesystem events
- Detects new images in real-time
- Debounces bulk operations (5-second delay)
- Only processes supported formats (.jpg, .png, .webp)

**Start watcher:**

```bash
cd backend
python watcher.py
```

**Watcher output:**

```
👁️  FaceVault Folder Watcher Starting...
👀 Watching folder: C:\Photos\Vacation (Album 5)
✅ Currently watching 1 folder(s)

📸 New image detected: IMG_1234.jpg
✅ Queued processing job 2 for album 5
```

---

## API Changes

### Old Behavior (v0.1.0)

```
POST /scan → [BLOCKS for minutes] → SSE stream → completion
```

### New Behavior (v1.0.0)

```
POST /scan → [Returns immediately] → Returns job_id
GET  /job/{job_id} → Poll for progress
```

---

## New API Endpoints

### Scan Album (Modified)

```http
POST /scan
Content-Type: application/json

{
  "folder_path": "C:\\Photos\\Vacation",
  "album_name": "Summer 2024"
}

Response:
{
  "success": true,
  "album_id": 5,
  "album_name": "Summer 2024",
  "job_id": 1,
  "message": "Scan job queued. Use the job_id to track progress."
}
```

### Get Job Status

```http
GET /job/1

Response:
{
  "job_id": 1,
  "album_id": 5,
  "job_type": "scan",
  "status": "processing",
  "progress": 150,
  "total": 342,
  "message": "Processed 150/342 images, 221 faces detected",
  "error": null,
  "created_at": "2024-03-19T10:00:00",
  "started_at": "2024-03-19T10:00:05",
  "completed_at": null
}
```

### Get Album Jobs

```http
GET /album/5/jobs

Response:
{
  "jobs": [
    {
      "job_id": 2,
      "job_type": "scan",
      "status": "completed",
      "progress": 50,
      "total": 50,
      "message": "Completed! Processed 50 images...",
      "created_at": "2024-03-19T11:00:00"
    },
    {
      "job_id": 1,
      "job_type": "scan",
      "status": "completed",
      "progress": 342,
      "total": 342,
      "message": "Completed! Processed 342 images...",
      "created_at": "2024-03-19T10:00:00"
    }
  ]
}
```

### Enable Folder Watching

```http
POST /album/5/watch

Response:
{
  "success": true,
  "watch_id": 1,
  "message": "Folder watching enabled. New photos will be automatically processed."
}
```

### Get Watch Folders

```http
GET /watch-folders

Response:
{
  "watch_folders": [
    {
      "watch_id": 1,
      "folder_path": "C:\\Photos\\Vacation",
      "album_id": 5,
      "last_scan": "2024-03-19T12:00:00"
    }
  ]
}
```

### Disable Folder Watching

```http
DELETE /watch-folder/1

Response:
{
  "success": true,
  "message": "Watch folder deactivated"
}
```

---

## Setup

### 1. Install Dependencies

```bash
cd backend
pip install -r requirements.txt
```

This adds `watchdog==5.0.3` for folder monitoring.

### 2. Database Migration

The job queue tables are created automatically on first run. Just restart your FastAPI server:

```bash
uvicorn main:app --reload
```

You'll see:

```
✓ Cleaned up 0 expired sessions
⚠ No faces in database yet. Search index is empty.
```

### 3. Start Background Services

**Option A - All Services Together (Recommended):**

```bash
cd backend
python start.py
```

This starts:

- FastAPI server on port 8000
- Background worker
- Folder watcher

**Options:**

```bash
# Disable folder watcher
python start.py --no-watcher

# Custom host and port
python start.py --host 192.168.1.42 --port 8080

# Help
python start.py --help
```

Press `Ctrl+C` to stop all services.

---

**Option B - Individual Services (For Development):**

Open **three terminals**:

**Terminal 1 - API Server:**

```bash
cd backend
uvicorn main:app --reload
```

**Terminal 2 - Worker:**

```bash
cd backend
python worker.py
```

**Terminal 3 - Watcher (optional):**

```bash
cd backend
python watcher.py
```

### 4. Production Deployment

Use a process manager like **supervisord** or **systemd**:

```ini
# supervisord.conf
[program:facevault-api]
command=uvicorn main:app --host 0.0.0.0 --port 8000
directory=/path/to/backend
autostart=true
autorestart=true

[program:facevault-worker]
command=python worker.py
directory=/path/to/backend
autostart=true
autorestart=true

[program:facevault-watcher]
command=python watcher.py
directory=/path/to/backend
autostart=true
autorestart=true
```

---

## Performance

### Before (v0.1.0)

- Sequential processing: 1 image at a time
- **Speed**: ~0.5-1 s/image on CPU
- **1000 images**: ~15-30 minutes
- UI blocked during scan

### After (v1.0.0)

- Parallel processing: 7 images simultaneously (8-core CPU)
- **Speed**: ~0.07-0.15 s/image (7x faster)
- **1000 images**: ~2-5 minutes
- UI remains responsive

---

## Frontend Integration

Update your frontend to poll for job status:

```typescript
// After calling POST /scan
const response = await axios.post('/scan', { folder_path, album_name });
const jobId = response.data.job_id;

// Poll for progress
const interval = setInterval(async () => {
  const status = await axios.get(`/job/${jobId}`);

  if (status.data.status === 'completed') {
    clearInterval(interval);
    // Refresh album
  } else if (status.data.status === 'failed') {
    clearInterval(interval);
    // Show error
  } else {
    // Update progress UI
    const progress = (status.data.progress / status.data.total) * 100;
    updateProgressBar(progress);
  }
}, 2000); // Poll every 2 seconds
```

---

## Troubleshooting

### Worker not picking up jobs

Check that:

1. Worker is running: `python worker.py`
2. Database path is correct (check `database.py`)
3. No errors in worker output

### Watcher not detecting new files

Requirements:

- `watchdog` installed: `pip install watchdog`
- Folder exists and is readable
- Watch folder added via API: `POST /album/{id}/watch`
- Watcher service running: `python watcher.py`

### Jobs stuck in "processing"

If worker crashes mid-job, restart it. The job will stay in "processing" state. Future enhancement: add job timeout and retry logic.

---

## Future Enhancements

- [ ] Job retry on failure
- [ ] Job timeout detection
- [ ] Batch multiple images into one job (watcher)
- [ ] Priority queue for interactive vs background jobs
- [ ] WebSocket for real-time progress updates
- [ ] GPU workerpools
- [ ] Distributed workers across multiple machines

---

## Summary

You now have:

- ✅ Non-blocking photo scans
- ✅ Multi-core parallel processing (4-8x speedup)
- ✅ Auto-scanning of watched folders
- ✅ Real-time progress tracking
- ✅ Queue multiple albums

**Next Steps:**

1. Update frontend to use new job-based API
2. Start worker process on server
3. (Optional) Enable folder watching for auto-processing
