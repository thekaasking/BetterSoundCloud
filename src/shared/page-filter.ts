/**
 * What a plugin with the `pageFilter` permission may hide on SoundCloud's pages, and the list
 * search it may switch on: the request's shape, which page it applies to, and the CSS for it.
 *
 * CSS only, built here from data the plugin sends. A plugin never writes a selector, and every
 * string of its or the listener's is escaped before it goes into one. Pure, so it is tested.
 *
 * The class names are SoundCloud's, measured on its public pages 2026-12-16. A redesign makes a
 * rule match nothing: the page is then simply not filtered.
 */

/** What a plugin hands `bsc.pageFilter.set`, once checked. */
export type PageFilter = {
  /** Hide reposts in the feed. */
  reposts: boolean
  /** Hide playlists in the feed. */
  playlists: boolean
  /** Profile names (the last part of a profile's address) hidden from the feed. */
  artists: string[]
  /** Feed items with any of these in their title are hidden. */
  words: string[]
  /** Let the listener search playlists and likes. */
  find: boolean
}

/** The pages the filter knows. */
export type ListPage = 'feed' | 'playlist' | 'likes'

export const NO_FILTER: PageFilter = {
  reposts: false,
  playlists: false,
  artists: [],
  words: [],
  find: false
}

const MAX_ENTRIES = 100
const MAX_ENTRY_CHARS = 80
export const MAX_QUERY_CHARS = 80
const MAX_QUERY_WORDS = 8

/** A request from a plugin's process, or null when it is not one. Null or nothing clears. */
export function readPageFilter(raw: unknown): PageFilter | null {
  if (raw === null || raw === undefined) return NO_FILTER
  if (typeof raw !== 'object' || Array.isArray(raw)) return null
  const given = raw as Record<string, unknown>
  return {
    reposts: given['reposts'] === true,
    playlists: given['playlists'] === true,
    artists: unique(strings(given['artists']).map(profileName)),
    words: unique(strings(given['words']).map((word) => clean(word).toLowerCase())),
    find: given['find'] === true
  }
}

/** Every plugin's request as one: anything any of them hides is hidden. */
export function combineFilters(filters: PageFilter[]): PageFilter {
  return {
    reposts: filters.some((f) => f.reposts),
    playlists: filters.some((f) => f.playlists),
    artists: unique(filters.flatMap((f) => f.artists)),
    words: unique(filters.flatMap((f) => f.words)),
    find: filters.some((f) => f.find)
  }
}

/**
 * The profile name in what someone typed for an artist: a profile link, `@name` or `name`.
 * '' for anything else, a display name with spaces included.
 */
export function profileName(typed: string): string {
  const name = typed
    .trim()
    .replace(/^(https?:\/\/)?(www\.|m\.)?soundcloud\.com\//i, '')
    .replace(/^@/, '')
    .replace(/[?#].*$/, '')
    .replace(/^\/+|\/+$/g, '')
    .toLowerCase()
  return /^[a-z0-9_-]{1,80}$/.test(name) ? name : ''
}

/** Which of the pages we filter a URL is, or null. */
export function listPage(url: string): ListPage | null {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return null
  }
  if (parsed.protocol !== 'https:' || parsed.hostname !== 'soundcloud.com') return null
  const path = parsed.pathname.replace(/\/+$/, '')
  if (path === '/feed') return 'feed'
  if (/^\/[^/]+\/sets\/[^/]+(\/s-[^/]+)?$/.test(path)) return 'playlist'
  if (/^\/[^/]+\/likes$/.test(path)) return 'likes'
  return null
}

/** The search box's words. */
export function queryWords(query: string): string[] {
  return clean(query).toLowerCase().split(/\s+/).filter(Boolean).slice(0, MAX_QUERY_WORDS)
}

const HIDE = ' { display: none !important; }'

/** The hiding rules for one page. '' when nothing is hidden there. */
export function hideCss(filter: PageFilter, page: ListPage | null): string {
  if (page !== 'feed') return ''
  const has: string[] = []
  if (filter.reposts) has.push('.soundTitle__info .sc-ministats-reposts')
  if (filter.playlists) has.push('.sound.playlist')
  for (const artist of filter.artists) {
    const href = `[href="/${cssString(artist)}" i]`
    has.push(`.soundTitle__username${href}`, `a.actorUser${href}`)
  }
  for (const word of filter.words) has.push(`.soundTitle[title*="${cssString(word)}" i]`)
  // One rule each: a selector Chromium cannot read would take a shared list down with it.
  return has.map((selector) => `.soundList__item:has(${selector})${HIDE}`).join('\n')
}

/**
 * The rules that leave only the rows matching every word of `query`, by title or by the profile
 * name in the artist's link. A playlist page's title is read from its artwork's label, since
 * CSS cannot match a link's text.
 */
export function searchCss(query: string, page: ListPage | null): string {
  if (page !== 'playlist' && page !== 'likes') return ''
  return queryWords(query)
    .map((word) => {
      const value = cssString(word)
      return page === 'playlist'
        ? `.trackList__item:not(:has(.trackItem__image [aria-label*="${value}" i], a.trackItem__username[href*="${value}" i]))${HIDE}`
        : `.soundList__item:not(:has(.soundTitle[title*="${value}" i], .soundTitle__username[href*="${value}" i]))${HIDE}`
    })
    .join('\n')
}

/**
 * Every row hidden, while the rest of a list is being loaded: with the rows out of the way, one
 * scroll to the bottom makes SoundCloud fetch them all (measured 2026-12-16, 150 of 150).
 *
 * The space under the page is what makes there be a scroll: in a tall window the hidden rows left
 * the page shorter than the window, scrolling did nothing, and a list of 234 stayed at its first
 * 30 (measured 2026-12-16 at 1587 px; with the space, 234 of 234).
 */
export function loadingCss(page: ListPage | null): string {
  if (page !== 'playlist' && page !== 'likes') return ''
  const row = page === 'playlist' ? '.trackList__item' : '.soundList__item'
  return `${row}:nth-child(n+2)${HIDE}\nbody { padding-bottom: 100vh !important; }`
}

/** A string safe between double quotes in a stylesheet. */
function cssString(value: string): string {
  return value.replace(/["\\]/g, '\\$&')
}

function clean(value: string): string {
  return (
    value
      // eslint-disable-next-line no-control-regex -- stripping them is the point
      .replace(/[\u0000-\u001f\u007f]/g, ' ')
      .trim()
      .slice(0, MAX_ENTRY_CHARS)
  )
}

function strings(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.slice(0, MAX_ENTRIES).filter((v): v is string => typeof v === 'string')
}

function unique(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))].slice(0, MAX_ENTRIES)
}

/** What the search box shows. */
export type FindState = {
  query: string
  /** The rest of the list is still being loaded. */
  loading: boolean
  /** Rows left showing, rows on the page, and how many SoundCloud says the list has (or 0). */
  shown: number
  rows: number
  total: number
}

/**
 * What main asks of the page's preload while a list loads: scroll to the top or the end, to where
 * it was before (`end`), or just count.
 */
export type ListProbe = 'start' | 'top' | 'bottom' | 'end' | 'count'

/** The preload's answer, which is the page's word and so checked like any. */
export function readListReport(
  raw: unknown
): { step: ListProbe; rows: number; shown: number; total: number } | null {
  if (typeof raw !== 'object' || raw === null) return null
  const { step, rows, shown, total } = raw as Record<string, unknown>
  const steps: ListProbe[] = ['start', 'top', 'bottom', 'end', 'count']
  if (!steps.includes(step as ListProbe)) return null
  const count = (value: unknown): number =>
    typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : 0
  return {
    step: step as ListProbe,
    rows: count(rows),
    shown: count(shown),
    total: typeof total === 'string' ? count(Number(total.replace(/\D/g, ''))) : 0
  }
}
