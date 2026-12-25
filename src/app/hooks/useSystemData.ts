import { useEffect, useState } from 'react';

export interface SystemDataState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
}

export function useSystemData<T>(slug: string): SystemDataState<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    fetch(`/data/systems/${slug}.json`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status} loading /data/systems/${slug}.json`);
        return res.json() as Promise<T>;
      })
      .then((json) => {
        if (!cancelled) {
          setData(json);
          setLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load telemetry payload');
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [slug]);

  return { data, loading, error };
}
