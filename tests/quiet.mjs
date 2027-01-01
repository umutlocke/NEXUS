/**
 * Keeps questions of the page off the screen. Electron shows them as native dialogs, even if the
 * window itself is hidden. Playwright still receives and answers every question.
 */
export const quiet = (app) =>
  app.evaluate(({ app, webContents }) => {
    const mute = (contents) => {
      contents.removeAllListeners('-run-dialog')
      contents.on('-run-dialog', () => {})
    }
    webContents.getAllWebContents().forEach(mute)
    app.on('web-contents-created', (_event, contents) => mute(contents))
  })
