import * as T from './three.js'

const { abs, min, max, sin, cos, exp, PI, sqrt, pow } = Math
const V = (...a) => new T.Vector3(...a),
  H = V(0.96, 3.025, 0.194)
const clamp = (x, a = 0, b = 1) => min(b, max(a, x)),
  mix = (a, b, t) => a + (b - a) * t
const smooth = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x))
const loader = new T.TextureLoader()
const [buffer, mask, pores] = await Promise.all([
  fetch('./mars.bin').then((r) => r.arrayBuffer()),
  loader.loadAsync('./mask.webp'),
  loader.loadAsync('./pores.png'),
])
pores.wrapS = pores.wrapT = T.RepeatWrapping
mask.colorSpace = T.SRGBColorSpace

function surface() {
  const [n, m] = new Uint32Array(buffer, 0, 2),
    g = new T.BufferGeometry()
  let offset = 8
  for (const [key, Type, size, normalized] of [
    ['position', Float32Array, 3, false],
    ['normal', Int8Array, 3, true],
    ['color', Uint8Array, 3, true],
    ['skinIndex', Uint8Array, 4, false],
    ['skinWeight', Uint8Array, 4, true],
  ]) {
    const data = new Type(buffer, offset, n * size)
    g.setAttribute(key, new T.BufferAttribute(data, size, normalized))
    offset += data.byteLength
  }
  g.setIndex(new T.BufferAttribute(new Uint16Array(buffer, offset, m * 3), 1))
  return g
}
function skinMaterial(waves, motion) {
  const softEnabled =
    !new URLSearchParams(location.search).has('bench') ||
    new URLSearchParams(location.search).get('skip') !== 'soft'
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.73, metalness: 0 })
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      mask: { value: mask },
      pores: { value: pores },
      waves: { value: waves },
      motion: { value: motion },
    })
    s.vertexShader =
      `uniform vec4 motion,waves[4]; varying vec3 rest; varying float ao;
` +
      s.vertexShader.replace(
        '#include <skinning_vertex>',
        `
   #include <skinning_vertex>
   rest=position;
   vec3 n=normalize(objectNormal);
   vec3 slope=vec3(0.);
   float dip=0.;
   for(int i=0;i<4;i++){
     vec3 r=transformed-waves[i].xyz;
     float d=dot(r,r);
     float amp=waves[i].w*exp(-7.*d);
     dip+=amp*(1.-d*4.);
     slope+=r*amp*(56.*d-22.);
   }
   float soft=1.-.84*smoothstep(2.43,2.85,rest.y);
   float butt=smoothstep(.32,1.34,-rest.x)*smoothstep(.16,.79,rest.y)*(1.-smoothstep(1.7,2.04,-rest.x));
   float phase=13.*rest.x+8.*rest.y+motion.w;
   transformed+=butt*(n*motion.z*sin(phase)+vec3(-motion.x,motion.y,motion.x*.44));
   transformed-=n*clamp(dip,-.19,.245)*soft;
   vNormal=normalize(normalMatrix*(n+soft*.82*(slope-n*dot(slope,n))+butt*motion.z*cos(phase)*vec3(-8.,-6.,0.)));
   ao=.66+.34*smoothstep(0.,.31,transformed.y);
   `,
      )
    if (!softEnabled)
      s.vertexShader = s.vertexShader.replace(/vec3 n=normalize\(objectNormal\);[\s\S]*?ao=\.66/, 'ao=.66')
    s.fragmentShader =
      `uniform sampler2D mask,pores; varying vec3 rest; varying float ao;
` +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
   vec3 head=rest-vec3(.96,3.025,.194);
   vec4 face=texture2D(mask,vec2(head.x/1.56+.5,(head.y+.88)/1.46));
   vec3 tint=pow(vColor,vec3(2.2));
   tint=mix(tint,face.rgb,face.a*smoothstep(.16,.4,head.z));
   vec3 micro=texture2D(pores,rest.xy*1.23+rest.z*vec2(.53,.84)).rgb;
   diffuseColor.rgb*=tint*ao*(1.+.64*(micro.b-.69));
   `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
   float roughnessFactor=.63+micro.b*.13;
   `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
   normal=normalize(normal+vec3((micro.rg-.5)*.35,0.));
   `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
   float rim=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
   outgoingLight+=vec3(.078,.037,.024)*rim;
   #include <opaque_fragment>
   `,
        )
  }
  return mat
}
function mesh(parent, geo, mat, x = 0, y = 0, z = 0) {
  const m = new T.Mesh(geo, mat)
  m.position.set(x, y, z)
  parent.add(m)
  return m
}
function part(parent, color, p, s) {
  const m = mesh(
    parent,
    new T.SphereGeometry(1, 20, 12),
    new T.MeshStandardMaterial({ color, roughness: 0.62 }),
    ...p,
  )
  m.scale.set(...s)
  return m
}
function patch(w, h, sample) {
  const g = new T.BufferGeometry(),
    uv = [],
    coords = [],
    index = []
  for (let j = 0; j <= h; j++)
    for (let i = 0; i <= w; i++) {
      const k = j * (w + 1) + i
      uv.push(i / w, j / h)
      coords.push(...sample(i / w, j / h))
      if (i < w && j < h) index.push(k, k + 1, k + w + 1, k + 1, k + w + 2, k + w + 1)
    }
  g.setIndex(index)
  g.setAttribute('position', new T.Float32BufferAttribute(coords, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.computeVertexNormals()
  return g
}
function eye(head, side) {
  const socket = new T.Group()
  head.add(socket)
  socket.scale.set(0.968, 0.944, 1)
  socket.position.set(side * 0.359, -0.009, 0.374)
  socket.rotation.set(0, side * 0.446, side * 0.184, 'YXZ')
  const iris = new T.ShaderMaterial({
    uniforms: { gaze: { value: new T.Vector2() }, size: { value: 0.5 }, lid: { value: 1 } },
    vertexShader: `varying vec2 q; uniform float lid;
   void main(){vec3 p=position;p.y*=lid;p.y-=.019*(1.-lid)*(1.-p.x*p.x/.0361);q=p.xy/.19;
   gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader: `varying vec2 q;uniform vec2 gaze;uniform float size,lid;
   void main(){
    vec2 d=q-gaze;float r=length(d),a=atan(d.y,d.x);
    vec3 c=mix(vec3(.45,.52,.36),vec3(.856,.805,.558),smoothstep(.02,.75,r));
    c+=.061*sin(a*105.+sin(a*33.)*3.+r*15.)+.035*cos(a*67.-r*8.);
    c*=.619+.444*(1.-smoothstep(-.5,.42,q.y));
    c=mix(c,vec3(.087,.073,.052),smoothstep(.624,.888,r));
    c+=.034*sin(237.*a+8.*sin(65.*a)+r*28.)+.036*cos(a*33.+r*9.)+.021*sin(r*53.+sin(71.*a));
    c=mix(c,vec3(.075,.069,.06),1.-smoothstep(.941,1.02,length(d/vec2(size,.664))));
    c*=.72+.28*(1.-smoothstep(.22,.69,q.y));
    c+=vec3(.129,.162,.204)*smoothstep(.06,.34,q.y)*(1.-smoothstep(.35,.8,r));
    float arc=q.y-.26-.19*q.x+.137*sin(5.*q.x);
    c+=vec3(.096,.112,.107)*exp(-35.*arc*arc);
    c+=vec3(.137,.145,.141)*exp(-23.*dot(q-vec2(-.2,.34),q-vec2(-.2,.34)));
    c+=.68*(1.-smoothstep(.052,.082,length(q-vec2(-.19,.246))));
    c+=.76*(1.-smoothstep(.018,.045,length(q-vec2(-.058,.299))));
    float edge=length(vec2(q.x,(q.y+.08*(1.-lid))/max(.04,lid)/.84));
    c=mix(c,vec3(.105,.073,.066),smoothstep(.84,1.,edge));
    gl_FragColor=vec4(c,1.);
   }`,
  })
  const glass = mesh(
    socket,
    patch(30, 16, (u, v) => {
      const x = u * 2 - 1,
        y = (v * 2 - 1) * max(0, 1 - x * x) ** 0.647
      return [x * 0.194, y * 0.154, 0.132 - 0.096 * (x * x + 0.74 * y * y)]
    }),
    iris,
  )
  // Upper and lower lids glide over the convex cornea.
  let lids = []
  for (let sign of [-1, 1]) {
    const mat = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.73 })
    const colors = []
    const geo = patch(30, 5, (u, v) => {
      const x = 2 * u - 1,
        s = max(0, 1 - x * x) ** 0.647
      const color = new T.Color(sign > 0 ? '#967f6d' : '#715952').lerp(
        new T.Color('#3c2922'),
        Math.max(0, 1 - v * 4),
      )
      colors.push(color.r, color.g, color.b)
      return [0.196 * x, sign * 0.156 * s, 0.049 + 0.086 * s]
    })
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    lids.push([sign, mesh(socket, geo, mat)])
  }
  let last = -1
  return {
    socket,
    glass,
    update(lid, x, y, pupil) {
      iris.uniforms.lid.value = lid
      iris.uniforms.gaze.value.set(x - 0.088 * side, y)
      iris.uniforms.size.value = pupil
      if (abs(lid - last) < 0.012) return
      last = lid
      for (const [sign, m] of lids) {
        const g = m.geometry,
          attr = g.attributes.position
        for (let j = 0; j <= 5; j++)
          for (let i = 0; i <= 30; i++) {
            const u = i / 15 - 1,
              v = j / 5,
              s = (1 - u * u) ** 0.647,
              y = sign * mix(0.152 * lid, 0.219, v) * s - 0.019 * (1 - lid) * (1 - v) * s
            attr.setXYZ(
              j * 31 + i,
              u * (0.193 + 0.039 * v),
              y,
              0.141 - 0.092 * u * u - 3.19 * y * y - 0.119 * v * v,
            )
          }
        attr.needsUpdate = true
        g.computeVertexNormals()
      }
    },
  }
}
function face(head, jaw) {
  const eyes = [eye(head, -1), eye(head, 1)],
    teeth = []
  const nose = mesh(
    head,
    patch(24, 14, (u, v) => {
      const a = u * 2 - 1,
        w = 0.041 + 0.102 * v
      return [
        a * w,
        -0.464 + 0.127 * v + 0.032 * a * a - 0.017 * v ** 6,
        0.914 - 0.062 * a * a + 0.023 * sin(v * PI),
      ]
    }),
    new T.MeshStandardMaterial({ color: '#aa7261', side: T.DoubleSide, roughness: 0.58 }),
  )
  for (const s of [-1, 1]) {
    part(head, '#372320', [0.09 * s, -0.378, 0.897], [0.038, 0.018, 0.016]).rotation.z = s * 0.54
    const tooth = mesh(
      head,
      new T.ConeGeometry(0.026, 0.084, 9),
      new T.MeshStandardMaterial({ color: '#e9dacf' }),
      s * 0.142,
      -0.674,
      0.749,
    )
    tooth.rotation.z = PI
    teeth.push(tooth)
  }
  const mouth = part(head, '#301818', [0, -0.658, 0.681], [0.209, 0.023, 0.076])
  const tongue = part(jaw, '#b96171', [0, -0.124, 0.472], [0.111, 0.047, 0.151])
  const vision = eye(head, 0)
  vision.socket.position.set(0, 0.312, 0.387)
  vision.socket.rotation.x = -0.595
  vision.socket.scale.setScalar(0.74)
  return (t, open, lick, lid, ox, oy, pupil, third) => {
    for (const e of eyes) e.update(lid, ox, oy, pupil)
    vision.socket.visible = third
    if (third) vision.update(0.93, 0.14 * sin(t * 6), 0.03, 0.42)
    teeth.forEach((m) => (m.visible = open > 0.24))
    mouth.scale.y = 0.014 + open * 0.111
    mouth.position.y = -0.661 - open * 0.068
    tongue.visible = lick > 0.09
    tongue.position.set(0, -0.128 + 0.227 * lick, 0.527 + 0.146 * lick)
    tongue.rotation.x = -0.12 - lick * 0.89
  }
}
// Two-bone solve, with the bend plane biased toward the elbow or stifle.
function joint(a, b, pole, l, r) {
  const d = b.clone().sub(a),
    dist = max(d.length(), 0.01)
  d.divideScalar(dist)
  const axis = pole.addScaledVector(d, -pole.dot(d)).normalize()
  const proj = clamp((l * l - r * r + dist * dist) / (2 * dist), 0, dist)
  return a
    .clone()
    .addScaledVector(d, proj)
    .addScaledVector(axis, sqrt(max(0, l * l - proj * proj)))
}
// Rig targets are in local scene coordinates. Each row specifies pelvis,
// chest, head, head yaw, torso turn and paw targets in the sagittal plane.
const poses = [
  [-1.08, 0.965, 0, 0.52, 2.005, 0, 0.733, 3.264, 0.23, -0.44, 0.383, 0.63, 0.151, -0.362, 0.155], // sit
  [-1.13, 1.79, 0, 0.77, 1.83, 0, 1.286, 2.95, 0.28, 0.36, -0.08, 1.01, 0.15, -1.05, 0.15], // stand
  [-1.12, 1.85, 0, 0.77, 1.59, 0, 1.246, 2.96, 0.04, -1.11, 1.204, 1.16, 0.15, -1.17, 0.15], // rear
  [-0.97, 1.28, 0, 0.69, 1.79, 0, 1.216, 3.022, 0.51, 0.825, -0.865, 1.12, 0.15, -0.77, 0.15], // offer cheek
  [
    -0.818, 0.856, -0.142, 0.659, 1.011, 0.017, 0.243, 1.05, 1.058, -0.768, 0.136, 1.09, 0.152, -0.48,
    0.145,
  ], // curl
]
const sequence = [0, 1, 2, 1, 3, 0, 4, 0, 3]
export function cat(scene) {
  const root = new T.Group(),
    base = new T.Group()
  scene.add(root)
  root.add(base)
  const bones = [],
    bind = [],
    local = new T.Vector3()
  function bone(name, p) {
    let b = new T.Bone()
    b.name = name
    b.position.copy(p)
    base.add(b)
    bones.push(b)
    bind.push(p.clone())
    return b
  }
  const hip = bone('pelvis', V(-1.04, 1.38, 0)),
    waist = bone('lumbar', V(-0.235, 1.43, 0)),
    chest = bone('thorax', V(0.71, 1.81, 0)),
    neck = bone('neck', V(0.794, 2.448, 0.07))
  const head = bone('skull', H),
    jaw = bone('mandible', H.clone().add(V(0, -0.473, 0.242)))
  const sides = []
  for (const s of [-1, 1]) {
    const limb = (name, x, y, z) => bone(name + (s === 1 ? '.R' : '.L'), V(x, y, s * z))
    sides.push({
      s,
      arm: limb('shoulder', 0.811, 1.746, 0.413),
      elbow: limb('radius', 0.65, 1.084, 0.486),
      paw: limb('carpus', 1.037, 0.154, 0.475),
      thigh: limb('femur', -0.984, 1.37, 0.55),
      shin: limb('tibia', -0.495, 0.908, 0.673),
      ankle: limb('tarsus', -1.15, 0.426, 0.661),
      foot: limb('pes', -0.75, 0.15, 0.65),
      ear: bone('pinna' + s, H.clone().add(V(0.545 * s, 0.133, 0))),
    })
  }
  const tail = Array.from({ length: 16 }, (_, i) =>
    bone('tail.' + i, V(-1.759 - (3.445 * i) / 15, 1.44, 0)),
  )
  const waves = Array.from({ length: 4 }, () => new T.Vector4()),
    motion = new T.Vector4()
  const skin = new T.SkinnedMesh(surface(), skinMaterial(waves, motion))
  base.add(skin)
  skin.frustumCulled = false
  base.updateMatrixWorld(true)
  const skeleton = new T.Skeleton(bones)
  skin.bind(skeleton)
  const updateFace = face(head, jaw)
  const contacts = [hip, chest, ...sides.flatMap((s) => [s.paw, s.foot]), tail[9], tail[12]]
  const shadow = mesh(
    base,
    new T.PlaneGeometry(5.1, 3.5),
    new T.ShaderMaterial({
      uniforms: { joints: { value: contacts.map((b) => b.position) } },
      transparent: true,
      depthWrite: false,
      vertexShader:
        'varying vec2 q;void main(){q=position.xy*vec2(1.,-1.);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec2 q;uniform vec3 joints[8];
  void main(){
   float a=0.;
   for(int i=0;i<8;i++){
    vec3 foot=joints[i];vec2 d=q-foot.xz;
    float height=foot.y-(i<2?.78:.13);
    float fade=clamp(1.-height*.92,.25,1.);
    vec2 r=(i<2?vec2(.85,.61):i<6?vec2(.328,.175):vec2(.43,.122))*(1.+max(0.,height)*.58);
    float dist=dot(d/r,d/r);
    a+=fade*exp(-dist*1.39);
   }
   gl_FragColor=vec4(.162,.039,.121,min(.69,a*.65));
  }`,
    }),
  )
  shadow.rotation.x = -PI / 2
  shadow.position.y = -0.007
  function connect(b, c) {
    const d = bind[bones.indexOf(c)].clone().sub(bind[bones.indexOf(b)]).normalize()
    b.quaternion.setFromUnitVectors(d, local.copy(c.position).sub(b.position).normalize())
  }
  function fromHead(b, offset) {
    b.quaternion.copy(head.quaternion)
    b.position.copy(offset).applyQuaternion(head.quaternion).add(head.position)
  }
  const mood = {
    love: 0,
    shock: 0,
    anger: 0,
    lick: 0,
    tail: 0,
    paw: 0,
    twitch: 0,
    nod: 0,
    gaze: 0,
    lookX: 0,
    lookY: 0,
  }
  const state = poses[0].slice()
  let since = 9,
    index = 0,
    elapsed = 0,
    progress = 1,
    prev = state.slice(),
    forced = null,
    goal = 0,
    stamp = 0
  const springs = new Float32Array(6),
    impacts = []
  let pressed = null,
    blinkAt = 2.9,
    blinkStart = -4,
    lookAt = 2,
    aimX = 0,
    aimY = 0,
    eyeX = 0,
    eyeY = 0,
    pawSide = 1
  function pose(i) {
    if (i === goal) return
    prev = state.slice()
    progress = 0
    goal = i
    elapsed = 0
  }
  function hit(h, kind, strength = 1) {
    const { zone, point } = h,
      soft = kind === 'stroke' || kind === 'hold',
      tickle = kind === 'tickle',
      slap = zone === 'rump'
    const k = strength * (soft ? 0.31 : slap ? 1 : 0.615)
    const p = base.worldToLocal(point.clone())
    if (kind === 'down') pressed = p
    since = 0
    impacts.unshift({ point: p, age: 0, k })
    if (impacts.length > 3) impacts.pop()
    springs[1] = clamp(springs[1] + k * (slap ? 6.95 : 1.46), -10, 10)
    springs[3] = clamp(springs[3] - k * (slap ? 5.98 : 1.3), -8, 8)
    springs[5] = clamp(springs[5] + k * (tickle ? 6 : 2.5), -6, 7)
    mood.lookX = clamp((point.x - head.position.x) * 0.18, -0.207, 0.207)
    mood.lookY = clamp((point.y - head.position.y) * 0.085, -0.16, 0.14)
    mood.gaze = 1
    if (soft) {
      mood.love = 1.38
      mood.shock = mood.anger = 0
    } else if (tickle) {
      mood.lick = 1
      mood.tail = 1
      mood.love = 0.68
      mood.paw = 1
    } else {
      mood.love = 0
      mood.nod = k
      if (zone === 'ear') mood.twitch = p.x > head.position.x ? 1 : -1
      if (zone === 'paw') {
        mood.paw = 1
        pawSide = p.z > 0 ? 1 : -1
      }
      if (zone === 'tail' || kind === 'swipe') {
        mood.tail = 1
        mood.anger = 1
      } else if (slap && Math.random() < 0.25) mood.anger = 1
      else mood.shock = 1
    }
  }
  const negX = V(-1, 0, 0)
  const path = new T.CatmullRomCurve3(Array.from({ length: 7 }, () => V()))
  function step(dt, t, opt = {}) {
    shadow.visible = !opt.mini
    stamp++
    since += dt
    elapsed += dt
    if (forced !== null) pose(forced)
    else if (
      !pressed &&
      !opt.mini &&
      !opt.secret &&
      !opt.wild &&
      since > 1.18 &&
      progress >= 1 &&
      elapsed > (goal === 2 ? 5.3 : goal === 4 ? 10 : 8.4)
    ) {
      index = (index + 1) % sequence.length
      pose(sequence[index])
    }
    progress = min(1, progress + dt / (goal === 4 || prev[4] < 1 ? 2.53 : 1.86))
    const progressK = smooth(progress)
    for (let j = 0; j < state.length; j++) state[j] = mix(prev[j], poses[goal][j], progressK)
    const [hx, hy, hz, cx, cy, cz, xx, yy, zz, yaw, turn, fx, fy, rx, ry] = state
    const curl = smooth((1.59 - cy) / 0.587),
      up = smooth((hy - 1.05) / 0.78),
      back = smooth(turn),
      offer = smooth(-turn)
    const { shock, anger, lick, gaze, nod, twitch } = mood,
      love = min(1, mood.love),
      wild = opt.wild || 0
    for (let key in mood)
      if (!key.startsWith('look'))
        mood[key] *= exp(
          -dt * ({ shock: 4, nod: 10, twitch: 5, love: 1.65, anger: 1.5, gaze: 2, lick: 2.25 }[key] || 2.7),
        )
    const elastic = opt.elastic || 1
    for (let j = 0; j < 4; j++)
      for (let i = 0; i < 6; i += 2) {
        const stiffness = [297, 403, 181][i / 2],
          damping = [13, 15, 12][i / 2]
        springs[i + 1] -= (stiffness * springs[i] + (damping * springs[i + 1]) / elastic) * dt * 0.25
        springs[i] = clamp(springs[i] + springs[i + 1] * dt * 0.25, -0.358, 0.358)
      }
    let sway = springs[0],
      bounce = springs[2],
      lag = springs[4]
    const breath = sin(t * 2.3) + 0.22 * sin(t * 4.6),
      pulse = sin(t * 1.34)
    motion.set(0.61 * sway, 0.61 * bounce, opt.ripple ? min(0.091, abs(sway) * 0.36) : 0, -t * 19)
    for (let i = 0; i < 4; i++) {
      let w = waves[i],
        a = impacts[i]
      w.w = 0
      if (a) {
        a.age += dt
        w.set(a.point.x, a.point.y, a.point.z, 0.226 * a.k * cos(25 * a.age) * exp((-a.age * 8) / elastic))
      }
      if (pressed && i === 3) w.set(pressed.x, pressed.y, pressed.z, 0.111)
    }
    base.rotation.y = turn
    base.position.set(0.139 - 0.106 * up + 0.014 * back - 0.043 * offer, 0, 0)
    base.scale.setScalar(1 - 0.05 * up + 0.032 * offer)
    // Pelvis and ribcage breathe out of phase, with a curved thoracolumbar bridge.
    hip.position.set(
      hx - 0.11 * sway,
      hy + 0.11 * bounce + 0.012 * breath,
      hz + 0.024 * pulse + 0.16 * sway,
    )
    hip.scale.set(1 + 0.058 * sway, 1 + 0.066 * bounce, 1 + 0.015 * breath + 0.12 * sway)
    chest.position.set(
      cx + 0.014 * pulse,
      cy + 0.029 * breath + 0.071 * lag - 0.034 * love,
      cz + 0.035 * pulse,
    )
    chest.scale.set(1 + 0.012 * breath, 1 + 0.01 * breath, 1 + 0.029 * breath)
    waist.position.lerpVectors(hip.position, chest.position, 0.45)
    waist.position.y -= 0.138 - 0.09 * curl
    waist.position.z -= curl * 0.257
    const tilt = Math.atan2(cy - hy, cx - hx) - 0.245
    waist.rotation.set(0, 0.07 * curl, tilt)
    hip.rotation.set(0, curl * 0.29, tilt * 0.56)
    chest.rotation.set(0, -curl * 0.68, tilt * 0.65 - 0.128 * curl)
    head.position.set(
      xx + 0.036 * pulse - 0.075 * love,
      yy + 0.037 * breath + lag * 0.148 - 0.09 * nod - 0.044 * anger,
      zz + 0.027 * cos(t) + 0.088 * love,
    )
    head.rotation.set(
      -0.107 + 0.054 * breath + 0.195 * nod - 0.159 * love + 0.14 * anger + 0.107 * curl,
      yaw + 0.163 * pulse + 0.89 * mood.lookX * gaze + 0.14 * love,
      0.066 * sin(1.6 * t) +
        0.124 * love +
        0.107 * lick * sin(23 * t) +
        0.116 * wild * sin(8 * t) +
        0.096 * curl,
      'YXZ',
    )
    neck.position.lerpVectors(chest.position, head.position, 0.522)
    neck.position.x -= 0.046 + 0.067 * curl
    connect(neck, head)
    const open = clamp(0.41 * shock + 0.85 * lick + 0.29 * anger + 0.38 * wild)
    fromHead(jaw, V(0, -0.473, 0.242))
    jaw.rotateX(open * 0.43)
    if (t > blinkAt) {
      blinkStart = t
      blinkAt = t + 2.8 + Math.random() * 4
    }
    if (t > lookAt) {
      lookAt = t + 0.82 + Math.random() * 2.2
      aimX = (Math.random() - 0.5) * 0.26
      aimY = (Math.random() - 0.5) * 0.16
    }
    const blink = Math.exp(-(((t - blinkStart - 0.099) * 19) ** 2))
    eyeX += (mix(aimX, mood.lookX, gaze) - eyeX) * (1 - exp(-dt * 17))
    eyeY += (mix(aimY, mood.lookY, gaze) - eyeY) * (1 - exp(-dt * 17))
    updateFace(
      t,
      open,
      lick,
      clamp((0.996 - 0.977 * love - 0.48 * anger + 0.185 * shock - 0.55 * curl) * (1 - blink), 0.015, 1.13),
      eyeX,
      eyeY,
      0.477 + 0.043 * pulse + 0.139 * shock - 0.16 * anger,
      opt.secret === 'eye',
    )
    for (const { s, arm, elbow, paw, thigh, shin, ankle, foot, ear } of sides) {
      fromHead(ear, V(0.545 * s, 0.133, 0))
      ear.rotateZ(
        -s *
          (0.048 +
            0.035 * sin(t * 3 + s) +
            0.59 * anger +
            0.214 * love +
            0.56 * max(0, twitch * s) +
            0.173 * pow(max(0, sin(t * 1.6 + s * 2)), 31) +
            0.44 * lag),
      )
      ear.rotateY(s * (0.145 * pulse + 0.165 * shock))
      const step = sin(PI * progress) ** 2,
        lift = 0.139 * step * max(0, sin(progress * PI * 4 + s * 1.55))
      const knead = mood.paw * (s === pawSide ? 0.28 : 0.046)
      arm.position.copy(chest.position).add(V(0.1 - 0.085 * curl, -0.075 - 0.13 * curl, 0.419 * s))
      paw.position.set(
        fx + (0.107 - 0.191 * (1 - up) * (1 - offer) * (1 - curl)) * s + 0.225 * knead - 0.514 * curl,
        fy + lift + knead,
        0.47 * s + 0.576 * curl,
      )
      paw.rotation.set(0, -s * 0.18 - curl * 1.43, 0.31 * knead)
      elbow.position.copy(
        joint(
          arm.position,
          paw.position,
          V(-1 + 0.71 * curl, 0, 0.29 * s + 0.79 * curl),
          0.704 - 0.236 * curl,
          0.977 - 0.489 * curl,
        ),
      )
      connect(arm, elbow)
      connect(elbow, paw)
      thigh.position.copy(hip.position).add(V(0.056, -0.024, 0.538 * s))
      foot.position.set(rx - 0.059 * s, ry + lift * 0.66, 0.648 * s + curl * 0.07)
      ankle.position.copy(foot.position).add(V(-0.496 + 0.319 * up, 0.064 + 0.428 * up, 0))
      shin.position.copy(
        joint(thigh.position, ankle.position, V(1, 0, 0.09 * s), 0.64 + 0.041 * up, 0.584 + 0.133 * up),
      )
      connect(thigh, shin)
      connect(shin, ankle)
      connect(ankle, foot)
    }
    // Parallel links along a curved tail. Start flush inside the pelvis.
    const a = path.points,
      h = hip.position
    const wag = mood.tail * 0.89 + 0.135 * sin(t * 3) + 0.47 * wild
    a[0].set(h.x - 0.716, h.y + 0.08, h.z)
    a[1].set(h.x - 0.891, h.y - 0.297, h.z + 0.245)
    a[2].set(-1.827, 0.268 + 0.52 * up, 0.654)
    a[3].set(-1.526, 0.127 + 0.108 * up, 1.088)
    a[4].set(-0.868, 0.104, 1.23)
    a[5].set(-0.291, 0.103 + 0.172 * wag, 1.092)
    a[6].set(0.213 - 0.181 * up + 0.068 * sin(2 * t), 0.412 + wag + 0.071 * curl, 0.824 + 0.14 * sin(t * 2))
    // The tail swings out behind the hips before curling up to the side.
    const arch = smooth((turn - 0.08) / 1.08) * up
    if (arch > 0) {
      a[1].lerp(V(-2.157, 2.315, -0.077), arch)
      a[2].lerp(V(-2.21, 2.864, -0.372), arch)
      a[3].lerp(V(-2.079, 3.274, -0.828), arch)
      a[4].lerp(V(-1.991, 3.169, -1.31), arch)
      a[5].lerp(V(-1.98, 2.714, -1.479), arch)
      a[6].lerp(V(-2.07, 2.49 + 0.21 * sin(4 * t) + 0.54 * wag, -1.184 + 0.132 * sin(3 * t)), arch)
      const swing = sin(PI * arch) ** 2
      a[1].lerp(V(-2.21, 1.745, 0.19), swing)
      a[2].lerp(V(-2.61, 1.634, 0.685), swing)
      a[3].lerp(V(-2.99, 1.621, 1.24), swing)
      a[4].lerp(V(-3.08, 1.88, 1.88), swing)
      a[5].lerp(V(-3.04, 2.35, 2.28), swing)
      a[6].lerp(V(-2.72, 2.83 + 0.3 * wag, 2.34), swing)
    }
    path.arcLengthDivisions = 36
    path.updateArcLengths()
    for (let i = 0; i < 16; i++) path.getPointAt(i / 15, tail[i].position)
    for (let i = 0; i < 16; i++) {
      const d = local.subVectors(tail[min(15, i + 1)].position, tail[max(0, i - 1)].position)
      tail[i].quaternion.setFromUnitVectors(negX, d.normalize())
    }
  }
  const pick = picker(skin, base, () => stamp)
  return {
    root,
    head,
    hip,
    pick,
    step,
    hit,
    mood,
    release() {
      pressed = null
    },
    pose(i) {
      forced = i
      pose(i)
    },
    skin,
  }
}
// Project the current skinned triangles once per input frame. This avoids
// Three's per-triangle CPU skinning and allocations during multitouch.
function picker(skin, base, version) {
  const g = skin.geometry,
    attr = g.attributes,
    p = attr.position.array,
    ids = attr.skinIndex.array,
    weights = attr.skinWeight.array,
    f = g.index.array
  const screen = new Float32Array(p.length),
    mat = new T.Matrix4()
  let stamp = -1
  return (x, y, cam) => {
    if (stamp !== version()) {
      stamp = version()
      const bones = skin.skeleton.boneMatrices
      mat.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
      const m = mat.elements
      for (let i = 0, j = 0; i < p.length; i += 3, j += 4) {
        const u = p[i],
          v = p[i + 1],
          w = p[i + 2]
        let a = 0,
          b = 0,
          c = 0,
          sum = 0
        for (let k = j; k < j + 4; k++) {
          const wt = weights[k]
          if (!wt) break
          sum += wt
          const z = 16 * ids[k]
          a += wt * (bones[z] * u + bones[z + 4] * v + bones[z + 8] * w + bones[z + 12])
          b += wt * (bones[z + 1] * u + bones[z + 5] * v + bones[z + 9] * w + bones[z + 13])
          c += wt * (bones[z + 2] * u + bones[z + 6] * v + bones[z + 10] * w + bones[z + 14])
        }
        screen[i] = (m[0] * a + m[4] * b + m[8] * c) / sum + m[12]
        screen[i + 1] = (m[1] * a + m[5] * b + m[9] * c) / sum + m[13]
        screen[i + 2] = (m[2] * a + m[6] * b + m[10] * c) / sum + m[14]
      }
    }
    let depth = 2,
      id = -1
    for (let i = 0; i < f.length; i += 3) {
      const a = f[i] * 3,
        b = f[i + 1] * 3,
        c = f[i + 2] * 3
      if (
        x < min(screen[a], screen[b], screen[c]) ||
        x > max(screen[a], screen[b], screen[c]) ||
        y < min(screen[a + 1], screen[b + 1], screen[c + 1]) ||
        y > max(screen[a + 1], screen[b + 1], screen[c + 1])
      )
        continue
      const abx = screen[b] - screen[a],
        aby = screen[b + 1] - screen[a + 1],
        acx = screen[c] - screen[a],
        acy = screen[c + 1] - screen[a + 1]
      const det = abx * acy - acx * aby
      if (abs(det) < 1e-11) continue
      const u = ((x - screen[a]) * acy - (y - screen[a + 1]) * acx) / det,
        v = (abx * (y - screen[a + 1]) - aby * (x - screen[a])) / det
      if (u < 0 || v < 0 || u + v > 1) continue
      const d = screen[a + 2] * (1 - u - v) + screen[b + 2] * u + screen[c + 2] * v
      if (d < depth) {
        depth = d
        id = a
      }
    }
    if (id < 0) return null
    const bone = ids[(id / 3) * 4],
      dx = p[id],
      dy = p[id + 1]
    const zone =
      bone >= 22
        ? 'tail'
        : bone === 13 || bone === 21
          ? 'ear'
          : bone === 4 || bone === 5
            ? 'head'
            : bone >= 6 && ((bone - 6) % 8 < 3 || [5, 6].includes((bone - 6) % 8)) && dy < 1.49
              ? 'paw'
              : dx < -0.614
                ? 'rump'
                : dy < 1.66
                  ? 'belly'
                  : 'back'
    return { zone, point: V(x, y, depth).unproject(cam) }
  }
}
