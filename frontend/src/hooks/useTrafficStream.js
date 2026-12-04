import { useState, useEffect } from 'react';

const API_BASE = 'http://localhost:5001/api/traffic';

export function useTrafficStream(isLiveBackend) {
  const [backendData, setBackendData] = useState(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!isLiveBackend) {
      setConnected(false);
      return;
    }

    const fetchLiveState = async () => {
      try {
        const res = await fetch(`${API_BASE}/live`);
        if (!res.ok) throw new Error('Network error');
        const data = await res.json();
        setBackendData(data);
        setConnected(true);
      } catch {
        setConnected(false);
      }
    };

    fetchLiveState();
    const interval = setInterval(fetchLiveState, 1000);
    return () => clearInterval(interval);
  }, [isLiveBackend]);

  const sendOverride = async (payload) => {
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
  };

  return { backendData, connected, sendOverride };
}
