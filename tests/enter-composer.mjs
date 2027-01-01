// Older upgrade packages and restored sessions may already show the editor.
export async function enterComposer(page) {
  await page.locator('header').first().waitFor()
  const start = page.locator('.landing')
  if (await start.isVisible()) await start.getByText('Auftrag erstellen', { exact: true }).click()
}
