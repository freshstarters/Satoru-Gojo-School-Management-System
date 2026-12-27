import * as THREE from 'three'

export interface ScenePalette {
  accent: number
  accentSoft: number
  isDark: boolean
}

export interface FloatingItem {
  group: THREE.Group
  basePos: THREE.Vector3
  offsetPos: THREE.Vector3
  velPos: THREE.Vector3
  baseRot: THREE.Euler
  spinVel: THREE.Vector3
  floatPhase: number
  floatSpeed: number
  floatAmp: number
  rotSpeed: THREE.Vector3
}

export interface DeskConstellation {
  items: FloatingItem[]
  accentMaterials: THREE.MeshStandardMaterial[]
  accentSoftMaterials: THREE.MeshStandardMaterial[]
}

const ACCENT_HEX: Record<string, { primary: number; soft: number }> = {
  blue: { primary: 0x3b82f6, soft: 0x60a5fa },
  slate: { primary: 0x475569, soft: 0x94a3b8 },
  emerald: { primary: 0x10b981, soft: 0x34d399 },
  indigo: { primary: 0x6366f1, soft: 0x818cf8 },
}

export function readScenePalette(): ScenePalette {
  const root = document.documentElement
  const isDark = root.getAttribute('data-theme') === 'dark'
  const accentKey = root.getAttribute('data-accent') ?? 'blue'
  const pair = ACCENT_HEX[accentKey] ?? ACCENT_HEX.blue
  return {
    accent: pair.primary,
    accentSoft: pair.soft,
    isDark,
  }
}

function clayMat(color: number, roughness = 0.78, metalness = 0.04) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
  })
}

function metalMat(color = 0xd8dee9, roughness = 0.28, metalness = 0.78) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
  })
}

function buildPencil(bodyColor: number, scale = 1): THREE.Group {
  const g = new THREE.Group()
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.11, 2.05, 6),
    clayMat(bodyColor, 0.72),
  )
  g.add(body)

  const woodCone = new THREE.Mesh(
    new THREE.ConeGeometry(0.11, 0.36, 6),
    clayMat(0xe8c49a, 0.84),
  )
  woodCone.position.y = 1.205
  g.add(woodCone)

  const tip = new THREE.Mesh(
    new THREE.ConeGeometry(0.038, 0.13, 6),
    clayMat(0x272a30, 0.65),
  )
  tip.position.y = 1.37
  g.add(tip)

  const ferrule = new THREE.Mesh(
    new THREE.CylinderGeometry(0.114, 0.114, 0.24, 16),
    metalMat(0xd4dce6, 0.26, 0.82),
  )
  ferrule.position.y = -1.145
  g.add(ferrule)

  const eraser = new THREE.Mesh(
    new THREE.CylinderGeometry(0.106, 0.106, 0.24, 16),
    clayMat(0xf497a9, 0.85),
  )
  eraser.position.y = -1.36
  g.add(eraser)

  const eraserCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.106, 14, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
    clayMat(0xf497a9, 0.85),
  )
  eraserCap.position.y = -1.48
  g.add(eraserCap)

  g.scale.setScalar(scale)
  return g
}

function buildPen(barrelMat: THREE.MeshStandardMaterial, scale = 1): THREE.Group {
  const g = new THREE.Group()
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.098, 1.82, 18), barrelMat)
  g.add(barrel)

  const grip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.084, 0.072, 0.34, 18),
    clayMat(0x1f2937, 0.7),
  )
  grip.position.y = 1.04
  g.add(grip)

  const nibCone = new THREE.Mesh(
    new THREE.ConeGeometry(0.072, 0.24, 18),
    metalMat(0xe2e8f0, 0.22, 0.85),
  )
  nibCone.position.y = 1.32
  g.add(nibCone)

  const ring = new THREE.Mesh(
    new THREE.CylinderGeometry(0.101, 0.101, 0.09, 18),
    metalMat(0xf1f5f9, 0.2, 0.88),
  )
  ring.position.y = -0.25
  g.add(ring)

  const clicker = new THREE.Mesh(
    new THREE.CylinderGeometry(0.056, 0.068, 0.22, 16),
    metalMat(0xdbe2ec, 0.24, 0.82),
  )
  clicker.position.y = -1.0
  g.add(clicker)

  const clip = new THREE.Mesh(
    new THREE.BoxGeometry(0.036, 0.64, 0.06),
    metalMat(0xe2e8f0, 0.22, 0.86),
  )
  clip.position.set(0.115, -0.56, 0)
  g.add(clip)

  g.scale.setScalar(scale)
  return g
}

function buildBook(
  coverMat: THREE.MeshStandardMaterial,
  ribbonColor: number,
  scale = 1,
): THREE.Group {
  const g = new THREE.Group()
  const width = 1.24
  const height = 1.62
  const thickness = 0.28

  // Cream page block
  const pages = new THREE.Mesh(
    new THREE.BoxGeometry(width - 0.08, height - 0.1, thickness - 0.07),
    clayMat(0xf7f1e3, 0.9),
  )
  pages.position.x = 0.03
  g.add(pages)

  // Front & back hardcover boards
  const boardGeo = new THREE.BoxGeometry(width, height, 0.045)
  const front = new THREE.Mesh(boardGeo, coverMat)
  front.position.z = thickness * 0.5 - 0.02
  g.add(front)

  const back = new THREE.Mesh(boardGeo, coverMat)
  back.position.z = -thickness * 0.5 + 0.02
  g.add(back)

  // Spine
  const spine = new THREE.Mesh(
    new THREE.CylinderGeometry(thickness * 0.5, thickness * 0.5, height, 14, 1, false, Math.PI, Math.PI),
    coverMat,
  )
  spine.position.x = -width * 0.5 + 0.02
  g.add(spine)

  // Subtle decorative label band on the front cover
  const label = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.56, 0.24, 0.015),
    clayMat(0xf8fafc, 0.82),
  )
  label.position.set(0.06, 0.28, thickness * 0.5 + 0.005)
  g.add(label)

  const accentLine = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.42, 0.055, 0.018),
    clayMat(ribbonColor, 0.72),
  )
  accentLine.position.set(0.06, 0.02, thickness * 0.5 + 0.006)
  g.add(accentLine)

  // Bookmark ribbon peeking from the bottom
  const ribbon = new THREE.Mesh(
    new THREE.BoxGeometry(0.11, 0.34, 0.02),
    clayMat(ribbonColor, 0.75),
  )
  ribbon.position.set(0.24, -height * 0.5 - 0.1, 0)
  ribbon.rotation.z = 0.1
  g.add(ribbon)

  g.scale.setScalar(scale)
  return g
}

function buildSpiralNotebook(coverMat: THREE.MeshStandardMaterial, scale = 1): THREE.Group {
  const g = new THREE.Group()
  const w = 1.18
  const h = 1.52

  const cover = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.16), coverMat)
  g.add(cover)

  const pages = new THREE.Mesh(
    new THREE.BoxGeometry(w - 0.06, h - 0.08, 0.12),
    clayMat(0xfaf6ec, 0.9),
  )
  pages.position.x = 0.04
  g.add(pages)

  // Elastic strap
  const strap = new THREE.Mesh(
    new THREE.BoxGeometry(0.09, h + 0.02, 0.18),
    clayMat(0x1e293b, 0.8),
  )
  strap.position.x = w * 0.34
  g.add(strap)

  // Spiral rings along the left spine
  const ringMat = metalMat(0xcbd5e1, 0.26, 0.84)
  const ringGeo = new THREE.TorusGeometry(0.095, 0.022, 8, 16)
  for (let i = 0; i < 8; i++) {
    const ring = new THREE.Mesh(ringGeo, ringMat)
    ring.position.set(-w * 0.5 - 0.01, -0.58 + i * 0.165, 0)
    ring.rotation.y = Math.PI * 0.5
    g.add(ring)
  }

  g.scale.setScalar(scale)
  return g
}

function buildRuler(scale = 1): THREE.Group {
  const g = new THREE.Group()
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(2.35, 0.38, 0.075),
    clayMat(0xe7c697, 0.78),
  )
  g.add(body)

  const tickMat = clayMat(0x5b4631, 0.82)
  for (let i = 0; i <= 14; i++) {
    const major = i % 2 === 0
    const tick = new THREE.Mesh(
      new THREE.BoxGeometry(0.022, major ? 0.13 : 0.075, 0.082),
      tickMat,
    )
    tick.position.set(-1.05 + i * 0.15, 0.19 - (major ? 0.065 : 0.038), 0)
    g.add(tick)
  }

  g.scale.setScalar(scale)
  return g
}

function buildSetSquare(accentSoftMat: THREE.MeshStandardMaterial, scale = 1): THREE.Group {
  const g = new THREE.Group()
  const outer = new THREE.Shape()
  outer.moveTo(-0.78, -0.62)
  outer.lineTo(0.86, -0.62)
  outer.lineTo(-0.78, 0.92)
  outer.closePath()

  const hole = new THREE.Path()
  hole.moveTo(-0.48, -0.34)
  hole.lineTo(0.24, -0.34)
  hole.lineTo(-0.48, 0.34)
  hole.closePath()
  outer.holes.push(hole)

  const geo = new THREE.ExtrudeGeometry(outer, {
    depth: 0.065,
    bevelEnabled: true,
    bevelThickness: 0.016,
    bevelSize: 0.016,
    bevelSegments: 2,
  })
  geo.center()

  const mesh = new THREE.Mesh(geo, accentSoftMat)
  g.add(mesh)
  g.scale.setScalar(scale)
  return g
}

function buildProtractor(scale = 1): THREE.Group {
  const g = new THREE.Group()
  const shape = new THREE.Shape()
  shape.absarc(0, 0, 0.82, 0, Math.PI, false)
  shape.lineTo(-0.82, 0)
  shape.closePath()

  const hole = new THREE.Path()
  hole.absarc(0, 0.14, 0.44, 0, Math.PI, false)
  hole.lineTo(-0.44, 0.14)
  hole.closePath()
  shape.holes.push(hole)

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.055,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.014,
    bevelSegments: 2,
  })
  geo.center()

  const mat = new THREE.MeshStandardMaterial({
    color: 0x93c5fd,
    roughness: 0.42,
    metalness: 0.06,
    transparent: true,
    opacity: 0.84,
  })
  g.add(new THREE.Mesh(geo, mat))

  g.scale.setScalar(scale)
  return g
}

function buildHighlighter(bodyColor: number, scale = 1): THREE.Group {
  const g = new THREE.Group()
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 1.24, 0.18),
    clayMat(bodyColor, 0.72),
  )
  g.add(body)

  const collar = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.22, 0.16),
    clayMat(0x1e293b, 0.74),
  )
  collar.position.y = 0.72
  g.add(collar)

  const tip = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.2, 0.1),
    clayMat(bodyColor, 0.6),
  )
  tip.position.y = 0.9
  tip.rotation.z = 0.18
  g.add(tip)

  g.scale.setScalar(scale)
  return g
}

function buildEraser(scale = 1): THREE.Group {
  const g = new THREE.Group()
  const pink = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.44, 0.24),
    clayMat(0xf48da0, 0.86),
  )
  pink.position.x = -0.22
  g.add(pink)

  const blue = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.44, 0.24),
    clayMat(0x60a5fa, 0.86),
  )
  blue.position.x = 0.3
  g.add(blue)

  const sleeve = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.465, 0.262),
    clayMat(0xf8fafc, 0.8),
  )
  sleeve.position.x = -0.02
  g.add(sleeve)

  g.scale.setScalar(scale)
  return g
}

function buildGradCap(accentMat: THREE.MeshStandardMaterial, scale = 1): THREE.Group {
  const g = new THREE.Group()
  const capMat = clayMat(0x334155, 0.7, 0.12)

  const skull = new THREE.Mesh(
    new THREE.CylinderGeometry(0.46, 0.54, 0.36, 20),
    capMat,
  )
  skull.position.y = -0.16
  g.add(skull)

  const board = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.08, 1.18), capMat)
  board.position.y = 0.08
  board.rotation.y = Math.PI * 0.25
  g.add(board)

  const button = new THREE.Mesh(
    new THREE.CylinderGeometry(0.09, 0.09, 0.06, 14),
    accentMat,
  )
  button.position.y = 0.14
  g.add(button)

  const cord = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.035, 0.035), accentMat)
  cord.position.set(0.32, 0.13, 0)
  g.add(cord)

  const drop = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.42, 8), accentMat)
  drop.position.set(0.64, -0.06, 0)
  g.add(drop)

  const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.24, 12), accentMat)
  tassel.position.set(0.64, -0.34, 0)
  g.add(tassel)

  g.scale.setScalar(scale)
  return g
}

function makeItem(
  group: THREE.Group,
  pos: [number, number, number],
  rot: [number, number, number],
  index: number,
): FloatingItem {
  group.position.set(pos[0], pos[1], pos[2])
  group.rotation.set(rot[0], rot[1], rot[2])
  return {
    group,
    basePos: new THREE.Vector3(pos[0], pos[1], pos[2]),
    offsetPos: new THREE.Vector3(),
    velPos: new THREE.Vector3(),
    baseRot: new THREE.Euler(rot[0], rot[1], rot[2]),
    spinVel: new THREE.Vector3(),
    floatPhase: index * 1.17 + 0.4,
    floatSpeed: 0.46 + (index % 5) * 0.09,
    floatAmp: 0.16 + (index % 3) * 0.055,
    rotSpeed: new THREE.Vector3(
      (index % 2 === 0 ? 1 : -1) * (0.08 + (index % 4) * 0.025),
      (index % 3 === 0 ? -1 : 1) * (0.1 + (index % 3) * 0.03),
      (index % 2 === 0 ? -1 : 1) * 0.05,
    ),
  }
}

export function createDeskConstellation(palette: ScenePalette, compact: boolean): DeskConstellation {
  const accentMaterials: THREE.MeshStandardMaterial[] = []
  const accentSoftMaterials: THREE.MeshStandardMaterial[] = []

  const makeAccentMat = (roughness = 0.72) => {
    const mat = clayMat(palette.accent, roughness, 0.08)
    accentMaterials.push(mat)
    return mat
  }

  const makeAccentSoftMat = (transparent = false) => {
    const mat = new THREE.MeshStandardMaterial({
      color: palette.accentSoft,
      roughness: transparent ? 0.36 : 0.74,
      metalness: 0.05,
      transparent,
      opacity: transparent ? 0.82 : 1,
    })
    accentSoftMaterials.push(mat)
    return mat
  }

  const items: FloatingItem[] = []

  if (compact) {
    // 4 lightweight ambient objects arranged around the edges behind the centered mobile frosted card
    items.push(
      makeItem(buildPencil(0xfbbf24, 0.92), [-2.15, 2.35, -0.6], [0.25, 0.3, -0.65], 0),
      makeItem(buildBook(makeAccentMat(0.74), 0xfbbf24, 0.88), [2.1, 2.05, -1.1], [0.3, -0.55, 0.25], 1),
      makeItem(buildGradCap(makeAccentMat(0.65), 0.95), [-2.0, -2.2, -0.8], [0.35, 0.45, -0.2], 2),
      makeItem(buildRuler(0.85), [2.0, -2.35, -1.2], [0.2, -0.4, 0.52], 3),
    )
    return { items, accentMaterials, accentSoftMaterials }
  }

  // Desktop rich desk constellation (14 objects): concentrated on left ~58%, with 2-3 softly drifting behind the right frosted card edge
  items.push(
    // Hero foreground & mid-left cluster
    makeItem(buildGradCap(makeAccentMat(0.64), 1.18), [-4.35, 2.25, 0.55], [0.34, 0.42, -0.22], 0),
    makeItem(buildBook(makeAccentMat(0.74), 0xfbbf24, 1.15), [-4.85, -0.25, 0.15], [0.28, 0.52, -0.18], 1),
    makeItem(buildPencil(0xfbbf24, 1.18), [-2.35, 1.35, 0.95], [0.22, 0.3, -0.78], 2),
    makeItem(buildSpiralNotebook(clayMat(0xf59e0b, 0.78), 1.04), [-2.65, -1.55, 0.35], [-0.24, 0.45, 0.28], 3),
    makeItem(buildPen(makeAccentMat(0.66), 1.1), [-1.15, 2.55, 0.1], [0.35, -0.2, 0.62], 4),

    // Mid-depth school tools
    makeItem(buildRuler(1.05), [-4.25, -2.55, -0.35], [0.18, 0.35, 0.44], 5),
    makeItem(buildSetSquare(makeAccentSoftMat(true), 1.08), [-0.85, -0.15, -0.45], [0.25, -0.4, -0.32], 6),
    makeItem(buildBook(clayMat(0xe07a5f, 0.78), 0xfef3c7, 0.98), [-1.65, -2.85, -0.85], [0.42, -0.38, 0.24], 7),
    makeItem(buildEraser(1.12), [-3.25, 0.45, 1.1], [0.48, 0.62, -0.3], 8),
    makeItem(buildHighlighter(0x34d399, 1.05), [-5.65, 1.55, -0.9], [0.28, 0.55, 0.42], 9),

    // Deep background & soft edge items drifting behind the frosted card border
    makeItem(buildProtractor(1.04), [-5.55, -1.9, -1.35], [0.16, 0.48, -0.35], 10),
    makeItem(buildPencil(0x38bdf8, 0.95), [0.35, -1.85, -0.55], [-0.3, 0.28, 0.84], 11),
    makeItem(buildBook(clayMat(0x10b981, 0.76), 0xfde68a, 1.02), [1.85, 1.9, -1.45], [0.24, -0.52, -0.26], 12),
    makeItem(buildPen(makeAccentSoftMat(false), 0.96), [2.35, -1.15, -1.2], [0.32, 0.44, -0.68], 13),
  )

  return { items, accentMaterials, accentSoftMaterials }
}
