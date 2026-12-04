// Client for the VPS backend (accounts + cloud saves).
import * as SecureStore from 'expo-secure-store';

const TOKEN_KEY = 'vn.token';
const USER_KEY = 'vn.username';

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export interface RemoteSave {
  slot: string;
  updatedAt: number;
  data: any;
}

export async function getSession(): Promise<{ token: string; username: string } | null> {
  const [token, username] = await Promise.all([SecureStore.getItemAsync(TOKEN_KEY), SecureStore.getItemAsync(USER_KEY)]);
  return token && username ? { token, username } : null;
}

export async function clearSession() {
  await Promise.all([SecureStore.deleteItemAsync(TOKEN_KEY), SecureStore.deleteItemAsync(USER_KEY)]);
}

async function request(server: string, method: string, path: string, body?: unknown, token?: string | null) {
  if (!server.trim()) throw new ApiError(0, 'Set your server address in Account first.');
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 15000);
  let res: Response;
  try {
    res = await fetch(server.replace(/\/+$/, '') + path, {
      method,
      signal: ctl.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, "Can't reach the server. Are you online?");
  } finally {
    clearTimeout(timer);
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, json.error ?? `Server error ${res.status}`);
  return json;
}

async function authed(server: string, method: string, path: string, body?: unknown) {
  const s = await getSession();
  if (!s) throw new ApiError(401, 'Not logged in.');
  try {
    return await request(server, method, path, body, s.token);
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) await clearSession();
    throw e;
  }
}

export async function login(server: string, username: string, password: string, register: boolean) {
  const r = await request(server, 'POST', register ? '/api/auth/register' : '/api/auth/login', { username, password });
  await SecureStore.setItemAsync(TOKEN_KEY, r.token);
  await SecureStore.setItemAsync(USER_KEY, r.username);
  return r.username as string;
}

export async function listRemoteSaves(server: string): Promise<RemoteSave[]> {
  return (await authed(server, 'GET', '/api/saves')).saves;
}

export async function putRemoteSave(server: string, slot: string, updatedAt: number, data: unknown) {
  return authed(server, 'PUT', `/api/saves/${encodeURIComponent(slot)}`, { updatedAt, data });
}

export async function deleteRemoteSave(server: string, slot: string) {
  return authed(server, 'DELETE', `/api/saves/${encodeURIComponent(slot)}`);
}
