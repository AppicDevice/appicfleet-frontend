import { useEffect, useRef, useState } from 'react'
import { Alert } from '@/components/ui/Alert'
import { Button } from '@/components/ui/Button'
import { Input, Select } from '@/components/ui/Input'
import { Modal, ModalActions } from '@/components/ui/Modal'
import { useBranchOptions } from '@/features/branches/hooks/useBranchOptions'
import { FileField, Section } from '@/features/contracts/components/ContractFormFields'
import { useLegalEntityOptions } from '@/features/legal-entities/hooks/useLegalEntityOptions'
import { useProcurementOptions } from '@/features/procurement/hooks/useProcurementOptions'
import type {
  VendorDetail,
  VendorWriteBody,
} from '@/features/procurement/schemas/procurement.schema'
import { useTranslation } from '@/i18n'
import { normalizeApiError } from '@/lib/api/apiError'
import { isTodayOrFutureDate, todayDateInput } from '@/utils/dates'

type Props = {
  open: boolean
  vendor?: VendorDetail
  onClose: () => void
  onSubmit: (body: VendorWriteBody) => Promise<void>
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ''))
    reader.onerror = () => reject(reader.error ?? new Error('Could not read file'))
    reader.readAsDataURL(file)
  })
}

export function VendorFormDialog({ open, vendor, onClose, onSubmit }: Props) {
  const { t } = useTranslation()
  const legalEntities = useLegalEntityOptions()
  const branches = useBranchOptions()
  const isEdit = Boolean(vendor)
  const sessionKeyRef = useRef('')

  const [legalEntityId, setLegalEntityId] = useState('')
  const [branchId, setBranchId] = useState('')
  const [name, setName] = useState('')
  const [addressLine1, setAddressLine1] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [taxRegistration, setTaxRegistration] = useState('')
  const [licenseExpiresOn, setLicenseExpiresOn] = useState('')
  const [isVatRegistered, setIsVatRegistered] = useState(false)
  const [vendorType, setVendorType] = useState('general')
  const [paymentTerms, setPaymentTerms] = useState('net_30')
  const [currency, setCurrency] = useState('AED')
  const [bankName, setBankName] = useState('')
  const [bankAccountNumber, setBankAccountNumber] = useState('')
  const [iban, setIban] = useState('')
  const options = useProcurementOptions()
  const [certificateFiles, setCertificateFiles] = useState<File[]>([])
  const [savedCertificateName, setSavedCertificateName] = useState('')
  const [savedCertificateDataUrl, setSavedCertificateDataUrl] = useState('')
  const [savedCertificateMimeType, setSavedCertificateMimeType] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) {
      sessionKeyRef.current = ''
      return
    }
    const sessionKey = vendor?.id ?? 'create'
    if (sessionKeyRef.current === sessionKey) return
    sessionKeyRef.current = sessionKey

    if (vendor) {
      setLegalEntityId(vendor.legalEntityId)
      setBranchId(vendor.branchId)
      setName(vendor.name)
      setAddressLine1(vendor.addressLine1 ?? '')
      setPhone(vendor.phone ?? '')
      setEmail(vendor.email ?? '')
      setTaxRegistration(vendor.taxRegistration ?? '')
      setLicenseExpiresOn(vendor.licenseExpiresOn ? vendor.licenseExpiresOn.slice(0, 10) : '')
      setIsVatRegistered(Boolean(vendor.isVatRegistered))
      setVendorType(vendor.vendorType)
      setPaymentTerms(vendor.paymentTerms)
      setCurrency(vendor.currency ?? 'AED')
      setBankName(vendor.bankName ?? '')
      setBankAccountNumber(vendor.bankAccountNumber ?? '')
      setIban(vendor.iban ?? '')
      setCertificateFiles([])
      setSavedCertificateName(vendor.vatCertificateFileName ?? '')
      setSavedCertificateDataUrl(vendor.vatCertificateDataUrl ?? '')
      setSavedCertificateMimeType(vendor.vatCertificateMimeType ?? '')
      setError('')
      return
    }

    setLegalEntityId('')
    setBranchId('')
    setName('')
    setAddressLine1('')
    setPhone('')
    setEmail('')
    setTaxRegistration('')
    setLicenseExpiresOn('')
    setIsVatRegistered(false)
    setVendorType('general')
    setPaymentTerms('net_30')
    setCurrency('AED')
    setBankName('')
    setBankAccountNumber('')
    setIban('')
    setCertificateFiles([])
    setSavedCertificateName('')
    setSavedCertificateDataUrl('')
    setSavedCertificateMimeType('')
    setError('')
  }, [open, vendor])

  useEffect(() => {
    if (!open || vendor) return
    setLegalEntityId((current) => current || legalEntities.options[0]?.value || '')
    setBranchId((current) => current || branches.items[0]?.id || '')
  }, [open, vendor, legalEntities.options, branches.items])

  const licenseExpiryMin = todayDateInput()

  const submit = async () => {
    setError('')
    if (!legalEntityId || !branchId || !name.trim()) {
      setError(t('procurement.form.required'))
      return
    }
    if (licenseExpiresOn && !isTodayOrFutureDate(licenseExpiresOn)) {
      setError(t('procurement.form.expiryMustBeFuture'))
      return
    }
    setBusy(true)
    try {
      const nextFile = certificateFiles[0]
      let certificateName = savedCertificateName || undefined
      let certificateDataUrl = savedCertificateDataUrl || undefined
      let certificateMimeType = savedCertificateMimeType || undefined

      if (nextFile) {
        certificateName = nextFile.name
        certificateDataUrl = await fileToDataUrl(nextFile)
        certificateMimeType = nextFile.type || undefined
      }

      await onSubmit({
        legalEntityId,
        branchId,
        name: name.trim(),
        vendorType,
        paymentTerms,
        currency: currency.trim().toUpperCase() || 'AED',
        bankName: bankName.trim() || undefined,
        bankAccountNumber: bankAccountNumber.trim() || undefined,
        iban: iban.trim() || undefined,
        addressLine1: addressLine1.trim() || undefined,
        phone: phone.trim() || undefined,
        email: email.trim() || undefined,
        taxRegistration: taxRegistration.trim() || undefined,
        isVatRegistered,
        licenseExpiresOn: licenseExpiresOn
          ? new Date(`${licenseExpiresOn}T00:00:00.000Z`).toISOString()
          : undefined,
        vatCertificateFileName: certificateName,
        vatCertificateKey: certificateName,
        vatCertificateDataUrl: certificateDataUrl,
        vatCertificateMimeType: certificateMimeType,
      })
      onClose()
    } catch (err) {
      setError(normalizeApiError(err).message || t('procurement.form.saveFailed'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="wide"
      title={isEdit ? t('procurement.vendors.editTitle') : t('procurement.vendors.createTitle')}
      description={t('procurement.vendors.formDescription')}
    >
      <div className="grid gap-4">
        {error ? <Alert tone="danger">{error}</Alert> : null}

        <Section title={t('procurement.vendors.sections.identification')}>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="grid content-start gap-4">
              <Input
                label={t('common.name')}
                value={name}
                onChange={(event) => setName(event.target.value)}
                required
              />
              <Input
                label={t('procurement.fields.fullAddress')}
                value={addressLine1}
                onChange={(event) => setAddressLine1(event.target.value)}
              />
              <Input
                label={t('common.phone')}
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                inputMode="tel"
                dir="ltr"
              />
              <Input
                label={t('common.email')}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                inputMode="email"
                dir="ltr"
              />
              <Input
                label={t('procurement.fields.trn')}
                value={taxRegistration}
                onChange={(event) => setTaxRegistration(event.target.value)}
                numeric="integer"
                dir="ltr"
              />
              <Select
                label={t('procurement.fields.vendorType')}
                value={vendorType}
                onChange={(event) => setVendorType(event.target.value)}
                options={options.vendorTypeOptions}
              />
              <Select
                label={t('procurement.fields.paymentTerms')}
                value={paymentTerms}
                onChange={(event) => setPaymentTerms(event.target.value)}
                options={options.paymentTermsOptions}
              />
              <Input
                label={t('procurement.fields.currency')}
                value={currency}
                onChange={(event) => setCurrency(event.target.value.toUpperCase())}
                dir="ltr"
              />
              <Input
                label={t('procurement.fields.bankName')}
                value={bankName}
                onChange={(event) => setBankName(event.target.value)}
              />
              <Input
                label={t('procurement.fields.bankAccount')}
                value={bankAccountNumber}
                onChange={(event) => setBankAccountNumber(event.target.value)}
                dir="ltr"
              />
              <Input
                label={t('procurement.fields.iban')}
                value={iban}
                onChange={(event) => setIban(event.target.value.toUpperCase())}
                dir="ltr"
              />
            </div>
            <div className="grid content-start gap-4">
              <Input
                label={t('procurement.fields.licenseExpiry')}
                type="date"
                value={licenseExpiresOn}
                onChange={(event) => setLicenseExpiresOn(event.target.value)}
                min={licenseExpiryMin}
                dir="ltr"
              />
              <Select
                label={t('procurement.fields.vatRegistered')}
                value={isVatRegistered ? 'yes' : 'no'}
                onChange={(event) => setIsVatRegistered(event.target.value === 'yes')}
                options={[
                  { value: 'no', label: t('common.no') },
                  { value: 'yes', label: t('common.yes') },
                ]}
              />
              <FileField
                label={t('procurement.fields.vatCertificate')}
                files={certificateFiles}
                onChange={setCertificateFiles}
                accept="image/jpeg,image/png,image/webp,application/pdf"
                existingPreviews={
                  savedCertificateName
                    ? [
                        {
                          name: savedCertificateName,
                          url: savedCertificateDataUrl || undefined,
                        },
                      ]
                    : undefined
                }
                onRemoveExisting={() => {
                  setSavedCertificateName('')
                  setSavedCertificateDataUrl('')
                  setSavedCertificateMimeType('')
                }}
              />
            </div>
          </div>
        </Section>
      </div>

      <ModalActions>
        <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>
          {t('common.cancel')}
        </Button>
        <Button type="button" onClick={() => void submit()} loading={busy}>
          {t('common.save')}
        </Button>
      </ModalActions>
    </Modal>
  )
}
