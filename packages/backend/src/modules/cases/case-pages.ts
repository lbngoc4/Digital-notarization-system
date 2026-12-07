import { createHash } from 'crypto';
import { PDFDocument } from 'pdf-lib';

const sha = (b: Uint8Array) => '0x' + createHash('sha256').update(b).digest('hex');

const isPng = (b: Buffer) => b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
const isJpeg = (b: Buffer) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
const isPdf = (b: Buffer) => b.subarray(0, 5).toString('latin1') === '%PDF-';

/**
 * The pages of a document, each as a hash. A PDF is cut into single-page PDFs by the server (the hash is of that
 * re-serialized page, fixed when the document is stored); an image is one page. Anything else cannot be signed
 * page by page. The party signs the LIST of these hashes, so each page is individually committed to.
 */
export async function pageHashesOf(doc: Buffer): Promise<string[]> {
  if (isPng(doc) || isJpeg(doc)) return [sha(doc)];
  if (!isPdf(doc)) throw new Error('A document signed page by page must be a PDF or an image');
  const src = await PDFDocument.load(doc, { ignoreEncryption: false, updateMetadata: false });
  const n = src.getPageCount();
  if (n < 1 || n > 200) throw new Error('A document signed page by page needs between 1 and 200 pages');
  const hashes: string[] = [];
  for (let i = 0; i < n; i++) {
    const page = await PDFDocument.create();
    page.setCreationDate(new Date(0));
    page.setModificationDate(new Date(0));
    const [copied] = await page.copyPages(src, [i]);
    page.addPage(copied);
    hashes.push(sha(await page.save({ useObjectStreams: false })));
  }
  return hashes;
}
