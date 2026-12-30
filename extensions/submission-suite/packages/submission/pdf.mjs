// Browser consumers supply a configured reader. The SDK never selects a CDN or
// changes a global worker URL. The Node entry point loads a local PDF.js build.
export function readPdf() {
  throw new Error('Supply a PDF reader or use @pagesignal/submission/node.');
}

export function createPdfReader(pdfjs) {
  return async bytes => {
    if (!(bytes instanceof Uint8Array) || !bytes.length || bytes.length > 5 * 1024 * 1024) {
      throw new Error('Choose a nonempty PDF up to 5 MiB.');
    }
    const task = pdfjs.getDocument({
      data: new Uint8Array(bytes), isEvalSupported: false, useSystemFonts: false,
      disableFontFace: true, stopAtErrors: true, disableAutoFetch: true
    });
    let timer;
    async function pages() {
      const document = await task.promise;
      if (document.numPages > 10) throw new Error('Maximum 10 pages.');
      let count = 0;
      const result = [];
      for (let i = 1; i <= document.numPages; i++) {
        const page = await document.getPage(i);
        const lines = [];
        let line = '';
        try {
          const content = await page.getTextContent();
          for (const item of content.items) {
            if (typeof item.str !== 'string') continue;
            count += item.str.length + 1;
            if (count > 100000) throw new Error('PDF text limit exceeded.');
            line += item.str;
            if (item.hasEOL) { lines.push(line); line = ''; }
            else line += ' ';
          }
          if (line.trim()) lines.push(line);
          if (!lines.some(value => value.trim())) throw new Error('Page needs a text layer.');
          result.push(lines);
        } finally { page.cleanup(); }
      }
      return result;
    }
    try {
      return await Promise.race([pages(), new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('PDF processing timed out.')), 20000);
      })]);
    } finally {
      clearTimeout(timer);
      await task.destroy().catch(() => {});
    }
  };
}
