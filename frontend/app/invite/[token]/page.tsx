'use client';

import { checkAuth } from '@/lib/auth';
import { API_URL } from '@/lib/config';
import axios from 'axios';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

export default function InvitePage() {
  const params = useParams();
  const router = useRouter();
  const token = params.token as string;

  const [loading, setLoading] = useState(true);
  const [inviteInfo, setInviteInfo] = useState<any>(null);
  const [error, setError] = useState('');
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [joining, setJoining] = useState(false);
  const [redirecting, setRedirecting] = useState(false);

  useEffect(() => {
    fetchInviteInfo();
    checkAuthentication();
  }, [token]);

  // Redirect to login if not authenticated
  useEffect(() => {
    if (!loading && !isAuthenticated && inviteInfo) {
      setRedirecting(true)
      const redirectUrl = `/invite/${token}`
      const loginUrl = `/auth/login?redirect=${encodeURIComponent(redirectUrl)}`
      setTimeout(() => {
        window.location.href = loginUrl
      }, 1500)
    }
  }, [loading, isAuthenticated, inviteInfo, token])

  // Re-check authentication when page becomes visible (after returning from login/register)
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        checkAuthentication();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    // Also check on focus
    window.addEventListener('focus', checkAuthentication);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', checkAuthentication);
    };
  }, []);

  const checkAuthentication = async () => {
    const user = await checkAuth();
    setIsAuthenticated(!!user);
  };

  const fetchInviteInfo = async () => {
    try {
      const response = await axios.get(`${API_URL}/invite/${token}`);
      setInviteInfo(response.data);
    } catch (error: any) {
      setError(error.response?.data?.detail || 'Invalid invite link');
    } finally {
      setLoading(false);
    }
  };

  const handleJoin = async () => {
    if (!isAuthenticated) {
      // Redirect to login with return URL
      router.push(`/auth/login?redirect=/invite/${token}`);
      return;
    }

    setJoining(true);
    try {
      const response = await axios.post(
        `${API_URL}/invite/${token}/join`,
        {},
        { withCredentials: true }
      );

      router.push(`/albums/${response.data.album.album_id}`);
    } catch (error: any) {
      setError(error.response?.data?.detail || 'Failed to join album');
    } finally {
      setJoining(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[82vh] flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-10 w-10 border-2 border-zinc-200 border-t-zinc-900 mx-auto"></div>
          <p className="mt-4 text-sm text-zinc-500">Loading invite...</p>
        </div>
      </div>
    );
  }

  if (redirecting) {
    return (
      <div className="min-h-[82vh] flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-2xl border border-zinc-200 shadow-xl p-8 text-center">
          <div className="w-14 h-14 bg-zinc-100 border border-zinc-200 text-zinc-900 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <svg className="w-7 h-7 animate-pulse" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
            </svg>
          </div>
          <h2 className="text-2xl font-bold text-zinc-900 mb-2">Sign In Required</h2>
          <p className="text-sm text-zinc-600 mb-4">
            You&apos;ve been invited to join <span className="font-semibold text-zinc-900">{inviteInfo?.album_name}</span>
          </p>
          <p className="text-xs text-zinc-500">
            Redirecting you to sign in...
          </p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-[82vh] flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-2xl border border-zinc-200 shadow-xl p-8 text-center">
          <div className="w-14 h-14 bg-red-50 border border-red-200 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <svg className="w-7 h-7 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </div>
          <h1 className="text-2xl font-bold text-zinc-900 mb-2">Invalid Invite</h1>
          <p className="text-sm text-zinc-600 mb-6">{error}</p>
          <button
            onClick={() => router.push('/')}
            className="px-6 py-2.5 bg-zinc-900 hover:bg-zinc-800 text-white rounded-xl text-sm font-semibold transition"
          >
            Go to Home
          </button>
        </div>
      </div>
    );
  }

  if (!inviteInfo.is_valid) {
    return (
      <div className="min-h-[82vh] flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-2xl border border-zinc-200 shadow-xl p-8 text-center">
          <div className="w-14 h-14 bg-amber-50 border border-amber-200 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <svg className="w-7 h-7 text-amber-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <h1 className="text-2xl font-bold text-zinc-900 mb-2">Invite Expired</h1>
          <p className="text-sm text-zinc-600 mb-6">This invite link is no longer valid or has expired.</p>
          <button
            onClick={() => router.push('/')}
            className="px-6 py-2.5 bg-zinc-900 hover:bg-zinc-800 text-white rounded-xl text-sm font-semibold transition"
          >
            Go to Home
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[82vh] flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-2xl border border-zinc-200 shadow-xl p-8">
        <div className="text-center mb-7">
          <div className="w-14 h-14 bg-zinc-100 border border-zinc-200 rounded-2xl flex items-center justify-center mx-auto mb-4 text-zinc-900">
            <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M3 19v-8.93a2 2 0 01.89-1.664l7-4.666a2 2 0 012.22 0l7 4.666A2 2 0 0121 10.07V19M3 19a2 2 0 002 2h14a2 2 0 002-2M3 19l6.75-4.5M21 19l-6.75-4.5M3 10l6.75 4.5M21 10l-6.75 4.5m0 0l-1.14.76a2 2 0 01-2.22 0l-1.14-.76" />
            </svg>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900 mb-1">
            Album Invite
          </h1>
          <p className="text-sm text-zinc-500">You&apos;ve been invited to join an album</p>
        </div>

        <div className="bg-zinc-50 border border-zinc-200 rounded-xl p-5 mb-6">
          <h2 className="text-lg font-semibold text-zinc-900 mb-3">{inviteInfo.album_name}</h2>

          <div className="space-y-2 text-xs text-zinc-600">
            {inviteInfo.expires_at && (
              <div className="flex items-center gap-2">
                <svg className="w-4 h-4 text-zinc-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <span>Expires: {new Date(inviteInfo.expires_at).toLocaleDateString()}</span>
              </div>
            )}
            {inviteInfo.max_uses && (
              <div className="flex items-center gap-2">
                <svg className="w-4 h-4 text-zinc-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                </svg>
                <span>Uses: {inviteInfo.use_count} / {inviteInfo.max_uses}</span>
              </div>
            )}
          </div>
        </div>

        {!isAuthenticated ? (
          <div className="space-y-3">
            <p className="text-xs text-zinc-500 text-center mb-3">
              Sign in or create an account to join this album
            </p>
            <button
              onClick={() => {
                const redirectUrl = `/invite/${token}`
                const loginUrl = `/auth/login?redirect=${encodeURIComponent(redirectUrl)}`
                window.location.href = loginUrl
              }}
              className="w-full px-6 py-3 bg-zinc-900 hover:bg-zinc-800 text-white rounded-xl font-semibold text-sm transition"
            >
              Sign In
            </button>
            <button
              onClick={() => {
                const redirectUrl = `/invite/${token}`
                const registerUrl = `/auth/register?redirect=${encodeURIComponent(redirectUrl)}`
                window.location.href = registerUrl
              }}
              className="w-full px-6 py-3 border border-zinc-200 bg-white text-zinc-900 rounded-xl font-semibold text-sm hover:bg-zinc-50 transition"
            >
              Create Account
            </button>
          </div>
        ) : (
          <button
            onClick={handleJoin}
            disabled={joining}
            className="w-full px-6 py-3 bg-zinc-900 hover:bg-zinc-800 text-white rounded-xl font-semibold text-sm transition disabled:opacity-50 shadow-sm"
          >
            {joining ? 'Joining...' : 'Join Album'}
          </button>
        )}
      </div>
    </div>
  );
}
