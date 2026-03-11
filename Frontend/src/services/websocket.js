<<<<<<< HEAD
const WS_URL = `ws://${window.location.hostname}:8000/ws`;
let ws = null;
let reconnectTimer = null;
const listeners = {};

export function connectWebSocket() {
  if (ws && ws.readyState === WebSocket.OPEN) return;

  ws = new WebSocket(WS_URL);

  ws.onopen = () => {
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
    }
  };

  ws.onmessage = (event) => {
    try {
      const msg = JSON.parse(event.data);
      const handlers = listeners[msg.type] || [];
      handlers.forEach((fn) => fn(msg.data));
    } catch (e) {
      console.error('[WS] Parse error:', e);
    }
  };

  ws.onclose = () => {
    reconnectTimer = setTimeout(connectWebSocket, 3000);
  };

  ws.onerror = () => {
    ws.close();
  };
}

export function onMessage(type, callback) {
  if (!listeners[type]) {
    listeners[type] = [];
  }
  listeners[type].push(callback);

  return () => {
    listeners[type] = listeners[type].filter((fn) => fn !== callback);
  };
}

export function disconnectWebSocket() {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
  }
  if (ws) {
    ws.close();
  }
}
=======
// Optional websocket helper used by live widgets.
// In this branch it is a safe no-op fallback.

export const onMessage = () => {
  return () => {};
};
>>>>>>> 5d4a632d9c6b4359aef0b8f0263b82ec6e968ba1
