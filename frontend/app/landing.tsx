"use client";

import Link from "next/link";
import { useState } from "react";

const GITHUB_PATH =
  "M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z";
const LINKEDIN_PATH =
  "M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 01-2.063-2.065 2.064 2.064 0 112.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z";

const HERO_FACES = [
  {
    id: "arjun",
    name: "Arjun Mehta",
    short: "Arjun",
    conf: "99%",
    photos: "4 photos",
    avatar: "/preview/arjun.jpg",
    box: { left: "20.8%", top: "28.5%", width: "10.4%", height: "17.2%" },
  },
  {
    id: "priya",
    name: "Priya Sharma",
    short: "Priya",
    conf: "98%",
    photos: "4 photos",
    avatar: "/preview/priya.jpg",
    box: { left: "38.1%", top: "34.3%", width: "9.4%", height: "15.6%" },
  },
  {
    id: "rohan",
    name: "Rohan Nair",
    short: "Rohan",
    conf: "99%",
    photos: "4 photos",
    avatar: "/preview/rohan.jpg",
    box: { left: "56.2%", top: "29.4%", width: "9.9%", height: "16.4%" },
  },
  {
    id: "maya",
    name: "Maya Patel",
    short: "Maya",
    conf: "97%",
    photos: "3 photos",
    avatar: "/preview/maya.jpg",
    box: { left: "74.5%", top: "33.8%", width: "9.9%", height: "16.4%" },
  },
];

const PIPELINE_STEPS = [
  {
    step: "01",
    title: "Folder Scan & Dedup",
    tag: "scanner.py · watchdog",
    headline: "Zero-duplicate ingestion across local directories",
    summary:
      "Recursively indexes photos and videos on your machine with SHA-256 content hashing, EXIF timestamp extraction, and optional real-time folder watching.",
    specs: ["SHA-256 deduplication", "EXIF DateTimeOriginal", "Watchdog auto-scan", "Multi-core worker queue"],
    previewTitle: "Scan Job #14 — Design Summit 2026",
    previewLines: [
      "✓ Scanned 142 files · 0 duplicates skipped",
      "✓ Extracted EXIF metadata (Nov 14–15, 2026)",
      "✓ Dispatched to background worker pool",
    ],
  },
  {
    step: "02",
    title: "Face Detection & Vectors",
    tag: "InsightFace buffalo_l · ONNX",
    headline: "RetinaFace bounding boxes + 512-D ArcFace embeddings",
    summary:
      "Every photo is analyzed on-device using InsightFace buffalo_l over ONNX Runtime, locating every face and encoding identity into a normalized 512-dimensional vector.",
    specs: ["RetinaFace 640×640", "ArcFace 512-D vector", "ONNX Runtime CPU/GPU", "Video 1-FPS sampling"],
    previewTitle: "Embedding Extractor — buffalo_l",
    previewLines: [
      "• Face #1 bbox=[266, 274, 92, 122] conf=0.99",
      "• Vector=[0.041, -0.182, 0.219, ... 512 dims]",
      "• Stored in SQLite faces table",
    ],
  },
  {
    step: "03",
    title: "HDBSCAN Auto-Clustering",
    tag: "cluster.py · Auto-Merge",
    headline: "Automatic person grouping with zero manual tagging",
    summary:
      "Density-based HDBSCAN groups similar embeddings into named people, handles outlier noise gracefully, and lets you tune merge thresholds or combine clusters in one click.",
    specs: ["HDBSCAN density clustering", "Live similarity slider", "One-click manual merge", "Personalized 'Yours' tab"],
    previewTitle: "Cluster Summary — 6 People Found",
    previewLines: [
      "✓ Arjun Mehta — 4 photos (profile matched)",
      "✓ Priya Sharma — 4 photos · Rohan Nair — 4 photos",
      "✓ Maya Patel — 3 photos · Elena Vance · Marcus Cole",
    ],
  },
  {
    step: "04",
    title: "Sub-100ms FAISS Search",
    tag: "FAISS IndexFlatL2 · L2 Norm",
    headline: "Instant cross-album search & private sharing",
    summary:
      "Query any face against tens of thousands of L2-normalized embeddings in milliseconds, or share albums via QR code with Privacy Mode enforced per member.",
    specs: ["<100 ms FAISS query", "L2-normalized similarity", "QR & tokenized invites", "Per-member Privacy Mode"],
    previewTitle: "FAISS Query — 14.2 ms",
    previewLines: [
      "★ 100% match — Design Summit 2026 (Arjun Mehta)",
      "★ 100% match — Studio Portraits (Arjun Mehta)",
      "★  94% match — Startup Meetup (Arjun Mehta)",
    ],
  },
];

export default function LandingPage() {
  const [activeFace, setActiveFace] = useState<string>("arjun");
  const [activeStage, setActiveStage] = useState<number>(0);
  const currentStage = PIPELINE_STEPS[activeStage];

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 overflow-x-hidden selection:bg-zinc-900 selection:text-white">
      {/* ── Floating Frosted Glass Navbar ─────────────────────────────────── */}
      <div className="sticky top-4 z-50 px-4 sm:px-6 lg:px-8">
        <nav className="max-w-6xl mx-auto bg-white/85 backdrop-blur-xl border border-zinc-200/90 shadow-sm rounded-2xl px-4 sm:px-6 h-14 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <img
              src="/logo-black.png"
              alt="FaceVault"
              className="w-7 h-7 object-contain"
            />
            <span className="text-lg font-bold tracking-tight text-zinc-900">
              FaceVault
            </span>
          </Link>

          <div className="hidden md:flex items-center gap-7">
            <a
              href="#features"
              className="text-sm font-medium text-zinc-600 hover:text-zinc-900 transition-colors"
            >
              Capabilities
            </a>
            <a
              href="#how-it-works"
              className="text-sm font-medium text-zinc-600 hover:text-zinc-900 transition-colors"
            >
              AI Pipeline
            </a>
            <a
              href="https://github.com/ArshvirSk/FaceVault"
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm font-medium text-zinc-600 hover:text-zinc-900 transition-colors flex items-center gap-1.5"
            >
              <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                <path d={GITHUB_PATH} />
              </svg>
              GitHub
            </a>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              href="/auth/login"
              className="hidden sm:inline-flex px-3 py-1.5 text-sm text-zinc-600 hover:text-zinc-900 transition-colors font-medium"
            >
              Sign in
            </Link>
            <Link
              href="/dashboard"
              className="px-4 py-2 bg-zinc-900 hover:bg-zinc-800 text-white text-sm rounded-xl transition-all font-semibold shadow-sm"
            >
              Launch App
            </Link>
          </div>
        </nav>
      </div>

      {/* ── Split Hero with Interactive Glassmorphic Bento Stage ─────────── */}
      <section className="relative pt-10 pb-20 lg:pt-14 lg:pb-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center">
            {/* Left Copy Column */}
            <div className="lg:col-span-5 text-left">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/90 backdrop-blur-md border border-zinc-200 text-xs text-zinc-700 font-semibold mb-6 shadow-xs">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                100% On-Device AI · MIT Open Source
              </div>

              <h1 className="text-4xl sm:text-5xl xl:text-[54px] font-bold tracking-[-0.03em] text-zinc-900 mb-5 leading-[1.06]">
                Private Photo Intelligence,{" "}
                <span className="text-zinc-500">Zero Cloud.</span>
              </h1>

              <p className="text-base sm:text-lg text-zinc-600 mb-7 leading-relaxed max-w-lg">
                Detect faces with RetinaFace, cluster people automatically with
                HDBSCAN, and search your entire library in under 100 ms—without
                a single photo leaving your machine.
              </p>

              <div className="flex flex-wrap gap-3 mb-8">
                <Link
                  href="/dashboard"
                  className="inline-flex items-center gap-2 px-6 py-3.5 bg-zinc-900 hover:bg-zinc-800 text-white rounded-2xl font-semibold text-sm sm:text-base shadow-sm transition-all hover:-translate-y-0.5"
                >
                  Open Photo Vault
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" />
                  </svg>
                </Link>
                <a
                  href="https://github.com/ArshvirSk/FaceVault"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-6 py-3.5 bg-white/90 backdrop-blur-md hover:bg-white text-zinc-800 rounded-2xl font-semibold text-sm sm:text-base border border-zinc-200 hover:border-zinc-300 shadow-xs transition-all hover:-translate-y-0.5"
                >
                  <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                    <path d={GITHUB_PATH} />
                  </svg>
                  View Source
                </a>
              </div>

              {/* Glass Micro-Metrics Strip */}
              <div className="grid grid-cols-3 gap-3 p-3.5 rounded-2xl bg-white/85 backdrop-blur-xl border border-zinc-200 shadow-xs max-w-md">
                <div>
                  <div className="text-lg font-bold text-zinc-900">100%</div>
                  <div className="text-[11px] font-medium text-zinc-500">Local Inference</div>
                </div>
                <div className="border-l border-zinc-200 pl-3">
                  <div className="text-lg font-bold text-zinc-900">&lt;100ms</div>
                  <div className="text-[11px] font-medium text-zinc-500">FAISS L2 Search</div>
                </div>
                <div className="border-l border-zinc-200 pl-3">
                  <div className="text-lg font-bold text-zinc-900">512-D</div>
                  <div className="text-[11px] font-medium text-zinc-500">ArcFace Vectors</div>
                </div>
              </div>
            </div>

            {/* Right Interactive Glassmorphic Bento Stage */}
            <div className="lg:col-span-7 relative">
              {/* Floating Top-Right Telemetry Pill */}
              <div className="hidden sm:flex items-center gap-2.5 absolute -top-4 right-4 z-20 px-4 py-2 rounded-2xl bg-white/90 backdrop-blur-xl border border-zinc-200 shadow-lg shadow-zinc-950/[0.06]">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span className="text-xs font-semibold text-zinc-800">FAISS Index Ready</span>
                <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-zinc-100 text-zinc-800 font-semibold border border-zinc-200">
                  14 ms
                </span>
              </div>

              {/* Outer Glass Frame */}
              <div className="relative bg-white/80 backdrop-blur-2xl border border-zinc-200/90 rounded-[28px] p-3.5 sm:p-4 shadow-xl shadow-zinc-950/[0.06]">
                {/* Inner Top Bar */}
                <div className="flex items-center justify-between px-2 pb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="flex gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-zinc-300" />
                      <span className="w-2.5 h-2.5 rounded-full bg-zinc-300" />
                      <span className="w-2.5 h-2.5 rounded-full bg-zinc-300" />
                    </div>
                    <span className="text-xs font-semibold text-zinc-800">
                      Design Summit 2026
                    </span>
                    <span className="hidden sm:inline-block text-[11px] px-2.5 py-0.5 rounded-full bg-zinc-100 text-zinc-700 font-medium border border-zinc-200">
                      4 faces detected
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-zinc-700 bg-zinc-100 px-2.5 py-1 rounded-full border border-zinc-200">
                    <svg className="w-3 h-3 text-zinc-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                    </svg>
                    On-Device
                  </span>
                </div>

                {/* Group Photo with Live RetinaFace Bounding Boxes */}
                <div className="relative aspect-[4/3] w-full rounded-2xl overflow-hidden border border-zinc-200 bg-zinc-100">
                  <img
                    src="/preview/group.jpg"
                    alt="Detected team faces in FaceVault"
                    className="w-full h-full object-cover"
                  />

                  {HERO_FACES.map((face) => {
                    const isSelected = activeFace === face.id;
                    return (
                      <button
                        key={face.id}
                        type="button"
                        onClick={() => setActiveFace(face.id)}
                        onMouseEnter={() => setActiveFace(face.id)}
                        style={{
                          left: face.box.left,
                          top: face.box.top,
                          width: face.box.width,
                          height: face.box.height,
                        }}
                        className={`absolute rounded-xl transition-all duration-200 cursor-pointer ${
                          isSelected
                            ? "border-2 border-white ring-2 ring-zinc-900/60 bg-white/10 scale-105 z-10"
                            : "border-2 border-white/80 hover:border-white bg-transparent"
                        }`}
                        aria-label={`Highlight ${face.name}`}
                      >
                        <span
                          className={`absolute -top-7 left-1/2 -translate-x-1/2 whitespace-nowrap px-2 py-0.5 rounded-full text-[10px] font-semibold backdrop-blur-md shadow-sm transition-all ${
                            isSelected
                              ? "bg-zinc-900 text-white scale-105"
                              : "bg-white/90 text-zinc-900 border border-zinc-200"
                          }`}
                        >
                          {face.short} · {face.conf}
                        </span>
                      </button>
                    );
                  })}

                  {/* Bottom-Left Overlay Caption */}
                  <div className="absolute bottom-3 left-3 px-3 py-1.5 rounded-xl bg-zinc-950/75 backdrop-blur-md text-white text-[11px] font-medium border border-white/15">
                    Click any face to inspect cluster
                  </div>
                </div>

                {/* Bottom Glass Bento Cluster Dock */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-3">
                  {HERO_FACES.map((face) => {
                    const isSelected = activeFace === face.id;
                    return (
                      <button
                        key={face.id}
                        type="button"
                        onClick={() => setActiveFace(face.id)}
                        className={`flex items-center gap-2.5 p-2 rounded-2xl text-left transition-all cursor-pointer ${
                          isSelected
                            ? "bg-white shadow-sm ring-2 ring-zinc-900"
                            : "bg-zinc-100/80 hover:bg-white border border-zinc-200/80"
                        }`}
                      >
                        <img
                          src={face.avatar}
                          alt={face.name}
                          className="w-10 h-10 rounded-xl object-cover flex-shrink-0 bg-zinc-200"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-zinc-900 truncate">
                            {face.name}
                          </div>
                          <div className="text-[11px] text-zinc-500 font-medium">
                            {face.photos}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Rounded Glassmorphic Bento Grid (#features) ───────────────────── */}
      <section id="features" className="relative py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-12">
            <div>
              <span className="inline-block px-3.5 py-1 text-xs font-semibold text-zinc-700 bg-white border border-zinc-200 rounded-full uppercase tracking-wider mb-3 shadow-xs">
                Core Capabilities
              </span>
              <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-zinc-900">
                Engineered for privacy, speed, and scale
              </h2>
            </div>
            <p className="text-sm sm:text-base text-zinc-600 max-w-md">
              A complete local computer-vision stack wrapped in a responsive
              Next.js 15 interface.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
            {/* Bento 1: Detection & Embedding (7 cols) */}
            <div className="md:col-span-7 bg-white/85 backdrop-blur-xl rounded-[28px] border border-zinc-200 p-7 shadow-sm hover:shadow-md transition-all flex flex-col justify-between">
              <div>
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-zinc-100 text-zinc-700 text-xs font-semibold border border-zinc-200 mb-4">
                  RetinaFace + ArcFace
                </div>
                <h3 className="text-2xl font-bold tracking-tight text-zinc-900 mb-2">
                  512-Dimensional Face Recognition
                </h3>
                <p className="text-sm text-zinc-600 leading-relaxed max-w-xl mb-6">
                  InsightFace <code className="text-zinc-900 font-semibold">buffalo_l</code> extracts
                  normalized 512-D facial embeddings over ONNX Runtime, handling
                  lighting, angles, and group shots effortlessly.
                </p>
              </div>

              {/* Mini Pipeline Bento Graphic */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-2xl bg-zinc-100/80 border border-zinc-200">
                <div className="bg-white rounded-xl p-3 border border-zinc-200/80 shadow-xs flex items-center gap-3">
                  <img src="/preview/priya.jpg" alt="Input face" className="w-10 h-10 rounded-lg object-cover" />
                  <div>
                    <div className="text-xs font-semibold text-zinc-900">1. Crop</div>
                    <div className="text-[11px] text-zinc-500">RetinaFace box</div>
                  </div>
                </div>
                <div className="bg-white rounded-xl p-3 border border-zinc-200/80 shadow-xs">
                  <div className="text-xs font-semibold text-zinc-900 mb-1">2. 512-D Vector</div>
                  <div className="font-mono text-[10px] text-zinc-700 bg-zinc-100 px-2 py-1 rounded-md truncate">
                    [0.14, -0.82, 0.39, …]
                  </div>
                </div>
                <div className="bg-white rounded-xl p-3 border border-zinc-200/80 shadow-xs flex items-center justify-between">
                  <div>
                    <div className="text-xs font-semibold text-zinc-900">3. Cluster</div>
                    <div className="text-[11px] text-zinc-500 font-medium">Priya · 4 photos</div>
                  </div>
                  <span className="w-7 h-7 rounded-full bg-zinc-900 text-white text-xs font-bold flex items-center justify-center">
                    ✓
                  </span>
                </div>
              </div>
            </div>

            {/* Bento 2: Zero-Cloud Privacy (5 cols — High-Contrast Solid Dark Zinc) */}
            <div className="md:col-span-5 bg-zinc-900 text-white rounded-[28px] border border-zinc-800 p-7 shadow-lg flex flex-col justify-between">
              <div>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-xs font-semibold text-zinc-200 mb-4">
                  Zero Cloud · 100% Local
                </span>
                <h3 className="text-2xl font-bold tracking-tight mb-2">
                  Your photos never leave your hardware
                </h3>
                <p className="text-sm text-zinc-300 leading-relaxed mb-6">
                  No external API calls, no third-party telemetry, and bcrypt-hashed
                  local accounts with persistent SQLite sessions.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {[
                  { label: "Cloud Uploads", val: "0 KB" },
                  { label: "External APIs", val: "None" },
                  { label: "Password Hash", val: "Bcrypt" },
                  { label: "Privacy Mode", val: "Per-User" },
                ].map((stat) => (
                  <div key={stat.label} className="bg-zinc-800/90 border border-zinc-700/80 rounded-xl p-3">
                    <div className="text-sm font-bold text-white">{stat.val}</div>
                    <div className="text-[11px] text-zinc-400">{stat.label}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Bento 3: Sub-100ms FAISS Face Search (4 cols) */}
            <div className="md:col-span-4 bg-white/85 backdrop-blur-xl rounded-[28px] border border-zinc-200 p-6 shadow-sm hover:shadow-md transition-all flex flex-col justify-between">
              <div>
                <h3 className="text-lg font-bold text-zinc-900 mb-1.5">Sub-100ms Face Search</h3>
                <p className="text-sm text-zinc-600 mb-5">
                  Upload any photo and query L2-normalized FAISS vectors across every album.
                </p>
              </div>
              <div className="space-y-2">
                {[
                  { album: "Design Summit 2026", score: "100%", img: "/preview/arjun.jpg" },
                  { album: "Studio Portraits", score: "98%", img: "/preview/arjun.jpg" },
                  { album: "Startup Meetup", score: "94%", img: "/preview/arjun.jpg" },
                ].map((m, idx) => (
                  <div key={idx} className="flex items-center justify-between p-2.5 rounded-xl bg-zinc-50 border border-zinc-200/80">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img src={m.img} alt={m.album} className="w-8 h-8 rounded-lg object-cover" />
                      <span className="text-xs font-medium text-zinc-800 truncate">{m.album}</span>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-zinc-900 text-white text-[11px] font-semibold">
                      {m.score}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Bento 4: HDBSCAN & Smart Merge (4 cols) */}
            <div className="md:col-span-4 bg-white/85 backdrop-blur-xl rounded-[28px] border border-zinc-200 p-6 shadow-sm hover:shadow-md transition-all flex flex-col justify-between">
              <div>
                <h3 className="text-lg font-bold text-zinc-900 mb-1.5">HDBSCAN &amp; Auto-Merge</h3>
                <p className="text-sm text-zinc-600 mb-5">
                  Automatic density clustering with a live similarity threshold slider and manual merge.
                </p>
              </div>
              <div className="p-4 rounded-2xl bg-zinc-50 border border-zinc-200/80 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-zinc-700">Similarity Threshold</span>
                  <span className="px-2.5 py-0.5 rounded-full bg-white text-zinc-800 font-semibold border border-zinc-200">
                    0.50 · Balanced
                  </span>
                </div>
                <div className="h-2 rounded-full bg-zinc-200 overflow-hidden">
                  <div className="h-full w-1/2 rounded-full bg-zinc-900" />
                </div>
                <div className="flex items-center justify-between pt-1">
                  <div className="flex -space-x-2">
                    <img src="/preview/rohan.jpg" alt="Rohan" className="w-7 h-7 rounded-full object-cover ring-2 ring-white" />
                    <img src="/preview/elena.jpg" alt="Elena" className="w-7 h-7 rounded-full object-cover ring-2 ring-white" />
                    <img src="/preview/maya.jpg" alt="Maya" className="w-7 h-7 rounded-full object-cover ring-2 ring-white" />
                  </div>
                  <span className="text-[11px] font-semibold text-zinc-700">Auto-merged duplicates</span>
                </div>
              </div>
            </div>

            {/* Bento 5: Collaborative Sharing & QR Invites (4 cols) */}
            <div className="md:col-span-4 bg-white/85 backdrop-blur-xl rounded-[28px] border border-zinc-200 p-6 shadow-sm hover:shadow-md transition-all flex flex-col justify-between">
              <div>
                <h3 className="text-lg font-bold text-zinc-900 mb-1.5">QR &amp; Privacy Mode</h3>
                <p className="text-sm text-zinc-600 mb-5">
                  Share albums over Wi-Fi with expiring invite tokens, QR codes, and per-person access control.
                </p>
              </div>
              <div className="p-4 rounded-2xl bg-zinc-50 border border-zinc-200/80 flex items-center justify-between gap-3">
                <div className="space-y-1.5">
                  <span className="inline-block px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-semibold">
                    Active Invite
                  </span>
                  <div className="text-xs font-semibold text-zinc-900">Partial Access</div>
                  <div className="text-[11px] text-zinc-500">Guests only see their own face</div>
                </div>
                <div className="w-14 h-14 rounded-xl bg-white border border-zinc-200 p-2 flex items-center justify-center shadow-xs flex-shrink-0">
                  <svg className="w-full h-full text-zinc-900" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M3 3h8v8H3V3zm2 2v4h4V5H5zm8-2h8v8h-8V3zm2 2v4h4V5h-4zM3 13h8v8H3v-8zm2 2v4h4v-4H5zm10 0h2v2h-2v-2zm4 0h2v2h-2v-2zm-4 4h2v2h-2v-2zm4 2v-2h2v2h-2zm-2-2h2v2h-2v-2z" />
                  </svg>
                </div>
              </div>
            </div>

            {/* Bento 6: Video Intelligence & Autonomous Workers (12 cols) */}
            <div className="md:col-span-12 bg-white/85 backdrop-blur-xl rounded-[28px] border border-zinc-200 p-6 sm:p-7 shadow-sm hover:shadow-md transition-all">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                <div className="lg:col-span-5">
                  <span className="inline-block px-3 py-1 rounded-full bg-zinc-100 text-zinc-700 border border-zinc-200 text-xs font-semibold mb-3">
                    Video Memory Vault + Async Workers
                  </span>
                  <h3 className="text-xl font-bold text-zinc-900 mb-2">
                    Built for photos, videos, and multi-core libraries
                  </h3>
                  <p className="text-sm text-zinc-600 leading-relaxed">
                    Autonomous background workers, real-time <code className="text-zinc-900 font-medium">watchdog</code> folder
                    sync, disk-cached thumbnails, and temporal video face tracking.
                  </p>
                </div>
                <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { title: "81 Routes", sub: "FastAPI + SSE" },
                    { title: "Video AI", sub: "1-FPS & Moments" },
                    { title: "Auto-Watch", sub: "Live Folder Sync" },
                    { title: "ZIP Export", sub: "1-Click Download" },
                  ].map((item) => (
                    <div
                      key={item.title}
                      className="p-4 rounded-2xl bg-zinc-50 border border-zinc-200/80 text-center"
                    >
                      <div className="text-sm font-bold text-zinc-900">{item.title}</div>
                      <div className="text-[11px] text-zinc-500 mt-0.5">{item.sub}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Interactive 4-Stage Pipeline Showcase (#how-it-works) ────────── */}
      <section id="how-it-works" className="relative py-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <span className="inline-block px-3.5 py-1 text-xs font-semibold text-zinc-700 bg-white border border-zinc-200 rounded-full uppercase tracking-wider mb-3 shadow-xs">
              AI Architecture
            </span>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-zinc-900">
              From raw folder to searchable vault
            </h2>
          </div>

          <div className="bg-white/85 backdrop-blur-2xl rounded-[28px] border border-zinc-200 p-5 sm:p-8 shadow-sm">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 mb-8">
              {PIPELINE_STEPS.map((st, idx) => {
                const active = activeStage === idx;
                return (
                  <button
                    key={st.step}
                    type="button"
                    onClick={() => setActiveStage(idx)}
                    className={`p-3.5 rounded-2xl text-left transition-all cursor-pointer border ${
                      active
                        ? "bg-zinc-900 text-white border-zinc-900 shadow-sm"
                        : "bg-zinc-50 hover:bg-zinc-100 text-zinc-700 border-zinc-200"
                    }`}
                  >
                    <div className={`text-[11px] font-mono font-semibold mb-1 ${active ? "text-zinc-300" : "text-zinc-500"}`}>
                      STEP {st.step}
                    </div>
                    <div className="text-sm font-semibold truncate">{st.title}</div>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
              <div className="lg:col-span-6 space-y-4">
                <span className="inline-block px-3 py-1 rounded-full bg-zinc-100 text-zinc-700 border border-zinc-200 text-xs font-mono font-semibold">
                  {currentStage.tag}
                </span>
                <h3 className="text-2xl font-bold tracking-tight text-zinc-900">
                  {currentStage.headline}
                </h3>
                <p className="text-sm text-zinc-600 leading-relaxed">
                  {currentStage.summary}
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  {currentStage.specs.map((sp) => (
                    <span
                      key={sp}
                      className="px-3 py-1 rounded-xl bg-zinc-50 border border-zinc-200 text-xs font-medium text-zinc-700"
                    >
                      {sp}
                    </span>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="bg-zinc-900 text-zinc-100 rounded-2xl p-5 border border-zinc-800 shadow-lg font-mono text-xs space-y-2.5">
                  <div className="flex items-center justify-between pb-2.5 border-b border-zinc-800 text-zinc-400">
                    <span>{currentStage.previewTitle}</span>
                    <span className="text-emerald-400">● local</span>
                  </div>
                  {currentStage.previewLines.map((line, i) => (
                    <div key={i} className="text-zinc-200 leading-relaxed">
                      {line}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── CTA Card ──────────────────────────────────────────────────────── */}
      <section className="relative py-16 pb-24">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="relative bg-zinc-900 rounded-[32px] border border-zinc-800 p-10 sm:p-14 overflow-hidden shadow-xl text-center">
            <div className="relative">
              <span className="inline-block px-3.5 py-1 rounded-full bg-white/10 border border-white/15 text-xs font-semibold text-zinc-200 mb-4">
                100% Open Source · MIT License
              </span>
              <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-white mb-4">
                Own your face recognition library
              </h2>
              <p className="text-base text-zinc-300 mb-8 max-w-xl mx-auto">
                Run FaceVault on your laptop or home server in minutes. Zero cloud
                uploads, zero subscriptions—just fast local AI.
              </p>
              <div className="flex flex-wrap justify-center gap-3">
                <Link
                  href="/dashboard"
                  className="px-7 py-3.5 bg-white text-zinc-900 rounded-2xl hover:bg-zinc-100 font-semibold text-sm sm:text-base shadow-sm transition-all hover:-translate-y-0.5"
                >
                  Get Started Now
                </Link>
                <a
                  href="https://github.com/ArshvirSk/FaceVault"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-7 py-3.5 bg-zinc-800 text-white border border-zinc-700 rounded-2xl hover:bg-zinc-700 font-semibold text-sm sm:text-base transition-all"
                >
                  Star on GitHub
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Footer ────────────────────────────────────────────────────────── */}
      <footer className="relative bg-zinc-950 text-white pt-14 pb-8 border-t border-zinc-900">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid md:grid-cols-4 gap-10 mb-12">
            <div>
              <div className="flex items-center gap-2.5 mb-4">
                <img src="/logo-white.png" alt="FaceVault" className="w-8 h-8 object-contain" />
                <span className="text-lg font-bold">FaceVault</span>
              </div>
              <p className="text-zinc-400 text-sm leading-relaxed mb-4">
                AI-powered local photo organization that respects your privacy.
              </p>
              <div className="flex gap-2">
                <a
                  href="https://github.com/ArshvirSk"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="GitHub"
                  className="w-9 h-9 flex items-center justify-center rounded-lg bg-white/5 text-zinc-400 hover:text-white hover:bg-white/10 transition-colors"
                >
                  <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                    <path d={GITHUB_PATH} />
                  </svg>
                </a>
                <a
                  href="https://linkedin.com/in/arshvir-singh-kalsi"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="LinkedIn"
                  className="w-9 h-9 flex items-center justify-center rounded-lg bg-white/5 text-zinc-400 hover:text-white hover:bg-white/10 transition-colors"
                >
                  <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                    <path d={LINKEDIN_PATH} />
                  </svg>
                </a>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-4">
                Product
              </h4>
              <ul className="space-y-3 text-sm text-zinc-400">
                <li><Link href="/dashboard" className="hover:text-white transition-colors">Dashboard</Link></li>
                <li><Link href="/albums" className="hover:text-white transition-colors">Albums</Link></li>
                <li><Link href="/search" className="hover:text-white transition-colors">Face Search</Link></li>
                <li><Link href="/people" className="hover:text-white transition-colors">People</Link></li>
              </ul>
            </div>

            <div>
              <h4 className="text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-4">
                AI Stack
              </h4>
              <ul className="space-y-3 text-sm text-zinc-400">
                <li>InsightFace (RetinaFace)</li>
                <li>ArcFace 512-D Vectors</li>
                <li>HDBSCAN Clustering</li>
                <li>FAISS L2 Search</li>
              </ul>
            </div>

            <div>
              <h4 className="text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-4">
                Creator
              </h4>
              <p className="text-sm font-semibold text-zinc-200 mb-2">
                Arshvir Singh Kalsi
              </p>
              <ul className="space-y-2 text-sm text-zinc-400">
                <li>
                  <a href="https://github.com/ArshvirSk" target="_blank" rel="noopener noreferrer" className="hover:text-white transition-colors">
                    GitHub Profile
                  </a>
                </li>
                <li>
                  <a href="https://github.com/ArshvirSk/FaceVault" target="_blank" rel="noopener noreferrer" className="hover:text-white transition-colors">
                    Source Code
                  </a>
                </li>
                <li>
                  <a href="https://linkedin.com/in/arshvir-singh-kalsi" target="_blank" rel="noopener noreferrer" className="hover:text-white transition-colors">
                    LinkedIn
                  </a>
                </li>
              </ul>
              <span className="inline-flex items-center mt-4 px-2.5 py-0.5 rounded-full text-xs font-medium bg-zinc-900 text-zinc-300 border border-zinc-700">
                MIT License
              </span>
            </div>
          </div>

          <div className="border-t border-white/5 pt-8 text-center text-sm text-zinc-500">
            <p>
              &copy; 2026 FaceVault &mdash; Built by{" "}
              <a
                href="https://github.com/ArshvirSk"
                target="_blank"
                rel="noopener noreferrer"
                className="text-zinc-400 hover:text-white transition-colors font-medium"
              >
                Arshvir Singh Kalsi
              </a>
              . 100% local &amp; open source.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
