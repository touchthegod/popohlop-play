// Same fixed-rate workload on both builds, separate from all player profiles.
export function bench({ renderer, scene, mars, game, ui, env, fx, pick, audio, cam }) {
  const button = document.createElement('button')
  button.textContent = 'Начать замер · 66 с'
  button.style =
    'position:fixed;top:42%;left:5%;width:90%;padding:25px;background:white;color:#42344e;z-index:100;border-radius:20px'
  document.body.append(button)
  const results = [],
    clock = () => performance.now(),
    avg = (a) => a.reduce((x, y) => x + y, 0) / a.length
  const split = new URLSearchParams(location.search).has('split')
  let phase = -1,
    origin,
    frames = [],
    last,
    step = 0,
    cpu = [],
    peak = 0,
    calls = [],
    tris = [],
    times = {},
    totals = {},
    n = 0,
    peakObjects = 0
  const groups = [
    ['idle', 8],
    ['taps', 10],
    ['boost', 12],
    ['soak', 36],
  ]
  if (split) {
    button.textContent = 'Начать замер · 9 с'
    groups.splice(0, 4, ['boost', 9])
    const c = document.getElementById('effects').getContext('2d')
    if (location.search.includes('noglyph')) c.fillText = () => {}
  }
  const gl = renderer.getContext(),
    ext = split && gl.getExtension('EXT_disjoint_timer_query_webgl2')
  const queries = [],
    gpu = []
  const render = renderer.render.bind(renderer)
  if (ext)
    renderer.render = (...args) => {
      if (queries.length && gl.getQueryParameter(queries[0], gl.QUERY_RESULT_AVAILABLE)) {
        const q = queries.shift()
        if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) gpu.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6)
        gl.deleteQuery(q)
      }
      if (phase < 0 || n % 4 || queries.length >= 5) return render(...args)
      const q = gl.createQuery()
      gl.beginQuery(ext.TIME_ELAPSED_EXT, q)
      render(...args)
      gl.endQuery(ext.TIME_ELAPSED_EXT)
      queries.push(q)
    }
  const hidden = new URLSearchParams(location.search).get('skip')
  function wrap(obj, key, tag, exclude) {
    const fn = obj[key]
    obj[key] = function (...args) {
      if (exclude && hidden === tag) return
      const a = clock(),
        r = fn.apply(this, args)
      times[tag] = (times[tag] || 0) + clock() - a
      return r
    }
  }
  wrap(mars, 'step', 'rig', true)
  wrap(fx, 'draw', 'fx', true)
  wrap(env, 'draw', 'sky', true)
  wrap(renderer, 'render', 'gl', true)
  wrap(ui, 'status', 'ui', true)
  wrap(ui, 'refresh', 'ui', true)
  let start = 0
  function next(now) {
    phase++
    frames = []
    calls = []
    tris = []
    cpu = []
    peak = peakObjects = n = step = 0
    totals = {}
    last = origin = now
    if (phase === groups.length) {
      phase = -2
      window.benchResults = results
      for (const q of queries.splice(0)) gl.deleteQuery(q)
      const box = document.createElement('pre')
      box.style =
        'position:fixed;inset:6% 3%;padding:14px;background:white;overflow:auto;z-index:101;white-space:pre-wrap;user-select:text;pointer-events:auto;font-size:14px;color:#282034;touch-action:pan-y;overscroll-behavior:contain'
      box.textContent =
        'Замер окончен · ' +
        innerWidth +
        '×' +
        innerHeight +
        '\n' +
        results
          .map(
            (r) =>
              ({ idle: 'Покой', taps: 'Серия', boost: 'Улучшения', soak: 'Повторы' })[r.case] +
              '  ' +
              r.fps +
              ' FPS\nкадр сред. / p95 / макс. (мс)\n' +
              r.mean +
              ' / ' +
              r.p95 +
              ' / ' +
              r.max +
              '\nкадров >25 мс: ' +
              r.slow +
              '\nJS p95: ' +
              r.js95 +
              ' мс\nвызовы / треугольники: ' +
              r.calls +
              ' / ' +
              r.tris +
              '\nчастиц до ' +
              r.peak +
              ' · DPR ' +
              r.dpr +
              (r.gpu === null ? '' : '\nGPU (медиана) ' + r.gpu + ' мс'),
          )
          .join('\n\n')
      document.body.append(box)
    } else if (phase === 2 || split) game.test('all')
  }
  button.onclick = () => {
    if (hidden === 'audio') audio.enable(false, 0)
    if (hidden !== 'audio') audio.enable(true, 0.82)
    button.remove()
    origin = clock() + 1500
  }
  function begin(now) {
    if (phase === -2 || !origin || now < origin) return
    if (phase < 0) next(now)
    if (now - origin >= groups[phase][1] * 1000) {
      const r = (x) => Math.round(x * 100) / 100,
        p = (a, q) => r(a.slice().sort((x, y) => x - y)[Math.floor(a.length * q)])
      let obj = 0
      scene.traverse(() => obj++)
      const stats = {
        case: groups[phase][0],
        fps: r(1000 / avg(frames)),
        mean: r(avg(frames)),
        p95: p(frames, 0.95),
        max: r(Math.max(...frames)),
        slow: frames.filter((d) => d > 25).length,
        js: r(avg(cpu)),
        js95: p(cpu, 0.95),
        peak,
        peakObjects,
        calls: r(avg(calls)),
        tris: Math.round(avg(tris)),
        obj,
        gpu: gpu.length ? p(gpu, 0.5) : null,
        parts: Object.fromEntries(Object.entries(totals).map(([k, x]) => [k, r(x / n)])),
        heap: Math.round((performance.memory?.usedJSHeapSize || 0) / 1e5) / 10,
        dpr: renderer.getPixelRatio(),
      }
      results.push(stats)
      console.log(JSON.stringify(stats))
      next(now)
      if (phase < 0) return
    }
    if (now !== last) frames.push(now - last)
    last = now
    times = {}
    start = clock()
    if (!phase && !split) return
    const period = phase === 1 ? 67 : 45
    while (step * period < now - origin) {
      const k = step++,
        x = innerWidth * (0.24 + 0.04 * Math.sin(k * 0.73)),
        y = innerHeight * (0.594 + 0.018 * Math.cos(k))
      if ((phase >= 2 || split) && k % 264 === 0) game.test('uber')
      if ((phase >= 2 || split) && k % 36 === 0) game.test('gas')
      const a = clock()
      const h = pick(x, y) || { point: mars.root.position.clone(), zone: 'rump' }
      times.pick = (times.pick || 0) + clock() - a
      game.down(700, x, y, h)
      if (k % 5 === 3) game.move(700, x + 90, y, h)
      game.up(700)
    }
  }
  function end() {
    if (phase < 0) return
    cpu.push(clock() - start)
    n++
    for (let key in times) totals[key] = (totals[key] || 0) + times[key]
    calls.push(renderer.info.render.calls)
    tris.push(renderer.info.render.triangles)
    peak = Math.max(peak, fx.count)
    peakObjects = Math.max(peakObjects, fx.objects)
  }
  return { begin, end }
}
