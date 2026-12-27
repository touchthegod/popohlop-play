import { branches, nodes, stages, awards, moves, sum, balance } from './content.js'
import * as audio from './audio.js'
export const $ = (id) => document.getElementById(id)
const icon = (id) => '<svg><use href="#' + id + '"/></svg>',
  coin = icon('coin')
const names = ['Аня', 'Митя'],
  coord = [
    [50, 10],
    [24, 30],
    [76, 30],
    [24, 50],
    [76, 50],
    [50, 70],
    [50, 90],
  ]
const format = (n) => n.toLocaleString('ru-RU')
const row = (sym, title, desc, end = '') =>
  '<div class="row"><span>' +
  sym +
  '</span><div><b>' +
  title +
  '</b><p>' +
  desc +
  '</p></div>' +
  end +
  '</div>'
const tabs = (a, b, attr) =>
  '<div class="tabs">' +
  a
    .map(
      (n, i) =>
        '<button class="' + (i === b ? 'on' : '') + '" data-' + attr + '="' + i + '">' + n + '</button>',
    )
    .join('') +
  '</div>'
const headings = {
  profile: 'Наш Марсик',
  tree: 'Прокачка',
  awards: 'Награды',
  guide: 'Приёмы',
  settings: 'Настройки',
  lab: 'Песочница',
  reset: 'Сбросить прогресс?',
}
export function interfaceFor(lab) {
  let game,
    who = -1,
    muted,
    menu = '',
    branch = 0,
    selected = 0,
    timer,
    coins,
    oldScore
  const panel = $('panel'),
    shade = $('shade'),
    score = $('score')
  function note(str) {
    $('notice').textContent = str
    $('notice').classList.add('show')
    clearTimeout(timer)
    timer = setTimeout(() => $('notice').classList.remove('show'), 2150)
  }
  function ready(n) {
    return !game.has(n.id) && n.pre.every(game.has) && n.cost <= coins
  }
  function refresh() {
    const { s } = game,
      total = sum(s.points),
      lv = game.stage(),
      stage = stages[lv],
      next = stages[lv + 1]
    coins = balance(s)
    if (coins !== oldScore) {
      score.textContent = format(coins)
      score.style.fontSize =
        coins > 99999999
          ? '.48em'
          : coins > 999999
            ? '.61em'
            : coins > 99999
              ? '.72em'
              : coins > 9999
                ? '.82em'
                : ''
      if (oldScore !== undefined && s.fx)
        score.animate?.([{ transform: 'scale(1.1)' }, { transform: 'none' }], { duration: 174 })
      oldScore = coins
    }
    $('location').textContent = (lab ? 'Тест ' : 'Ур. ') + (lv + 1) + '  ·  ' + stage[0]
    $('bar').style.width =
      (next ? Math.min(100, Math.max(0, (100 * (total - stage[1])) / (next[1] - stage[1]))) : 100) + '%'
    $('badge').textContent = nodes.filter(ready).length || ''
    $('hint').hidden = sum(s.actions) > 0 || lab
    if (muted !== s.sound) {
      muted = s.sound
      $('audio').innerHTML = icon(s.sound ? 'sound' : 'mute')
      $('audio').setAttribute('aria-pressed', s.sound)
    }
    if (who !== s.user) {
      who = s.user
      $('profile').innerHTML = '<span>' + names[s.user][0] + '</span><b>' + names[s.user] + '</b>⌄'
    }
  }
  function tree() {
    const list = nodes.slice(7 * branch, 7 * branch + 7),
      n = nodes[selected]
    const missing = n.pre.filter((id) => !game.has(id)),
      owned = game.has(selected)
    let map = '<svg viewBox="0 0 100 100" preserveAspectRatio="none">'
    for (let v of list)
      for (let id of v.pre) {
        if (nodes[id].b !== branch) continue
        const a = coord[id % 7],
          b = coord[v.i]
        map +=
          '<path d="M' +
          a.join(' ') +
          ' L' +
          b.join(' ') +
          '" stroke="' +
          (game.has(id) ? '#85f3cb' : '#9886ba') +
          '" stroke-width=".78" ' +
          (game.has(id) ? '' : 'stroke-dasharray="1.5,1"') +
          '/>'
      }
    map += '</svg>'
    list.forEach((v) => {
      const [x, y] = coord[v.i],
        state = game.has(v.id) ? 'owned' : ready(v) ? 'ready' : v.pre.every(game.has) ? 'wait' : 'lock'
      map +=
        '<button class="node ' +
        state +
        (v.id === selected ? ' selected' : '') +
        '" data-node="' +
        v.id +
        '" style="left:' +
        x +
        '%;top:' +
        y +
        '%"><b>' +
        v.icon +
        '<i>' +
        { owned: '✓', ready: '+', wait: '•', lock: '🔒' }[state] +
        '</i></b>' +
        v.name +
        '</button>'
    })
    const next = missing
      .map((i) => '<button class="req" data-node="' + i + '">' + nodes[i].name + ' ↗</button>')
      .join('')
    return (
      '<div style="--tab:' +
      n.color +
      '"><div class="wide"><span class="bal">' +
      coin +
      format(coins) +
      '</span><small>Открыто ' +
      game.s.owned.length +
      ' из 28</small></div>' +
      tabs(
        branches.map(([name], i) => name + (nodes.some((v) => v.b === i && ready(v)) ? ' •' : '')),
        branch,
        'branch',
      ) +
      '<div class="map">' +
      map +
      '</div><div id="detail"><div class="wide"><h2>' +
      n.name +
      '</h2><span class="bal">' +
      coin +
      format(n.cost) +
      '</span></div><p>' +
      n.desc +
      '</p>' +
      (missing.length ? '<div class="reqs">Нужно открыть ' + next + '</div>' : '') +
      '<button data-buy="' +
      n.id +
      '" class="primary" ' +
      (ready(n) ? '' : 'disabled') +
      '>' +
      (owned
        ? '✓ Уже работает'
        : missing.length
          ? 'Пока закрыто'
          : coins < n.cost
            ? 'Не хватает ' + format(n.cost - coins)
            : 'Открыть за ' + format(n.cost)) +
      '</button></div></div>'
    )
  }
  function page() {
    const { s } = game,
      lv = game.stage(),
      total = sum(s.points),
      next = stages[lv + 1]
    const toggle = (k, title) =>
      '<div class="row"><div>' +
      title +
      '</div><button class="secondary" data-toggle="' +
      k +
      '">' +
      (s[k] ? 'Вкл' : 'Выкл') +
      '</button></div>'
    if (menu === 'tree') return tree()
    if (menu === 'profile')
      return (
        '<h2>Кто хлопает?</h2>' +
        tabs(names, s.user, 'user') +
        names
          .map((n, i) =>
            row(
              i ? '🧡' : '🩷',
              n + ' · ' + format(s.points[i]) + ' очк.',
              format(s.actions[i]) + ' касаний, из них ' + format(s.taps[i]) + ' по попе',
            ),
          )
          .join('') +
        row(
          '🐾',
          'Вместе · ' + format(total) + ' очк.',
          'Касаний ' +
            format(sum(s.actions)) +
            ' · Хлопков ' +
            format(sum(s.taps)) +
            '<br>В кошельке ' +
            format(coins) +
            ' · Потрачено ' +
            format(total - coins),
        ) +
        row(
          '🌇',
          stages[lv][0],
          next
            ? 'До следующего уровня ' + format(Math.max(0, next[1] - total)) + ' очк.'
            : 'Вы добрались до последнего мира!',
        ) +
        '<p>Вклад каждого остаётся в истории после покупок. Кошелёк и прокачка общие в этом браузере. Между устройствами прогресс не переносится.</p>'
      )
    if (menu === 'awards')
      return (
        '<h2>' +
        s.awards.length +
        ' из ' +
        awards.length +
        ' · Рекорд серии ' +
        s.best +
        '</h2><p>Награда сразу попадает в кошелёк.</p>' +
        awards
          .map(([title, sym, d, n], i) =>
            s.awards.includes(i)
              ? row(sym, title, d, '✓ +' + n)
              : row('🔒', i >= 10 ? 'Секрет Марсика' : title, i >= 10 ? 'Кот пока молчит' : d, '+' + n),
          )
          .join('') +
        '<p>Аркад сыграно ' +
        s.plays +
        '. Лучший улов ' +
        s.records[0] +
        ', ритм ' +
        s.records[1] +
        '.</p>'
      )
    if (menu === 'guide')
      return (
        '<p>Очки тратятся на постоянные улучшения. Уровень растёт со всеми заработанными очками.</p>' +
        Object.entries(moves)
          .map(([k, [name, desc]], i) =>
            row(['🖐️', '💗', '🫧', '🪶', '💨'][i], name, desc, s.moves.includes(k) ? '✓' : ''),
          )
          .join('') +
        row('💬', 'Кот просит', 'Исполни просьбу за 10 секунд и получи чаевые. Можно пропустить.') +
        row(
          '⚡',
          'Серия',
          'Действуй с паузами до ' +
            (game.has(14) ? '2,4' : '1,6') +
            ' с. На 4, 8 и 14 действиях награда растёт до ×2, ×3 и ×4.',
        ) +
        row(
          '🌯',
          'Убер-комбо',
          'Собери ' +
            (game.has(19) ? 18 : 24) +
            ' действия в серии с двумя разными жестами. На 10 секунд получишь ×6 поверх серии. Перезарядка 45 с с момента старта.',
        ) +
        '<p>Бусты действуют временно. Убер-комбо заменяет другие бусты. Иногда после серии начинается короткая аркада. Выйти можно в любой момент.</p>'
      )
    if (menu === 'settings')
      return (
        toggle('sound', 'Звук') +
        '<div class="row"><div>Громкость</div><input aria-label="Громкость" id="volume" type="range" min="0" max="100" value="' +
        Math.round(s.volume * 100) +
        '"></div>' +
        toggle('fx', 'Яркие эффекты') +
        (navigator.vibrate ? toggle('vib', 'Вибрация') : '<p>Вибрация недоступна в этом браузере.</p>') +
        '<div class="row"><div>Попохлоп <p>Аня, Митя и Марсик</p></div><button data-open="reset" class="secondary">Сбросить</button></div>' +
        (lab
          ? '<button class="primary" data-open="lab">Песочница</button><button data-normal class="secondary">В обычную игру</button>'
          : '')
      )
    if (menu === 'reset')
      return (
        '<p>Стереть оба профиля, все очки, награды и прокачку в ' +
        (lab ? 'песочнице' : 'этом браузере') +
        '? Это действие необратимо.</p><button class="primary" data-open="settings">Отменить</button><button class="secondary" data-reset>Стереть всё</button>'
      )
    if (menu === 'lab')
      return (
        '<p>Отдельное тестовое сохранение. Открой снова через настройки.</p><div class="lab">' +
        Object.entries({
          funds: '+360 000',
          all: 'Все узлы',
          uber: 'Убер-комбо',
          gas: 'Газ',
          eye: 'Глаз',
          bread: 'Тесто',
          star: 'Звезда',
          catch: 'Креветки',
          rhythm: 'Ритм',
          ...Object.fromEntries(stages.map(([n], i) => ['level' + i, n])),
        })
          .map(([k, v]) => '<button class="secondary" data-test="' + k + '">' + v + '</button>')
          .join('') +
        '</div>'
      )
  }
  function render(reset = false) {
    const y = panel.scrollTop
    $('title').textContent = headings[menu]
    panel.innerHTML = page()
    panel.scrollTop = reset ? 0 : y
  }
  function open(k) {
    game.stop()
    menu = k
    if (k === 'tree') {
      selected = (
        nodes.find((n) => n.b === branch && ready(n)) ||
        nodes.find(ready) ||
        nodes.find((n) => n.b === branch && !game.has(n.id)) ||
        nodes[branch * 7]
      ).id
      branch = nodes[selected].b
    }
    shade.hidden = false
    render(true)
  }
  function close() {
    menu = ''
    shade.hidden = true
  }
  function toggle(k) {
    let s = game.s
    s[k] = !s[k]
    audio.enable(s.sound, s.volume)
    game.save()
    if (menu) render()
  }
  function click(e) {
    if (e.target === shade) {
      close()
      return
    }
    const b = e.target.closest('button')
    if (!b || b.disabled) return
    const d = b.dataset
    audio.sound('click')
    if (b.id === 'audio') toggle('sound')
    else if (b.id === 'close') close()
    else if (b.id === 'exit') game.finish()
    else if (d.open) open(d.open)
    else if (d.toggle) toggle(d.toggle)
    else if (d.branch) {
      branch = +d.branch
      selected = nodes.find((n) => n.b === branch && ready(n))?.id ?? branch * 7
      render(true)
    } else if (d.node) {
      selected = +d.node
      branch = nodes[selected].b
      render()
      $('detail').scrollIntoView({ block: 'nearest' })
    } else if (d.buy) {
      game.purchase(+d.buy)
      render()
      $('detail').animate?.([{ opacity: 0.45 }, { opacity: 1 }], { duration: 300 })
    } else if (d.user) {
      game.s.user = +d.user
      game.save()
      close()
      note('Хлопает ' + names[game.s.user])
    } else if (d.reset !== undefined) game.reset()
    else if (d.normal !== undefined) location.search = ''
    else if (d.test && lab) {
      close()
      game.test(d.test)
    }
  }
  return {
    refresh,
    redraw() {
      refresh()
      if (menu) render()
    },
    note,
    get paused() {
      return !!menu
    },
    transition() {
      if (game.s.fx) $('sky').animate?.([{ opacity: 0.33 }, { opacity: 1 }], { duration: 700 })
    },
    arcade(on) {
      $('exit').hidden = !on
      document.body.classList.toggle('arcade', on)
    },
    status(v) {
      const el = $('wish')
      el.hidden = !v.wish || v.mini || $('notice').classList.contains('show')
      if (v.wish && !el.hidden) {
        if (el.firstElementChild.textContent !== v.wish.title) {
          el.firstElementChild.textContent = v.wish.title
          el.lastElementChild.textContent = '+' + v.wish.tip
        }
        el.style.setProperty('--left', (v.wish.expires - v.t) / 10)
      }
      const str = v.combo >= 2 ? 'Серия ' + v.combo + (v.chain > 1 ? '   ×' + v.chain : '') : ''
      if ($('combo').textContent !== str) $('combo').textContent = str
      if ($('buff').textContent !== v.buff) $('buff').textContent = v.buff
    },
    bind(g) {
      game = g
      refresh()
      document.addEventListener('click', click)
      panel.oninput = (e) => {
        if (e.target.id === 'volume') {
          game.s.volume = e.target.value / 100
          audio.enable(game.s.sound, game.s.volume)
          game.save()
        }
      }
      document.onkeydown = (e) => {
        if (e.key === 'Escape') menu ? close() : game.finish()
      }
      if (lab) open('lab')
    },
  }
}
