import { useState, useEffect, useCallback } from 'react';

const CONFIGURED_API_URL = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
const BASE_URL =
  CONFIGURED_API_URL || (typeof window !== 'undefined' ? window.location.origin : '');
const API_BASE = `${BASE_URL}/api/traffic`;
const CAMERA_STREAM_URL = `${BASE_URL}/api/camera/stream`;
const CAMERA_DETECT_URL = `${BASE_URL}/api/camera/detect`;
const WS_URL = BASE_URL ? `${BASE_URL.replace(/^http/i, 'ws')}/ws/traffic` : '';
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
    let wsAttempted = false;

    const startPolling = () => {
      if (pollTimer) return;
      pollTimer = setInterval(fetchLiveState, 1000);
    };

    const connectWebSocket = () => {
      if (wsAttempted || isDisposed || !WS_URL) return;
      wsAttempted = true;
      try {
        ws = new WebSocket(WS_URL);
        ws.onopen = () => {
          if (!isDisposed) {
            setConnected(true);
            setTransport('websocket');
            if (pollTimer) {
              clearInterval(pollTimer);
              pollTimer = null;
            }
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
    };

    async function fetchLiveState() {
      try {
        const res = await fetch(`${API_BASE}/live`);
        if (!res.ok) throw new Error('Network error');
        const data = await res.json();
        if (!isDisposed) {
          setBackendData(data);
          setConnected(true);
          setTransport((prev) => (prev === 'websocket' || prev === 'firebase' ? prev : 'rest'));
          // Only upgrade to WebSocket if the backend explicitly advertises /ws/traffic support
          if (data?.wsSupported && !wsAttempted) {
            connectWebSocket();
          }
        }
      } catch {
        if (!isDisposed) {
          setConnected(false);
        }
      }
    }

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
        // fall through to REST/WS
      }
    }

    fetchLiveState();
    startPolling();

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

  const applyBackendState = useCallback((state) => {
    if (state) setBackendData(state);
  }, []);

  return {
    backendData,
    connected,
    transport,
    apiBaseUrl: BASE_URL,
    firebaseConnected: Boolean(backendData?.firebaseConnected),
    cameraStreamActive: Boolean(connected && backendData?.cameraStreamActive),
    cameraStreamFps: Number(backendData?.cameraStreamFps || 0),
    yoloAvailable: Boolean(backendData?.yoloAvailable),
    cameraStreamUrl: CAMERA_STREAM_URL,
    cameraDetectUrl: CAMERA_DETECT_URL,
    applyBackendState,
    sendOverride,
  };
}
