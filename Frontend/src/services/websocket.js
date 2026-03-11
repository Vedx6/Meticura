// Optional websocket helper used by live widgets.
// In this branch it is a safe no-op fallback.

export const onMessage = () => {
  return () => {};
};
