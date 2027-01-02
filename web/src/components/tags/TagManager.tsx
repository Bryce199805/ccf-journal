import { ApiError } from '@/api/client'
import { useState } from 'react'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import { RequestError } from '@/components/shared/RequestError'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useTags, useCreateTag, useDeleteTag } from '@/hooks/use-tags'
import { TagBadge } from './TagBadge'
import { TAG_COLORS } from '@/lib/tag-colors'
import { useLocale } from '@/lib/locale-context'
import { Check, Plus, Trash2, Loader2 } from 'lucide-react'

interface TagManagerProps {
  onLogin?: () => void
  open: boolean
  onOpenChange: (open: boolean) => void
  deviceId: string
}

export function TagManager({ open, onOpenChange, deviceId, onLogin }: TagManagerProps) {
  const { t } = useLocale()
  const { data: tags, isLoading, isError, refetch } = useTags(deviceId, !onLogin)
  const createTag = useCreateTag(deviceId)
  const deleteTag = useDeleteTag()
  const [newName, setNewName] = useState('')
  const [newColor, setNewColor] = useState('')
  const [errorMsg, setErrorMsg] = useState('')

  const handleCreate = () => {
    if (!newName.trim() || createTag.isPending) return
    createTag.mutate(
      { name: newName.trim(), color: newColor },
      { onSuccess: () => { setNewName(''); setNewColor(''); setErrorMsg('') }, onError: () => setErrorMsg(t('tag.createFailed')) },
    )
  }

  const handleDelete = (id: number) => {
    setErrorMsg('')
    deleteTag.mutate(id, {
      onError: error => setErrorMsg(error instanceof ApiError && error.status === 409
        ? t('tag.deleteInUse')
        : t('tag.deleteFailed')),
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent onClick={e => e.stopPropagation()} aria-describedby={undefined} className="max-w-[calc(100%-2rem)] sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{t('tag.manageTitle')}</DialogTitle>
        </DialogHeader>
        {onLogin ? (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">{t('tag.loginHint')}</p>
            <Button className="w-full" onClick={onLogin}>{t('header.loginOrRegister')}</Button>
          </div>
        ) : <div className="space-y-3">
          {isLoading && <p role="status" className="text-sm text-muted-foreground">{t('tag.loading')}</p>}
          {isError && <RequestError onRetry={() => void refetch()} />}
          {!isLoading && !isError && !tags?.length && <p className="text-sm text-muted-foreground">{t('tag.noneYet')}</p>}
          {errorMsg && (
            <div role="alert" className="text-xs text-destructive bg-destructive/10 rounded px-2 py-1.5">{errorMsg}</div>
          )}
          {tags && tags.length > 0 && (
            <div className="space-y-1.5">
              {tags.map((tag: { id?: number; name: string; color: string }) => (
                <div key={tag.name} className="flex items-center justify-between px-2 py-1.5 rounded hover:bg-muted">
                  <TagBadge name={tag.name} color={tag.color} />
                  {tag.id && (
                    <button
                      aria-label={t('tag.deleteAria', { name: tag.name })}
                      disabled={deleteTag.isPending}
                      onClick={() => handleDelete(tag.id!)}
                      className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          <div className="border-t pt-3">
            <div className="text-xs font-medium text-muted-foreground mb-2">{t('tag.createHeading')}</div>
            <div className="flex gap-2">
              <Input
                placeholder={t('tag.namePlaceholder')}
                aria-label={t('tag.nameAria')}
                value={newName}
                onChange={e => setNewName(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && !e.nativeEvent.isComposing && e.keyCode !== 229 && handleCreate()}
                className="h-10 text-base sm:text-sm"
                maxLength={20}
              />
              <Button size="sm" aria-label={t('tag.createAria')} className="h-10" onClick={handleCreate} disabled={!newName.trim() || createTag.isPending}>
                {createTag.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
              </Button>
            </div>
            <div className="flex flex-wrap gap-1.5 mt-2">
              {TAG_COLORS.map((c) => {
                const selected = newColor === c.key
                return (
                  <button
                    key={c.key}
                    type="button"
                    aria-label={t('tag.colorAria', { color: c.key })}
                    aria-pressed={selected}
                    className={`inline-flex w-8 h-8 items-center justify-center rounded-full ${c.bg} ${c.text} border-2 transition-transform hover:scale-105 ${selected ? 'border-primary' : 'border-transparent'}`}
                    onClick={() => setNewColor(selected ? '' : c.key)}
                  >
                    {selected && <Check className="size-3.5" aria-hidden="true" />}
                  </button>
                )
              })}
            </div>
          </div>
        </div>}
      </DialogContent>
    </Dialog>
  )
}
