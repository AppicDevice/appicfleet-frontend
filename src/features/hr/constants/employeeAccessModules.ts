import { PERMISSIONS } from '@/app/router/access'
import type { MessageKey } from '@/i18n'

/**
 * Modules assignable to staff/driver logins from the Employee form.
 * Keys must stay aligned with backend `employee-access-modules.ts`.
 */
export const EMPLOYEE_ACCESS_MODULES = [
  {
    key: 'fleet',
    labelKey: 'hr.employees.modules.fleet' as MessageKey,
    permissionKeys: [PERMISSIONS.vehicleView],
  },
  {
    key: 'customers',
    labelKey: 'hr.employees.modules.customers' as MessageKey,
    permissionKeys: [PERMISSIONS.customerView],
  },
  {
    key: 'bookings',
    labelKey: 'hr.employees.modules.bookings' as MessageKey,
    permissionKeys: [PERMISSIONS.bookingView, PERMISSIONS.bookingViewCalendar],
  },
  {
    key: 'crm',
    labelKey: 'hr.employees.modules.crm' as MessageKey,
    permissionKeys: [PERMISSIONS.crmLeadView],
  },
  {
    key: 'contracts',
    labelKey: 'hr.employees.modules.contracts' as MessageKey,
    permissionKeys: [PERMISSIONS.contractView],
  },
  {
    key: 'finance',
    labelKey: 'hr.employees.modules.finance' as MessageKey,
    permissionKeys: [
      PERMISSIONS.invoiceView,
      PERMISSIONS.paymentView,
      PERMISSIONS.receiptView,
      PERMISSIONS.creditNoteView,
      PERMISSIONS.debitNoteView,
      PERMISSIONS.depositView,
      PERMISSIONS.expenseView,
      PERMISSIONS.bankingView,
    ],
  },
  {
    key: 'accounting',
    labelKey: 'hr.employees.modules.accounting' as MessageKey,
    permissionKeys: [PERMISSIONS.accountingView],
  },
  {
    key: 'procurement',
    labelKey: 'hr.employees.modules.procurement' as MessageKey,
    permissionKeys: [
      PERMISSIONS.vendorView,
      PERMISSIONS.lpoView,
      PERMISSIONS.vendorBillView,
      PERMISSIONS.serviceView,
      PERMISSIONS.serviceReminderView,
    ],
  },
  {
    key: 'charges',
    labelKey: 'hr.employees.modules.charges' as MessageKey,
    permissionKeys: [
      PERMISSIONS.fineView,
      PERMISSIONS.tollView,
      PERMISSIONS.refundView,
      PERMISSIONS.fineImportView,
    ],
  },
  {
    key: 'compliance',
    labelKey: 'hr.employees.modules.compliance' as MessageKey,
    permissionKeys: [
      PERMISSIONS.taxView,
      PERMISSIONS.taxViewReports,
      PERMISSIONS.einvoiceView,
    ],
  },
  {
    key: 'hr',
    labelKey: 'hr.employees.modules.hr' as MessageKey,
    permissionKeys: [
      PERMISSIONS.hrEmployeeView,
      PERMISSIONS.hrDepartmentView,
      PERMISSIONS.hrPositionView,
      PERMISSIONS.hrEmployeeDocumentView,
    ],
  },
  {
    key: 'payroll',
    labelKey: 'hr.employees.modules.payroll' as MessageKey,
    permissionKeys: [
      PERMISSIONS.payrollView,
      PERMISSIONS.payrollCompensationView,
      PERMISSIONS.payrollPayslipView,
      PERMISSIONS.payrollPaymentView,
    ],
  },
  {
    key: 'workforce',
    labelKey: 'hr.employees.modules.workforce' as MessageKey,
    permissionKeys: [
      PERMISSIONS.attendanceView,
      PERMISSIONS.scheduleView,
      PERMISSIONS.shiftView,
      PERMISSIONS.leaveView,
      PERMISSIONS.holidayView,
      PERMISSIONS.overtimeView,
    ],
  },
  {
    key: 'recruitment',
    labelKey: 'hr.employees.modules.recruitment' as MessageKey,
    permissionKeys: [
      PERMISSIONS.recruitmentView,
      PERMISSIONS.requisitionView,
      PERMISSIONS.candidateView,
      PERMISSIONS.applicationView,
      PERMISSIONS.interviewView,
      PERMISSIONS.offerView,
      PERMISSIONS.onboardingView,
    ],
  },
  {
    key: 'performance',
    labelKey: 'hr.employees.modules.performance' as MessageKey,
    permissionKeys: [
      PERMISSIONS.performanceCycleView,
      PERMISSIONS.performanceReviewViewSelf,
      PERMISSIONS.performanceGoalView,
      PERMISSIONS.performanceAnalyticsView,
    ],
  },
  {
    key: 'reports',
    labelKey: 'hr.employees.modules.reports' as MessageKey,
    permissionKeys: [
      PERMISSIONS.reportsView,
      PERMISSIONS.reportsOperational,
      PERMISSIONS.reportsFinancial,
    ],
  },
  {
    key: 'investors',
    labelKey: 'hr.employees.modules.investors' as MessageKey,
    permissionKeys: [PERMISSIONS.investorsView],
  },
  {
    key: 'users',
    labelKey: 'hr.employees.modules.users' as MessageKey,
    permissionKeys: [PERMISSIONS.usersView],
  },
  {
    key: 'configuration',
    labelKey: 'hr.employees.modules.configuration' as MessageKey,
    permissionKeys: [
      PERMISSIONS.configView,
      PERMISSIONS.rolesView,
      PERMISSIONS.formsView,
      PERMISSIONS.workflowsView,
      PERMISSIONS.addonsView,
      PERMISSIONS.branchesView,
      PERMISSIONS.legalEntitiesView,
    ],
  },
] as const

export type EmployeeAccessModuleKey = (typeof EMPLOYEE_ACCESS_MODULES)[number]['key']
