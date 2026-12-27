import * as T from './three.js'
import { cat } from './cat.js'
import * as audio from './audio.js'
import { world } from './world.js'
import { effects } from './effects.js'
import { play } from './play.js'
import { interfaceFor } from './ui.js'

const env = world(document.getElementById('sky'))
const gl = document.getElementById('gl')
const context = gl.getContext('webgl2', { alpha: true, antialias: true })
if (!context) {
  document.querySelector('main').innerHTML =
    '<div style="padding:20vh 8vw;color:white">Марсику нужен WebGL 2. Закрой лишние вкладки и открой игру заново в Safari или Chrome с поддержкой 3D.</div>'
  throw new Error('WebGL 2 unavailable')
}
const renderer = new T.WebGLRenderer({ canvas: gl, context, alpha: true, antialias: true }),
  scene = new T.Scene(),
  cam = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 50)
renderer.setPixelRatio(Math.min(2, devicePixelRatio))
const mars = cat(scene)
scene.add(new T.HemisphereLight(0xdbe5ff, 0xe6bbf6, 1.43))
function light(x, y, z, color, power) {
  const m = new T.DirectionalLight(color, power)
  m.position.set(x, y, z)
  scene.add(m)
  return m
}
const key = light(-3, 6, 4, 0xffede4, 2.11),
  rim = light(2, 3, -3, 0xffcf99, 4.1)
light(4, 2, 3, 0xb4d3ff, 0.84)
const measuring = new URLSearchParams(location.search).has('bench')
const lab = new URLSearchParams(location.search).has('lab')
const ui = interfaceFor(lab),
  fx = effects(document.getElementById('effects')),
  game = play(mars, fx, ui, lab || measuring, measuring)
ui.bind(game)
game.init()
window.addEventListener('storage', (e) => {
  if (game.sync(e.key)) {
    ui.redraw()
    if (unlocked) audio.enable(game.s.sound, game.s.volume)
  }
})
let w,
  h,
  unit,
  prev = 0,
  t = 0,
  slow = 0,
  frames = 0,
  paused = false,
  unlocked = false
function resize() {
  w = innerWidth
  h = innerHeight
  unit = Math.min(w / 5.31, h / 8.7)
  env.resize(w, h, devicePixelRatio, unit, h * 0.5 + unit * 2.05)
  fx.resize(w, h, unit)
  renderer.setSize(w, h)
  cam.right = w / unit / 2
  cam.left = -cam.right
  cam.top = h / unit / 2
  cam.bottom = -cam.top
  cam.position.set(0.102, 4.86, 12)
  cam.lookAt(0.102, 2.08, 0)
  cam.updateProjectionMatrix()
}
resize()
onresize = () => {
  game.stop()
  resize()
}
const hint = document.getElementById('hint')
const eye = new T.Vector3(),
  head = mars.head,
  initial = new T.Color(0xffede4)
let lastMini = false,
  lastStage = -1,
  skyTime = -1
let meter
if (measuring)
  import('./bench.js').then(
    (m) => (meter = m.bench({ renderer, scene, mars, game, ui, env, fx, pick, audio, cam })),
  )
function frame(now) {
  requestAnimationFrame(frame)
  const dt = prev ? Math.min(0.06, (now - prev) * 0.001) : 0.016
  prev = now
  if (paused || document.hidden || (ui.paused && t > 0)) return
  meter?.begin(now)
  if (!ui.paused) game.tick(dt, w, h, unit)
  t += dt
  if (dt > 0.033) slow++
  if (++frames === 120) {
    if (slow > 55 && renderer.getPixelRatio() > 1.25) renderer.setPixelRatio(1.25)
    frames = slow = 0
  }
  const v = game.view(),
    { mini, wild, secret } = v,
    id = game.stage(),
    k = v.fx ? 1 : 0.34
  const root = mars.root,
    gas = secret === 'gas' && game.has(23),
    bread = secret === 'bread'
  const scale = mini ? (mini.mode ? 0.454 : 0.36) : 1
  root.scale.set(scale * (bread ? 1.112 : 1), scale * (bread ? 0.57 : 1), scale)
  root.rotation.y = wild * k * 0.43 * Math.sin(t * 5) + 0.019 * Math.sin(t)
  root.rotation.z = (wild * 0.048 * Math.sin(t * 10) + v.shake * 0.019 * Math.sin(t * 35)) * k
  root.position.set(
    mini && !mini.mode ? (mini.position - w / 2) / unit : 0,
    mini
      ? mini.mode
        ? 1.05
        : 2.1 - (h * 0.26) / unit
      : gas
        ? 0.29 + 0.16 * Math.sin(t * 9)
        : wild * k * (0.16 + 0.155 * Math.sin(12 * t)),
    0,
  )
  if (v.buff.startsWith('Молочный')) mars.mood.paw = 0.41 + 0.37 * Math.sin(t * 15)
  if (secret === 'eye') mars.mood.shock = 0.45
  if (t - skyTime > 1 / 36 || id !== lastStage || lastMini !== !!mini) {
    env.draw(t, id, wild, v.flash * k, v.fx, !!mini)
    skyTime = t
    lastMini = !!mini
  }
  if (lastStage !== id) {
    lastStage = id
    rim.color.setHex([0xffcf99, 0x80fff6, 0xff8548, 0xdd9aff, 0xff8bcc, 0xffdb73][id])
    initial.setHex([0xffede4, 0xc2faff, 0xffd9ac, 0xd8d6ff, 0xffd6df, 0xffedc3][id])
  }
  key.color.copy(initial)
  if (wild || v.buff.startsWith('Диско')) key.color.setHSL((t * 0.6) % 1, 0.83, 1 - 0.28 * k)
  mars.step(dt, t, v)
  renderer.render(scene, cam)
  if (!hint.hidden && w < h) {
    mars.hip.getWorldPosition(eye).project(cam)
    hint.style.top = ((1 - eye.y) * h) / 2 - unit * 1.94 + 'px'
  }
  eye.set(0, 0.312, 0.48)
  head.localToWorld(eye)
  eye.project(cam)
  v.eye = { x: ((eye.x + 1) * w) / 2, y: ((1 - eye.y) * h) / 2 }
  fx.draw(dt, t, v)
  ui.status(v)
  meter?.end()
}
requestAnimationFrame(frame)
function pick(x, y) {
  return mars.pick((2 * x) / w - 1, 1 - (2 * y) / h, cam)
}
function unlock() {
  audio.enable(game.s.sound, game.s.volume)
  if (!unlocked && game.s.sound) {
    unlocked = true
    return true
  }
}
document.addEventListener(
  'pointerdown',
  (e) => {
    if (e.pointerType === 'mouse' || unlocked) unlock()
  },
  { capture: true },
)
document.addEventListener(
  'pointerup',
  (e) => {
    if (e.pointerType !== 'mouse' && unlock()) {
      const p = game.view().pointers.get(e.pointerId)
      if (p?.did) audio.sound(p.held ? 'hold' : 'stroke')
      else if (p) audio.sound(p.origin === 'rump' ? 'rump' : 'down')
    }
  },
  true,
)
document.addEventListener(
  'touchend',
  () => {
    if (game.s.sound) unlock()
  },
  { passive: true },
)
gl.onpointerdown = (e) => {
  if (e.button !== 0 || ui.paused) return
  gl.setPointerCapture(e.pointerId)
  const { clientX: x, clientY: y } = e
  game.down(e.pointerId, x, y, game.view().mini ? null : pick(x, y))
  if (game.view().pointers.size) document.getElementById('hint').hidden = true
}
gl.onpointermove = (e) => {
  const v = game.view()
  if (!v.pointers.has(e.pointerId) && !v.mini) return
  if ((!e.buttons && e.pointerType === 'mouse') || ui.paused) return
  const { clientX: x, clientY: y } = e
  game.move(e.pointerId, x, y, v.mini ? null : pick(x, y))
}
gl.onpointerup = (e) => game.up(e.pointerId)
gl.onpointercancel = gl.onlostpointercapture = (e) => game.up(e.pointerId, true)
gl.oncontextmenu = (e) => e.preventDefault()
gl.addEventListener('webglcontextlost', (e) => {
  e.preventDefault()
  paused = true
  ui.note('Восстанавливаю сцену…')
})
gl.addEventListener('webglcontextrestored', () => {
  resize()
  paused = false
})
function suspend(hidden) {
  if (hidden) game.stop()
  audio.pause(hidden)
  prev = 0
}
document.addEventListener('visibilitychange', () => suspend(document.hidden))
window.addEventListener('pagehide', () => suspend(true))
window.addEventListener('pageshow', () => suspend(false))
if (lab || measuring) {
  window.rigTest = { mars, scene, renderer, cam, game, fx, audio }
}

window.addEventListener('focus', () => {
  if (!document.hidden) audio.pause(false)
})
document.addEventListener('freeze', () => suspend(true))
document.addEventListener('resume', () => suspend(document.hidden))

if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
    .catch((error) => console.warn('Не удалось сохранить игру офлайн', error))
}
