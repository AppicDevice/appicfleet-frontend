import { Outlet, useLocation } from 'react-router'
import { LoadingState } from '@/components/feedback/LoadingState'
import { RouteErrorBoundary } from '@/components/feedback/RouteErrorBoundary'
import { Sidebar } from '@/components/layout/Sidebar'
import { TopBar } from '@/components/layout/TopBar'
import { Alert } from '@/components/ui/Alert'
import { appConfig } from '@/config/app.config'
import { FleetAssistant } from '@/features/assistant/components/FleetAssistant'
import { useOrganizationScope } from '@/features/organizations/hooks/useOrganizationScope'
import { useTranslation } from '@/i18n'

/** Platform routes that remain usable before a working organization is chosen. */
function isPlatformRoute(pathname: string): boolean {
  const { organizations, profile, users } = appConfig.routes
  return (
    pathname === profile ||
    pathname === organizations ||
    pathname.startsWith(`${organizations}/`) ||
    pathname === users ||
    pathname.startsWith(`${users}/`)
  )
}

export function AppShell() {
  const { t } = useTranslation()
  const location = useLocation()
  const scope = useOrganizationScope()
  const bypassOrganizationGate = isPlatformRoute(location.pathname)

  return (
    <div className="flex min-h-svh bg-transparent">
      <a
        href="#main"
        className="focus:bg-surface sr-only focus:not-sr-only focus:absolute focus:top-3 focus:start-3 focus:z-[var(--z-max)] focus:rounded-md focus:px-3 focus:py-2"
      >
        {t('common.skipToContent')}
      </a>
      {/* Sidebar is first in DOM so flex + html[dir=rtl] places it on the right in Arabic. */}
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar />
        <main id="main" className="flex min-h-0 flex-1 flex-col px-3 py-4 sm:px-4 sm:py-5 lg:px-6">
          <div className="mx-auto flex w-full max-w-[var(--content-max-width)] flex-1 flex-col gap-5">
            {scope.required && scope.isLoading ? (
              <LoadingState label={t('common.loading')} />
            ) : scope.needsOrganization && !bypassOrganizationGate ? (
              <Alert tone="info">{t('organizations.workingScope.required')}</Alert>
            ) : (
              <RouteErrorBoundary resetKey={`${location.pathname}:${scope.organizationId ?? 'platform'}`}>
                <Outlet key={scope.organizationId ?? 'platform'} />
              </RouteErrorBoundary>
            )}
          </div>
        </main>
      </div>
      <FleetAssistant />
    </div>
  )
}
