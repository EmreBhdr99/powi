// Menü PDF'ini tarayıcıda sayfa sayfa JPEG'e çevirir (apps/panel/lib/data/menu_pdf_web.dart çağırır).
// pdf.js 6.5.438 (npm pdfjs-dist, legacy derleme, Apache-2.0); dosya sunucuya gönderilmez.
import { getDocument, GlobalWorkerOptions } from './pdf.min.mjs';

const here = (p) => new URL(p, import.meta.url).href;
GlobalWorkerOptions.workerSrc = here('pdf.worker.min.mjs');

const toJpeg = (canvas, quality) => new Promise((ok, no) =>
  canvas.toBlob((b) => (b ? ok(b) : no(new Error('blob'))), 'image/jpeg', quality));

export async function render(bytes, maxPages, maxBytes) {
  const task = getDocument({ data: bytes, standardFontDataUrl: here('standard_fonts/'), wasmUrl: here('wasm/') });
  try {
    const pdf = await task.promise;
    const pages = [];
    for (let n = 1; n <= Math.min(pdf.numPages, maxPages); n++) {
      const page = await pdf.getPage(n);
      const size = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: Math.min(2000 / size.width, 4000 / size.height) });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));
      // 'print': ekran karesine bağlı değil, kullanıcı başka sekmeye geçse de sürer.
      await page.render({ canvas, viewport, background: '#ffffff', intent: 'print' }).promise;
      let blob;
      for (const q of [0.85, 0.7, 0.5]) {
        blob = await toJpeg(canvas, q);
        if (blob.size <= maxBytes) break;
      }
      pages.push(new Uint8Array(await blob.arrayBuffer()));
      canvas.width = canvas.height = 0; // belleği hemen bırak
      page.cleanup();
    }
    return { pages, total: pdf.numPages, error: '' };
  } catch (e) {
    return { pages: [], total: 0, error: e?.name === 'PasswordException' ? 'password' : 'unreadable' };
  } finally {
    await task.destroy();
  }
}
