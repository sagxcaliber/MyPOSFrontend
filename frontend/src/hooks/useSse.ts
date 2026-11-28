/**
 * Server-Sent Events hook.
 * Connects to /api/v1/events?token=<jwt> when the user is authenticated.
 * Passes events to the store's handleSseEvent handler.
 * Reconnects automatically on disconnect (with exponential backoff).
 * Stops reconnecting if the token has expired — the session-expiry handler
 * in App.tsx will redirect to login.
 */
import { useEffect, useRef } from 'react';
import { useStore } from '../store/useStore';
import { getSavedAuth, isTokenExpired } from '../api/client';

const BASE_URL = (import.meta.env.VITE_API_URL as string | undefined) ?? 'http://localhost:8000';
const MAX_BACKOFF_MS = 30_000;

export function useSse() {
  const isAuthenticated = useStore((s) => s.isAuthenticated);
  const handleSseEvent = useStore((s) => s.handleSseEvent);
  const esRef = useRef<EventSource | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const backoffRef = useRef(1000);

  useEffect(() => {
    if (!isAuthenticated) {
      esRef.current?.close();
      esRef.current = null;
      return;
    }

    function connect() {
      const { token } = getSavedAuth();
      // Don't reconnect with an expired token — the 401 handler will redirect.
      if (!token || isTokenExpired(token)) return;

      const url = `${BASE_URL}/api/v1/events?token=${encodeURIComponent(token)}`;
      const es = new EventSource(url);
      esRef.current = es;

      es.onopen = () => {
        backoffRef.current = 1000; // reset backoff on successful connection
      };

      es.onmessage = (e) => {
        try {
          const payload = JSON.parse(e.data as string) as { event: string; data: unknown };
          handleSseEvent(payload.event, payload.data);
        } catch {
          // ignore malformed events
        }
      };

      es.onerror = () => {
        es.close();
        esRef.current = null;
        // Stop reconnecting if the token expired while we were connected.
        const { token: currentToken } = getSavedAuth();
        if (!currentToken || isTokenExpired(currentToken)) return;
        // Reconnect with exponential backoff
        timeoutRef.current = setTimeout(() => {
          backoffRef.current = Math.min(backoffRef.current * 2, MAX_BACKOFF_MS);
          connect();
        }, backoffRef.current);
      };
    }

    connect();

    // Mobile OS suspends the connection in the background; reconnect when the app is visible again.
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      if (esRef.current && esRef.current.readyState !== EventSource.CLOSED) return;
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      backoffRef.current = 1000;
      connect();
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      esRef.current?.close();
      esRef.current = null;
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, [isAuthenticated, handleSseEvent]);
}
