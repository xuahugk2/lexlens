import type { BackupResponse } from '@shared/contracts';
import { useMutation } from '@tanstack/react-query';
import { api } from '../lib/api';

export function useBackup() {
  return useMutation<BackupResponse, Error, string>({
    mutationFn: (folder) => api('POST /api/backup', { body: { folder } }),
  });
}

export function useRevealBackup() {
  return useMutation<void, Error>({ mutationFn: () => api('POST /api/backup/reveal') });
}
