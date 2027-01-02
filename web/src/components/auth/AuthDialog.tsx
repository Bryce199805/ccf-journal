import { ApiError } from '@/api/client'
import { useState, type FormEvent } from 'react'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useLocale } from '@/lib/locale-context'
import { Eye, EyeOff, Loader2 } from 'lucide-react'

interface AuthDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onLogin: (username: string, password: string) => Promise<unknown>
  onRegister: (username: string, password: string) => Promise<unknown>
}

export function AuthDialog({ open, onOpenChange, onLogin, onRegister }: AuthDialogProps) {
  const { t } = useLocale()
  const [tab, setTab] = useState<'login' | 'register'>('login')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault()
    if (loading || !username || !password) return

    setError('')
    setLoading(true)
    try {
      if (tab === 'login') {
        await onLogin(username, password)
      } else {
        await onRegister(username, password)
      }
      setUsername('')
      setPassword('')
      setShowPassword(false)
      onOpenChange(false)
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) setError(t('auth.invalidCredentials'))
      else if (error instanceof ApiError && error.status === 409) setError(t('auth.usernameExists'))
      else if (error instanceof ApiError && error.status === 429) setError(t('auth.tooManyRequests'))
      else if (error instanceof ApiError && error.status === 400 && tab === 'register') setError(t('auth.invalidInput'))
      else setError(tab === 'login' ? t('auth.loginFailed') : t('auth.registerFailed'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby={undefined} className="max-w-[calc(100%-2rem)] sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{tab === 'login' ? t('auth.login') : t('auth.register')}</DialogTitle>
        </DialogHeader>
        <div className="flex rounded-lg border p-0.5 bg-muted/50 mb-4">
          <button
            type="button"
            className={`flex-1 px-4 py-1.5 text-xs font-semibold rounded-md transition-all ${
              tab === 'login' ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
            }`}
            onClick={() => { setTab('login'); setError('') }}
          >
            {t('auth.login')}
          </button>
          <button
            type="button"
            className={`flex-1 px-4 py-1.5 text-xs font-semibold rounded-md transition-all ${
              tab === 'register' ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
            }`}
            onClick={() => { setTab('register'); setError('') }}
          >
            {t('auth.register')}
          </button>
        </div>
        <form className="space-y-3" onSubmit={handleSubmit}>
          <div className="space-y-1.5">
            <label htmlFor="auth-username" className="block text-xs font-medium text-muted-foreground">{t('auth.username')}</label>
            <Input
              id="auth-username"
              placeholder={t('auth.username')}
              value={username}
              onChange={e => setUsername(e.target.value)}
              autoComplete="username"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="auth-password" className="block text-xs font-medium text-muted-foreground">{t('auth.password')}</label>
            <div className="relative">
              <Input
                id="auth-password"
                type={showPassword ? 'text' : 'password'}
                placeholder={t('auth.password')}
                className="pr-10"
                value={password}
                onChange={e => setPassword(e.target.value)}
                autoComplete={tab === 'register' ? 'new-password' : 'current-password'}
              />
              <button
                type="button"
                aria-label={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
                onClick={() => setShowPassword(v => !v)}
                className="absolute right-0 top-0 inline-flex h-full w-10 items-center justify-center rounded-r-md text-muted-foreground hover:text-foreground"
              >
                {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
            {tab === 'register' && (
              <p className="text-[11px] leading-relaxed text-muted-foreground">{t('auth.registerHint')}</p>
            )}
          </div>
          {error && <div role="alert" className="text-xs text-destructive">{error}</div>}
          <Button className="w-full" type="submit" disabled={loading || !username || !password}>
            {loading && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            {tab === 'login' ? t('auth.login') : t('auth.register')}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}
