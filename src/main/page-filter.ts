import { NO_FILTER, combineFilters } from '@shared/page-filter'
import type { PageFilter } from '@shared/page-filter'

/*
 * What plugins with the `pageFilter` permission are asking to hide, combined. Only the request
 * lives here; main/list-search.ts turns it into CSS for the page that is showing.
 */

const requests = new Map<string, PageFilter>()
const listeners = new Set<() => void>()

export function setPageFilter(pluginId: string, filter: PageFilter): void {
  requests.set(pluginId, filter)
  notify()
}

export function clearPageFilter(pluginId: string): void {
  if (requests.delete(pluginId)) notify()
}

export function getPageFilter(): PageFilter {
  return requests.size ? combineFilters([...requests.values()]) : NO_FILTER
}

export function onPageFilterChange(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function notify(): void {
  for (const listener of listeners) listener()
}
