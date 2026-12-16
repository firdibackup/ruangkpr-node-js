import { CheckIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { dateLong } from '@/lib/format'
import { FieldError } from '@/components/shared/fields'

const PAYMENT = [
  [7, 'H-7'],
  [3, 'H-3'],
  [1, 'H-1'],
  [0, 'Hari-H'],
]
const FIXED = [90, 60, 30, 14, 7]

function DayChip({ label, checked, onChange }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={cn('flex min-h-11 items-center gap-2 rounded-md border px-4 text-sm font-bold', checked ? 'border-transparent bg-secondary text-primary' : 'border-border bg-card hover:border-primary')}
    >
      {checked && <CheckIcon className="size-4 shrink-0" aria-hidden />}
      {label}
    </button>
  )
}

function ChannelRow({ label, checked = false, onChange, soon }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-disabled={soon || undefined} onClick={() => !soon && onChange(!checked)} className={cn('flex min-h-12 w-full items-center justify-between gap-4 text-left text-sm', soon ? 'cursor-not-allowed text-muted-foreground' : 'font-bold')}>
      {label}
      {soon ? (
        <span className="text-xs font-bold text-link">Segera hadir</span>
      ) : (
        <span className={cn('flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors', checked ? 'bg-link' : 'bg-border-strong')} aria-hidden>
          <span className={cn('size-6 rounded-full bg-card transition-transform', checked && 'translate-x-5')} />
        </span>
      )}
    </button>
  )
}

function Group({ title, sub, children, note, error }) {
  return (
    <fieldset className="flex flex-col gap-3.5 border-t border-border pt-6 first:border-t-0 first:pt-0">
      <legend className="sr-only">{title}</legend>
      <div className="flex flex-col gap-1">
        <span className="text-2xl leading-8 font-display">{title}</span>
        {sub && <span className="text-sm text-muted-foreground">{sub}</span>}
      </div>
      {children}
      {note && <p className="text-[13px] leading-5 text-muted-foreground">{note}</p>}
      {error && <FieldError>{error}</FieldError>}
    </fieldset>
  )
}

// Reminder preferences (doc 02 MON-05): payment H-7/H-3/H-1 default, fixed expiry H-90…H-7 while fixed,
// in-app + email channels; WhatsApp stays disabled until a provider exists.
export function ReminderSettingsForm({ value, onChange, dueDay, isFixed, fixedUntil, errors = {} }) {
  const toggle = (key, n) => (on) => onChange({ ...value, [key]: on ? [...value[key], n].sort((a, b) => b - a) : value[key].filter((x) => x !== n) })
  const channel = (k) => (on) => onChange({ ...value, channels: { ...value.channels, [k]: on } })
  return (
    <div className="flex flex-col gap-6">
      <Group title="Pembayaran bulanan" sub={dueDay && `Jatuh tempo setiap tanggal ${dueDay}${dueDay > 28 ? ' (di bulan tanpa tanggal itu, jatuh pada hari terakhir bulan)' : ''}`} error={errors.payment}>
        <div className="flex flex-wrap gap-2">
          {PAYMENT.map(([n, label]) => (
            <DayChip key={n} label={label} checked={value.payment.includes(n)} onChange={toggle('payment', n)} />
          ))}
        </div>
      </Group>
      {isFixed ? (
        <Group title="Bunga tetap berakhir" sub={fixedUntil && dateLong(fixedUntil)}>
          <div className="flex flex-wrap gap-2">
            {FIXED.map((n) => (
              <DayChip key={n} label={`H-${n}`} checked={value.fixedExpiry.includes(n)} onChange={toggle('fixedExpiry', n)} />
            ))}
          </div>
        </Group>
      ) : (
        <Group title="Bunga tetap berakhir" note="Bunga KPR kamu sudah mengambang, jadi pengingat ini tidak diperlukan. Jadwal pembayaran tetap kami ingatkan." />
      )}
      <Group title="Kirim melalui" error={errors.channels} note="Notifikasi aplikasi masuk ke Aktivitas. Izin notifikasi browser tidak diminta otomatis.">
        <div className="flex flex-col">
          <ChannelRow label="Notifikasi aplikasi" checked={value.channels.inApp} onChange={channel('inApp')} />
          <ChannelRow label="Email" checked={value.channels.email} onChange={channel('email')} />
          <ChannelRow label="WhatsApp" soon />
        </div>
      </Group>
    </div>
  )
}

export function reminderSummary(r, isFixed) {
  const pay = [7, 3, 1, 0].filter((n) => r.payment.includes(n)).map((n) => (n ? `H-${n}` : 'Hari-H')).join(', ') || 'Tidak aktif'
  const fixed = !isFixed ? 'Tidak diperlukan' : r.fixedExpiry.map((n) => `H-${n}`).join(', ') || 'Tidak aktif'
  const ch = [r.channels.inApp && 'Notifikasi aplikasi', r.channels.email && 'Email'].filter(Boolean).join(', ') || 'Belum ada kanal'
  return { pay, fixed, ch }
}
