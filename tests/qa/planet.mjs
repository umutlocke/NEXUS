// QA04: new start page (planet animation) from branch codex/n05-startseite.
// The branch is exported read-only to NEXUS_QA_APP (see documentation) and never changed.
// Active vs paused CSS animation, measured in the real Electron window.
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import {
  launch,
  waitReady,
  wait,
  sampleWindow,
  pageMetrics,
  frameRate,
  snapshotTree,
  temporary,
  writeResult,
  round,
  stats,
  repoRoot,
} from './lib.mjs'

const appDir = process.env.NEXUS_QA_APP || ''
if (!appDir || !existsSync(join(appDir, 'dist/core/main.js'))) {
  throw Error(
    'NEXUS_QA_APP muss auf eine gebaute, schreibgeschützte Ausgabe von codex/n05-startseite zeigen.',
  )
}
const WINDOW_MS = Number(process.env.NEXUS_QA_WINDOW_MS || 15000)
const INTERVAL_MS = Number(process.env.NEXUS_QA_INTERVAL_MS || 1000)
const temp = temporary('planet')
const report = {
  environment: {
    platform: process.platform,
    arch: process.arch,
    node: process.version,
    cores: (await import('node:os')).cpus().length,
    gpuDevicePresent: existsSync('/dev/dri'),
  },
  branchCommit: process.env.NEXUS_QA_BRANCH_COMMIT || '',
  branch: 'codex/n05-startseite',
  windowMs: WINDOW_MS,
  intervalMs: INTERVAL_MS,
  phases: {},
}

const { app, page, errors, pid } = await launch({
  appDir,
  host: false,
  profile: temp.dir,
})
try {
  await waitReady(page)
  // The landing page is the default view on this branch.
  await page.locator('.landing .welcome').waitFor({ state: 'visible', timeout: 30000 })
  await page.locator('.landing .binaryGlobe').waitFor({ state: 'attached', timeout: 30000 })
  await wait(2500)
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Performance.enable')

  const gpu = await app.evaluate(({ app }) => app.getGPUFeatureStatus())
  report.gpuFeatureStatus = gpu

  report.structure = await page.evaluate(() => {
    const globe = document.querySelector('.binaryGlobe')
    const paths = Array.from(document.querySelectorAll('.binaryGlobe textPath'))
    const stars = Array.from(document.querySelectorAll('.orbitStar'))
    const welcome = document.querySelector('.welcome')
    const css = (el) => {
      if (!el) return null
      const s = getComputedStyle(el)
      return {
        animationName: s.animationName,
        animationDuration: s.animationDuration,
        animationPlayState: s.animationPlayState,
        filter: s.filter,
        offsetPath: s.offsetPath,
        transformOrigin: s.transformOrigin,
        willChange: s.willChange,
      }
    }
    return {
      pausedAttribute: welcome?.getAttribute('data-paused'),
      glyphRows: paths.length,
      glyphCharacters: paths.reduce((n, p) => n + (p.textContent?.length ?? 0), 0),
      orbitStars: stars.length,
      nearStars: stars.filter((s) => s.classList.contains('near')).length,
      farStars: stars.filter((s) => s.classList.contains('far')).length,
      binaryGlobe: css(globe),
      orbitStar: css(stars[0]),
      reducedMotionCss: Array.from(document.styleSheets)
        .flatMap((sheet) => {
          try {
            return Array.from(sheet.cssRules)
          } catch {
            return []
          }
        })
        .some((rule) => String(rule.conditionText || '').includes('prefers-reduced-motion')),
      htmlNodes: document.querySelectorAll('*').length,
      svgNodes: document.querySelectorAll('svg *').length,
    }
  })

  const windowInfo = () =>
    app.evaluate(({ BrowserWindow }) => {
      const [win] = BrowserWindow.getAllWindows()
      return { visible: win.isVisible(), minimized: win.isMinimized(), focused: win.isFocused() }
    })
  const capture = async (name) => {
    const before = await pageMetrics(page, cdp)
    const measurement = await sampleWindow(pid, WINDOW_MS, { interval: INTERVAL_MS })
    const after = await pageMetrics(page, cdp)
    const fps = await frameRate(page, 2000)
    const tree = snapshotTree(pid)
    const css = await page.evaluate(() => {
      const s = getComputedStyle(document.querySelector('.binaryGlobe'))
      const star = getComputedStyle(document.querySelector('.orbitStar'))
      return {
        pausedAttribute: document.querySelector('.welcome')?.getAttribute('data-paused'),
        globePlayState: s.animationPlayState,
        starPlayState: star.animationPlayState,
        visibility: document.visibilityState,
      }
    })
    const measurementSummary = measurement.summary
    report.phases[name] = {
      window: await windowInfo(),
      css,
      measurement: measurementSummary,
      rendererBefore: before,
      rendererAfter: after,
      fps,
      processRoles: Object.fromEntries(
        Object.entries(tree.roles).map(([role, r]) => [
          role,
          {
            rssMiB: round(r.rssKb / 1024, 1),
            pssMiB: round(r.pssKb / 1024, 1),
            threads: r.threads,
            fds: r.fds,
          },
        ]),
      ),
      errors: [...errors],
    }
    console.log(
      name,
      JSON.stringify({
        css,
        cpuPercent: measurementSummary.cpuPercent,
        pssMiB: measurementSummary.pssMiB,
        rssMiB: measurementSummary.rssMiB,
        roles: measurementSummary.roles,
        heap: after.jsHeapMiB,
        nodes: after.nodes,
        listeners: after.listeners,
        fps: fps.fps,
      }),
    )
  }

  await capture('active1')

  await page.locator('.orbitToggle').click()
  await page.waitForFunction(
    () => document.querySelector('.welcome')?.getAttribute('data-paused') === 'true',
  )
  await wait(1000)
  await capture('paused')

  await page.locator('.orbitToggle').click()
  await page.waitForFunction(
    () => document.querySelector('.welcome')?.getAttribute('data-paused') === 'false',
  )
  await wait(1000)
  await capture('active2')

  report.comparison = {
    activeCpuMedian: stats([
      report.phases.active1.measurement.cpuPercent.median,
      report.phases.active2.measurement.cpuPercent.median,
    ]).median,
    pausedCpuMedian: report.phases.paused.measurement.cpuPercent.median,
    activePssMedian: stats([
      report.phases.active1.measurement.pssMiB.median,
      report.phases.active2.measurement.pssMiB.median,
    ]).median,
    pausedPssMedian: report.phases.paused.measurement.pssMiB.median,
  }
  if (errors.length) throw Error('Seitenfehler: ' + errors.join(' | '))
  writeResult('NEXUS_QA_OUT', report)
  console.log('QA04 planet done')
} finally {
  await app.close().catch(() => {})
  await temp.remove()
}
