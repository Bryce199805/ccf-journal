import { ApiError } from '@/api/client'
import type { EntryDetailResponse, FavoritesResponse } from '@/api/types'
import { useRef } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { fetchFavorites, addFavorite, removeFavorite, updateFavoriteTags } from '@/api/favorites'

export function useFavorites(deviceId: string) {
  return useQuery({
    queryKey: ['favorites', deviceId],
    queryFn: () => fetchFavorites(deviceId),
  })
}

export function useToggleFavorite(deviceId: string) {
  const qc = useQueryClient()
  const pending = useRef(false)

  const mutation = useMutation({
    mutationFn: ({ entryId, isFav, tags }: { entryId: number; isFav: boolean; tags?: string[] }) =>
      isFav ? removeFavorite({ device_id: deviceId, entry_id: entryId, tags })
        : addFavorite({ device_id: deviceId, entry_id: entryId, tags }),
    onSettled: async (_, error, { entryId, isFav }) => {
      const queryKey = ['favorites', deviceId]
      try {
        // Keep the counter in sync without downloading all IDs on each click.
        // Reconcile from the server when a read is pending or the write failed.
        if (error || qc.isFetching({ queryKey }) || !qc.getQueryData(queryKey)) {
          await qc.cancelQueries({ queryKey })
          await qc.invalidateQueries({ queryKey })
        } else {
          qc.setQueryData<FavoritesResponse>(queryKey, previous => {
            if (!previous) return previous
            const ids = previous.entry_ids.filter(id => id !== entryId)
            return { entry_ids: isFav ? ids : [entryId, ...ids] }
          })
        }
        await Promise.all([
          qc.invalidateQueries({ queryKey: ['entries'] }),
          qc.invalidateQueries({ queryKey: ['entry'], predicate: q => q.queryKey[2] === deviceId &&
            (q.queryKey[1] === entryId || (q.state.data as EntryDetailResponse | undefined)?.entry?.id === entryId) }),
          qc.invalidateQueries({ queryKey: ['tags', deviceId] }),
        ])
      } finally { pending.current = false }
    },
  })

  const toggle = (entryId: number, isFav: boolean, tags?: string[]) => {
    if (pending.current) return
    pending.current = true
    mutation.mutate({ entryId, isFav, tags })
  }

  return { toggle, isError: mutation.isError, isPending: mutation.isPending, conflict: mutation.error instanceof ApiError && mutation.error.status === 409 }
}

export function useUpdateFavoriteTags(deviceId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ entryId, tags }: { entryId: number; tags: string[] }) =>
      updateFavoriteTags(deviceId, entryId, tags),
    onSettled: () => Promise.all([
      qc.invalidateQueries({ queryKey: ['entries'] }),
      qc.invalidateQueries({ queryKey: ['tags'] }),
    ]),
  })
}
