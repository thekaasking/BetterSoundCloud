import { describe, expect, it } from 'vitest'
import {
  NO_FILTER,
  combineFilters,
  hideCss,
  listPage,
  loadingCss,
  profileName,
  readListReport,
  readPageFilter,
  searchCss
} from './page-filter'

describe('readPageFilter', () => {
  it('clears on null and refuses what is not an object', () => {
    expect(readPageFilter(null)).toEqual(NO_FILTER)
    expect(readPageFilter('all')).toBeNull()
    expect(readPageFilter([])).toBeNull()
  })

  it('keeps only well-formed entries', () => {
    expect(
      readPageFilter({
        reposts: 'yes',
        playlists: true,
        artists: ['https://soundcloud.com/Some-One/', '@other', 'Two Words', 4],
        words: [' Remix ', '', 'remix']
      })
    ).toEqual({
      reposts: false,
      playlists: true,
      artists: ['some-one', 'other'],
      words: ['remix'],
      find: false
    })
  })

  it('reads a profile name from a link', () => {
    expect(profileName('soundcloud.com/abc?si=1')).toBe('abc')
    expect(profileName('https://soundcloud.com/abc/track')).toBe('')
  })

  it('combines every plugin’s request', () => {
    const one = { ...NO_FILTER, reposts: true, words: ['a'] }
    const two = { ...NO_FILTER, find: true, words: ['a', 'b'] }
    expect(combineFilters([one, two])).toEqual({
      ...NO_FILTER,
      reposts: true,
      find: true,
      words: ['a', 'b']
    })
  })
})

describe('listPage', () => {
  it('knows the feed, playlists and likes', () => {
    expect(listPage('https://soundcloud.com/feed')).toBe('feed')
    expect(listPage('https://soundcloud.com/a/sets/b?x=1')).toBe('playlist')
    expect(listPage('https://soundcloud.com/you/likes')).toBe('likes')
    expect(listPage('https://soundcloud.com/a')).toBeNull()
    expect(listPage('https://example.com/feed')).toBeNull()
  })
})

describe('the stylesheets', () => {
  const filter = { ...NO_FILTER, reposts: true, artists: ['abc'], words: ['live'] }

  it('hides only in the feed', () => {
    expect(hideCss(filter, 'playlist')).toBe('')
    expect(hideCss(filter, 'feed')).toContain('.soundTitle__username[href="/abc" i]')
    expect(hideCss(filter, 'feed')).toContain('.sc-ministats-reposts')
    expect(hideCss(NO_FILTER, 'feed')).toBe('')
  })

  it('escapes what was typed, so it cannot leave its string', () => {
    const css = searchCss('a"]){}body{x', 'playlist')
    expect(css).toContain('a\\"]){}body{x')
    expect(css.match(/(?<!\\)"/g)?.length).toBe(4)
    expect(searchCss('x\\', 'likes')).toContain('x\\\\"')
  })

  it('asks every word of a search', () => {
    expect(searchCss('one two', 'playlist').split('\n')).toHaveLength(2)
    expect(searchCss('  ', 'playlist')).toBe('')
    expect(searchCss('one', 'feed')).toBe('')
    expect(loadingCss('feed')).toBe('')
    // Without it a tall window has nothing to scroll, and nothing more loads.
    expect(loadingCss('playlist')).toContain('padding-bottom: 100vh')
  })
})

describe('readListReport', () => {
  it('reads the preload’s answer, with the total as the page writes it', () => {
    expect(readListReport({ step: 'top', rows: 15, shown: -1, total: '1,500' })).toEqual({
      step: 'top',
      rows: 15,
      shown: 0,
      total: 1500
    })
    expect(readListReport({ step: 'click' })).toBeNull()
    expect(readListReport(null)).toBeNull()
  })
})
