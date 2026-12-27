const { sin, cos, PI, max, min, random } = Math
const tau = PI * 2
export function effects(el) {
  const ctx = el.getContext('2d')
  let w,
    h,
    u,
    particles = [],
    trail = [],
    loot = []
  // Rasterize a glyph once. Animating ctx.font creates a new font at every size.
  const glyphs = new Map(),
    free = []
  const take = () => free.pop() || {}
  function retire(p) {
    p.label = p.ring = false
    if (free.length < 132) free.push(p)
  }
  const rand = () => random() - 0.5
  function resize(W, H, U) {
    const r = min(2, devicePixelRatio)
    w = W
    h = H
    u = U
    el.width = w * r
    el.height = h * r
    ctx.setTransform(r, 0, 0, r, 0, 0)
    ctx.lineJoin = 'round'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
  }
  function text(x, y, label, size, color = '#fff8cf', width = w * 0.88) {
    ctx.font = '1000 ' + size + 'px N, sans-serif'
    ctx.lineWidth = size * 0.19
    ctx.strokeStyle = '#50274f'
    ctx.strokeText(label, x, y, width)
    ctx.fillStyle = color
    ctx.fillText(label, x, y, width)
  }
  function icon(x, y, symbol, size) {
    const tint = /^[♥♡✧♪★✦ϟ·]$/.test(symbol) ? ctx.fillStyle : '#fff'
    const key = symbol + tint
    let tile = glyphs.get(key)
    if (!tile) {
      tile = document.createElement('canvas')
      tile.width = tile.height = 96
      const g = tile.getContext('2d')
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillStyle = tint
      g.font = '64px system-ui'
      g.fillText(symbol, 48, 48)
      if (glyphs.size >= 48) glyphs.delete(glyphs.keys().next().value)
      glyphs.set(key, tile)
    }
    const d = size * 1.5
    ctx.drawImage(tile, x - d / 2, y - d / 2, d, d)
  }
  function circle(x, y, r, col, l = 0) {
    ctx.beginPath()
    ctx.arc(x, y, r, 0, tau)
    if (l) {
      ctx.strokeStyle = col
      ctx.lineWidth = l
      ctx.stroke()
    } else {
      ctx.fillStyle = col
      ctx.fill()
    }
  }
  function burst(x, y, kind, label = '', loud = true, color) {
    let symbols = {
      gas: ['💨', '💚', '☁️'],
      stroke: ['♥', '♡'],
      tickle: ['✧', '♪'],
      hold: ['♡'],
      star: ['★', '✦'],
      uber: ['🌯', '★', '⚡', '✦'],
      swipe: ['ϟ', '✦'],
      coin: ['✦', '★'],
    }[kind] || ['✦', '·']
    let n = loud ? (kind === 'uber' ? 22 : kind === 'gas' ? 12 : 7) : 2
    for (let i = 0; i < n; i++) {
      const a = ((i + rand()) * tau) / n,
        d = 60 + random() * 100
      particles.push(
        Object.assign(take(), {
          x,
          y,
          vx: cos(a) * d + (kind === 'gas' ? -60 : 0),
          vy: sin(a) * d - 62,
          s: symbols[i % symbols.length],
          color: color || (kind === 'stroke' ? '#ff78a7' : ['#ffdb45', '#fff8dc', '#ffad9b'][i % 3]),
          age: 0,
          life: 0.36 + random() * 0.46,
          size: kind === 'gas' ? 31 : 13 + random() * 13,
        }),
      )
    }
    if (label && /^\+\d+$/.test(label)) {
      const prev = particles.find(
        (p) => p.label && p.age < 0.39 && Math.hypot(x - p.ax, y - p.ay) < 110 && /^\+\d+$/.test(p.s),
      )
      if (prev) {
        label = '+' + (Number(label) + Number(prev.s))
        retire(particles.splice(particles.indexOf(prev), 1)[0])
      }
    }
    if (label)
      particles.push(
        Object.assign(take(), {
          ax: x,
          ay: y,
          x: max(48, min(w - 48, x + rand() * 18)),
          y: y - 34,
          vx: rand() * 36,
          vy: -110,
          s: label,
          age: 0,
          life: 0.82,
          size: loud ? 25 : 21,
          label: true,
          color: color || '#fff6b3',
        }),
      )
    if (loud)
      particles.push(
        Object.assign(take(), { x, y, ring: true, age: 0, life: 0.32, color: color || '#fff6d7' }),
      )
    while (particles.length > 124) retire(particles.shift())
  }
  function spawn(orbit = false) {
    if (loot.length >= 4) loot.shift()
    loot.push({ a: 0, phi: random() * tau, orbit, x: w / 2, y: h * 0.36, life: orbit ? 8 : 4 })
  }
  function catchStar(x, y) {
    let i = loot.findIndex((s) => Math.hypot(s.x - x, s.y - y) < 32)
    if (i < 0) return false
    loot.splice(i, 1)
    return true
  }
  function draw(dt, t, state) {
    const empty =
      !particles.length &&
      !loot.length &&
      !trail.length &&
      !state.wild &&
      !state.secret &&
      !state.mini &&
      !state.pointers.size
    if (draw.empty && empty) return
    draw.empty = empty
    ctx.clearRect(0, 0, w, h)
    const { wild, secret, eye, pointers, charged, love, fx } = state
    if (state.mini) {
      arcade(state.mini)
      return
    }
    if (wild > 0.1 && fx)
      for (let i = 0; i < 6; i++) {
        let a = t * 2 + (tau * i) / 6
        icon(w / 2 + u * 2.2 * cos(a), h / 2 + u * 1.92 * sin(a), i % 2 ? '🌯' : '✨', u * 0.45)
      }
    if (secret === 'eye') {
      for (let i = 0; i < 9; i++) {
        let a = t * 1.5 + (i * tau) / 9
        circle(eye.x + cos(a) * u * 0.28, eye.y + sin(a) * u * 0.23, 1.5, '#fff19b')
      }
    }
    if (secret === 'bread') icon(eye.x, eye.y - u * 0.38, '🧈', u * 0.76)
    if (secret === 'gas' && fx && random() < dt * 5)
      burst(w / 2 - u * 1.7, h / 2 + u * 0.73, 'gas', '', false)
    for (let s of loot) {
      s.a += dt
      const a = s.phi + s.a * (s.orbit ? 1.73 : 0.7)
      s.x = w / 2 + u * 2.07 * cos(a)
      s.y = h / 2 + u * 1.88 * sin(a)
      ctx.globalAlpha = min(1, (s.life - s.a) * 3 + 0.1)
      circle(s.x, s.y, 24 + sin(8 * t) * 2, '#fff6b563')
      circle(s.x, s.y, 22, '#ffe789', 2)
      icon(s.x, s.y, '⭐', 32)
    }
    loot = loot.filter((s) => s.a < s.life)
    ctx.globalAlpha = 1
    if (!fx) trail.length = 0
    if (fx) {
      for (const p of pointers.values()) if (p.distance > 7) trail.push({ x: p.x, y: p.y, age: 0 })
      for (let p of trail) {
        p.age += dt
        ctx.globalAlpha = max(0, 0.53 - 2 * p.age)
        circle(p.x, p.y, max(0, 7 - 22 * p.age), love ? '#ff95d5' : '#fff9bc')
      }
      ctx.globalAlpha = 1
      trail = trail.filter((p) => p.age < 0.27)
    }
    for (const p of pointers.values())
      if (p.held) {
        const a = min(1, (t - p.start) / 1.18)
        circle(p.x, p.y, 26, '#ffffff66', 4)
        ctx.beginPath()
        ctx.arc(p.x, p.y, 26, -PI / 2, tau * a - PI / 2)
        ctx.strokeStyle = '#fff491'
        ctx.lineWidth = 4
        ctx.stroke()
        if (charged && a === 1) icon(p.x, p.y - 40, '🫧', 35)
      }
    let live = 0
    for (const p of particles) {
      if ((p.age += dt) < p.life) particles[live++] = p
      else retire(p)
    }
    particles.length = live
    for (let p of particles) {
      const a = p.age / p.life
      ctx.globalAlpha = min(1, (1 - a) * 2)
      if (p.ring) {
        circle(p.x, p.y, 10 + 44 * a, p.color, max(0.3, 4 * (1 - a)))
        continue
      }
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.vy += (p.label ? 86 : 190) * dt
      if (p.label) {
        ctx.save()
        const k = 1 + 0.18 * sin(a * PI)
        ctx.translate(p.x, p.y)
        ctx.scale(k, k)
        text(0, 0, p.s, p.size, p.color)
        ctx.restore()
      } else {
        ctx.fillStyle = p.color
        icon(p.x, p.y, p.s, p.size * (1 - 0.42 * a))
      }
    }
    ctx.globalAlpha = 1
  }
  function arcade(m) {
    const { mode, age, score, items, position } = m
    const count = max(0, Math.ceil(1.9 - age)),
      left = Math.ceil(m.end - age)
    text(w / 2, h * 0.16, mode ? 'Держи ритм' : 'Жор с небес', min(32, u * 0.4))
    text(w / 2, h * 0.218, score + '  ★    ·    ' + max(0, left) + ' с', 20, '#ffe477')
    if (count) text(w / 2, h * 0.36, count, 50)
    if (mode) {
      const r = u * 1.24
      circle(w / 2, h * 0.51, r, '#3c174b75', 13)
      circle(w / 2, h * 0.51, r, '#ffdf6a', 5)
      for (let beat of items) {
        const d = beat.time - age
        if (d < 1.52 && d > -0.35) {
          circle(w / 2, h * 0.51, r + d * u * 1.46, abs(d) < 0.19 ? '#a4ffad' : '#fffcf1', 7)
        }
      }
      if (m.flash > age) text(w / 2, h * 0.31, m.label, 27)
    } else {
      for (const food of items)
        if (food.y > -40 && food.y < h * 0.795) icon(food.x, food.y, food.bad ? '🧦' : '🍤', u * 0.55)
      ctx.fillStyle = '#34153470'
      ctx.beginPath()
      ctx.ellipse(position, h * 0.762, u * 0.78, u * 0.108, 0, 0, tau)
      ctx.fill()
      for (let side of [-1, 1])
        text(position + side * u * 0.91, h * 0.695, side < 0 ? '‹' : '›', u * 0.36, '#ffe781')
      if (m.flash > age) text(max(65, min(w - 65, position)), h * 0.51, m.label, 22)
    }
    text(
      w / 2,
      h * 0.86,
      mode ? 'Тапай, когда кольца совпадут' : 'Веди кота за креветками',
      min(20, u * 0.28),
    )
    text(w / 2, h * 0.905, mode ? 'Коснись в любом месте' : 'Носки не ешь!', 16, '#ffde82')
  }
  const abs = Math.abs
  return {
    get count() {
      return particles.length
    },
    get objects() {
      return trail.length + loot.length
    },
    draw,
    resize,
    burst,
    spawn,
    catchStar,
    clear() {
      for (const p of particles) retire(p)
      particles = []
      loot = []
      trail = []
    },
  }
}
