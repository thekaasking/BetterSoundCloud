import { CH } from '@shared/ipc'
import { MAX_QUERY_CHARS, hideCss, listPage, loadingCss, searchCss } from '@shared/page-filter'
import type { FindState, ListProbe } from '@shared/page-filter'
import { getPageFilter, onPageFilterChange } from './page-filter'
import { closeFind, openFind, setContentFilterCss } from './window'
import type { Shell } from './window'
import { isDev } from './env'

/*
 * The filter and search sheet on SoundCloud's page (shared/page-filter.ts): which rules the page
 * showing gets, and the search box's run.
 *
 * A long list is only partly there: SoundCloud draws 15 rows of a playlist and fetches the rest
 * as the page is scrolled to its end. So the first search of a list loads all of it: every row
 * is hidden, and the page's preload is asked to scroll to the end until no more rows arrive. It
 * scrolls nothing and counts nothing unless asked, the asking is bounded, and it happens only
 * after the listener typed a search.
 */

/** Between two probes: long enough for SoundCloud to fetch and draw a batch. */
const PROBE_MS = 700
/**
 * Scrolls to the end that bring nothing new before we stop: about 8 s. At 3 s a slow answer from
 * SoundCloud left a list of 150 at its first 15 rows (measured 2026-12-16).
 */
const STALE_LIMIT = 10
/** Never more than this many probes for one list: about a minute. */
const PROBE_LIMIT = 90

const IDLE: FindState = { query: '', loading: false, shown: 0, rows: 0, total: 0 }

let getShell: () => Shell | null = () => null
let safeMode = false
let state: FindState = { ...IDLE }
/** The page the search box was opened on; '' while it is closed. */
let searching = ''
/** The page whose whole list has been loaded. */
let loaded = ''
let probes = 0
let stale = 0
let timer: ReturnType<typeof setTimeout> | null = null

export function startListSearch(options: {
  shell: () => Shell | null
  safeMode: boolean
}): void {
  getShell = options.shell
  safeMode = options.safeMode
  onPageFilterChange(() => {
    if (searching && !getPageFilter().find) endSearch()
    else void apply()
  })
}

/** A new window's page: keep its sheet in step with where it is. */
export function attachListSearch(shell: Shell): void {
  const { webContents } = shell.content
  const moved = (): void => {
    // Another page: the search was about the one before it.
    if (searching && pageKey(webContents.getURL()) !== searching) endSearch()
    void apply()
  }
  webContents.on('did-navigate', () => {
    loaded = ''
    moved()
  })
  webContents.on('did-navigate-in-page', moved)
  // `insertCSS` lasts for one document.
  webContents.on('did-finish-load', () => void apply())
}

/** The Search shortcut. False when there is nothing to search here. */
export function findOnPage(): boolean {
  const shell = getShell()
  if (!shell || safeMode || !getPageFilter().find) return false
  const url = shell.content.webContents.getURL()
  const page = listPage(url)
  if (page !== 'playlist' && page !== 'likes') return false
  if (searching !== pageKey(url)) {
    searching = pageKey(url)
    state = { ...IDLE }
  }
  openFind(shell)
  push()
  return true
}

/** The search box closed, or the page it searched went away: every row comes back. */
export function endSearch(): void {
  stopProbing()
  searching = ''
  state = { ...IDLE }
  const shell = getShell()
  if (shell) closeFind(shell)
  void apply()
}

export function getFindState(): FindState {
  return { ...state }
}

export function setFindQuery(query: string): void {
  if (!searching) return
  state = { ...state, query: query.slice(0, MAX_QUERY_CHARS) }
  if (state.loading) return push()
  if (state.query.trim() && loaded !== searching) return void loadList()
  void apply().then(() => probe('count'))
}

/** The preload's answer to a probe. */
export function onListReport(report: {
  step: ListProbe
  rows: number
  shown: number
  total: number
}): void {
  if (!searching) return
  const grew = report.rows > state.rows
  state = {
    ...state,
    rows: report.rows,
    shown: report.shown,
    total: report.total || state.total
  }
  push()
  if (!state.loading || report.step === 'end' || report.step === 'count') return
  if (grew) stale = 0
  else if (report.step === 'bottom') stale += 1
  stopProbing()
  const complete = state.total > 0 && state.rows >= state.total
  if (complete || stale >= STALE_LIMIT || probes >= PROBE_LIMIT) return void finishLoading()
  const next = report.step === 'bottom' ? 'top' : 'bottom'
  timer = setTimeout(() => probe(next), next === 'top' ? PROBE_MS : 100)
}

async function loadList(): Promise<void> {
  const page = searching
  state = { ...state, loading: true, rows: 0 }
  probes = 0
  stale = 0
  push()
  await apply()
  if (searching !== page) return
  probe('start')
}

async function finishLoading(): Promise<void> {
  stopProbing()
  const page = searching
  state = { ...state, loading: false }
  // Short of the list's length, the next keystroke tries again.
  loaded = state.rows >= state.total ? page : ''
  await apply()
  if (searching !== page) return
  probe('end')
  push()
}

function probe(step: ListProbe): void {
  const shell = getShell()
  if (!shell || !searching || shell.content.webContents.isDestroyed()) return
  probes += 1
  shell.content.webContents.send(CH.listProbe, step)
  // A page that does not answer (its list is not where we look) must not stay half hidden.
  if (state.loading) {
    stopProbing()
    timer = setTimeout(() => void finishLoading(), 5_000)
  }
}

function stopProbing(): void {
  if (timer) clearTimeout(timer)
  timer = null
}

async function apply(): Promise<void> {
  const shell = getShell()
  if (!shell || shell.content.webContents.isDestroyed()) return
  const url = shell.content.webContents.getURL()
  const page = listPage(url)
  const rules = safeMode ? [] : [hideCss(getPageFilter(), page)]
  if (searching) rules.push(state.loading ? loadingCss(page) : searchCss(state.query, page))
  const css = rules.filter(Boolean).join('\n')
  if (isDev && css) console.log(`[page-filter] ${page}: ${css.split('\n').length} rules`)
  await setContentFilterCss(shell, css)
}

function push(): void {
  const view = getShell()?.find
  if (view && !view.webContents.isDestroyed()) view.webContents.send(CH.findState, state)
}

/** A page without its query or fragment: what "the same list" means. */
function pageKey(url: string): string {
  return url.split(/[?#]/)[0] ?? ''
}
