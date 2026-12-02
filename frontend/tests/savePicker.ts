import type { BrowserContext } from '@playwright/test'

// Headless Chrome cannot interact with the operating system's Save As dialog.
export const installTestSavePicker = (context: BrowserContext) => context.addInitScript(() => {
  Object.defineProperty(window, 'showSaveFilePicker', {
    configurable: true,
    value: async ({ suggestedName }: { suggestedName: string }) => ({
      name: suggestedName,
      createWritable: async () => {
        let buffer: Blob | undefined
        return {
          write: async (blob: Blob) => { buffer = blob },
          close: async () => {
            if (!buffer) throw new Error('Export did not write any data.')
            const url = URL.createObjectURL(buffer)
            const link = document.createElement('a')
            link.href = url
            link.download = suggestedName
            link.click()
            window.setTimeout(() => URL.revokeObjectURL(url), 30_000)
          },
          abort: async () => {},
        }
      },
    }),
  })
})
