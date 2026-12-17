import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { api } from '../lib/api';

const POLL_MS = 1500;

/**
 * Index status for upload, rescan and rebuild. Polls while anything is pending or rebuilding,
 * and when that ends refetches the results, the facets and the open document.
 */
export function useIndexStatus() {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: ['index-status'],
    queryFn: () => api('GET /api/index/status'),
    refetchInterval: (q) =>
      q.state.data && (q.state.data.pending > 0 || q.state.data.rebuilding) ? POLL_MS : false,
  });
  const busy = !!query.data && (query.data.pending > 0 || query.data.rebuilding);
  const wasBusy = useRef(false);
  useEffect(() => {
    if (wasBusy.current && !busy) {
      void client.invalidateQueries({ queryKey: ['search'] });
      void client.invalidateQueries({ queryKey: ['facets'] });
      void client.invalidateQueries({ queryKey: ['document'] });
    }
    wasBusy.current = busy;
  }, [busy, client]);
  return query;
}
