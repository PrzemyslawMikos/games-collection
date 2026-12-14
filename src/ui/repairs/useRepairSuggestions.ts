import { useMemo } from 'react'
import { useCollection } from '../../app/useCollection'
import { collectSuggestions } from '../../domain/suggestions'

/** Values already used in the database, offered again in every repairs form. */
export function useRepairSuggestions() {
  const { data } = useCollection()
  return useMemo(() => {
    const { items, stock } = data.repairs
    const upper = (value: string): string => value.trim().toUpperCase()
    return {
      manufacturers: collectSuggestions(items.map((item) => item.manufacturer)),
      models: collectSuggestions(items.map((item) => item.model)),
      platforms: collectSuggestions([
        ...items.map((item) => item.purchase?.source ?? ''),
        ...items.map((item) => item.listing?.platform ?? ''),
        ...items.map((item) => item.sale?.platform ?? ''),
      ]),
      issues: collectSuggestions(items.flatMap((item) => item.diagnosis?.issues.map((issue) => issue.text) ?? [])),
      actions: collectSuggestions(items.flatMap((item) => item.fix?.actions ?? [])),
      partNames: collectSuggestions(stock.map((batch) => batch.name)),
      fits: collectSuggestions([...stock.map((batch) => batch.fits), ...items.map((item) => item.model)]),
      suppliers: collectSuggestions(stock.map((batch) => batch.supplier)),
      currencies: collectSuggestions([
        ...data.entries.map((entry) => entry.currency),
        ...items.map((item) => item.purchase?.currency ?? ''),
        ...items.map((item) => item.sale?.currency ?? ''),
        ...stock.map((batch) => batch.currency),
      ], upper),
    }
  }, [data.entries, data.repairs])
}
