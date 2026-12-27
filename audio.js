// Game samples are mono PCM16 WAV. Pre-read their data so the first accepted
// touch can play a real sample synchronously even on a cold AudioContext.
const samples = {},
  clips = {},
  voices = new Set()
let ctx,
  out,
  limiter,
  analyser,
  active = false,
  hidden = false,
  vol = 0.82,
  retry = 0,
  last = -1,
  purr = -3,
  blockedAt = 0
const debug = new URLSearchParams(location.search).has('audio')
const lastEvents = []
function note(event) {
  if (debug) {
    lastEvents.push(event)
    if (lastEvents.length > 6) lastEvents.shift()
  }
}
function buffer(id) {
  const s = samples[id]
  if (!ctx || !s || ctx.state === 'closed') return
  const b = ctx.createBuffer(1, s.pcm.length, s.rate)
  b.getChannelData(0).set(s.pcm)
  clips[id] = b
}
for (const name of ['slap1', 'slap2', 'slap3', 'rumble']) {
  fetch(name + '.wav')
    .then((r) => {
      if (!r.ok) throw Error(r.status)
      return r.arrayBuffer()
    })
    .then((data) => {
      const d = new DataView(data)
      if (
        d.getUint16(20, true) !== 1 ||
        d.getUint16(22, true) !== 1 ||
        d.getUint16(34, true) !== 16 ||
        d.getUint32(36) !== 0x64617461
      )
        throw Error('WAV PCM16')
      samples[name] = {
        pcm: Float32Array.from(new Int16Array(data, 44, d.getUint32(40, true) / 2), (x) => x / 32768),
        rate: d.getUint32(24, true),
      }
      buffer(name)
    })
    .catch((e) => console.warn(name, e))
}
// Pre-mix compound effects instead of creating 9–14 oscillators on each move.
function bake(id, tones) {
  const rate = 22050,
    pcm = new Float32Array(Math.ceil(rate * Math.max(...tones.map((a) => a[2] + (a[5] || 0)))))
  for (let [f, to, dur, amp, type, delay = 0] of tones) {
    let phase = 0
    const first = Math.round(rate * delay),
      n = Math.floor(rate * dur),
      ratio = Math.pow(to / f, 1 / n)
    for (let i = 0; i < n; i++) {
      phase = (phase + f / rate) % 1
      f *= ratio
      const env = Math.min(1, i / 192) * Math.exp((-7.5 * i) / n)
      const wave =
        type === 'triangle'
          ? 1 - 4 * Math.abs(phase - 0.5)
          : type === 'sawtooth'
            ? 2 * phase - 1
            : Math.sin(phase * 2 * Math.PI)
      pcm[first + i] += amp * env * wave
    }
  }
  samples[id] = { pcm, rate }
}
bake('rump', [
  [233, 66, 0.174, 0.52],
  [610, 118, 0.078, 0.136, 'triangle'],
])
bake('down', [
  [384, 66, 0.174, 0.52],
  [610, 118, 0.078, 0.136, 'triangle'],
])
bake(
  'stroke',
  Array.from({ length: 9 }, (_, i) => [108, 64, 0.09, 0.154, 'triangle', i * 0.037]),
)
bake(
  'tickle',
  Array.from({ length: 3 }, (_, i) => [470 + i * 71, 1110, 0.107, 0.2, 'sine', i * 0.071]),
)
bake(
  'gas',
  Array.from({ length: 14 }, (_, i) => [135 - i * 5, 49, 0.122, 0.185, 'sawtooth', i * 0.035]),
)
bake('meow', [
  [552, 771, 0.24, 0.126, 'triangle'],
  [759, 286, 0.54, 0.15, 'triangle', 0.104],
])
bake('swipe', [[167, 1078, 0.24, 0.27, 'triangle']])
bake('coin', [
  [910, 1630, 0.19, 0.17],
  [1620, 1530, 0.2, 0.1, 'sine', 0.065],
])
bake('uber', [
  [81, 512, 1.5, 0.44, 'triangle'],
  [167, 1540, 1.3, 0.19, 'sine', 0.1],
])
bake('click', [[593, 260, 0.088, 0.135]])
bake('beat', [
  [278, 53, 0.17, 0.3],
  [1284, 410, 0.047, 0.125, 'triangle'],
])
;[816, 374, 164, 1206, 507, 641].forEach((f, i) =>
  bake('world' + i, [
    [f, f * (i === 1 ? 2.4 : 1.2), 0.45, 0.036],
    [f * 0.8, f * 1.54, 0.31, 0.021, 'triangle', 0.21],
  ]),
)

function session(type) {
  try {
    const a = navigator.audioSession
    if (a && a.type !== type) a.type = type
  } catch {}
}
function drop(v) {
  if (!voices.delete(v)) return
  v.src.onended = null
  try {
    v.src.stop()
  } catch {}
  v.src.disconnect()
  v.gain.disconnect()
}
function silence() {
  for (const v of voices) drop(v)
  last = -1
  purr = -3
}
function create() {
  const C = window.AudioContext || window.webkitAudioContext
  if (!C) return
  if (ctx) {
    ctx.onstatechange = null
    silence()
    if (ctx.state !== 'closed') ctx.close().catch(() => {})
  }
  try {
    ctx = new C({ latencyHint: 'interactive' })
  } catch {
    ctx = null
    return
  }
  const c = ctx
  out = c.createGain()
  out.gain.value = vol
  limiter = c.createDynamicsCompressor()
  limiter.threshold.value = -9
  limiter.knee.value = 7
  limiter.attack.value = 0.002
  out.connect(limiter)
  limiter.connect(c.destination)
  if (debug) {
    analyser = c.createAnalyser()
    limiter.connect(analyser)
  }
  for (const id in samples) buffer(id)
  c.onstatechange = () => {
    if (c !== ctx) return
    note(c.state)
    if (c.state === 'running') {
      blockedAt = 0
      clearTimeout(retry)
    } else if (!hidden && active && c.state !== 'closed') {
      blockedAt ||= performance.now()
      clearTimeout(retry)
      retry = setTimeout(() => resume(false), 100)
    }
  }
  // Start a real source within the trusted event, before awaiting anything.
  const unlock = c.createBufferSource()
  unlock.buffer = c.createBuffer(1, 32, c.sampleRate)
  unlock.connect(out)
  unlock.onended = () => unlock.disconnect()
  unlock.start()
}
function resume(gesture) {
  if (hidden || !active || !vol) return
  if (gesture) {
    session('playback')
    if (
      !ctx ||
      ctx.state === 'closed' ||
      (ctx.state !== 'running' && blockedAt && performance.now() - blockedAt > 1400)
    ) {
      blockedAt = 0
      create()
    }
  }
  if (!ctx || ctx.state === 'closed' || ctx.state === 'running') return
  blockedAt ||= performance.now()
  const c = ctx
  c.resume().catch(() => note('resume blocked'))
}
export function enable(on, volume = 0.82) {
  const change = vol !== volume || active !== on
  active = on
  vol = volume
  if (!active || !vol) {
    silence()
    session('auto')
    if (out) out.gain.value = 0
    return
  }
  resume(true)
  if (ctx && change) {
    out.gain.cancelScheduledValues(ctx.currentTime)
    out.gain.value = vol
  }
}
export function pause(value) {
  hidden = value
  clearTimeout(retry)
  if (hidden) {
    silence()
    session('auto')
    if (ctx && ctx.state !== 'closed') ctx.suspend().catch(() => {})
  } else if (ctx && active && vol) {
    session('playback')
    resume(false)
    retry = setTimeout(() => resume(false), 350)
  }
}
function play(id, rate, gain = 1) {
  if (!clips[id]) return
  if (voices.size >= 10) drop(voices.values().next().value)
  const v = { src: ctx.createBufferSource(), gain: ctx.createGain() }
  v.src.buffer = clips[id]
  v.src.playbackRate.value = rate
  v.gain.gain.value = gain
  v.src.connect(v.gain)
  v.gain.connect(out)
  voices.add(v)
  v.src.onended = () => drop(v)
  v.src.start()
}
export function sound(kind, mod = 0) {
  if (!active || !vol || hidden || !ctx || ctx.state === 'closed') return false
  const k = 0.92 + 0.16 * Math.random(),
    t = ctx.currentTime
  if (kind === 'down' || kind === 'rump') {
    if (t - last < 0.032) return false
    last = t
    if (kind === 'rump') play('slap' + (1 + Math.floor(Math.random() * 3)), k, 0.81)
    play(kind, k + mod * 0.027)
  } else if (kind === 'hold' || kind === 'stroke') {
    if (t - purr > 1.7) {
      play('rumble', 1, 0.52)
      purr = t
    }
    play('stroke', k)
  } else play(kind === 'world' ? 'world' + mod : kind, k)
  return true
}
if (debug) {
  const panel = document.createElement('output')
  panel.style =
    'position:fixed;left:3%;right:3%;bottom:16%;padding:10px;background:#140a2edb;color:white;white-space:pre-line;pointer-events:none;z-index:120;font:14px monospace'
  document.body.append(panel)
  const a = new Float32Array(2048)
  let peak = 0,
    lastPaint = 0
  function monitor(now) {
    if (analyser) {
      analyser.getFloatTimeDomainData(a)
      for (const x of a) peak = Math.max(peak, Math.abs(x))
    }
    if (now - lastPaint > 1400) {
      panel.textContent =
        (ctx?.state || 'Коснитесь кота') +
        ' · PCM ' +
        Object.keys(clips).filter((n) => /slap|rumble/.test(n)).length +
        '/4 · пик ' +
        peak.toFixed(3) +
        '\n' +
        lastEvents.join(' → ')
      lastPaint = now
      peak = 0
    }
    requestAnimationFrame(monitor)
  }
  requestAnimationFrame(monitor)
}
