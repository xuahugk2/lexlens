import type { IndexStatusResponse } from '@shared/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';

export function useRebuild() {
  const client = useQueryClient();
  return useMutation<IndexStatusResponse, Error>({
    mutationFn: () => api('POST /api/index/rebuild'),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['index-status'] });
    },
  });
}
