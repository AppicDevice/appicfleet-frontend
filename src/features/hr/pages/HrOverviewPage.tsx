import { Link } from 'react-router'
import { QueryState } from '@/components/feedback/QueryState'
import { PageHeader } from '@/components/layout/PageHeader'
import { buttonClassName } from '@/components/ui/buttonStyles'
import { appConfig } from '@/config/app.config'
import { KpiCard } from '@/features/reports/components/KpiCard'
import { useGetHrSummaryQuery } from '@/features/hr/api/hrApi'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTranslation } from '@/i18n'

const secondaryLink = buttonClassName({ variant: 'secondary' })

export function HrOverviewPage() {
  const { t } = useTranslation()
  useDocumentTitle(t('hr.overview.title'))
  const query = useGetHrSummaryQuery()

  return (
    <>
      <PageHeader
        title={t('hr.overview.title')}
        description={t('hr.overview.description')}
        action={
          <div className="flex flex-wrap gap-2">
            <Link className={buttonClassName()} to={appConfig.routes.hrEmployees}>
              {t('hr.nav.employees')}
            </Link>
            <Link className={secondaryLink} to={appConfig.routes.hrDepartments}>
              {t('hr.nav.departments')}
            </Link>
            <Link className={secondaryLink} to={appConfig.routes.hrPositions}>
              {t('hr.nav.positions')}
            </Link>
            <Link className={secondaryLink} to={appConfig.routes.hrDocumentExpiry}>
              {t('hr.nav.documentExpiry')}
            </Link>
            <Link className={secondaryLink} to={appConfig.routes.hrCommission}>
              {t('hr.nav.commission')}
            </Link>
            <Link className={secondaryLink} to={appConfig.routes.hrRecoveries}>
              {t('hr.nav.recoveries')}
            </Link>
            <Link className={secondaryLink} to={appConfig.routes.hrEncashments}>
              {t('hr.nav.encashments')}
            </Link>
            <Link className={secondaryLink} to={appConfig.routes.hrAdvances}>
              {t('hr.nav.advances')}
            </Link>
            <Link className={secondaryLink} to={appConfig.routes.hrSettlements}>
              {t('hr.nav.settlements')}
            </Link>
            <Link className={secondaryLink} to={appConfig.routes.hrPayrollLocks}>
              {t('hr.nav.payrollLocks')}
            </Link>
            <Link className={secondaryLink} to={appConfig.routes.payroll}>
              {t('navigation.payroll')}
            </Link>
            <Link className={secondaryLink} to={appConfig.routes.workforce}>
              {t('navigation.workforce')}
            </Link>
            <Link className={secondaryLink} to={appConfig.routes.workforceAttendance}>
              {t('hr.employees.attendanceLink')}
            </Link>
            <Link className={secondaryLink} to={appConfig.routes.workforceLeave}>
              {t('hr.employees.leaveLink')}
            </Link>
            <Link className={secondaryLink} to={appConfig.routes.recruitment}>
              {t('hr.employees.recruitmentLink')}
            </Link>
          </div>
        }
      />
      <QueryState
        data={query.data}
        isLoading={query.isLoading}
        isFetching={query.isFetching && !query.isLoading}
        error={query.error}
        onRetry={query.refetch}
        isEmpty={() => false}
        emptyTitle={t('hr.emptyTitle')}
        emptyDescription={t('hr.emptyDescription')}
      >
        {(data) => {
          const totals = (data.totals ?? {}) as Record<string, number>
          const documents = (data.documents ?? {}) as Record<string, number>
          return (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <KpiCard label={t('hr.kpis.total')} value={String(totals.employees ?? 0)} />
              <KpiCard label={t('hr.kpis.active')} value={String(totals.active ?? 0)} />
              <KpiCard label={t('hr.kpis.onLeave')} value={String(totals.onLeave ?? 0)} />
              <KpiCard
                label={t('hr.kpis.expiringDocs')}
                value={String(documents.expiringSoon ?? 0)}
              />
            </div>
          )
        }}
      </QueryState>
    </>
  )
}
