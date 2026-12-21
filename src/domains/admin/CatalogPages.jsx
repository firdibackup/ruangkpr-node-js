import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, NavLink, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { CircleCheckIcon, PlusIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { api } from '@/data/api'
import { useResource } from '@/lib/hooks'
import { LOGO_UPLOAD, acceptOf, uploadProblem } from '@/data/documentRules'
import { OCCUPATIONS, PROPERTY_TYPES, PURPOSES, bpsInput, dateShort, intInput, moneyInput, percentBps, rupiah, toBps, toInt, toMoney } from '@/lib/format'
import { Button } from '@/components/ui/button'
import { CheckboxField, DateField, FieldError, FormGrid, MoneyField, NumberField, RateField, SelectField, TextAreaField, TextField } from '@/components/shared/fields'
import { ConfirmDialog, FormDialog } from '@/components/shared/dialogs'
import { BankMark, Chip, ErrorPanel, Notice, PageSkeleton, Panel, PanelTitle, Spinner, SummaryRows } from '@/components/shared/ui'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { AdminHeader } from './shared'
import { ReasonHint } from './ReasonHint'

const head = 'text-xs font-bold text-muted-foreground'
const TYPE_LABEL = { primary: 'KPR Primary', takeover: 'Take Over', topup: 'Take Over + Top-up' }
const PRODUCT_STATUS = { draft: ['Draft', 'mute'], published: ['Terbit', 'ok'], archived: ['Diarsipkan', 'mute'] }

function ProductStatus({ status }) {
  const [label, tone] = PRODUCT_STATUS[status] ?? [status, 'mute']
  return (
    <Chip tone={tone} className="shrink-0 whitespace-nowrap">
      {label}
    </Chip>
  )
}

// Banks & Products share one nav item; these tabs switch between the two lists.
function CatalogTabs() {
  const tab = ({ isActive }) => cn('flex min-h-11 items-center rounded-full px-4 text-sm transition-colors', isActive ? 'bg-secondary font-bold text-primary' : 'font-semibold text-muted-foreground hover:bg-muted')
  return (
    <nav aria-label="Katalog" className="flex gap-1.5">
      <NavLink to="/admin/products" className={tab}>
        Produk
      </NavLink>
      <NavLink to="/admin/banks" className={tab}>
        Bank
      </NavLink>
    </nav>
  )
}

export function ProductListPage() {
  const [f, setF] = useState({ query: '', bankId: '', status: 'published' })
  const [selected, setSelected] = useState([])
  const [bulk, setBulk] = useState(null)
  const [reason, setReason] = useState('')
  // A filter change drops the selection so hidden rows never ride along in a bulk action.
  const set = (k) => (v) => {
    setF((x) => ({ ...x, [k]: v }))
    setSelected([])
  }
  const { data, error, reload } = useResource(() => api.admin.products.list({ query: f.query, bankId: f.bankId || undefined, status: f.status || undefined }), [JSON.stringify(f)])
  const { data: banks } = useResource(() => api.admin.banks.list(), [])
  const picked = data?.filter((p) => selected.includes(p.id)) ?? []
  const targets = { publish: picked.filter((p) => p.status === 'draft' || p.hasPendingRevision), archive: picked.filter((p) => p.status !== 'archived') }
  const toggle = (id) => (on) => setSelected((s) => (on ? [...s, id] : s.filter((x) => x !== id)))
  // One call per product, in turn: each keeps its own version check and audit entry. Failures stay selected.
  const runBulk = async () => {
    const failed = []
    for (const p of targets[bulk]) {
      try {
        await api.admin.products[bulk](p.id, { reason, expectedVersion: p.rev })
      } catch (e) {
        failed.push({ p, message: e.message })
      }
    }
    const done = targets[bulk].length - failed.length
    const verb = bulk === 'publish' ? 'diterbitkan' : 'diarsipkan'
    toast(failed.length ? `${done} dari ${targets[bulk].length} produk ${verb}.` : `${done} produk ${verb}.`, failed.length ? { description: failed.map((x) => `${x.p.name}: ${x.message}`).join(' ') } : undefined)
    setSelected(failed.map((x) => x.p.id))
    reload()
  }
  return (
    <>
      <AdminHeader
        title="Banks & Products"
        subtitle="Produk yang dipakai pencocokan program. Draft dan revisi baru tampil ke user setelah diterbitkan."
        actions={
          <Button asChild size="sm">
            <Link to="/admin/products/new">
              <PlusIcon aria-hidden />
              Produk baru
            </Link>
          </Button>
        }
      />
      <CatalogTabs />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <TextField label="Cari produk" type="search" placeholder="Nama produk atau bank" value={f.query} onChange={set('query')} />
        <SelectField label="Bank" placeholder="Semua" value={f.bankId} onChange={set('bankId')} options={(banks ?? []).map((b) => ({ value: b.id, label: b.name }))} />
        <SelectField label="Status" placeholder="Semua" value={f.status} onChange={set('status')} options={Object.entries(PRODUCT_STATUS).map(([value, [label]]) => ({ value, label }))} />
      </div>
      {!data && error && <ErrorPanel onRetry={reload} />}
      {!data && !error && <PageSkeleton />}
      {data && (
        <Panel>
          <div className="flex min-h-11 flex-wrap items-center gap-3">
            <p className="text-sm font-semibold text-muted-foreground">{picked.length ? `${picked.length} dari ${data.length} produk dipilih` : `${data.length} produk`}</p>
            {picked.length > 0 && (
              <>
                {targets.publish.length > 0 && (
                  <Button size="sm" onClick={() => setBulk('publish')}>
                    Terbitkan ({targets.publish.length})
                  </Button>
                )}
                {targets.archive.length > 0 && (
                  <Button size="sm" variant="destructive-soft" onClick={() => setBulk('archive')}>
                    Arsipkan ({targets.archive.length})
                  </Button>
                )}
                <Button size="sm" variant="neutral" onClick={() => setSelected([])}>
                  Batal pilih
                </Button>
              </>
            )}
          </div>
          {data.length === 0 ? (
            <p className="text-sm text-muted-foreground">Tidak ada produk yang cocok.</p>
          ) : (
            <Table aria-label="Daftar produk">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-11">
                    <CheckboxField label={<span className="sr-only">Pilih semua produk</span>} checked={picked.length === data.length} onChange={(on) => setSelected(on ? data.map((p) => p.id) : [])} />
                  </TableHead>
                  <TableHead className={head}>Produk</TableHead>
                  <TableHead className={head}>Jenis</TableHead>
                  <TableHead className={head}>Status</TableHead>
                  <TableHead className={head}>Berlaku sampai</TableHead>
                  <TableHead className={head}>Verifikasi data</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.map((p) => (
                  <TableRow key={p.id} data-state={selected.includes(p.id) ? 'selected' : undefined}>
                    <TableCell className="py-3">
                      <CheckboxField label={<span className="sr-only">Pilih {p.name}</span>} checked={selected.includes(p.id)} onChange={toggle(p.id)} />
                    </TableCell>
                    <TableCell className="min-w-52 py-3 whitespace-normal">
                      <span className="flex flex-col">
                        <Link to={`/admin/products/${p.id}`} className="w-fit font-bold text-primary underline-offset-4 hover:underline">
                          {p.name}
                        </Link>
                        <span className="text-xs text-muted-foreground">
                          {p.bankName}
                          {p.version > 0 && ` · versi ${p.version}`}
                        </span>
                      </span>
                    </TableCell>
                    <TableCell className="py-3 text-foreground">{p.productTypes.map((t) => TYPE_LABEL[t]).join(', ')}</TableCell>
                    <TableCell className="py-3">
                      <span className="flex flex-wrap gap-1.5">
                        <ProductStatus status={p.status} />
                        {p.hasPendingRevision && (
                          <Chip tone="warn" className="whitespace-nowrap">
                            Revisi belum terbit
                          </Chip>
                        )}
                      </span>
                    </TableCell>
                    <TableCell className="py-3 text-foreground tabular">{p.effectiveUntil ? dateShort(p.effectiveUntil) : '—'}</TableCell>
                    <TableCell className="py-3">
                      {p.stale ? (
                        <Chip tone="warn" className="whitespace-nowrap">
                          Data usang
                        </Chip>
                      ) : (
                        <span className="text-foreground tabular">{p.lastVerifiedAt ? dateShort(p.lastVerifiedAt) : '—'}</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Panel>
      )}
      <ConfirmDialog
        open={bulk !== null}
        onOpenChange={(open) => {
          if (!open) {
            setBulk(null)
            setReason('')
          }
        }}
        destructive={bulk === 'archive'}
        title={bulk === 'archive' ? `Arsipkan ${targets.archive.length} produk?` : `Terbitkan ${targets.publish.length} produk?`}
        body={bulk === 'archive' ? 'Produk berhenti tampil di pencocokan. Pengajuan yang sudah memilihnya tidak berubah.' : 'Produk langsung dipakai pencocokan program untuk semua user. Produk yang datanya belum lengkap dilewati.'}
        confirmLabel={bulk === 'archive' ? 'Ya, arsipkan' : 'Ya, terbitkan'}
        confirmDisabled={reason.trim().length < 5}
        onConfirm={runBulk}
      >
        <TextAreaField label="Alasan" required rows={2} value={reason} onChange={setReason} hint={<ReasonHint action={bulk === 'archive' ? 'product.bulkArchive' : 'product.bulkPublish'} bulk />} />
      </ConfirmDialog>
    </>
  )
}

// Catalog shape ⇄ form strings. Keys match the data layer's field errors.
function toForm(c = {}) {
  const fixed = c.ratePeriods?.find((p) => p.type === 'fixed')
  const floating = c.ratePeriods?.find((p) => p.type === 'floating')
  const el = c.eligibility ?? {}
  const fees = c.fees ?? {}
  return {
    bankId: c.bank?.id ?? '',
    name: c.name ?? '',
    productTypes: c.productTypes ?? ['primary'],
    scheme: c.scheme ?? 'conventional',
    fixedMonths: intInput(fixed?.durationMonths),
    fixedRateBps: bpsInput(fixed?.rateBps),
    floatingRateBps: bpsInput(floating?.rateBps),
    provisionBps: bpsInput(fees.provisionBps),
    admin: moneyInput(fees.admin),
    appraisal: moneyInput(fees.appraisal),
    notary: moneyInput(fees.notary),
    insurance: moneyInput(fees.insurance),
    maximumDtiBps: bpsInput(el.maximumDtiBps),
    maximumLtvBps: bpsInput(el.maximumLtvBps),
    maximumTenorMonths: intInput(el.maximumTenorMonths),
    minimumIncome: moneyInput(el.minimumIncome),
    minimumAge: intInput(el.minimumAge),
    maximumAgeAtMaturity: intInput(el.maximumAgeAtMaturity),
    occupations: el.occupations ?? [],
    propertyTypes: el.propertyTypes ?? [],
    purposes: el.purposes ?? [],
    effectiveFrom: c.effectiveFrom ?? '',
    effectiveUntil: c.effectiveUntil ?? '',
    lastVerifiedAt: c.lastVerifiedAt ?? '',
  }
}

// Admin fee set as a share of the loan (imported catalog) has no field; typing an amount replaces it.
function adminShareHint(f, original = {}) {
  const fees = original.fees ?? {}
  if (toMoney(f.admin) != null || fees.adminBps == null) return undefined
  const range = [fees.adminMin != null && `min ${rupiah(fees.adminMin)}`, fees.adminMax != null && `maks ${rupiah(fees.adminMax)}`].filter(Boolean).join(', ')
  return `Saat ini ${percentBps(fees.adminBps)} dari plafon${range ? ` (${range})` : ''}. Isi nominal untuk menggantinya.`
}

// `original` keeps the catalog terms this form has no field for (admin as a share of the loan, minimum tenor).
function fromForm(f, original = {}) {
  const primary = f.productTypes.includes('primary')
  const takeover = f.productTypes.includes('takeover') || f.productTypes.includes('topup')
  const topup = f.productTypes.includes('topup')
  const fees = original.fees ?? {}
  const admin = toMoney(f.admin)
  const adminShare = admin == null && fees.adminBps != null && { adminBps: fees.adminBps, adminMin: fees.adminMin ?? null, adminMax: fees.adminMax ?? null }
  const floatingRateBps = toBps(f.floatingRateBps)
  const minimumTenorMonths = original.eligibility?.minimumTenorMonths
  return {
    bankId: f.bankId,
    name: f.name,
    productTypes: f.productTypes,
    scheme: f.scheme,
    ratePeriods: [
      { type: 'fixed', durationMonths: toInt(f.fixedMonths), rateBps: toBps(f.fixedRateBps) },
      // Left empty: the bank has not published one; matching uses the market estimate.
      ...(floatingRateBps != null ? [{ type: 'floating', durationMonths: null, rateBps: floatingRateBps, estimated: true }] : []),
    ],
    fees: {
      provisionBps: toBps(f.provisionBps),
      admin,
      ...adminShare,
      ...(fees.estimated === true && { estimated: true }),
      ...(takeover && { appraisal: toMoney(f.appraisal), notary: toMoney(f.notary), insurance: toMoney(f.insurance) }),
    },
    eligibility: {
      maximumDtiBps: toBps(f.maximumDtiBps),
      maximumLtvBps: toBps(f.maximumLtvBps),
      maximumTenorMonths: toInt(f.maximumTenorMonths),
      ...(minimumTenorMonths != null && { minimumTenorMonths }),
      ...(primary && { minimumIncome: toMoney(f.minimumIncome), minimumAge: toInt(f.minimumAge), maximumAgeAtMaturity: toInt(f.maximumAgeAtMaturity), occupations: f.occupations, propertyTypes: f.propertyTypes }),
      ...(topup && { purposes: f.purposes }),
    },
    effectiveFrom: f.effectiveFrom || null,
    effectiveUntil: f.effectiveUntil || null,
    lastVerifiedAt: f.lastVerifiedAt || null,
  }
}

// A row of checkboxes over a value list (types, occupations, property types, top-up purposes).
// `custom` lets the admin type values outside the list; they show as ticked boxes and drop off when unticked.
function CheckGroup({ legend, options, value, onChange, error, custom }) {
  const [draft, setDraft] = useState('')
  const all = custom ? [...options, ...value.filter((v) => !options.some((o) => o.value === v)).map((v) => ({ value: v, label: v }))] : options
  // Text matching a listed label ticks that option instead of adding a duplicate.
  const add = () => {
    const text = draft.trim()
    if (!text) return
    const hit = all.find((o) => o.label.toLowerCase() === text.toLowerCase())?.value ?? text
    if (!value.includes(hit)) onChange([...value, hit])
    setDraft('')
  }
  return (
    <fieldset className="flex flex-col gap-1 sm:col-span-2">
      <legend className="mb-2 text-sm font-semibold text-foreground">{legend}</legend>
      <div className="grid grid-cols-1 gap-x-4 sm:grid-cols-2">
        {all.map((o) => (
          <CheckboxField key={o.value} label={o.label} checked={value.includes(o.value)} onChange={(on) => onChange(on ? [...value, o.value] : value.filter((x) => x !== o.value))} />
        ))}
      </div>
      {custom && (
        // Enter adds the typed value instead of submitting the product form.
        <div
          className="mt-2 flex items-end gap-2"
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return
            e.preventDefault()
            add()
          }}
        >
          <TextField label="Tambah manual" placeholder="Contoh: Dokter" maxLength={50} value={draft} onChange={setDraft} className="flex-1" />
          <Button type="button" variant="outline" className="h-[54px]" onClick={add} disabled={!draft.trim()}>
            Tambah
          </Button>
        </div>
      )}
      {error && <FieldError>{error}</FieldError>}
    </fieldset>
  )
}

export function ProductFormPage() {
  const { productId } = useParams()
  const { data, error, reload, setData } = useResource(() => (productId ? api.admin.products.get(productId) : api.admin.banks.list().then((banks) => ({ banks, content: {} }))), [productId])
  if (!data) {
    return (
      <>
        <AdminHeader title={productId ? 'Detail produk' : 'Produk baru'} back="/admin/products" />
        {error ? <ErrorPanel onRetry={reload} title={error.code === 'RESOURCE_NOT_FOUND' ? 'Produk tidak ditemukan.' : undefined} /> : <PageSkeleton />}
      </>
    )
  }
  // Keyed by the loaded product, not the URL: while a new id loads, the previous data is still on screen.
  return <ProductForm key={data.product?.id ?? 'new'} data={data} setData={setData} />
}

function ProductForm({ data, setData }) {
  const navigate = useNavigate()
  const p = data.product
  const [saved, setSaved] = useState(() => toForm(data.content))
  const [f, setF] = useState(saved)
  const [fieldErrors, setFieldErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const [confirm, setConfirm] = useState(null)
  const [reason, setReason] = useState('')
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }))
  const dirty = JSON.stringify(f) !== JSON.stringify(saved)
  const archived = p?.status === 'archived'
  const err = (k) => fieldErrors[k]
  const primary = f.productTypes.includes('primary')
  const takeover = f.productTypes.includes('takeover') || f.productTypes.includes('topup')
  const topup = f.productTypes.includes('topup')
  const issueCount = p ? Object.keys(data.issues).length : 0

  const applyDetail = (d) => {
    setData(d)
    const next = toForm(d.content)
    setSaved(next)
    setF(next)
    setFieldErrors({})
    return d
  }
  const asErrors = (e) => Object.fromEntries((e.fieldErrors ?? []).map((x) => [x.field, x.message]))
  const save = async () => {
    setSaving(true)
    try {
      if (!p) {
        const d = await api.admin.products.create({ values: fromForm(f, data.content) })
        toast('Draft produk tersimpan.')
        navigate(`/admin/products/${d.product.id}`, { replace: true })
        return
      }
      applyDetail(await api.admin.products.update(p.id, { values: fromForm(f, data.content), expectedVersion: p.rev }))
      toast(p.status === 'published' ? 'Revisi tersimpan. Terbitkan agar berlaku.' : 'Draft produk tersimpan.')
    } catch (e) {
      setFieldErrors(asErrors(e))
      if (!e.fieldErrors?.length) toast(e.message)
    } finally {
      setSaving(false)
    }
  }
  // Publishing sends unsaved edits first, so the admin never publishes something other than what is on screen.
  const publish = async () => {
    let d = data
    if (dirty) d = applyDetail(await api.admin.products.update(p.id, { values: fromForm(f, data.content), expectedVersion: p.rev }))
    try {
      applyDetail(await api.admin.products.publish(p.id, { reason, expectedVersion: d.product.rev }))
    } catch (e) {
      setFieldErrors(asErrors(e))
      throw e
    }
    toast('Produk terbit dan dipakai pencocokan.')
  }
  const archive = async () => {
    applyDetail(await api.admin.products.archive(p.id, { reason, expectedVersion: p.rev }))
    toast('Produk diarsipkan.')
  }
  const statusLine = p && (p.status === 'published' ? `Terbit · versi ${p.version}` : p.status === 'archived' ? 'Diarsipkan' : 'Draft')

  return (
    <>
      <AdminHeader title={p ? p.name : 'Produk baru'} subtitle={p ? `${p.bankName} · ${statusLine}` : 'Isi bertahap; draft belum tampil ke user.'} back="/admin/products" />
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            save()
          }}
          className="flex min-w-0 flex-col gap-6"
        >
          <fieldset disabled={archived} className="flex min-w-0 flex-col gap-6">
            <Panel>
              <PanelTitle>Info dasar</PanelTitle>
              <FormGrid>
                <SelectField label="Bank" required value={f.bankId} onChange={set('bankId')} options={data.banks.map((b) => ({ value: b.id, label: b.active ? b.name : `${b.name} (nonaktif)` }))} error={err('bankId')} />
                <TextField label="Nama produk" required value={f.name} onChange={set('name')} error={err('name')} />
                <CheckGroup legend="Jenis produk" options={Object.entries(TYPE_LABEL).map(([value, label]) => ({ value, label }))} value={f.productTypes} onChange={set('productTypes')} error={err('productTypes')} />
                <SelectField label="Skema" value={f.scheme} onChange={set('scheme')} options={[{ value: 'conventional', label: 'Konvensional' }, { value: 'sharia', label: 'Syariah' }]} error={err('scheme')} />
              </FormGrid>
            </Panel>
            <Panel>
              <PanelTitle sub="Bunga floating selalu ditandai estimasi untuk user.">Bunga</PanelTitle>
              <FormGrid>
                <NumberField label="Masa fixed" suffix="bulan" value={f.fixedMonths} onChange={set('fixedMonths')} error={err('fixedMonths')} />
                <RateField label="Bunga fixed" value={f.fixedRateBps} onChange={set('fixedRateBps')} error={err('fixedRateBps')} />
                <RateField label="Estimasi bunga floating" optional hint="Kosongkan bila bank belum mengumumkan; dihitung dengan estimasi pasar 13%." value={f.floatingRateBps} onChange={set('floatingRateBps')} error={err('floatingRateBps')} />
              </FormGrid>
            </Panel>
            <Panel>
              <PanelTitle>Biaya</PanelTitle>
              <FormGrid>
                <TextField label="Provisi" suffix="% dari plafon" inputMode="decimal" placeholder="1,00" value={f.provisionBps} onChange={set('provisionBps')} error={err('provisionBps')} />
                <MoneyField label="Biaya administrasi" hint={adminShareHint(f, data.content)} value={f.admin} onChange={set('admin')} error={err('admin')} />
                {takeover && (
                  <>
                    <MoneyField label="Biaya appraisal" optional value={f.appraisal} onChange={set('appraisal')} error={err('appraisal')} />
                    <MoneyField label="Biaya notaris" optional value={f.notary} onChange={set('notary')} error={err('notary')} />
                    <MoneyField label="Biaya asuransi" optional hint="Biaya pihak ketiga yang kosong dihitung dengan estimasi pasar." value={f.insurance} onChange={set('insurance')} error={err('insurance')} />
                  </>
                )}
              </FormGrid>
            </Panel>
            <Panel>
              <PanelTitle>Syarat</PanelTitle>
              <FormGrid>
                <TextField label="DTI maksimal" optional hint="Kosongkan bila bank belum mengumumkan; hasilnya perlu konfirmasi bank." suffix="%" inputMode="decimal" value={f.maximumDtiBps} onChange={set('maximumDtiBps')} error={err('maximumDtiBps')} />
                <TextField label="LTV maksimal" optional hint="Kosongkan bila bank belum mengumumkan; dana dihitung dengan patokan 70%." suffix="%" inputMode="decimal" value={f.maximumLtvBps} onChange={set('maximumLtvBps')} error={err('maximumLtvBps')} />
                <NumberField label="Tenor maksimal" suffix="bulan" value={f.maximumTenorMonths} onChange={set('maximumTenorMonths')} error={err('maximumTenorMonths')} />
                {primary && (
                  <>
                    <MoneyField label="Penghasilan minimum" value={f.minimumIncome} onChange={set('minimumIncome')} error={err('minimumIncome')} />
                    <NumberField label="Usia minimum" suffix="tahun" value={f.minimumAge} onChange={set('minimumAge')} error={err('minimumAge')} />
                    <NumberField label="Usia maksimal saat lunas" suffix="tahun" value={f.maximumAgeAtMaturity} onChange={set('maximumAgeAtMaturity')} error={err('maximumAgeAtMaturity')} />
                    <CheckGroup legend="Pekerjaan yang diterima" custom options={OCCUPATIONS} value={f.occupations} onChange={set('occupations')} error={err('occupations')} />
                    <CheckGroup legend="Jenis properti" options={PROPERTY_TYPES} value={f.propertyTypes} onChange={set('propertyTypes')} error={err('propertyTypes')} />
                  </>
                )}
                {topup && <CheckGroup legend="Tujuan top-up yang diterima" options={PURPOSES} value={f.purposes} onChange={set('purposes')} error={err('purposes')} />}
              </FormGrid>
            </Panel>
            <Panel>
              <PanelTitle sub="Data lebih dari 30 hari sejak verifikasi ditandai usang dan kehilangan label rekomendasi.">Masa berlaku</PanelTitle>
              <FormGrid>
                <DateField label="Berlaku dari" value={f.effectiveFrom} onChange={set('effectiveFrom')} error={err('effectiveFrom')} />
                <DateField label="Berlaku sampai" value={f.effectiveUntil} onChange={set('effectiveUntil')} error={err('effectiveUntil')} />
                <DateField label="Data diverifikasi" value={f.lastVerifiedAt} onChange={set('lastVerifiedAt')} error={err('lastVerifiedAt')} />
              </FormGrid>
            </Panel>
          </fieldset>
          {!archived && (
            <Button type="submit" className="w-fit" disabled={saving || (p && !dirty)} aria-busy={saving}>
              {saving && <Spinner />}
              Simpan draft
            </Button>
          )}
        </form>

        <div className="flex min-w-0 flex-col gap-6 lg:sticky lg:top-6">
          {p && (
            <Panel>
              <PanelTitle>Status</PanelTitle>
              {p.status === 'published' && <Notice tone="info">Produk ini tampil di pencocokan. Perubahan disimpan sebagai revisi dan baru berlaku setelah diterbitkan.</Notice>}
              {p.hasPendingRevision && <Notice tone="warn" title="Ada revisi yang belum terbit." />}
              {archived && <Notice tone="muted">Produk diarsipkan: tidak tampil di pencocokan. Pengajuan lama tetap menyimpan datanya.</Notice>}
              {!archived && issueCount > 0 && (
                <Notice tone="warn" title="Belum bisa diterbitkan">
                  {issueCount} data masih perlu dilengkapi. Simpan, lalu cek pesan di setiap bagian.
                </Notice>
              )}
              {!archived && issueCount === 0 && (p.status === 'draft' || p.hasPendingRevision) && <Notice tone="ok" icon={CircleCheckIcon} title="Siap diterbitkan." />}
              {!archived && (
                <div className="flex flex-wrap gap-3">
                  {(p.status === 'draft' || p.hasPendingRevision || dirty) && (
                    <Button size="sm" onClick={() => setConfirm('publish')}>
                      Terbitkan
                    </Button>
                  )}
                  <Button size="sm" variant="destructive-soft" onClick={() => setConfirm('archive')}>
                    Arsipkan
                  </Button>
                </div>
              )}
            </Panel>
          )}
          {p && !archived && <PreviewPanel product={p} values={fromForm(f, data.content)} />}
        </div>
      </div>
      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(open) => {
          if (!open) {
            setConfirm(null)
            setReason('')
          }
        }}
        destructive={confirm === 'archive'}
        title={confirm === 'archive' ? 'Arsipkan produk ini?' : 'Terbitkan produk ini?'}
        body={confirm === 'archive' ? 'Produk berhenti tampil di pencocokan. Pengajuan yang sudah memilihnya tidak berubah.' : 'Produk langsung dipakai pencocokan program untuk semua user.'}
        confirmLabel={confirm === 'archive' ? 'Ya, arsipkan' : 'Ya, terbitkan'}
        confirmDisabled={reason.trim().length < 5}
        onConfirm={confirm === 'archive' ? archive : publish}
      >
        <TextAreaField label="Alasan" required rows={2} value={reason} onChange={setReason} hint={<ReasonHint action={`product.${confirm}`} />} />
      </ConfirmDialog>
    </>
  )
}

function PreviewPanel({ product, values }) {
  const typical = product.productTypes.includes('primary') ? { principal: '500000000', tenor: '240' } : { principal: '400000000', tenor: '180' }
  const [principal, setPrincipal] = useState(typical.principal)
  const [tenor, setTenor] = useState(typical.tenor)
  const [result, setResult] = useState(null)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const run = async () => {
    setBusy(true)
    setError(null)
    try {
      setResult(await api.admin.products.preview(product.id, { principal: toMoney(principal), termMonths: toInt(tenor), values }))
    } catch (e) {
      setResult(null)
      setError(e)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Panel>
      <PanelTitle sub="Memakai engine yang sama dengan pencocokan user, dari isi form saat ini.">Simulasi</PanelTitle>
      <div className="grid grid-cols-1 gap-4">
        <MoneyField label="Plafon simulasi" value={principal} onChange={setPrincipal} />
        <NumberField label="Tenor simulasi" suffix="bulan" value={tenor} onChange={setTenor} />
      </div>
      <Button variant="outline" size="sm" className="w-fit" onClick={run} disabled={busy} aria-busy={busy}>
        {busy && <Spinner />}
        Hitung simulasi
      </Button>
      {error && (
        <Notice tone="bad" role="alert">
          {error.fieldErrors?.length ? error.fieldErrors.map((x) => x.message).join(' ') : error.message}
        </Notice>
      )}
      {result && (
        <SummaryRows
          rows={[
            { k: `Cicilan masa fixed (${result.fixedMonths} bulan)`, v: rupiah(result.payment) },
            result.paymentAfterFixed != null && { k: 'Cicilan setelah fixed (estimasi)', v: rupiah(result.paymentAfterFixed) },
            { k: 'Total pembayaran', v: rupiah(result.totalPayment) },
          ]}
        />
      )}
    </Panel>
  )
}

export function BankListPage() {
  const { data, error, reload, setData } = useResource(() => api.admin.banks.list())
  const [editing, setEditing] = useState(null)
  return (
    <>
      <AdminHeader
        title="Banks & Products"
        subtitle="Bank nonaktif tidak ikut pencocokan, termasuk semua produknya."
        actions={
          <Button size="sm" onClick={() => setEditing({})}>
            <PlusIcon aria-hidden />
            Tambah bank
          </Button>
        }
      />
      <CatalogTabs />
      {!data && error && <ErrorPanel onRetry={reload} />}
      {!data && !error && <PageSkeleton />}
      {data && (
        <Panel>
          <Table aria-label="Daftar bank">
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className={head}>Bank</TableHead>
                <TableHead className={head}>Produk terbit</TableHead>
                <TableHead className={head}>Status</TableHead>
                <TableHead className={head}>
                  <span className="sr-only">Aksi</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.map((b) => (
                <TableRow key={b.id}>
                  <TableCell className="py-3">
                    <span className="flex items-center gap-3">
                      <BankMark bank={b} size="sm" />
                      <span className="flex flex-col">
                        <span className="font-bold">{b.name}</span>
                        <span className="text-xs text-muted-foreground">Kode {b.mark}</span>
                      </span>
                    </span>
                  </TableCell>
                  <TableCell className="py-3 text-foreground tabular">
                    {b.published} dari {b.products}
                  </TableCell>
                  <TableCell className="py-3">
                    <Chip tone={b.active ? 'ok' : 'mute'} className="whitespace-nowrap">
                      {b.active ? 'Aktif' : 'Nonaktif'}
                    </Chip>
                  </TableCell>
                  <TableCell className="py-3 text-right">
                    <Button variant="neutral" size="xs" onClick={() => setEditing(b)}>
                      Ubah
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Panel>
      )}
      {editing && (
        <BankDialog
          bank={editing}
          onClose={() => setEditing(null)}
          onSaved={(saved) => {
            setData((list) => (list.some((b) => b.id === saved.id) ? list.map((b) => (b.id === saved.id ? { ...b, ...saved } : b)) : [...list, { ...saved, products: 0, published: 0 }]))
            setEditing(null)
            toast('Bank tersimpan.')
          }}
        />
      )}
    </>
  )
}

function BankDialog({ bank, onClose, onSaved }) {
  const isNew = !bank.id
  // logo: undefined keeps the saved one, a File replaces it, null removes it.
  const [v, setV] = useState({ name: bank.name ?? '', mark: bank.mark ?? '', active: bank.active ?? true, logo: undefined })
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const [logoError, setLogoError] = useState(null)
  const fieldError = (k) => error?.fieldErrors?.find((x) => x.field === k)?.message
  const input = useRef(null)
  // A picked file previews from memory until it is saved.
  const preview = useMemo(() => (v.logo instanceof File ? URL.createObjectURL(v.logo) : null), [v.logo])
  useEffect(() => () => preview && URL.revokeObjectURL(preview), [preview])
  const shown = v.logo === undefined ? bank.logoUrl : preview
  const pickLogo = (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    const problem = uploadProblem(file, LOGO_UPLOAD)
    setLogoError(problem?.message ?? null)
    if (!problem) setV({ ...v, logo: file })
  }
  const submit = async (e) => {
    e.preventDefault()
    setSaving(true)
    setError(null)
    try {
      onSaved(isNew ? await api.admin.banks.create({ values: v, reason }) : await api.admin.banks.update(bank.id, { values: v, reason, expectedVersion: bank.version }))
    } catch (err) {
      setError(err)
      setSaving(false)
    }
  }
  return (
    <FormDialog open onOpenChange={(open) => !open && !saving && onClose()} title={isNew ? 'Tambah bank' : `Ubah ${bank.name}`}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-5">
        <FormGrid>
          <TextField label="Nama bank" required value={v.name} onChange={(x) => setV({ ...v, name: x })} error={fieldError('name')} />
          <TextField label="Kode bank" required maxLength={5} hint="2–5 huruf, tampil bila logo belum ada." value={v.mark} onChange={(x) => setV({ ...v, mark: x.toUpperCase() })} error={fieldError('mark')} />
        </FormGrid>
        <div className="flex items-center gap-4">
          <BankMark bank={{ mark: v.mark, logoUrl: shown }} size="lg" />
          <div className="flex min-w-0 flex-col gap-1.5">
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="neutral" size="sm" onClick={() => input.current?.click()}>
                {shown ? 'Ganti logo' : 'Pilih logo'}
              </Button>
              {shown && (
                <Button type="button" variant="neutral" size="sm" onClick={() => setV({ ...v, logo: null })}>
                  Hapus logo
                </Button>
              )}
            </div>
            <span className="text-xs text-muted-foreground">PNG/JPG maks. 1 MB, bentuk persegi, latar putih atau transparan.</span>
            {(logoError || fieldError('logo')) && <FieldError>{logoError ?? fieldError('logo')}</FieldError>}
          </div>
          <input ref={input} type="file" accept={acceptOf(LOGO_UPLOAD)} className="sr-only" tabIndex={-1} onChange={pickLogo} aria-hidden />
        </div>
        {!isNew && <CheckboxField label="Bank aktif (produknya ikut pencocokan)" checked={v.active} onChange={(x) => setV({ ...v, active: x })} />}
        <TextAreaField label="Alasan perubahan" required rows={2} value={reason} onChange={setReason} error={fieldError('reason')} hint={<ReasonHint action={isNew ? 'bank.create' : 'bank.update'} />} />
        {error && !error.fieldErrors?.length && (
          <Notice tone="bad" role="alert">
            {error.code === 'CONFLICT_VERSION' ? 'Data bank sudah berubah. Tutup, muat ulang, lalu ulangi.' : error.message}
          </Notice>
        )}
        <Button type="submit" disabled={saving} aria-busy={saving}>
          {saving && <Spinner />}
          Simpan bank
        </Button>
      </form>
    </FormDialog>
  )
}
