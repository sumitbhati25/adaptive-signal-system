import { useState, useEffect, useCallback } from 'react';

const BASE_URL = (import.meta.env.VITE_API_URL || 'http://localhost:8000').replace(/\/+$/, '');
const API_BASE = `${BASE_URL}/api/traffic`;
const WS_URL = `${BASE_URL.replace(/^http/i, 'ws')}/ws/traffic`;
const FIREBASE_DB_URL = (import.meta.env.VITE_FIREBASE_DATABASE_URL || '').replace(/\/+$/, '');

export function useTrafficStream(isLiveBackend) {
  const [backendData, setBackendData] = useState(null);
  const [connected, setConnected] = useState(false);
  const [transport, setTransport] = useState('local');

  useEffect(() => {
    if (!isLiveBackend) {
      setConnected(false);
      setTransport('local');
      return;
    }

    let isDisposed = false;
    let ws = null;
    let pollTimer = null;
    let firebaseEs = null;

    const fetchLiveState = async () => {
      try {
        const res = await fetch(`${API_BASE}/live`);
        if (!res.ok) throw new Error('Network error');
        const data = await res.json();
        if (!isDisposed) {
          setBackendData(data);
          setConnected(true);
          setTransport((prev) => (prev === 'websocket' || prev === 'firebase' ? prev : 'rest'));
        }
      } catch {
        if (!isDisposed) {
          setConnected(false);
        }
      }
    };

    const startPolling = () => {
      if (pollTimer) return;
      fetchLiveState();
      pollTimer = setInterval(fetchLiveState, 1000);
    };

    // Optional direct Firebase Realtime Database SSE subscription
    if (FIREBASE_DB_URL) {
      try {
        firebaseEs = new EventSource(`${FIREBASE_DB_URL}/intersection/live.json`);
        firebaseEs.addEventListener('put', (event) => {
          try {
            const parsed = JSON.parse(event.data);
            if (parsed?.data && !isDisposed) {
              setBackendData(parsed.data);
              setConnected(true);
              setTransport('firebase');
            }
          } catch {
            // ignore malformed event frames
          }
        });
      } catch {
        // fall through to WebSocket + REST
      }
    }

    // Primary real-time channel: FastAPI WebSocket with REST fallback
    try {
      ws = new WebSocket(WS_URL);
      ws.onopen = () => {
        if (!isDisposed) {
          setConnected(true);
          setTransport('websocket');
        }
      };
      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (!isDisposed) {
            setBackendData(data);
            setConnected(true);
            setTransport('websocket');
          }
        } catch {
          // ignore non-JSON frames
        }
      };
      ws.onerror = () => {
        startPolling();
      };
      ws.onclose = () => {
        if (!isDisposed) startPolling();
      };
    } catch {
      startPolling();
    }

    // Initial REST fetch so state renders immediately while WS shakes hands
    fetchLiveState();

    return () => {
      isDisposed = true;
      if (ws) ws.close();
      if (pollTimer) clearInterval(pollTimer);
      if (firebaseEs) firebaseEs.close();
    };
  }, [isLiveBackend]);

  const sendOverride = useCallback(async (payload) => {
    try {
      const res = await fetch(`${API_BASE}/override`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (json.state) setBackendData(json.state);
    } catch (err) {
      console.error('Failed to send override:', err);
    }
  }, []);

  return {
    backendData,
    connected,
    transport,
    firebaseConnected: Boolean(backendData?.firebaseConnected),
    sendOverride,
  };
}
