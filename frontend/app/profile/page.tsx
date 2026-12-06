'use client';

import { API_URL } from '@/lib/config';
import axios from 'axios';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Toast } from '../components/Toast';

export default function ProfilePage() {
    const router = useRouter();
    const fileInputRef = useRef<HTMLInputElement>(null);

    const [user, setUser] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [uploadPreview, setUploadPreview] = useState<string | null>(null);
    const [uploadFile, setUploadFile] = useState<File | null>(null);
    const [uploading, setUploading] = useState(false);
    const [photoKey, setPhotoKey] = useState(0);
    const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
    const [deleteInput, setDeleteInput] = useState('');
    const [deleting, setDeleting] = useState(false);
    const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

    const showToast = (message: string, type: 'success' | 'error') => setToast({ message, type });

    useEffect(() => {
        axios.get(`${API_URL}/auth/me`, { withCredentials: true })
            .then(res => setUser(res.data))
            .catch(() => router.push('/auth/login'))
            .finally(() => setLoading(false));
    }, []);

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setUploadFile(file);
        const reader = new FileReader();
        reader.onloadend = () => setUploadPreview(reader.result as string);
        reader.readAsDataURL(file);
    };

    const handleUpdatePhoto = async () => {
        if (!uploadFile) return;
        setUploading(true);
        try {
            const formData = new FormData();
            formData.append('profile_photo', uploadFile);
            await axios.post(`${API_URL}/auth/update-profile`, formData, {
                withCredentials: true,
                headers: { 'Content-Type': 'multipart/form-data' }
            });
            setUploadFile(null);
            setUploadPreview(null);
            setPhotoKey(k => k + 1);
            showToast('Profile photo updated!', 'success');
        } catch (error: any) {
            showToast(error.response?.data?.detail || 'Failed to update profile photo', 'error');
        } finally {
            setUploading(false);
        }
    };

    const handleDeleteAccount = async () => {
        if (deleteInput !== user?.username) return;
        setDeleting(true);
        try {
            await axios.delete(`${API_URL}/auth/account`, { withCredentials: true });
            router.push('/auth/login');
        } catch (error: any) {
            showToast(error.response?.data?.detail || 'Failed to delete account', 'error');
            setDeleting(false);
        }
    };

    if (loading) {
        return (
            <div className="text-center py-12">
                <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-gray-900"></div>
            </div>
        );
    }

    if (!user) return null;

    return (
        <div className="max-w-xl mx-auto space-y-6">
            {toast && <Toast message={toast.message} type={toast.type} onDismiss={() => setToast(null)} />}
            <h1 className="text-3xl font-bold tracking-tight text-zinc-900 dark:text-white">Profile Settings</h1>

            {/* Profile Photo Section */}
            <div className="bg-white/90 dark:bg-zinc-900/90 backdrop-blur-md p-6 rounded-3xl border border-zinc-200 dark:border-zinc-800 shadow-sm space-y-5">
                <h2 className="text-lg font-semibold text-zinc-900 dark:text-white">Profile Photo</h2>

                <div className="flex items-center gap-5">
                    <div className="w-20 h-20 rounded-full overflow-hidden bg-zinc-900 dark:bg-zinc-800 ring-4 ring-zinc-100 dark:ring-zinc-800 flex items-center justify-center text-white text-2xl font-bold flex-shrink-0">
                        <img
                            key={photoKey}
                            src={`${API_URL}/profile-photo/${user.user_id}?v=${photoKey}`}
                            alt={user.username}
                            className="w-full h-full object-cover"
                            onError={(e) => {
                                (e.target as HTMLImageElement).style.display = 'none';
                            }}
                        />
                    </div>
                    <div>
                        <p className="font-semibold text-zinc-900 dark:text-white text-lg">{user.username}</p>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">Member since {new Date(user.created_at).toLocaleDateString()}</p>
                    </div>
                </div>

                {uploadPreview ? (
                    <div className="space-y-3">
                        <div className="flex items-center gap-4">
                            <img
                                src={uploadPreview}
                                alt="Preview"
                                className="w-20 h-20 rounded-full object-cover border-2 border-zinc-900 dark:border-white"
                            />
                            <div>
                                <p className="text-sm text-zinc-700 dark:text-zinc-300 font-medium">New photo preview</p>
                                <p className="text-xs text-zinc-500">{uploadFile?.name}</p>
                            </div>
                        </div>
                        <div className="flex gap-3">
                            <button
                                onClick={handleUpdatePhoto}
                                disabled={uploading}
                                className="px-4 py-2 bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 rounded-xl hover:bg-zinc-800 dark:hover:bg-zinc-200 disabled:opacity-50 text-sm font-semibold transition"
                            >
                                {uploading ? 'Uploading...' : 'Save New Photo'}
                            </button>
                            <button
                                onClick={() => { setUploadPreview(null); setUploadFile(null); }}
                                className="px-4 py-2 bg-white border border-zinc-200 dark:bg-zinc-800 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 rounded-xl hover:bg-zinc-50 dark:hover:bg-zinc-700 text-sm font-medium transition"
                            >
                                Cancel
                            </button>
                        </div>
                    </div>
                ) : (
                    <div className="space-y-2">
                        <input
                            type="file"
                            ref={fileInputRef}
                            accept="image/*"
                            onChange={handleFileChange}
                            className="hidden"
                        />
                        <button
                            onClick={() => fileInputRef.current?.click()}
                            className="px-4 py-2 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 rounded-xl hover:bg-zinc-50 dark:hover:bg-zinc-700 hover:border-zinc-300 text-sm font-medium transition-colors"
                        >
                            Choose New Photo
                        </button>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                            Photo must contain one clear face for automatic &ldquo;Yours&rdquo; matching.
                        </p>
                    </div>
                )}
            </div>

            {/* Danger Zone: Delete Account */}
            <div className="bg-white/90 dark:bg-zinc-900/90 backdrop-blur-md p-6 rounded-3xl shadow-sm border border-red-200 dark:border-red-900/60 space-y-4">
                <h2 className="text-lg font-semibold text-red-700 dark:text-red-400">Danger Zone</h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Permanently delete your account. Albums you admin will remain but lose their admin. This action cannot be undone.
                </p>

                {!showDeleteConfirm ? (
                    <button
                        onClick={() => setShowDeleteConfirm(true)}
                        className="px-4 py-2 bg-red-50 dark:bg-red-950/30 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-800 rounded-xl hover:bg-red-100 dark:hover:bg-red-900/40 text-xs font-semibold transition"
                    >
                        Delete My Account
                    </button>
                ) : (
                    <div className="space-y-3 p-4 bg-red-50/70 dark:bg-red-950/20 rounded-2xl border border-red-200 dark:border-red-800">
                        <p className="text-sm text-red-700 dark:text-red-400 font-medium">
                            Type <strong>{user.username}</strong> to confirm account deletion:
                        </p>
                        <input
                            type="text"
                            value={deleteInput}
                            onChange={(e) => setDeleteInput(e.target.value)}
                            placeholder={user.username}
                            className="w-full px-3.5 py-2 border border-red-300 dark:border-red-700 bg-white dark:bg-zinc-800 dark:text-white rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-red-500/20"
                        />
                        <div className="flex gap-3">
                            <button
                                onClick={handleDeleteAccount}
                                disabled={deleteInput !== user.username || deleting}
                                className="px-4 py-2 bg-red-600 text-white rounded-xl hover:bg-red-700 disabled:opacity-50 text-xs font-semibold transition"
                            >
                                {deleting ? 'Deleting...' : 'Permanently Delete Account'}
                            </button>
                            <button
                                onClick={() => { setShowDeleteConfirm(false); setDeleteInput(''); }}
                                className="px-4 py-2 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 rounded-xl hover:bg-zinc-50 dark:hover:bg-zinc-700 text-xs font-medium transition"
                            >
                                Cancel
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
