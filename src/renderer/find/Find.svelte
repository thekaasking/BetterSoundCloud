<!--
  The list search box, floating over the top right of a playlist or likes page. SoundCloud's own
  rows are what gets filtered (main/list-search.ts), so playing, liking and the rest stay theirs.
-->
<script lang="ts">
  import { onMount } from 'svelte'
  import type { FindState } from '@shared/page-filter'

  let query = $state('')
  let found = $state<FindState>({ query: '', loading: false, shown: 0, rows: 0, total: 0 })
  let input: HTMLInputElement | undefined = $state()

  const status = $derived.by(() => {
    if (found.loading) {
      return found.total
        ? `Loading tracks… ${found.rows} of ${found.total}`
        : `Loading tracks… ${found.rows}`
    }
    if (!query.trim()) return 'Title or artist. Esc closes.'
    if (!found.rows) return 'No tracks found on this page.'
    if (found.total > found.rows) {
      return `${found.shown} match. Only ${found.rows} of ${found.total} loaded.`
    }
    return `${found.shown} of ${found.rows} match`
  })

  onMount(() => {
    const stop = window.bsc.onFindState((next) => {
      found = next
    })
    void window.bsc.getFindState().then((now) => {
      found = now
      query = now.query
      input?.focus()
    })
    const focus = (): void => input?.select()
    window.addEventListener('focus', focus)
    return () => {
      stop()
      window.removeEventListener('focus', focus)
    }
  })

  function onkeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') window.bsc.closeFind()
  }
</script>

<svelte:window {onkeydown} />

<div class="find" role="search" data-bsc-find>
  <div class="row">
    <input
      bind:this={input}
      bind:value={query}
      oninput={() => window.bsc.setFindQuery(query)}
      type="text"
      maxlength="80"
      spellcheck="false"
      placeholder="Search this list"
      aria-label="Search this list"
      data-bsc-focus-first
    />
    <button type="button" aria-label="Close search" onclick={() => window.bsc.closeFind()}>
      <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
        <path d="M6 6l12 12M18 6L6 18" />
      </svg>
    </button>
  </div>
  <p role="status">{status}</p>
</div>

<style>
  :global(html),
  :global(body) {
    background: transparent;
    overflow: hidden;
    margin: 0;
  }

  .find {
    box-sizing: border-box;
    height: 100vh;
    padding: 8px;
    background: var(--bsc-bg-primary);
    border: 1px solid var(--bsc-border);
    border-radius: 10px;
    color: var(--bsc-text-primary);
    font-family: system-ui, sans-serif;
  }

  .row {
    display: flex;
    gap: 6px;
  }

  input {
    flex: 1;
    min-width: 0;
    height: 28px;
    padding: 0 8px;
    background: transparent;
    border: 1px solid var(--bsc-border);
    border-radius: 6px;
    color: inherit;
    font:
      13px system-ui,
      sans-serif;
  }

  button {
    width: 30px;
    height: 28px;
    display: grid;
    place-items: center;
    padding: 0;
    background: transparent;
    border: 0;
    border-radius: 6px;
    color: inherit;
    cursor: default;
  }

  button:hover {
    background: var(--bsc-bg-hover);
  }

  input:focus-visible,
  button:focus-visible {
    outline: 2px solid var(--bsc-focus);
    outline-offset: -2px;
  }

  svg {
    fill: none;
    stroke: currentcolor;
    stroke-width: 1.6;
    stroke-linecap: round;
  }

  p {
    margin: 6px 2px 0;
    font-size: 12px;
    font-variant-numeric: tabular-nums;
    color: var(--bsc-text-secondary);
  }
</style>
