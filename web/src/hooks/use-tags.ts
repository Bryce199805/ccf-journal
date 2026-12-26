import { createContext } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { fetchTags, createTag, updateTag, deleteTag } from '@/api/tags'
import type { CreateTagRequest } from '@/api/types'

export const OpenTagManager = createContext<() => void>(() => {})

export function useTags(deviceId: string, enabled = true) {
  return useQuery({
    queryKey: ['tags', deviceId],
    enabled,
    queryFn: () => fetchTags(deviceId),
    select: (data) => data.tags,
  })
}

export function useCreateTag(deviceId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (req: CreateTagRequest) => createTag(req),
    onSettled: () => qc.invalidateQueries({ queryKey: ['tags', deviceId] }),
  })
}

export function useUpdateTag(deviceId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...req }: { id: number } & CreateTagRequest) => updateTag(id, req),
    onSettled: () => Promise.all([
      qc.invalidateQueries({ queryKey: ['tags', deviceId] }),
      qc.invalidateQueries({ queryKey: ['entries'] }),
    ]),
  })
}

export function useDeleteTag() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => deleteTag(id),
    onSettled: () => qc.invalidateQueries({ queryKey: ['tags'] }),
  })
}
