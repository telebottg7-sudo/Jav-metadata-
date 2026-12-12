/**
 * Browser LocalStorage Environment & Movie Cache Memory System
 * Persists workspace configuration/env and looked-up movie metadata across page reloads and browser exits.
 */

export interface PersistedEnv {
  botToken?: string;
  lastChatId?: string;
  defaultUploadChannel?: string;
  dumpChannel?: string;
  screenshotChannel?: string;
  mode?: 'copy_to_all' | 'append_suffix' | 'watermark' | 'javdb_metadata';
  customSuffix?: string;
  watermarkText?: string;
  autoHashtags?: boolean;
  deliveryMethod?: 'both' | 'channel_edit' | 'resend_album';
  publicApiEnabled?: boolean;
  // Workspace UI state
  activeTab?: 'thumbnail_downloader' | 'api_docs' | 'bot_control' | 'rules' | 'simulator' | 'code' | 'logs';
  downloadSubMode?: 'single' | 'bulk';
  bulkTargetType?: 'thumbnails' | 'screenshots';
  bulkInput?: string;
  bulkDelay?: number;
  lookupCode?: string;
  framework?: 'python_javdb' | 'telegraf' | 'grammy';
  sidebarCollapsed?: boolean;
  updatedAt?: number;
}

interface CachedMovieEntry {
  code: string;
  data: any;
  cachedAt: number;
  expiresAt: number;
}

const ENV_STORAGE_KEY = 'tg_bot_studio_env_v1';
const MOVIE_CACHE_STORAGE_KEY = 'tg_bot_studio_movie_cache_v1';
const MOVIE_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const MOVIE_CACHE_MAX_ENTRIES = 200;

function isStorageAvailable(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

export function loadSavedEnv(): PersistedEnv {
  if (!isStorageAvailable()) return {};
  try {
    const raw = window.localStorage.getItem(ENV_STORAGE_KEY);
    const parsed: PersistedEnv = raw ? JSON.parse(raw) : {};

    // Backward compatibility with legacy keys
    const legacyToken = window.localStorage.getItem('telegram_bot_token');
    const legacyChatId = window.localStorage.getItem('telegram_chat_id');

    return {
      ...parsed,
      botToken: parsed.botToken !== undefined ? parsed.botToken : (legacyToken || ''),
      lastChatId: parsed.lastChatId !== undefined ? parsed.lastChatId : (legacyChatId || ''),
    };
  } catch {
    return {};
  }
}

export function saveEnvPatch(patch: Partial<PersistedEnv>): PersistedEnv {
  const current = loadSavedEnv();
  const next: PersistedEnv = {
    ...current,
    ...patch,
    updatedAt: Date.now(),
  };

  if (isStorageAvailable()) {
    try {
      window.localStorage.setItem(ENV_STORAGE_KEY, JSON.stringify(next));
      if (patch.botToken !== undefined) {
        window.localStorage.setItem('telegram_bot_token', patch.botToken);
      }
      if (patch.lastChatId !== undefined) {
        window.localStorage.setItem('telegram_chat_id', patch.lastChatId);
      }
    } catch {
      // Ignore quota or private-browsing storage errors
    }
  }
  return next;
}

export function clearSavedEnv(): void {
  if (!isStorageAvailable()) return;
  try {
    window.localStorage.removeItem(ENV_STORAGE_KEY);
    window.localStorage.removeItem('telegram_bot_token');
    window.localStorage.removeItem('telegram_chat_id');
  } catch {
    // Ignore storage errors
  }
}

function readMovieCacheMap(): Record<string, CachedMovieEntry> {
  if (!isStorageAvailable()) return {};
  try {
    const raw = window.localStorage.getItem(MOVIE_CACHE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};

    const now = Date.now();
    const cleaned: Record<string, CachedMovieEntry> = {};
    let mutated = false;

    for (const [key, entry] of Object.entries(parsed)) {
      const e = entry as CachedMovieEntry;
      if (e && e.data && typeof e.expiresAt === 'number' && e.expiresAt > now) {
        cleaned[key] = e;
      } else {
        mutated = true;
      }
    }

    if (mutated) {
      window.localStorage.setItem(MOVIE_CACHE_STORAGE_KEY, JSON.stringify(cleaned));
    }
    return cleaned;
  } catch {
    return {};
  }
}

function writeMovieCacheMap(map: Record<string, CachedMovieEntry>): void {
  if (!isStorageAvailable()) return;
  try {
    // Enforce LRU cap by cachedAt timestamp
    const entries = Object.values(map);
    if (entries.length > MOVIE_CACHE_MAX_ENTRIES) {
      entries.sort((a, b) => b.cachedAt - a.cachedAt);
      const trimmed: Record<string, CachedMovieEntry> = {};
      for (const item of entries.slice(0, MOVIE_CACHE_MAX_ENTRIES)) {
        trimmed[item.code] = item;
      }
      window.localStorage.setItem(MOVIE_CACHE_STORAGE_KEY, JSON.stringify(trimmed));
      return;
    }
    window.localStorage.setItem(MOVIE_CACHE_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // If quota exceeded, evict oldest half and retry once
    try {
      const entries = Object.values(map).sort((a, b) => b.cachedAt - a.cachedAt);
      const half: Record<string, CachedMovieEntry> = {};
      for (const item of entries.slice(0, Math.max(10, Math.floor(entries.length / 2)))) {
        half[item.code] = item;
      }
      window.localStorage.setItem(MOVIE_CACHE_STORAGE_KEY, JSON.stringify(half));
    } catch {
      // Give up silently if storage is completely unavailable
    }
  }
}

export function getCachedMovie(rawCode: string): any | null {
  const code = rawCode.trim().toUpperCase();
  if (!code) return null;
  const map = readMovieCacheMap();
  const entry = map[code];
  if (!entry || entry.expiresAt <= Date.now()) return null;
  return entry.data;
}

export function setCachedMovie(rawCode: string, movieData: any): void {
  const code = (movieData?.code || rawCode || '').trim().toUpperCase();
  if (!code || !movieData) return;

  const now = Date.now();
  const map = readMovieCacheMap();
  map[code] = {
    code,
    data: movieData,
    cachedAt: now,
    expiresAt: now + MOVIE_CACHE_TTL_MS,
  };
  writeMovieCacheMap(map);
}

export function getMovieCacheStats(): { count: number; sizeKB: number; codes: string[] } {
  const map = readMovieCacheMap();
  const codes = Object.values(map)
    .sort((a, b) => b.cachedAt - a.cachedAt)
    .map(e => e.code);
  let bytes = 0;
  if (isStorageAvailable()) {
    try {
      const raw = window.localStorage.getItem(MOVIE_CACHE_STORAGE_KEY) || '';
      bytes = raw.length * 2;
    } catch {
      bytes = 0;
    }
  }
  return {
    count: codes.length,
    sizeKB: Math.max(0, Math.round((bytes / 1024) * 10) / 10),
    codes,
  };
}

export function clearMovieCache(): void {
  if (!isStorageAvailable()) return;
  try {
    window.localStorage.removeItem(MOVIE_CACHE_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
