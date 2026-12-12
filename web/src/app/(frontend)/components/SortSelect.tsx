'use client'

/** Lista sortowania: zmiana od razu przeładowuje wyniki (formularz GET działa też bez JS przyciskiem). */
export function SortSelect({ name, value, label, options, children }: { name: string; value: string; label: string; options: { value: string; label: string }[]; children?: React.ReactNode }) {
  return (
    <>
      <label htmlFor="sort">{label}</label>
      <select id="sort" name={name} defaultValue={value} onChange={(e) => e.currentTarget.form?.requestSubmit()}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      {children}
    </>
  )
}
