import { useCallback, useEffect, useRef, useState } from 'react';

const CACHE_KEY = 'flulwh.index.v2';
const CACHE_TTL = 10 * 60 * 1000;

// Both the API/snapshot shape and our normalized cache use this reader.
function normalize(raw) {
  if (!raw || typeof raw.name !== 'string' || raw.name === 'flulwh.github.io') return null;
  return {
    name: raw.name, description: raw.description || '',
    url: `https://github.com/flulwh/${encodeURIComponent(raw.name)}`,
    stars: Number(raw.stars ?? raw.stargazers_count) || 0,
    language: raw.language || 'Other', fork: Boolean(raw.fork),
    pushedAt: raw.pushedAt || raw.pushed_at || raw.updated_at || '',
  };
}
function readCache() {
  try { const data = JSON.parse(localStorage.getItem(CACHE_KEY)); return Array.isArray(data?.repos) ? data : null; } catch { return null; }
}
const sortRepos = (list) => list.map(normalize).filter(Boolean).sort((a, b) => (Date.parse(b.pushedAt) || 0) - (Date.parse(a.pushedAt) || 0));

export function useRepositories() {
  const [state, setState] = useState(() => {
    const cached = readCache();
    return { repos: sortRepos(cached?.repos || []), syncedAt: cached?.syncedAt || '', source: cached?.repos?.length ? 'cache' : 'loading', loading: true };
  });
  const controller = useRef(null);
  const refresh = useCallback(async () => {
    if (controller.current) return;
    const request = new AbortController(); controller.current = request;
    const timeout = window.setTimeout(() => request.abort(), 10000);
    setState((old) => ({ ...old, loading: true }));
    try {
      const response = await fetch('https://api.github.com/users/flulwh/repos?per_page=100&sort=pushed', { signal: request.signal, headers: { Accept: 'application/vnd.github+json' } });
      if (!response.ok) throw new Error('GitHub unavailable');
      const data = await response.json();
      if (!Array.isArray(data)) throw new Error('Unexpected repository data');
      const repos = sortRepos(data); const syncedAt = new Date().toISOString();
      try { localStorage.setItem(CACHE_KEY, JSON.stringify({ repos, syncedAt })); } catch { /* Private browsing can block storage. */ }
      setState({ repos, syncedAt, source: 'live', loading: false });
    } catch {
      // A cached library stays useful when GitHub is unavailable or rate limited.
      const cached = readCache();
      if (cached?.repos?.length) {
        setState({ repos: sortRepos(cached.repos), syncedAt: cached.syncedAt || '', source: 'cache', loading: false });
      } else {
        try {
          const response = await fetch('/data/repos.json', { signal: AbortSignal.timeout(5000) });
          if (!response.ok) throw new Error('Snapshot unavailable');
          const data = await response.json(); const list = Array.isArray(data) ? data : data.repos;
          if (!Array.isArray(list)) throw new Error('Invalid snapshot');
          setState({ repos: sortRepos(list), syncedAt: data.syncedAt || '', source: 'snapshot', loading: false });
        } catch { setState((old) => ({ ...old, source: 'error', loading: false })); }
      }
    } finally { window.clearTimeout(timeout); if (controller.current === request) controller.current = null; }
  }, []);

  useEffect(() => {
    const cached = readCache();
    if (!cached?.repos?.length || Date.now() - Date.parse(cached.syncedAt || '') > CACHE_TTL || !Number.isFinite(Date.parse(cached?.syncedAt))) refresh();
    else setState((old) => ({ ...old, loading: false }));
    const onVisible = () => {
      if (!document.hidden) { const cache = readCache(); if (!cache || Date.now() - Date.parse(cache.syncedAt || '') > CACHE_TTL) refresh(); }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [refresh]);
  return { ...state, refresh };
}