import { stages } from './content.js'
const { sin, cos, PI } = Math
export function world(canvas) {
  const g = canvas.getContext('2d'),
    base = document.createElement('canvas'),
    b = base.getContext('2d')
  let W,
    H,
    R,
    U,
    Y,
    arcade = false,
    stage = -1,
    reset = true
  function resize(w, h, r, u, y) {
    W = w
    H = h
    U = u
    R = Math.min(1.6, r)
    Y = y
    for (let el of [canvas, base]) {
      el.width = Math.round(W * R)
      el.height = Math.round(H * R)
      el.getContext('2d').setTransform(R, 0, 0, R, 0, 0)
    }
    reset = true
  }
  const ellipse = (c, x, y, w, h, color, rot = 0) => {
    c.fillStyle = color
    c.beginPath()
    c.ellipse(x, y, w, h, rot, 0, 2 * PI)
    c.fill()
  }
  const grad = (c, y1, y2, ...colors) => {
    let gr = c.createLinearGradient(0, y1, 0, y2)
    colors.forEach((a, i) => gr.addColorStop(i / (colors.length - 1), a))
    return gr
  }
  function glow(c, x, y, r, color) {
    const gr = c.createRadialGradient(x, y, 0, x, y, r)
    gr.addColorStop(0, color)
    gr.addColorStop(1, color.slice(0, 7) + '00')
    ellipse(c, x, y, r, r, gr)
  }
  function line(c, col, width, ...pairs) {
    c.beginPath()
    for (let i = 0; i < pairs.length; i += 2) c.lineTo(pairs[i], pairs[i + 1])
    c.strokeStyle = col
    c.lineWidth = width
    c.stroke()
  }
  function star(c, x, y, r, color) {
    c.fillStyle = color
    c.beginPath()
    c.moveTo(x, y - r)
    for (let i = 0; i < 4; i++) {
      const a = (PI * i) / 2
      c.quadraticCurveTo(
        x + sin(a + PI / 4) * r * 0.2,
        y - cos(a + PI / 4) * r * 0.2,
        x + sin(a + PI / 2) * r,
        y - cos(a + PI / 2) * r,
      )
    }
    c.fill()
  }
  let seed
  const rand = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  function planet(c, x, y, r, color, ring) {
    glow(c, x, y, r * 1.85, color + '77')
    ellipse(c, x, y, r, r, grad(c, y - r, y + r, color, '#ea789a'))
    c.save()
    c.translate(x, y)
    c.rotate(-0.38)
    for (let i = -2; i <= 2; i++)
      ellipse(c, 0, i * r * 0.35, r * Math.sqrt(0.96 - i * i * 0.1225), r * 0.07, '#fff4ba40')
    if (ring) {
      c.beginPath()
      c.ellipse(0, 0, 1.64 * r, 0.34 * r, 0, 0, PI)
      c.lineWidth = r * 0.16
      c.strokeStyle = '#ffedd1'
      c.stroke()
    }
    c.restore()
  }
  function build(id, mini) {
    arcade = mini
    reset = false
    stage = id
    seed = 37
    const [, , top, mid, low, far, near, gold] = stages[id]
    b.fillStyle = grad(b, 0, Y, top, mid, low)
    b.fillRect(0, 0, W, H)
    glow(b, W * 0.19, Y - U * 1.58, U * 2.65, low + 'ad')
    if (id === 3) {
      planet(b, W * 0.18, Y - U * 3.51, U * 0.46, '#ffb186', true)
      planet(b, W * 0.88, Y - U * 3.25, U * 0.23, '#89e6ff')
    }
    if (id === 0 || id === 5 || id === 2) {
      const x = W * 0.175,
        y = Y - 3.31 * U,
        r = 0.396 * U
      glow(b, x, y, r * 2.75, '#ffdd9f9d')
      ellipse(b, x, y, r, r, grad(b, y - r, y + r, '#fffccc', '#ffde8e'))
      for (let i = 0; i < 11; i++) {
        const xx = rand() * W,
          yy = Y - U * (2 + rand() * 1.1),
          l = (0.22 + rand() * 0.65) * U
        ellipse(b, xx, yy, l, 1 + rand() * 3, '#ffe2bb70')
        for (let j = 0; j < 4; j++)
          ellipse(
            b,
            xx + (rand() - 0.5) * l,
            yy - rand() * 3,
            rand() * 0.47 * l,
            rand() * 0.13 * l,
            '#ffdbb666',
          )
      }
    }
    if (id === 1)
      for (let i = 0; i < 14; i++) {
        const x = rand() * W
        b.fillStyle = '#77ffed12'
        b.beginPath()
        b.moveTo(x, 0)
        b.lineTo(x + rand() * U, 0)
        b.lineTo(x - W * 0.55, Y)
        b.fill()
      }
    // Layered skyline and tiny lit windows
    for (let j = 0; j < 3; j++) {
      b.globalAlpha = 0.245 + j * 0.21
      for (let x = -12; x < W; ) {
        const w = (0.27 + rand() * 0.61) * U,
          y = Y - U * (1.35 + rand() * 0.88 - j * 0.48)
        b.fillStyle = far
        if (id === 0 || id === 5) {
          b.fillRect(x, y, w, H - y)
          if (id === 0) {
            b.fillRect(x + 0.08 * w, y - 0.23 * U, 0.16 * w, 0.3 * U)
            b.fillRect(x - 2, y, w + 4, 4)
            if (rand() > 0.45) {
              line(b, far, 1.4, x + w * 0.6, y, x + w * 0.6, y - 24)
              line(b, far, 1.5, x + w * 0.4, y - 18, x + w * 0.83, y - 18)
            }
          } else {
            ellipse(b, x + w * 0.5, y, w * 0.5, w * 0.55, far)
            line(b, far, 3, x + w * 0.5, y, x + w * 0.5, y - w * 0.71)
          }
          for (let a = 5; a < w - 6; a += 9)
            for (let k = 6; k < 128; k += 14)
              if (rand() > 0.53) (b.fillStyle = gold), b.fillRect(x + a, y + k, 4, 7)
        } else {
          ellipse(b, x, y + U * 1.08, w, w * (id === 2 ? 2.35 : 1.48), far)
        }
        x += w + 2
      }
    }
    b.globalAlpha = 1
    if (id === 1) {
      // Fan corals and streams of bubbles
      for (let side of [-1, 1]) {
        b.save()
        b.translate(side < 0 ? 0 : W, Y)
        b.scale((-side * U) / 100, U / 100)
        b.lineCap = 'round'
        for (let i = 0; i < 6; i++) {
          const x = i * 17 + 2,
            h = 80 + rand() * 100,
            col = ['#206988', '#327f94', '#1c7385'][i % 3]
          line(b, col, 11, x, 0, x + 5, -h * 0.5, x - 9, -h * 0.75, x + 1, -h)
          line(b, col, 7, x + 5, -h * 0.5, x + 24, -h * 0.61, x + 21, -h * 0.84)
          line(b, col, 7, x - 5, -h * 0.72, x - 26, -h * 0.8, x - 25, -h * 0.96)
        }
        b.restore()
      }
    }
    if (id === 2) {
      for (let s of [0, 1]) {
        b.save()
        b.translate(s * W, Y - U * 0.24)
        b.scale(((s ? -1 : 1) * U) / 100, U / 100)
        b.fillStyle = '#97264b'
        b.beginPath()
        b.moveTo(-128, 0)
        b.lineTo(4, -174)
        b.lineTo(63, -174)
        b.lineTo(182, 0)
        b.fill()
        b.fillStyle = '#ff7b39'
        b.beginPath()
        b.moveTo(4, -174)
        b.lineTo(63, -174)
        b.lineTo(104, -114)
        b.lineTo(60, -151)
        b.lineTo(26, -95)
        b.lineTo(27, -144)
        b.lineTo(-28, -130)
        b.fill()
        ellipse(b, 33, -174, 30, 6, '#ffe77b')
        glow(b, 32, -178, 58, '#ffba3688')
        b.restore()
      }
    }
    if (id === 3) {
      b.save()
      b.translate(W * 0.43, Y + U * 0.34)
      b.rotate(0.19)
      for (let r of [3.2, 3.29, 4.19]) {
        b.strokeStyle = '#ffece242'
        b.lineWidth = 1.2
        b.beginPath()
        b.ellipse(0, 0, r * U, r * 0.43 * U, 0, 0, 2 * PI)
        b.stroke()
      }
      b.restore()
    }
    if (id === 4) {
      for (let j = 0; j < 9; j++) {
        const x = (j / 8) * W,
          y = Y - U * (0.4 + rand() * 0.71),
          r = U * (0.28 + rand() * 0.24)
        ellipse(b, x, y, r, r * 1.42, grad(b, y - r, y + r, '#ffadbb', '#b63889'))
        ellipse(b, x, y - r * 0.88, r * 0.8, r * 0.45, '#ffe4c9')
        for (let k = -1; k <= 1; k++)
          ellipse(b, x + r * 0.54 * k, y - r * 0.67, r * 0.22, r * 0.27 + rand() * r * 0.34, '#ffe4c9')
        ellipse(b, x, y - 1.43 * r, 0.22 * r, 0.22 * r, '#e33e60')
        line(b, '#7e3153', 1.6, x, y - 1.52 * r, x + r * 0.2, y - 1.88 * r)
      }
    }
    if (id === 0) {
      for (let s of [-1, 1]) {
        b.save()
        if (s === 1) {
          b.translate(W, 0)
          b.scale(-1, 1)
        }
        const y = Y - U * (s === 1 ? 1.1 : 0.85)
        b.fillStyle = '#643971'
        b.fillRect(0.24 * U, y - 0.52 * U, 0.31 * U, U)
        b.fillRect(0.2 * U, y - 0.55 * U, 0.39 * U, 0.105 * U)
        line(b, '#ff9f84', 3, 0.2 * U, y - 0.55 * U, 0.59 * U, y - 0.55 * U)
        b.translate(0, y)
        b.rotate(0.32)
        b.fillStyle = grad(b, 0, U, '#834274', '#442968')
        b.fillRect(0, 0, W, U * 2.2)
        for (let k = 0; k < 8; k++) line(b, '#ff929a55', 2, 0, 2 + k * 13, W, 2 + k * 13)
        b.restore()
      }
    }
    b.fillStyle = grad(b, Y - U * 0.25, H, far, '#351f56', '#231b45')
    b.fillRect(0, Y - U * 0.25, W, H)
    for (let i = 0; i < 12; i++)
      line(b, '#ffb5b81c', 1, 0, Y - U * 0.25 + i * U * 0.32, W, Y - U * 0.25 + i * U * 0.32)
    for (let i = 0; i < 22; i++)
      line(b, '#28153a49', 1, W * 0.5 + (i - 11) * 0.5 * U, Y - U * 0.25, W * 0.5 + (i - 11) * 1.1 * U, H)
    if (arcade) return
    b.save()
    b.translate(W / 2, Y)
    b.scale(U / 100, U / 100)
    const e = (...args) => ellipse(b, ...args)
    e(0, 39, 247, 66, '#32173766')
    e(0, 37, 227, 55, '#28153988')
    // Velvet bolster, piping and individual embroidered stitches
    const cushion = grad(b, 3, 89, near, far, '#481d50')
    e(0, 26, 239, 65, cushion)
    e(0, 15, 241, 65, gold)
    e(0, 11, 242, 64, '#70305d')
    e(0, 9, 242, 65, grad(b, -50, 78, near, '#ffb8aa', near))
    e(0, 9, 233, 58, grad(b, -50, 80, far, near, '#ffd2ad77'))
    b.setLineDash([4.5, 5.5])
    b.lineWidth = 1.65
    b.strokeStyle = '#ffe2af'
    b.stroke()
    b.setLineDash([])
    for (let i = 0; i < 15; i++) {
      const a = i * 0.194 + 0.19,
        x = 233 * cos(a),
        y = 24 + 64 * sin(a)
      if (i % 2 === 1) star(b, x, y, 4.7, gold)
      else e(x, y, 1.4, 1.5, gold)
    }
    b.restore()
  }
  function draw(t, id, wild, impulse, fx, mini) {
    if (reset || id !== stage || arcade !== mini) build(id, mini)
    g.drawImage(base, 0, 0, W, H)
    seed = 185
    for (let i = 0; i < (fx ? 60 : 21); i++) {
      let x = rand() * W,
        y = rand() * Y,
        r = rand() * 2 + 0.38
      const k = fx ? 0.5 + 0.42 * sin(t * 2.5 + i) : 0.54
      g.globalAlpha = k
      if (id === 1 || id === 4) {
        y = (y + Y - ((t * (8 + (i % 20))) % Y)) % Y
        x += sin(t + i) * 9
        r *= i % 4 === 0 ? 6 : 1.5
        ellipse(g, x, y, r, r, '#ffffff28')
        ellipse(g, x - r * 0.3, y - r * 0.4, r * 0.29, r * 0.18, '#ffffffaa', -0.5)
      } else if (i % 4 === 0) star(g, x, y, r * 3, '#ffefa1')
      else ellipse(g, x, y, r * 0.66, r * 0.66, '#fffad9')
    }
    g.globalAlpha = 1
    if (fx && id === 2) {
      for (let i = 0; i < 18; i++) {
        const a = (i / 18 + t * 0.48) % 1
        ellipse(
          g,
          (i % 2 ? W : 0) + (i % 2 ? -1 : 1) * U * (0.32 + 0.22 * sin(i * 32) * a),
          Y - U * (1.98 + 0.95 * sin(a * PI)),
          3 - a,
          4 - a,
          '#ffdf62',
        )
      }
    }
    if (fx && id === 0)
      for (let s of [-1, 1])
        for (let i = 0; i < 5; i++) {
          let k = (t * 0.36 + i / 5) % 1
          ellipse(
            g,
            (s === 1 ? W : 0) - s * U * (0.38 + 0.093 * sin(6 * k + 2 * s)),
            Y - U * ((s === 1 ? 1.65 : 1.4) + k * 0.73),
            U * (0.05 + k * 0.116),
            U * (0.046 + k * 0.092),
            'rgba(255,226,214,' + 0.38 * (1 - k) + ')',
          )
        }
    if (fx && id === 3)
      for (let i = 0; i < 4; i++) {
        const s = (t * 0.31 + i * 0.25) % 1
        line(g, '#fff5e666', 1.35, W * (1 - s), Y * s * 0.88, W * (1.045 - s), Y * (s - 0.045) * 0.88)
      }
    if (!mini && (id === 1 || id === 4 || id === 5 || id === 2)) {
      for (let i = 0; i < 4; i++) {
        const x = ((t * (14 + 4 * i) + 0.33 * i * W) % (W + 80)) - 35,
          y = Y - U * (2.28 + i * 0.5 + 0.16 * sin(t + i))
        g.font = U * (i % 2 ? 0.34 : 0.49) + 'px sans-serif'
        g.fillText(['', '🐠', '🌶️', '', '🍮', '🥐'][id], x, y)
      }
    }
    if (impulse > 0.02)
      glow(
        g,
        W * 0.27,
        Y - U * 1.15,
        U * 2.5,
        '#fff576' +
          Math.floor(impulse * 100)
            .toString(16)
            .padStart(2, '0'),
      )
    if (wild) {
      g.globalAlpha = 0.65 * wild
      glow(g, W / 2, H / 2, W, '#ff4cc9')
      if (fx)
        for (let i = 0; i < 36; i++) {
          const a = (i * PI) / 18 + t * 0.36,
            l = U * (2 + ((t * 3 + i * 0.57) % 3))
          line(
            g,
            i % 2 ? '#ffcf4f' : '#fce7dc',
            4,
            W / 2 + l * sin(a),
            H / 2 + l * cos(a),
            W / 2 + l * 1.6 * sin(a),
            H / 2 + l * 1.6 * cos(a),
          )
        }
      g.globalAlpha = 1
    }
  }
  return { resize, draw }
}
