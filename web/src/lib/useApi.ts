import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api.ts";

/** Loads GET /api{path}; pass null to skip. Keeps previous data while reloading. */
export function useApi<T>(path: string | null) {
  const [data, setData] = useState<T | undefined>(undefined);
  const [error, setError] = useState<Error | undefined>(undefined);
  const [loading, setLoading] = useState(Boolean(path));
  const request = useRef(0);

  const reload = useCallback(async () => {
    if (!path) return;
    const id = ++request.current;
    setLoading(true);
    try {
      const result = await api<T>(path);
      if (id === request.current) {
        setData(result);
        setError(undefined);
      }
    } catch (failure) {
      if (id === request.current) setError(failure as Error);
    } finally {
      if (id === request.current) setLoading(false);
    }
  }, [path]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { data, error, loading, reload, setData };
}
