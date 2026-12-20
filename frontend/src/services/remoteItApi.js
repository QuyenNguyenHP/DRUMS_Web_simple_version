// Remote.It data is always real: these calls reach the Flask backend even in demo mode.
const call = async (path, { token, body, ...options } = {}) => {
  const response = await fetch(`/api/remoteit${path}`, {
    cache: "no-store",
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload) {
    const error = new Error(payload?.error ?? `Remote.It request failed with status ${response.status}`);
    error.status = response.status;
    error.payload = payload;
    throw error;
  }
  return payload;
};

export const fetchRemoteItDevices = (token, signal) => call("/devices", { token, signal });
export const saveRemoteItAnnotation = (token, id, body) =>
  call(`/devices/${encodeURIComponent(id)}/annotation`, { method: "PUT", token, body });
