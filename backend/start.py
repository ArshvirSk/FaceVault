"""
Unified launcher for all FaceVault backend services.
Starts FastAPI server, background worker, and folder watcher together.

Usage:
    python start.py [--no-watcher] [--host HOST] [--port PORT]

Options:
    --no-watcher    Disable folder watcher service
    --host HOST     API server host (default: 0.0.0.0)
    --port PORT     API server port (default: 8000)
"""

import sys
import subprocess
import signal
import time
import argparse
from multiprocessing import Process

# List of running processes
processes = []


def run_api_server(host="0.0.0.0", port=8000):
    """Run the FastAPI server"""
    print(f"🌐 Starting FastAPI server on {host}:{port}...")
    subprocess.run([
        sys.executable, "-m", "uvicorn",
        "main:app",
        "--host", host,
        "--port", str(port),
        "--reload"
    ])


def run_worker():
    """Run the background worker"""
    print("👷 Starting background worker...")
    subprocess.run([sys.executable, "worker.py"])


def run_watcher():
    """Run the folder watcher"""
    print("👁️  Starting folder watcher...")
    subprocess.run([sys.executable, "watcher.py"])


def signal_handler(sig, frame):
    """Handle Ctrl+C gracefully"""
    print("\n\n🛑 Shutting down all services...")

    for process in processes:
        if process.is_alive():
            process.terminate()

    # Wait for processes to terminate
    time.sleep(1)

    for process in processes:
        if process.is_alive():
            process.kill()

    print("👋 All services stopped.")
    sys.exit(0)


def main():
    """Start all services"""
    # Parse command-line arguments
    parser = argparse.ArgumentParser(description="FaceVault Backend Services")
    parser.add_argument("--no-watcher", action="store_true",
                        help="Disable folder watcher service")
    parser.add_argument("--host", default="0.0.0.0",
                        help="API server host (default: 0.0.0.0)")
    parser.add_argument("--port", type=int, default=8000,
                        help="API server port (default: 8000)")

    args = parser.parse_args()

    print("=" * 60)
    print("🚀 FaceVault Backend Services")
    print("=" * 60)
    print()

    # Check if watcher should be disabled
    enable_watcher = not args.no_watcher

    # Create processes
    api_process = Process(
        target=run_api_server,
        args=(args.host, args.port),
        name="FastAPI"
    )
    worker_process = Process(target=run_worker, name="Worker")

    processes.append(api_process)
    processes.append(worker_process)

    if enable_watcher:
        watcher_process = Process(target=run_watcher, name="Watcher")
        processes.append(watcher_process)

    # Register signal handler for Ctrl+C
    signal.signal(signal.SIGINT, signal_handler)
    signal.signal(signal.SIGTERM, signal_handler)

    # Start all processes
    print("Starting services...\n")

    api_process.start()
    time.sleep(2)  # Give API server time to start

    worker_process.start()
    time.sleep(1)

    if enable_watcher:
        watcher_process.start()
        time.sleep(1)
        print("\n✅ All services started!")
        print(f"   • FastAPI Server: http://{args.host}:{args.port}")
        print(f"   • API Docs: http://{args.host}:{args.port}/docs")
        print("   • Background Worker: Running")
        print("   • Folder Watcher: Running")
    else:
        print("\n✅ Services started (watcher disabled)!")
        print(f"   • FastAPI Server: http://{args.host}:{args.port}")
        print(f"   • API Docs: http://{args.host}:{args.port}/docs")
        print("   • Background Worker: Running")

    print("\nPress Ctrl+C to stop all services\n")
    print("=" * 60)

    # Keep main process alive
    try:
        while True:
            # Check if any process died unexpectedly
            for process in processes:
                if not process.is_alive():
                    print(f"\n⚠️  {process.name} stopped unexpectedly!")
                    signal_handler(None, None)
            time.sleep(5)
    except KeyboardInterrupt:
        signal_handler(None, None)


if __name__ == "__main__":
    main()
