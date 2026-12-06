import { useEffect, useRef, useState } from 'react';
import manifest from '../data/images/vendor.json';
import { assetKey, remoteAssetUrl, type GameAsset } from './gameAsset';

const vendor: Record<string, string> = manifest;
const inFlight = new Map<string, Promise<Blob>>();
async function fetchImage(url: string, source: string) {
  const cache = await window.caches?.open('ffxiv-completionist-images-v1').catch(() => undefined);
  const saved = await cache?.match(url).catch(() => undefined);
  if (saved) return saved.blob();
  const response = await fetch(source, { signal: AbortSignal.timeout(20000) });
  if (!response.ok || !response.headers.get('content-type')?.startsWith('image/')) throw new Error('Image unavailable');
  await cache?.put(url, response.clone()).catch(() => undefined);
  return response.blob();
}

function cachedImage(url: string, source: string) {
  const existing = inFlight.get(url);
  if (existing) return existing;
  const pending = fetchImage(url, source).finally(() => inFlight.delete(url));
  inFlight.set(url, pending);
  return pending;
}

export function GameImage({ asset, fallback }: { asset: GameAsset; fallback: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const key = assetKey(asset);
  const remote = remoteAssetUrl(asset);
  const source = import.meta.env.DEV
    ? `${import.meta.env.BASE_URL}@game-image?${new URLSearchParams({ path: asset.path, version: asset.version })}` : remote;
  const digest = vendor[key];
  const local = digest ? `${import.meta.env.BASE_URL}game-images/${digest}.png` : '';
  const [loaded, setLoaded] = useState({ key: '', url: '' });
  const [failed, setFailed] = useState<string[]>([]);
  const useLocal = local && !failed.includes(local);
  useEffect(() => {
    if (useLocal) return;
    let active = true;
    let objectUrl = '';
    function load() {
      void cachedImage(remote, source).then(blob => {
        if (active) {
          objectUrl = URL.createObjectURL(blob);
          setLoaded({ key, url: objectUrl });
        }
      }, () => { if (active) setLoaded({ key, url: remote }); });
    }
    const observer = typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) { observer?.disconnect(); load(); }
    }, { rootMargin: '160px' }) : undefined;
    if (observer && ref.current) observer.observe(ref.current);
    else load();
    return () => { active = false; observer?.disconnect(); if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [key, remote, source, useLocal]);
  const src = useLocal ? local : loaded.key === key ? loaded.url : '';
  return <span className="game-image" ref={ref} aria-hidden="true">
    {src && !failed.includes(src) ? <img alt="" src={src} loading="lazy" onError={() => setFailed(old => [...old, src])} /> : fallback.charAt(0)}
  </span>;
}
