/**
 * Waits for an answer from the app. Playwright's waitForFunction does not await asynchronous
 * conditions. A promise counts as true there, so it returns at once.
 */
export async function truly(page, check, arg) {
  for (let i = 0; i < 150; i++) {
    if (await page.evaluate(check, arg)) return
    await new Promise((r) => setTimeout(r, 100))
  }
  throw Error('Bedingung nicht erfüllt: ' + check)
}
