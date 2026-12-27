import { wishes, nodes, stages, awards, blank, read, sum, balance } from './content.js'
import { sound } from './audio.js'
const { abs, min, max, random, floor } = Math
const clamp = (x, l, h) => min(h, max(l, x))
export function play(mars, fx, ui, lab, measuring = false) {
  const key = measuring
    ? 'popohlop-perf'
    : new URLSearchParams(location.search).has('audio')
      ? 'popohlop-audio-test'
      : 'popohlop-' + (lab ? 'test' : 'home') + '-1'
  let s = measuring ? blank() : read(key),
    saving = true
  function init() {
    if (!localStorageAvailable()) ui.note('Хранилище недоступно. Играем без записи.')
  }
  function localStorageAvailable() {
    try {
      window.localStorage.getItem(key)
      return true
    } catch {
      return false
    }
  }
  function save() {
    try {
      localStorage.setItem(key, JSON.stringify(s))
    } catch {
      if (saving) ui.note('Не удалось сохранить прогресс')
      saving = false
    }
    ui.refresh()
  }
  let t = 0,
    combo = 0,
    last = -10,
    interval = 0,
    beat = 0,
    prev = '',
    zones = new Set(),
    types = new Set(),
    strokes = 0
  let bonus = '',
    mult = 1,
    until = 0,
    uber = 0,
    uberStart = 0,
    cool = 0,
    secret = '',
    secretEnd = 0,
    rare = 0,
    echo = null
  let arcadeReady = 0,
    pending = -1,
    mini = null,
    stageOverride = -1,
    shake = 0,
    pattern = '',
    ambientAt = 4,
    nextIdle = 6,
    flash = 0
  let wish,
    nextWish = 8,
    wishId = -1
  function request() {
    const count = Math.min(wishes.length, 5 + stage())
    wishId = wishId === -1 ? 0 : (wishId + 1 + floor(random() * (count - 1))) % count
    const [match, title, answer] = wishes[wishId]
    wish = { match, title, answer, tip: [16, 36, 65, 110, 175, 300][stage()], expires: t + 10 }
    nextWish = t + 18 + random() * 6
    mars.mood.twitch = 1
  }
  const ptr = new Map(),
    has = (id) => s.owned.includes(id)
  const stage = () =>
    stageOverride >= 0 ? stageOverride : stages.reduce((a, [, v], i) => (sum(s.points) >= v ? i : a), 0)
  function money(n) {
    s.points[s.user] += n
  }
  function award(id) {
    if (s.awards.includes(id)) return
    s.awards.push(id)
    money(awards[id][3])
    ui.note(awards[id][0] + '  +' + awards[id][3])
    sound('coin')
  }
  function change(before) {
    if (stage() !== before) {
      ui.note('Уровень ' + (stage() + 1) + '  ·  ' + stages[stage()][0])
      fx.burst(innerWidth / 2, innerHeight * 0.32, 'uber', '', s.fx)
      sound('uber')
      ui.transition()
    }
    save()
  }
  function purchase(id) {
    const n = nodes[id]
    if (!n || has(id) || !n.pre.every(has) || balance(s) < n.cost) return
    const before = stage()
    s.owned.push(id)
    if ([0, 7, 14, 21].every(has)) award(6)
    if (s.owned.length === nodes.length) award(9)
    sound('coin')
    change(before)
  }
  function boost(name, x, seconds) {
    if (until > t && x < mult) return
    until = t + seconds
    mult = x
    bonus = name
    sound('coin')
  }
  function startUber() {
    uberStart = t
    uber = t + 10
    cool = t + 45
    award(4)
    sound('uber')
    fx.burst(innerWidth * 0.5, innerHeight * 0.5, 'uber', 'УБЕР-КОМБО!', s.fx)
    mars.mood.lick = 1
  }
  function weird(kind) {
    secret = kind
    secretEnd = t + (kind === 'gas' ? 2.7 : 4)
    rare = t + 10
    let x = innerWidth * 0.24,
      y = innerHeight * 0.6
    if (kind === 'gas') {
      award(10)
      if (has(23)) money(52)
      mars.mood.shock = 1
      fx.burst(x, y, 'gas', has(23) ? 'ПРРТ +52' : 'ПРРТ!', s.fx)
      sound('gas')
    } else if (kind === 'eye') {
      award(11)
      mars.mood.anger = 1
      sound('uber')
      ui.note('Вижу, кто тут нажимает')
    } else {
      award(12)
      sound('swipe')
      mars.mood.love = 1
      ui.note('Марсик подошёл. Выпекать 4 секунды.')
    }
  }
  const chain = () => (combo >= 20 && has(19) ? 5 : combo >= 14 ? 4 : combo >= 8 ? 3 : combo >= 4 ? 2 : 1)
  function action(kind, h, x, y, p) {
    const before = stage(),
      zone = h.zone,
      slap = kind === 'tap' && zone === 'rump',
      gap = t - last
    if (gap > (has(14) ? 2.4 : 1.6)) resetChain()
    const onBeat = has(15) && gap >= 0.25 && gap <= 0.9 && abs(interval - gap) < 0.104
    beat = onBeat ? beat + 1 : 0
    interval = gap
    last = t
    combo++
    s.best = max(s.best, combo)
    if (!s.moves.includes(kind)) s.moves.push(kind)
    types.add(kind)
    zones.add(zone)
    if (kind !== 'tap') {
      mars.hit(h, kind, has(4) ? 1.24 : 1)
      sound(kind)
    }
    if (slap) {
      s.taps[s.user]++
      shake = 1
    }
    const hits = sum(s.taps)
    let n = { tap: slap ? (has(0) ? 6 : 3) : 1, hold: 2, stroke: 3, tickle: 6, swipe: 5 }[kind]
    if (slap) {
      if (has(1) && prev === 'rump') n += 4
      if (has(5) && hits % 5 === 0) n *= 3
      if (has(6) && prev === 'stroke') boost('Форсаж', 3, 5)
      if (hits === 1) award(0)
      if (hits >= 100) award(7)
    }
    if (kind === 'hold' && has(9)) n += 7
    if (kind === 'tickle' && has(8)) n = (n + 12) * (zone === 'belly' ? 2 : 1)
    if (kind === 'stroke') {
      strokes++
      if (has(7)) n += 5
      if (
        has(11) &&
        !p.massage &&
        ((p.origin === 'head' && zone === 'rump') || (p.origin === 'rump' && zone === 'head'))
      ) {
        n += 55
        p.massage = true
      }
      if (has(12) && strokes % 3 === 0) {
        boost('Молочный шаг', 2, 6)
        mars.mood.paw = 1
      }
    } else strokes = 0
    if (kind === 'swipe') {
      if (has(4)) n += 25
      if (has(25) && secret === 'gas' && (zone === 'tail' || p.origin === 'tail')) {
        n += 200
        secret = ''
        sound('gas')
      }
    }
    if (has(10) && prev === 'tickle' && ['paw', 'ear'].includes(zone)) {
      n += 60
      mars.mood.shock = 1
      sound('meow')
    }
    if (has(13) && ptr.size > 1) n *= 4
    if (has(14) && combo % 5 === 0) n += 5
    if (onBeat) {
      n *= 2
      sound('coin')
      if (uber > t && has(20)) uber = min(uber + 0.4, uberStart + 16)
    }
    if (has(16) && prev && kind !== (prev === 'rump' ? 'tap' : prev)) n += 9
    if (has(17) && beat === 3) boost('Дисконос', 3, 5)
    if (has(18) && zones.size >= 4) {
      zones.clear()
      fx.spawn(has(22))
    }
    if (combo >= 10) award(1)
    if (s.moves.length === 5) award(2)
    if (s.actions.every((a) => a >= 5)) award(3)
    if (combo >= (has(19) ? 18 : 24) && types.size >= 2 && cool <= t) startUber()
    n *= chain() * (uber > t ? 6 : until > t ? mult : 1)
    money(n)
    if (has(3) && slap && hits % 3 === 0) {
      if (echo) payEcho()
      echo = { at: t + 0.19, n, h, x, y, user: s.user }
    }
    const total = sum(s.actions)
    if (!p.counted) {
      p.counted = true
      if ((has(21) && total % 9 === 0) || (has(27) && uber > t && total % 2 === 0)) fx.spawn(has(22))
      if (t >= arcadeReady && total % (has(26) ? 30 : 68) === 0 && total > 0) pending = s.plays % 2
    }
    pattern = (
      pattern + ({ ear: 'e', paw: 'p', tail: 't', head: 'h', belly: 'b', rump: 'r' }[zone] || '-')
    ).slice(-5)
    if (rare < t && uber < t) {
      if (pattern.endsWith('eeh')) weird('eye')
      else if ((kind === 'hold' && t - p.start >= 3.5) || pattern.endsWith('btb')) weird('bread')
      else if (slap && (hits % (has(23) ? 13 : 37) === 0 || random() < 0.005)) weird('gas')
      else if (random() < 0.043) {
        mars.mood.lick = 1
        rare = t + 4
        sound('meow')
      }
    }
    if (wish && (wish.match === kind || wish.match === zone)) {
      money(wish.tip)
      ui.note(wish.answer + '  +' + wish.tip)
      mars.mood.lick = 1
      fx.burst(x, y, 'star', '', s.fx)
      sound('coin')
      wish = null
      nextWish = t + 12 + random() * 6
    }
    prev = slap ? 'rump' : kind
    fx.burst(
      x,
      y,
      kind,
      onBeat ? 'В такт! +' + n : '+' + n,
      s.fx,
      uber > t ? '#fff06e' : kind === 'stroke' && has(7) ? '#ffadd4' : undefined,
    )
    if (s.vib && navigator.vibrate && kind === 'tap') navigator.vibrate(slap ? 14 : 6)
    change(before)
  }
  function payEcho() {
    if (!echo) return
    const e = echo
    echo = null
    s.points[e.user] += e.n
    mars.hit(e.h, 'down', 0.72)
    mars.release()
    sound('rump')
    fx.burst(e.x + 9, e.y - 14, 'coin', '+' + e.n, s.fx)
  }
  function resetChain() {
    combo = beat = strokes = 0
    prev = ''
    zones.clear()
    types.clear()
  }
  function down(id, x, y, h) {
    if (mini) {
      control(x, true)
      return
    }
    const before = stage()
    if (fx.catchStar(x, y)) {
      const n = has(27) && uber > t ? 400 : has(22) ? 65 : 30
      money(n)
      award(8)
      sound('coin')
      fx.burst(x, y, 'star', '+' + n, s.fx)
      if (has(24)) boost('Звездопад', 3, 4)
      change(before)
      return
    }
    if (!h || ptr.size >= 5) return
    s.actions[s.user]++
    ptr.set(id, {
      x,
      y,
      h,
      start: t,
      origin: h.zone,
      dx: 0,
      dy: 0,
      distance: 0,
      part: 0,
      flips: 0,
      next: t + 0.45,
      lastTurn: t,
      dir: 0,
      len: 0,
    })
    mars.hit(h, 'down', h.zone === 'rump' && has(0) ? 1.26 : 1)
    sound(h.zone === 'rump' ? 'rump' : 'down', combo % 8)
    flash = 1
  }
  function move(id, x, y, h) {
    if (mini) {
      control(x, false)
      return
    }
    const p = ptr.get(id)
    if (!p) return
    const dx = x - p.x,
      dy = y - p.y,
      d = Math.hypot(dx, dy)
    if (d < 1.5) return
    p.x = x
    p.y = y
    p.distance += d
    p.part += d
    if (!h) return
    p.h = h
    const a = abs(dx) > abs(dy) ? dx : dy,
      dir = Math.sign(a)
    if (dir !== p.dir && p.len > 8) {
      p.flips = t - p.lastTurn < 0.39 ? p.flips + 1 : 1
      p.len = 0
      p.lastTurn = t
    }
    p.dir = dir
    p.len += abs(a)
    if (t < (p.wait || 0)) return
    let kind =
      p.flips >= 2
        ? 'tickle'
        : p.distance > 62 && t - p.start < 0.25 && !p.swiped
          ? 'swipe'
          : p.part > 27 && t - p.start >= 0.14
            ? 'stroke'
            : ''
    if (kind) {
      if (kind === 'tickle') p.flips = 0
      if (kind === 'swipe') p.swiped = true
      p.part = 0
      p.wait = t + 0.13
      p.did = true
      action(kind, h, x, y, p)
    }
  }
  function up(id, cancel = false) {
    const p = ptr.get(id)
    if (!p) return
    if (!cancel) {
      if (p.held && has(2) && t - p.start >= 1.18) {
        const before = stage()
        money(24)
        sound('coin')
        fx.burst(p.x, p.y, 'star', '+24', s.fx)
        change(before)
      } else if (!p.did)
        action(
          p.distance > 48 && t - p.start < 0.32 ? 'swipe' : p.distance > 17 ? 'stroke' : 'tap',
          p.h,
          p.x,
          p.y,
          p,
        )
    }
    ptr.delete(id)
    if (!ptr.size) mars.release()
  }
  function stop() {
    ptr.clear()
    mars.release()
    if (echo) {
      const before = stage()
      payEcho()
      change(before)
    }
  }
  function launch(mode) {
    stop()
    pending = -1
    arcadeReady = t + (has(26) ? 46 : 70)
    resetChain()
    fx.clear()
    mini = {
      mode,
      age: 0,
      score: 0,
      position: innerWidth / 2,
      target: innerWidth / 2,
      flash: 0,
      end: mode ? 13 : 16,
      items: Array.from({ length: mode ? 13 : 22 }, (_, i) =>
        mode
          ? { time: 2.7 + i * 0.8 }
          : {
              time: 2.12 + i * 0.54,
              rx: 0.13 + 0.74 * (0.5 + 0.5 * Math.sin(i * 1.61 + 0.7)),
              bad: i % 4 === 2,
              y: -50,
            },
      ),
    }
    ui.arcade(true)
    sound('swipe')
  }
  function finish() {
    if (!mini) return
    const before = stage(),
      { mode, score } = mini
    mini = null
    ui.arcade(false)
    s.plays++
    s.records[mode] = max(s.records[mode], score)
    let n = score * 12 * (has(26) ? 3 : 1)
    money(n)
    if (score >= 7) award(5)
    ui.note((mode ? 'Ритм' : 'Креветки') + '  ·  ' + score + ' ★   +' + n)
    sound('coin')
    change(before)
  }
  function point(hit) {
    mini.flash = mini.age + 0.35
    mini.label = hit ? 'Есть! +1' : 'Мимо!'
    if (hit) {
      mini.score++
      mars.mood.lick = 1
      sound('coin')
    } else {
      mars.mood.anger = 1
      sound('down')
    }
  }
  function control(x, tap) {
    if (!mini.mode) mini.target = x
    else if (tap && mini.age > 1.85) {
      const i = mini.items.findIndex((z) => abs(z.time - mini.age) < 0.196)
      if (i >= 0) {
        mini.items.splice(i, 1)
        point(true)
      } else point(false)
    }
  }
  function tick(dt, w, h, u) {
    if (mini) {
      let m = mini
      m.age += dt
      m.position = clamp(m.position + (m.target - m.position) * min(1, dt * 16), 0.71 * u, w - 0.71 * u)
      if (m.mode)
        for (const beat of m.items) {
          if (!beat.rang && m.age >= beat.time - 0.008) {
            beat.rang = true
            sound('beat')
          }
        }
      if (!m.mode)
        for (let i = m.items.length - 1; i >= 0; i--) {
          const f = m.items[i]
          f.x = w * f.rx
          f.y = h * ((m.age - f.time) / 2.24)
          if (f.y > h * 0.56 && f.y < h * 0.78 && abs(f.x - m.position) < 0.57 * u) {
            if (f.bad) m.score = max(0, m.score - 1)
            point(!f.bad)
            m.items.splice(i, 1)
          }
        }
      if (m.age >= m.end) finish()
      return
    }
    t += dt
    shake *= Math.exp(-dt * 7)
    flash *= Math.exp(-dt * 6)
    if (t > secretEnd) secret = ''
    if (wish && wish.expires < t) wish = null
    if (!lab && t > nextWish && sum(s.actions) >= 4 && uber < t && !secret && !wish && pending < 0)
      request()
    if (t >= ambientAt && !ptr.size && t - last > 1.3) {
      sound('world', stage())
      ambientAt = t + 6 + random() * 6
    }
    if (echo && echo.at <= t) {
      const before = stage()
      payEcho()
      change(before)
    }
    if (combo && t - last > (has(14) ? 2.4 : 1.6)) resetChain()
    for (let p of ptr.values())
      if (p.distance < 14 && p.next <= t) {
        p.next = t + 0.48
        p.held = p.did = true
        action('hold', p.h, p.x, p.y, p)
      }
    if (t > nextIdle && t - last > 2 && !ptr.size) {
      nextIdle = t + 4 + random() * 5
      mars.mood[['lick', 'paw', 'tail', 'twitch', 'love'][floor(random() * 5)]] = 1
    }
    if (pending >= 0 && !ptr.size && uber < t && t - last > 0.84) launch(pending)
  }
  function view() {
    const wild = clamp(min((uber - t) * 2, (t - uberStart) * 3), 0, 1)
    return {
      t,
      wild,
      wish: wild ? null : wish,
      mini,
      secret,
      shake,
      flash,
      pointers: ptr,
      charged: has(2),
      love: has(7),
      fx: s.fx,
      elastic: has(1) ? 1.72 : 1,
      ripple: has(5) || (has(4) && prev === 'swipe'),
      combo,
      chain: chain(),
      buff:
        uber > t
          ? 'УБЕР ×6  ·  ' + Math.ceil(uber - t) + ' с'
          : until > t
            ? bonus + ' ×' + mult + '  ·  ' + Math.ceil(until - t) + ' с'
            : pending >= 0
              ? 'Скоро аркада!'
              : combo >= 14 && types.size < 2
                ? 'Смени жест для убер-комбо'
                : '',
    }
  }
  function test(cmd) {
    if (!lab) return
    stop()
    if (cmd === 'all' || cmd === 'funds') stageOverride = -1
    if (cmd === 'funds') money(360000)
    if (cmd === 'all') {
      money(360000)
      for (const n of nodes) if (!has(n.id)) s.owned.push(n.id)
    }
    if (cmd.startsWith('level')) stageOverride = Number(cmd.slice(5))
    if (cmd === 'uber') startUber()
    if (['bread', 'eye', 'gas'].includes(cmd)) weird(cmd)
    if (cmd === 'star') fx.spawn(true)
    if (cmd === 'catch' || cmd === 'rhythm') launch(+(cmd === 'rhythm'))
    save()
  }
  function sync(k) {
    if (k !== key) return false
    s = read(key)
    ptr.clear()
    mars.release()
    resetChain()
    echo = null
    return true
  }
  return {
    get s() {
      return s
    },
    sync,
    init,
    stage,
    has,
    save,
    purchase,
    view,
    down,
    move,
    up,
    tick,
    stop,
    finish,
    test,
    reset() {
      s = blank()
      save()
      location.reload()
    },
  }
}
