import type { DocumentDto, DocumentInput, UpdateDocumentRequest } from '@shared/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, uploadDocument } from '../lib/api';

/** Create, update and remove. Each refreshes the lists and starts index-status polling. */
export function useDocumentMutations() {
  const client = useQueryClient();
  // Not awaited: a refetch that retries (INDEX_LOADING at startup) must not keep a dialog open.
  const refresh = () => {
    void Promise.all([
      client.invalidateQueries({ queryKey: ['search'] }),
      client.invalidateQueries({ queryKey: ['facets'] }),
      client.invalidateQueries({ queryKey: ['index-status'] }),
      client.invalidateQueries({ queryKey: ['document'] }),
      client.invalidateQueries({ queryKey: ['needs-metadata'] }),
    ]);
  };
  const create = useMutation<DocumentDto, Error, { input: DocumentInput; file: File }>({
    mutationFn: ({ input, file }) => uploadDocument(input, file),
    onSuccess: refresh,
  });
  const update = useMutation<DocumentDto, Error, { id: number; body: UpdateDocumentRequest }>({
    mutationFn: ({ id, body }) => api('PATCH /api/documents/:id', { params: { id }, body }),
    onSuccess: refresh,
  });
  const remove = useMutation<void, Error, number>({
    mutationFn: (id) => api('DELETE /api/documents/:id', { params: { id } }),
    onSuccess: refresh,
  });
  return { create, update, remove };
}
