import { useEffect, useRef, useState } from 'react';

/**
 * Subscribe to Server-Sent Events at /api/stream.
 * Invokes onMessage(parsedEvent) whenever a live update arrives.
 */
export function useSSE(onMessage) {
  const [connected, setConnected] = useState(false);
  const handlerRef = useRef(onMessage);
  handlerRef.current = onMessage;

  useEffect(() => {
    const source = new EventSource('/api/stream');

    source.onopen = () => {
      setConnected(true);
    };

    source.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === 'connected') {
          setConnected(true);
        }
        handlerRef.current?.(data);
      } catch {
        // Ignore malformed payloads
      }
    };

    source.onerror = () => {
      setConnected(false);
    };

    return () => {
      source.close();
    };
  }, []);

  return { connected };
}
