import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { createDeskConstellation, readScenePalette } from './schoolObjects3D.ts'

export default function AuthSchoolScene3D() {
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const isCompact = window.innerWidth < 1024

    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance',
      })
    } catch {
      return
    }

    const canvas = renderer.domElement
    canvas.style.width = '100%'
    canvas.style.height = '100%'
    canvas.style.display = 'block'

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isCompact ? 1.5 : 2))
    renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight)
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.08
    container.appendChild(canvas)

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(
      42,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.1,
      40,
    )
    camera.position.set(0, 0, isCompact ? 10.2 : 9.4)

    // Clay-studio 3-point soft lighting
    const hemiLight = new THREE.HemisphereLight(0xffffff, 0xcbd5e1, 1.35)
    scene.add(hemiLight)

    const keyLight = new THREE.DirectionalLight(0xfffaf0, 1.55)
    keyLight.position.set(5, 7, 8)
    scene.add(keyLight)

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.85)
    rimLight.position.set(-7, -3, 4)
    scene.add(rimLight)

    const fillLight = new THREE.PointLight(0xffffff, 0.55, 22)
    fillLight.position.set(-2, 2, 6)
    scene.add(fillLight)

    const palette = readScenePalette()
    const constellation = createDeskConstellation(palette, isCompact)
    for (const item of constellation.items) {
      scene.add(item.group)
    }

    function applyThemeLighting() {
      const next = readScenePalette()
      for (const mat of constellation.accentMaterials) {
        mat.color.setHex(next.accent)
      }
      for (const mat of constellation.accentSoftMaterials) {
        mat.color.setHex(next.accentSoft)
      }
      if (next.isDark) {
        hemiLight.intensity = 1.05
        hemiLight.groundColor.setHex(0x1e293b)
        keyLight.intensity = 1.35
        rimLight.intensity = 1.25
        rimLight.color.setHex(next.accentSoft)
        renderer.toneMappingExposure = 1.02
      } else {
        hemiLight.intensity = 1.4
        hemiLight.groundColor.setHex(0xcbd5e1)
        keyLight.intensity = 1.55
        rimLight.intensity = 0.78
        rimLight.color.setHex(next.accentSoft)
        renderer.toneMappingExposure = 1.08
      }
      if (reducedMotion) {
        renderer.render(scene, camera)
      }
    }

    applyThemeLighting()

    // Live theme & accent watcher
    const observer = new MutationObserver(() => applyThemeLighting())
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme', 'data-accent'],
    })

    // Pointer tracking for magnetic parallax + cursor brush-aside + click spin
    const pointer = { x: 0, y: 0, vx: 0, vy: 0, active: false }
    const smoothPointer = { x: 0, y: 0 }
    const projected = new THREE.Vector3()

    function onPointerMove(event: PointerEvent) {
      const w = Math.max(1, window.innerWidth)
      const h = Math.max(1, window.innerHeight)
      const nx = (event.clientX / w) * 2 - 1
      const ny = -(event.clientY / h) * 2 + 1
      pointer.vx = THREE.MathUtils.clamp(nx - pointer.x, -0.18, 0.18)
      pointer.vy = THREE.MathUtils.clamp(ny - pointer.y, -0.18, 0.18)
      pointer.x = nx
      pointer.y = ny
      pointer.active = true
    }

    function onPointerLeave() {
      pointer.active = false
      pointer.vx = 0
      pointer.vy = 0
    }

    function onPointerDown(event: PointerEvent) {
      if (reducedMotion) return
      // Only trigger spin impulse when clicking on the canvas/background (not inside form controls)
      const target = event.target as HTMLElement | null
      if (target && target.closest('button, a, input, label, form, [role="tablist"]')) return

      const w = Math.max(1, window.innerWidth)
      const h = Math.max(1, window.innerHeight)
      const nx = (event.clientX / w) * 2 - 1
      const ny = -(event.clientY / h) * 2 + 1

      let closest = null as (typeof constellation.items)[number] | null
      let minDist = 0.42
      for (const item of constellation.items) {
        projected.copy(item.group.position).project(camera)
        const d = Math.hypot(projected.x - nx, projected.y - ny)
        if (d < minDist) {
          minDist = d
          closest = item
        }
      }
      if (closest) {
        closest.spinVel.x += (Math.random() - 0.5) * 0.24
        closest.spinVel.y += (Math.random() > 0.5 ? 1 : -1) * (0.2 + Math.random() * 0.14)
        closest.spinVel.z += (Math.random() - 0.5) * 0.16
        closest.velPos.z += 0.08
      }
    }

    function onResize() {
      if (!container) return
      const width = container.clientWidth || window.innerWidth
      const height = Math.max(1, container.clientHeight || window.innerHeight)
      camera.aspect = width / height
      camera.updateProjectionMatrix()
      renderer.setSize(width, height)
      if (reducedMotion) {
        renderer.render(scene, camera)
      }
    }

    window.addEventListener('pointermove', onPointerMove, { passive: true })
    document.addEventListener('pointerleave', onPointerLeave)
    window.addEventListener('pointerdown', onPointerDown, { passive: true })
    window.addEventListener('resize', onResize)

    // Render static studio pose when reduced motion is enabled
    if (reducedMotion) {
      renderer.render(scene, camera)
      return () => {
        observer.disconnect()
        window.removeEventListener('pointermove', onPointerMove)
        document.removeEventListener('pointerleave', onPointerLeave)
        window.removeEventListener('pointerdown', onPointerDown)
        window.removeEventListener('resize', onResize)
        disposeScene(scene, renderer, canvas)
      }
    }

    let rafId = 0
    const startTime = performance.now()
    let prevTime = startTime
    let lastRenderTime = startTime
    let slowFrames = 0
    let degraded = false

    function animate(now: number) {
      rafId = window.requestAnimationFrame(animate)

      if (document.hidden) {
        prevTime = now
        return
      }

      // When degraded on a weak/software GPU, cap rendering to ~24fps so UI & compositor stay snappy
      if (degraded && now - lastRenderTime < 42) {
        return
      }

      const frameMs = now - prevTime
      prevTime = now
      const dt = Math.min(0.05, Math.max(0.001, (now - lastRenderTime) / 1000))
      lastRenderTime = now

      // Performance guard for low-end or software GPUs
      if (frameMs > 45) {
        slowFrames += 1
        if (slowFrames > 18 && !degraded) {
          degraded = true
          renderer.setPixelRatio(1)
        }
      } else if (slowFrames > 0) {
        slowFrames -= 1
      }

      const elapsed = (now - startTime) / 1000

      // Smooth magnetic camera parallax
      const targetPx = pointer.active ? pointer.x : 0
      const targetPy = pointer.active ? pointer.y : 0
      smoothPointer.x += (targetPx - smoothPointer.x) * 0.055
      smoothPointer.y += (targetPy - smoothPointer.y) * 0.055

      camera.position.x = smoothPointer.x * (isCompact ? 0.25 : 0.62)
      camera.position.y = smoothPointer.y * (isCompact ? 0.2 : 0.42)
      camera.lookAt(0, 0, 0)

      // Update each floating 3D object
      const brushRadius = isCompact ? 0.24 : 0.3
      for (const item of constellation.items) {
        const floatY = Math.sin(elapsed * item.floatSpeed + item.floatPhase) * item.floatAmp
        const floatX = Math.cos(elapsed * item.floatSpeed * 0.72 + item.floatPhase) * (item.floatAmp * 0.42)

        // Screen-space cursor brush-aside physics
        if (pointer.active && !degraded) {
          projected.copy(item.group.position).project(camera)
          const dx = projected.x - pointer.x
          const dy = projected.y - pointer.y
          const dist = Math.hypot(dx, dy)
          if (dist < brushRadius && dist > 0.001) {
            const strength = (1 - dist / brushRadius) * 0.055
            const inv = 1 / dist
            item.velPos.x += dx * inv * strength + pointer.vx * 0.08
            item.velPos.y += dy * inv * strength + pointer.vy * 0.08
            item.spinVel.x += pointer.vy * 0.14
            item.spinVel.y += pointer.vx * 0.14
          }
        }

        // Elastic spring-back toward home offset (0, 0, 0)
        const stiffness = 3.2
        const damping = 0.88
        item.velPos.x = (item.velPos.x - item.offsetPos.x * stiffness * dt) * damping
        item.velPos.y = (item.velPos.y - item.offsetPos.y * stiffness * dt) * damping
        item.velPos.z = (item.velPos.z - item.offsetPos.z * stiffness * dt) * damping

        item.offsetPos.add(item.velPos)
        item.offsetPos.clampLength(0, 1.35)

        item.group.position.set(
          item.basePos.x + floatX + item.offsetPos.x,
          item.basePos.y + floatY + item.offsetPos.y,
          item.basePos.z + item.offsetPos.z,
        )

        // Ambient rotation + damped spin impulse
        item.spinVel.multiplyScalar(0.94)
        item.group.rotation.x += item.rotSpeed.x * dt + item.spinVel.x
        item.group.rotation.y += item.rotSpeed.y * dt + item.spinVel.y
        item.group.rotation.z += item.rotSpeed.z * dt + item.spinVel.z
      }

      // Decay pointer velocity between frames
      pointer.vx *= 0.82
      pointer.vy *= 0.82

      renderer.render(scene, camera)
    }

    rafId = window.requestAnimationFrame(animate)

    return () => {
      window.cancelAnimationFrame(rafId)
      observer.disconnect()
      window.removeEventListener('pointermove', onPointerMove)
      document.removeEventListener('pointerleave', onPointerLeave)
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('resize', onResize)
      disposeScene(scene, renderer, canvas)
    }
  }, [])

  return (
    <div
      ref={containerRef}
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      aria-hidden="true"
    />
  )
}

function disposeScene(scene: THREE.Scene, renderer: THREE.WebGLRenderer, canvas: HTMLCanvasElement) {
  scene.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose()
      if (Array.isArray(obj.material)) {
        for (const m of obj.material) m.dispose()
      } else {
        obj.material.dispose()
      }
    }
  })
  renderer.dispose()
  if (canvas.parentNode) {
    canvas.parentNode.removeChild(canvas)
  }
}
