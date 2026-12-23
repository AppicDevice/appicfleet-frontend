import { useState } from 'react'
import { PERMISSIONS } from '@/app/router/access'
import { Button } from '@/components/ui/Button'
import { env } from '@/config/env'
import { usePermissions } from '@/features/auth/hooks/usePermissions'
import {
  useGetIntegrationCredentialQuery,
  useIssueIntegrationApiKeyMutation,
} from '@/features/integrations/api/integrationsApi'
import { useTranslation } from '@/i18n'

export function IngestHint({ path }: { path: '/salik' | '/rta' }) {
  const { t } = useTranslation()
  const { can } = usePermissions()
  const canManage = can(PERMISSIONS.organizationsManage)
  const credential = useGetIntegrationCredentialQuery(undefined, { skip: !canManage })
  const [issueKey, issueState] = useIssueIntegrationApiKeyMutation()
  const [issued, setIssued] = useState<string | null>(null)
  const url = `${env.apiUrl}${path}`

  return (
    <div className="border-line bg-surface grid gap-2 rounded-lg border p-4 text-sm">
      <p className="text-ink font-medium">{t('integrations.ingestTitle')}</p>
      <p className="text-muted">
        {t('integrations.ingestHint')} <code dir="ltr">{url}</code>
      </p>
      {canManage ? (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            loading={issueState.isLoading}
            onClick={async () => {
              const result = await issueKey().unwrap()
              setIssued(result.apiKey)
            }}
          >
            {credential.data?.hasApiKey ? t('integrations.rotateKey') : t('integrations.issueKey')}
          </Button>
          {credential.data?.keyPrefix ? (
            <span className="text-muted" dir="ltr">
              {t('integrations.keyPrefix')}: {credential.data.keyPrefix}…
            </span>
          ) : null}
        </div>
      ) : null}
      {issued ? (
        <p className="text-ink break-all" dir="ltr">
          {t('integrations.copyKey')}: {issued}
        </p>
      ) : null}
    </div>
  )
}
