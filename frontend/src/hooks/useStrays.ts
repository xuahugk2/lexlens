import type { DuplicateFile, NestedFolder, RescanResponse } from '@shared/contracts';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '../lib/api';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * The copies and folders a rescan found but did not add, and deleting them. Every delete is confirmed
 * first; rows leave the list as the server confirms them, and a row that failed stays with its reason.
 */
export function useStrays(result: RescanResponse | undefined) {
  const remove = useMutation({
    mutationFn: (paths: string[]) => api('POST /api/documents/rescan/delete', { body: { paths } }),
  });
  const [gone, setGone] = useState<ReadonlySet<string>>(new Set());
  const [reasons, setReasons] = useState<Readonly<Record<string, string>>>({});
  const [pending, setPending] = useState<string[] | null>(null);
  const [deletedCount, setDeletedCount] = useState(0);

  const copies: DuplicateFile[] = (result?.duplicates ?? []).filter((d) => !gone.has(d.path));
  const folders: NestedFolder[] = (result?.nestedFolders ?? []).filter((f) => !gone.has(f.path));

  const question = (() => {
    if (!pending) return '';
    const nCopies = copies.filter((c) => pending.includes(c.path)).length;
    const nFolders = folders.filter((f) => pending.includes(f.path)).length;
    const what = [
      nCopies > 0 && plural(nCopies, 'copy', 'copies'),
      nFolders > 0 && plural(nFolders, 'folder', 'folders'),
    ]
      .filter(Boolean)
      .join(' and ');
    const order = nFolders > 0 ? ' The files in a folder are deleted first, then the folder.' : '';
    return `Delete ${what}?${order} This cannot be undone.`;
  })();

  return {
    copies,
    folders,
    total: copies.length + folders.length,
    reasons,
    pending,
    question,
    deletedCount,
    busy: remove.isPending,
    error: remove.error,
    ask: (paths: string[]) => {
      remove.reset();
      setPending(paths);
    },
    keep: () => setPending(null),
    confirm: () => {
      if (!pending) return;
      const paths = pending;
      setPending(null);
      remove.mutate(paths, {
        onSuccess: (res) => {
          setGone((prev) => new Set([...prev, ...res.deleted]));
          setReasons((prev) => {
            const next = { ...prev };
            for (const p of res.deleted) delete next[p];
            for (const f of res.failed) next[f.path] = f.message;
            return next;
          });
          setDeletedCount((n) => n + res.deleted.length);
        },
      });
    },
    allPaths: () => [...copies.map((c) => c.path), ...folders.map((f) => f.path)],
  };
}
