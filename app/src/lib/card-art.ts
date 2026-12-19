// Card pictures live in the private "card-art" storage bucket. The app asks for short-lived
// signed links in batches, keeps them in memory until they expire, and caches the pictures
// on the phone by their storage path (so a new link doesn't download the picture again).
import { useEffect, useState } from 'react';

import { supabase } from './supabase';

const BUCKET = 'card-art';
const LIFETIME = 60 * 60; // seconds a link works
const links = new Map<string, { url: string; until: number }>();

function fresh(path: string) {
  const hit = links.get(path);
  return hit && hit.until > Date.now() + 60_000 ? hit.url : undefined;
}

async function sign(paths: string[]) {
  const missing = [...new Set(paths)].filter((p) => !fresh(p));
  if (!missing.length) return;
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(missing, LIFETIME);
  if (error) throw error;
  const until = Date.now() + LIFETIME * 1000;
  for (const d of data) if (d.path && d.signedUrl) links.set(d.path, { url: d.signedUrl, until });
}

/** Signed links for a list of art paths. Paths without art (null) are skipped. */
export function useArtUrls(paths: (string | null | undefined)[]) {
  const wanted = paths.filter((p): p is string => !!p);
  const key = wanted.join('|');
  const [, setVersion] = useState(0);

  useEffect(() => {
    let live = true;
    sign(wanted)
      .then(() => live && setVersion((v) => v + 1))
      .catch(() => {}); // no link means the gray placeholder shows
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return (path: string | null | undefined) => (path ? fresh(path) : undefined);
}
