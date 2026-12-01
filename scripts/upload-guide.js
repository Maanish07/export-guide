import { put } from '@vercel/blob';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const file = process.argv[2];
if (!file) throw new Error('Usage: npm run upload:guide -- /path/to/your-guide.pdf');
if (path.extname(file).toLowerCase() !== '.pdf') throw new Error('The guide file must have a .pdf extension.');

const pathname = 'product/indian-product-export-guide.pdf';
const blob = await put(pathname, await readFile(file), {
  access: 'private',
  addRandomSuffix: false,
  allowOverwrite: true,
  contentType: 'application/pdf',
});

console.log(`Uploaded private PDF. Set BLOB_PDF_PATH=${blob.pathname} in Vercel.`);
