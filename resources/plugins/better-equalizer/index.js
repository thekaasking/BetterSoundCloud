// @ts-check
/**
 * Better Equalizer: the built-in Equaliser with four presets of your own.
 *
 * A plugin cannot add entries to the editor's preset list or move its points, so each preset is
 * an equaliser setting of its own. The app saves each curve; the "Playing" setting picks which
 * one is heard.
 */

/** @typedef {import('../../BetterSoundCloud/src/shared/plugin-api').PluginApi} PluginApi */
/** @typedef {import('../../BetterSoundCloud/src/shared/plugin-api').AudioStatus} AudioStatus */

/** Must equal "bands" of every curve in plugin.json. */
const BANDS = [60, 150, 400, 1000, 2400, 15000]

/** @type {PluginApi | null} */
let api = null
let flat = true
let playing = ''
/** @type {AudioStatus} */
let engine = { state: 'off', message: '' }

module.exports = {
  /** @param {PluginApi} bsc */
  activate(bsc) {
    api = bsc
    bsc.audio.onStatus((status) => {
      engine = status
      showStatus()
    })
    bsc.settings.onChange(apply)
    apply(bsc.settings.get())
  },

  deactivate() {
    // The app removes this plugin's filters when it stops.
    api = null
  }
}

/** @param {Record<string, boolean | string>} values */
function apply(values) {
  const bsc = api
  if (!bsc) return
  const slot = String(values['active'] || '1')
  const curve = String(values[`curve${slot}`] || '')
  const parts = curve.split(',')
  const gains = BANDS.map((_, i) => Number(parts[i]) || 0)

  playing = String(values[`name${slot}`] || '').trim() || `Preset ${slot}`
  flat = gains.every((gain) => gain === 0)
  const change = flat
    ? bsc.audio.clear()
    : bsc.audio.set(bsc.audio.graphicEqualiser(BANDS, gains))
  change.catch((/** @type {unknown} */ error) => {
    api?.warn('Couldn’t change the sound:', error)
  })
  showStatus()
}

/** The line under the plugin in settings. */
function showStatus() {
  if (!api) return
  if (flat) {
    api.status.set({ lead: `${playing}: flat`, detail: 'Move a band of this preset to hear a change.' })
  } else if (engine.state === 'running') {
    api.status.set({ lead: `Playing ${playing}` })
  } else if (engine.state === 'stopped') {
    api.status.set({ lead: 'Not working', problem: engine.message })
  } else {
    api.status.set({ lead: 'Starting…' })
  }
}
