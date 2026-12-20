import { createWorker, OEM } from 'tesseract.js'
import workerPath from 'tesseract.js/dist/worker.min.js?url'
import corePath from 'tesseract.js-core/tesseract-core-lstm.wasm.js?url'

const langPath = new URL('/ocr/tessdata-fast-4.1.0', self.location.origin).href

async function startOcr() {
  return new Promise<Awaited<ReturnType<typeof createWorker>>>((resolve, reject) => {
    void createWorker('ita+eng', OEM.LSTM_ONLY, { langPath, workerPath, corePath, workerBlobURL: false, cacheMethod: 'none', errorHandler: reject })
      .then(resolve, reject)
  })
}

let engine: ReturnType<typeof startOcr> | undefined

// Il chiamante può terminare questo worker anche mentre Tesseract sta inizializzando il proprio.
self.addEventListener('message', async ({ data }: MessageEvent<Blob>) => {
  try {
    const worker = await (engine ??= startOcr())
    const result = await worker.recognize(new Uint8Array(await data.arrayBuffer()))
    self.postMessage({ text: result.data.text })
  } catch {
    self.postMessage({ failed: true })
  }
})
