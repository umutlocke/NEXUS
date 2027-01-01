import Sigma from 'sigma'
import Graph from 'graphology'
import force from 'graphology-layout-forceatlas2'
import { palette, type Point, type Fact } from '../shared/graph'
import type { Scene } from '../shared/network'

type Hooks = {
  choose: (id: string, multi: boolean) => void
  edge: (id: string) => void
  open: (id: string) => void
  pin: (id: string, value: boolean) => void
  menu: (id: string, x: number, y: number) => void
}
export function tint(p: Point, scene: Scene) {
  if (scene.errors.has(p.id)) return '#ff667f'
  if (scene.waiting.has(p.id)) return '#f4c652'
  if (p.state === 'Abgeschlossen') return '#50ec8a'
  if (['inactive', 'archived'].includes(p.state ?? '')) return '#526075'
  return palette[p.kind]
}
export class NetworkMap {
  private graph = new Graph()
  private sigma: Sigma
  private drag = ''
  private saved = new Map<string, { x: number; y: number }>()
  private selected = new Set<string>()
  private themeChanges: MutationObserver
  private dots: HTMLCanvasElement
  private frame = 0
  private pulses: { from: string; to: string; start: number }[] = []
  private live: string[] = []
  paused = false
  constructor(
    private host: HTMLElement,
    h: Hooks,
  ) {
    const theme = getComputedStyle(host)
    let ink = theme.getPropertyValue('--ink').trim()
    let paper = theme.getPropertyValue('--bg').trim()
    const r = (this.sigma = new Sigma(this.graph, host, {
      allowInvalidContainer: true,
      enableEdgeEvents: true,
      stagePadding: 70,
      labelFont: 'Segoe UI',
      labelSize: 13,
      defaultDrawNodeLabel: (ctx, d) => {
        if (!d.label) return
        ctx.save()
        ctx.font = '500 13px Segoe UI, sans-serif'
        ctx.lineWidth = 4
        ctx.lineJoin = 'round'
        ctx.strokeStyle = paper
        ctx.fillStyle = ink
        const width = ctx.measureText(d.label).width
        let x = d.x + d.size + 4
        const right = host.clientWidth - 6
        if (right > 0 && x + width > right) {
          const left = d.x - d.size - 4 - width
          if (left >= 6) x = left
        }
        const y = host.clientHeight > 0 ? Math.min(d.y + 4, host.clientHeight - 4) : d.y + 4
        ctx.strokeText(d.label, x, y)
        ctx.fillText(d.label, x, y)
        ctx.restore()
      },
      labelWeight: '500',
      labelColor: { color: '#e4e9ff' },
      labelRenderedSizeThreshold: 6,
      minCameraRatio: 0.03,
      maxCameraRatio: 8,
      hideLabelsOnMove: true,
      nodeReducer: (id, d) =>
        this.selected.has(id) ? { ...d, highlighted: true, forceLabel: true, color: ink } : d,
    }))
    this.themeChanges = new MutationObserver(() => {
      ink = theme.getPropertyValue('--ink').trim()
      paper = theme.getPropertyValue('--bg').trim()
      r.refresh()
    })
    const shell = host.closest('.shell')
    if (shell) this.themeChanges.observe(shell, { attributes: true, attributeFilter: ['class'] })
    this.dots = document.createElement('canvas')
    this.dots.className = 'pulses'
    host.append(this.dots)
    r.on('clickNode', ({ node, event }) =>
      h.choose(
        node,
        'shiftKey' in event.original && (event.original.shiftKey || event.original.ctrlKey),
      ),
    )
    r.on('doubleClickNode', ({ node, preventSigmaDefault }) => {
      preventSigmaDefault()
      h.open(node)
    })
    r.on('rightClickNode', ({ node, event, preventSigmaDefault }) => {
      preventSigmaDefault()
      event.original.preventDefault()
      h.menu(node, event.x, event.y)
    })
    r.on('clickStage', () => h.choose('', false))
    r.on('clickEdge', ({ edge }) => h.edge(edge))
    r.on('downNode', ({ node }) => {
      this.drag = node
      r.getCamera().disable()
    })
    r.on('moveBody', ({ event, preventSigmaDefault }) => {
      if (!this.drag || !this.graph.hasNode(this.drag)) return
      preventSigmaDefault()
      if (!r.getCustomBBox()) r.setCustomBBox(r.getBBox())
      const xy = r.viewportToGraph(event)
      this.graph.mergeNodeAttributes(this.drag, xy)
      this.saved.set(this.drag, xy)
      h.pin(this.drag, true)
    })
    window.addEventListener('mouseup', this.release)
    window.addEventListener('blur', this.release)
    window.addEventListener('resize', this.resizeListener)
  }
  private release = () => {
    this.drag = ''
    this.sigma.getCamera().enable()
  }
  private resizeListener = () => this.animate()
  dispose() {
    window.removeEventListener('mouseup', this.release)
    window.removeEventListener('blur', this.release)
    window.removeEventListener('resize', this.resizeListener)
    cancelAnimationFrame(this.frame)
    this.themeChanges.disconnect()
    this.dots.remove()
    this.sigma.kill()
  }
  update(scene: Scene, pins: Set<string>) {
    const g = this.graph
    const layout =
      g.order !== scene.points.length ||
      g.size !== scene.edges.length ||
      scene.points.some((p) => !g.hasNode(p.id)) ||
      scene.edges.some((e) => !g.hasEdge(e.id))
    if (layout) this.sigma.setCustomBBox(null)
    g.clear()
    scene.points.forEach((p, i) => {
      const a = 2.39996 * i,
        r = Math.sqrt(i + 1) * 25
      g.addNode(p.id, {
        ...(this.saved.get(p.id) ?? { x: r * Math.cos(a), y: r * Math.sin(a) }),
        fixed: pins.has(p.id),
        label: p.name.length > 32 ? p.name.slice(0, 30) + '…' : p.name,
        size: 7,
        color: tint(p, scene),
      })
    })
    for (const b of scene.edges)
      g.addEdgeWithKey(b.id, b.source, b.target, {
        color: b.items.some((x) => x.at) ? '#536692' : '#384461',
        weight: Math.log2(b.weight + 1),
        size: 1 + Math.min(4, Math.log2(b.weight) * 0.65),
      })
    g.forEachNode((id) =>
      g.setNodeAttribute(id, 'size', Math.min(20, 7 + 2 * Math.log2(1 + g.degree(id)))),
    )
    if (layout && g.order > 1)
      force.assign(g, {
        iterations: g.order > 300 ? 12 : 65,
        settings: {
          ...force.inferSettings(g),
          barnesHutOptimize: g.order > 150,
          adjustSizes: true,
          scalingRatio: 12,
          gravity: 1,
        },
      })
    g.forEachNode((id, p) => this.saved.set(id, { x: p.x, y: p.y }))
    this.live = [...scene.active]
    this.sigma.refresh()
    this.animate()
  }
  select(ids: string[]) {
    this.selected = new Set(ids)
    this.sigma.refresh()
  }
  focus(id: string) {
    const p = this.sigma.getNodeDisplayData(id)
    if (p) void this.sigma.getCamera().animate({ x: p.x, y: p.y, ratio: 0.55 }, { duration: 250 })
  }
  zoom(v: number) {
    const c = this.sigma.getCamera()
    if (v > 0) void c.animatedZoom()
    else if (v < 0) void c.animatedUnzoom()
    else void c.animatedReset()
  }
  pulse(items: Fact[]) {
    if (this.paused) return
    const start = performance.now()
    this.pulses.push(...items.slice(-24).map((f) => ({ from: f.from.id, to: f.to.id, start })))
    this.animate()
  }
  pause(value: boolean) {
    this.paused = value
    if (value) this.pulses = []
    this.animate()
  }
  private animate = () => {
    cancelAnimationFrame(this.frame)
    const c = this.dots,
      ctx = c.getContext('2d')!
    const ratio = window.devicePixelRatio || 1
    const w = this.host.clientWidth,
      h = this.host.clientHeight
    const pw = Math.max(1, Math.floor(w * ratio)),
      ph = Math.max(1, Math.floor(h * ratio))
    if (w > 0 && h > 0 && (c.width !== pw || c.height !== ph)) {
      c.width = pw
      c.height = ph
    }
    const sx = w > 0 ? c.width / w : 1,
      sy = h > 0 ? c.height / h : 1
    ctx.setTransform(sx, 0, 0, sy, 0, 0)
    ctx.clearRect(0, 0, w, h)
    if (this.paused) return
    const xy = (id: string) => {
      const d = this.sigma.getNodeDisplayData(id)
      return d && this.sigma.framedGraphToViewport(d)
    }
    const now = performance.now()
    this.pulses = this.pulses.filter((p) => now - p.start < 1400)
    ctx.shadowBlur = 10
    ctx.shadowColor = '#65d9ff'
    for (const p of this.pulses) {
      const a = xy(p.from),
        b = xy(p.to),
        s = (now - p.start) / 1400
      if (a && b) {
        ctx.beginPath()
        ctx.fillStyle = '#b8f5ff'
        ctx.arc(a.x + (b.x - a.x) * s, a.y + (b.y - a.y) * s, 4, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    for (const id of this.live) {
      const a = xy(id)
      if (a) {
        ctx.beginPath()
        ctx.strokeStyle = '#6be5ff'
        ctx.arc(a.x, a.y, 21 + 4 * Math.sin(now / 350), 0, Math.PI * 2)
        ctx.stroke()
      }
    }
    if (this.pulses.length || this.live.length) this.frame = requestAnimationFrame(this.animate)
  }
  image() {
    this.sigma.refresh()
    const { clientWidth: w, clientHeight: h } = this.host
    const nodes = this.host.querySelector<HTMLCanvasElement>('canvas.sigma-nodes')
    const ratio = window.devicePixelRatio || 1
    const width = nodes?.width || Math.max(1, Math.floor(w * ratio))
    const height = nodes?.height || Math.max(1, Math.floor(h * ratio))
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = getComputedStyle(this.host).getPropertyValue('--bg').trim()
    ctx.fillRect(0, 0, width, height)
    for (const layer of this.host.querySelectorAll('canvas'))
      if (layer.width && layer.height) ctx.drawImage(layer, 0, 0, width, height)
    return canvas.toDataURL('image/png')
  }
}
