import type { Page } from '@playwright/test'

export async function openPanel(page: Page, title: string) {
  const summary = page.locator('summary').filter({ hasText: new RegExp('^' + title + '$') })
  if (!await summary.evaluate((element) => (element.parentElement as HTMLDetailsElement).open)) {
    await summary.click()
  }
}
