export function CheckoutMoneyField({ label, value, onChange }: { label: string; value: string; onChange: (next: string) => void }) {
  return (
    <label className="block min-w-0 text-xs" key={label}>
      {label}
      <input value={value} onChange={event => onChange(event.target.value)} inputMode="decimal"
        placeholder="0" maxLength={14} className="block w-full min-h-12 rounded-lg border border-border bg-surface-input px-3" />
    </label>
  );
}
