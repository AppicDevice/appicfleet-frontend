import { useEffect, useState } from 'react'
import { PageHeader } from '@/components/layout/PageHeader'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Select } from '@/components/ui/Input'
import { LoadingState } from '@/components/feedback/LoadingState'
import { ErrorState } from '@/components/feedback/ErrorState'
import {
  useGetDesignTokensQuery,
  useGetThemePreferenceQuery,
  useSaveThemePreferenceMutation,
} from '@/features/platform/api/platformApi'
import { useTheme } from '@/features/ui/hooks/useTheme'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'

export function AppearancePage() {
  const { t } = useTranslation()
  useDocumentTitle(t('platform.appearance.title'))
  const { theme, changeTheme } = useTheme()
  const [selected, setSelected] = useState(theme)
  const [error, setError] = useState<string>()
  const [message, setMessage] = useState<string>()

  const themeQuery = useGetThemePreferenceQuery()
  const tokensQuery = useGetDesignTokensQuery()
  const [saveTheme, saveState] = useSaveThemePreferenceMutation()

  useEffect(() => {
    const remote = themeQuery.data?.theme
    if (typeof remote !== 'string') return
    setSelected(remote as typeof theme)
    changeTheme(remote as typeof theme)
  }, [themeQuery.data?.theme, changeTheme])

  const tokens = Array.isArray(tokensQuery.data?.tokens)
    ? (tokensQuery.data.tokens as Array<{ key: string; cssVar: string; group: string }>)
    : []

  return (
    <>
      <PageHeader title={t('platform.appearance.title')} description={t('platform.appearance.description')} />
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {message ? <Alert tone="success">{message}</Alert> : null}

      {themeQuery.isLoading ? <LoadingState label={t('platform.appearance.loading')} /> : null}
      {themeQuery.error ? <ErrorState error={themeQuery.error} onRetry={themeQuery.refetch} /> : null}

      <Card title={t('platform.appearance.theme')} description={t('platform.appearance.themeHelp')}>
        <div className="grid gap-3 md:grid-cols-[1fr_auto] md:items-end">
          <Select
            label={t('platform.appearance.theme')}
            value={selected}
            onChange={(e) => setSelected(e.target.value as typeof theme)}
            options={[
              { value: 'system', label: t('platform.appearance.system') },
              { value: 'light', label: t('platform.appearance.light') },
              { value: 'dark', label: t('platform.appearance.dark') },
            ]}
          />
          <Button
            type="button"
            loading={saveState.isLoading}
            onClick={async () => {
              setError(undefined)
              try {
                await saveTheme({ theme: selected }).unwrap()
                changeTheme(selected)
                setMessage(t('platform.appearance.saved'))
              } catch (err) {
                setError(normalizeApiError(err).message)
              }
            }}
          >
            {t('common.save')}
          </Button>
        </div>
      </Card>

      <Card title={t('platform.appearance.tokens')} description={t('platform.appearance.tokensHelp')} className="mt-4">
        {tokensQuery.isLoading ? <LoadingState label={t('platform.appearance.loading')} /> : null}
        <ul className="grid gap-2 md:grid-cols-2">
          {tokens.map((token) => (
            <li key={token.key} className="border-line rounded-lg border px-3 py-2 text-sm">
              <p className="text-ink font-medium">{token.key}</p>
              <p className="text-muted" dir="ltr">
                {token.cssVar} · {token.group}
              </p>
            </li>
          ))}
        </ul>
      </Card>
    </>
  )
}
