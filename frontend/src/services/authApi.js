import { isMockApiEnabled } from "../mock/mockApi";

const AUTH_STORAGE_KEY = "drums-auth-session";

const readJsonOrThrow = async (response, fallbackMessage) => {
  if (response.ok) {
    return response.json();
  }

  let errorMessage = fallbackMessage;

  try {
    const errorPayload = await response.json();
    if (errorPayload?.error) {
      errorMessage = errorPayload.error;
    }
  } catch {
    // Preserve the fallback message when the response is not JSON.
  }

  throw new Error(errorMessage);
};

export const loadStoredSession = () => {
  if (typeof window === "undefined") {
    return null;
  }

  const rawValue = window.localStorage.getItem(AUTH_STORAGE_KEY);
  if (!rawValue) {
    return null;
  }

  try {
    const session = JSON.parse(rawValue);
    if (!session?.token || !session?.user?.username || !session?.user?.role) {
      return null;
    }

    // A session from the real backend is not valid against the demo API.
    if (isMockApiEnabled() !== String(session.token).startsWith("demo:")) {
      return null;
    }

    return session;
  } catch {
    return null;
  }
};

export const persistSession = (session) => {
  if (typeof window !== "undefined") {
    window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
  }
};

export const clearStoredSession = () => {
  if (typeof window !== "undefined") {
    window.localStorage.removeItem(AUTH_STORAGE_KEY);
  }
};

export const loginUser = async (username, password) => {
  const response = await fetch("/api/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });

  const session = await readJsonOrThrow(response, `login request failed with status ${response.status}`);
  if (!isMockApiEnabled()) return { ...session, remoteItToken: session.token };

  // Demo mode accepts any password, so also check it with the real backend. Only
  // a real account gets the token that opens the Remote.It page.
  try {
    const real = await fetch("/api/remoteit/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
      signal: AbortSignal.timeout(5000),
    });
    if (real.ok) return { ...session, remoteItToken: (await real.json()).token };
  } catch {
    // The demo must keep working without a backend.
  }
  return session;
};

const authorizedFetch = async (url, token, options = {}) => {
  const response = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...(options.headers ?? {}),
    },
  });

  return readJsonOrThrow(response, `${url} request failed with status ${response.status}`);
};

export const fetchBackendConfig = (token) =>
  authorizedFetch("/api/admin/backend-config", token, { cache: "no-store" });

export const saveBackendConfig = (token, payload) =>
  authorizedFetch("/api/admin/backend-config", token, {
    method: "PUT",
    body: JSON.stringify(payload),
  });

export const fetchMappingChannels = (token, { vessel, serialNo } = {}) => {
  const params = new URLSearchParams();
  if (vessel) params.set("vessel", vessel);
  if (serialNo) params.set("serialNo", serialNo);
  return authorizedFetch(`/api/admin/mapping-channels?${params}`, token, { cache: "no-store" });
};

export const fetchUsers = async (token) => {
  return authorizedFetch("/api/users", token);
};

export const createUser = async (token, payload) => {
  return authorizedFetch("/api/users", token, {
    method: "POST",
    body: JSON.stringify(payload),
  });
};

export const deleteUser = async (token, username) => {
  return authorizedFetch(`/api/users/${encodeURIComponent(username)}`, token, {
    method: "DELETE",
  });
};
