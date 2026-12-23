import path from 'path';
import { RecursiveCharacterTextSplitter } from '@langchain/textsplitters';
import UploadedFile from '../models/UploadedFile.js';
import FileChunk from '../models/FileChunk.js';
import { getEmbeddings } from './embeddingService.js';
import { getLimits, getVectorSearchMode } from '../config/limits.js';

/**
 * An error whose message is safe to show to the end user (it describes the user's file,
 * not server internals). Anything else is reported with a generic message.
 */
export class UserFacingError extends Error {
  constructor(message) {
    super(message);
    this.name = 'UserFacingError';
  }
}

/**
 * Extract text from an uploaded file buffer, per page for PDFs (so citations can name the
 * page, RAG-04) and as a single page otherwise.
 * Throws user-facing errors on corrupted files or empty/scanned PDFs.
 *
 * @param {Buffer} buffer - File buffer from Multer
 * @param {string} fileName - Original filename
 * @param {string} [mimeType] - Mime type from request
 * @returns {Promise<Array<{ text: string, page: number|null }>>}
 */
export const extractPages = async (buffer, fileName, mimeType = '') => {
  if (!buffer || buffer.length === 0) {
    throw new UserFacingError('Uploaded file is empty (0 bytes).');
  }

  const ext = path.extname(fileName || '').toLowerCase();
  let extractedText = '';
  /** @type {Array<{ text: string, page: number|null }>|null} */
  let pages = null;

  if (ext === '.pdf' || mimeType === 'application/pdf') {
    try {
      const { PDFParse } = await import('pdf-parse');
      const parser = new PDFParse({ data: buffer });
      try {
        const result = await parser.getText();
        extractedText = result?.text || '';
        if (Array.isArray(result?.pages) && result.pages.length > 0) {
          pages = result.pages.map((p) => ({ text: String(p.text || ''), page: p.num ?? null }));
        }
      } finally {
        await parser.destroy?.().catch(() => {});
      }
    } catch (pdfErr) {
      console.error(`[PDF Extraction Error] ${fileName}:`, pdfErr);
      throw new UserFacingError(`Failed to parse PDF "${fileName}". The file may be password-protected or corrupted.`);
    }

    if (!extractedText || !extractedText.trim()) {
      throw new UserFacingError(
        `No extractable text found in "${fileName}". Scanned, image-only, or encrypted PDFs cannot be read without OCR.`
      );
    }
  } else if (
    ext === '.docx' ||
    mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    try {
      const mammothModule = await import('mammoth');
      const mammothFn = mammothModule.default?.extractRawText || mammothModule.extractRawText;
      const result = await mammothFn({ buffer });
      extractedText = result?.value || '';
    } catch (docxErr) {
      console.error(`[DOCX Extraction Error] ${fileName}:`, docxErr);
      throw new UserFacingError(`Failed to read Word document "${fileName}". The file appears to be corrupted.`);
    }

    if (!extractedText || !extractedText.trim()) {
      throw new UserFacingError(`No extractable text found in Word document "${fileName}".`);
    }
  } else if (
    ext === '.txt' ||
    ext === '.md' ||
    mimeType.startsWith('text/') ||
    mimeType === 'application/octet-stream'
  ) {
    try {
      extractedText = buffer.toString('utf-8');
    } catch (txtErr) {
      throw new UserFacingError(`Failed to decode text file "${fileName}". Ensure it is UTF-8 encoded.`);
    }

    if (!extractedText || !extractedText.trim()) {
      throw new UserFacingError(`Text file "${fileName}" is empty or contains no readable characters.`);
    }
  } else {
    throw new UserFacingError(`Unsupported file format "${ext}". Supported types are .pdf, .docx, .txt, .md.`);
  }

  if (pages && pages.some((p) => p.text.trim())) {
    return pages.filter((p) => p.text.trim()).map((p) => ({ text: p.text.trim(), page: p.page }));
  }
  return [{ text: extractedText.trim(), page: null }];
};

/**
 * Extract the whole document as one string.
 * @returns {Promise<string>}
 */
export const extractTextFromFile = async (buffer, fileName, mimeType = '') => {
  const pages = await extractPages(buffer, fileName, mimeType);
  return pages.map((p) => p.text).join('\n\n').trim();
};

/**
 * Split extracted document text into semantic chunks using LangChain text splitter.
 * @param {string} text - Extracted document text
 * @param {Object} [options]
 * @returns {Promise<string[]>}
 */
export const chunkDocumentText = async (text, options = {}) => {
  const chunkSize = options.chunkSize || 1200; // ~500-800 tokens
  const chunkOverlap = options.chunkOverlap || 200;

  const splitter = new RecursiveCharacterTextSplitter({
    chunkSize,
    chunkOverlap,
  });

  const docs = await splitter.createDocuments([text]);
  return docs.map((doc) => doc.pageContent.trim()).filter(Boolean);
};

const EMBED_BATCH_SIZE = 16;

const throwIfAborted = (signal) => {
  if (signal?.aborted) {
    const err = new Error('Ingestion cancelled');
    err.name = 'AbortError';
    throw err;
  }
};

/**
 * Chunk each page separately so every chunk knows its page.
 * @returns {Promise<Array<{ text: string, page: number|null }>>}
 */
export const chunkPages = async (pages) => {
  const out = [];
  for (const { text, page } of pages) {
    for (const chunk of await chunkDocumentText(text)) out.push({ text: chunk, page });
  }
  return out;
};

const enforceChunkLimits = async (fileRecord, newChunks) => {
  const limits = getLimits();
  if (limits.maxChunksPerUser) {
    const [row] = await UploadedFile.aggregate([
      { $match: { userId: fileRecord.userId, status: 'ready' } },
      { $group: { _id: null, total: { $sum: '$chunkCount' } } },
    ]);
    if ((row?.total || 0) + newChunks > limits.maxChunksPerUser) {
      throw new UserFacingError(
        'Document storage limit reached. Delete some uploaded files before adding more.'
      );
    }
  }
  if (getVectorSearchMode() === 'memory' && limits.maxChunksPerChat) {
    const inChat = await FileChunk.countDocuments({ chatId: fileRecord.chatId });
    if (inChat + newChunks > limits.maxChunksPerChat) {
      throw new UserFacingError(
        'This chat already holds as much document text as it can search. Start a new chat or remove a file.'
      );
    }
  }
};

/**
 * Pipeline: extract → chunk (per page) → check limits → embed in batches → store chunks →
 * mark the file ready. Stops between steps when `signal` aborts (file or chat deleted) and
 * removes anything it already stored for the file.
 *
 * @param {{ fileRecord: import('mongoose').Document, buffer: Buffer, signal?: AbortSignal }} params
 * @returns {Promise<{ chunkCount: number, status: string }>}
 */
export const processAndIndexFile = async ({ fileRecord, buffer, signal }) => {
  try {
    const pages = await extractPages(buffer, fileRecord.fileName, fileRecord.mimeType);
    throwIfAborted(signal);

    const chunks = await chunkPages(pages);
    if (chunks.length === 0) {
      throw new UserFacingError('Document produced no text chunks after splitting.');
    }
    await enforceChunkLimits(fileRecord, chunks.length);

    const allEmbeddings = [];
    for (let i = 0; i < chunks.length; i += EMBED_BATCH_SIZE) {
      throwIfAborted(signal);
      const batch = chunks.slice(i, i + EMBED_BATCH_SIZE).map((c) => c.text);
      allEmbeddings.push(...(await getEmbeddings(batch)));
    }
    throwIfAborted(signal);

    // The file (or its chat) may have been deleted while embedding: don't leave orphans.
    if (!(await UploadedFile.exists({ _id: fileRecord._id }))) {
      throwIfAborted({ aborted: true });
    }

    await FileChunk.insertMany(
      chunks.map((chunk, index) => ({
        fileId: fileRecord._id,
        chatId: fileRecord.chatId,
        text: chunk.text,
        embedding: allEmbeddings[index],
        chunkIndex: index,
        metadata: { fileName: fileRecord.fileName, pageNumber: chunk.page },
      }))
    );

    const updated = await UploadedFile.findOneAndUpdate(
      { _id: fileRecord._id },
      { $set: { status: 'ready', chunkCount: chunks.length, errorMessage: null } },
      { new: true }
    );
    if (!updated || signal?.aborted) {
      throwIfAborted({ aborted: true });
    }
    fileRecord.status = 'ready';
    fileRecord.chunkCount = chunks.length;
    fileRecord.errorMessage = null;

    console.log(
      `[RAG File Processor]: Indexed "${fileRecord.fileName}" into ${chunks.length} chunks for chat ${fileRecord.chatId}`
    );
    return { chunkCount: chunks.length, status: 'ready' };
  } catch (error) {
    const cancelled = error?.name === 'AbortError';
    if (!cancelled) console.error(`[RAG File Processor Error] ${fileRecord.fileName}:`, error);

    // Best-effort cleanup and status update. Failures here are logged but must never
    // replace the original error, which is what the caller needs to report.
    try {
      await FileChunk.deleteMany({ fileId: fileRecord._id });
    } catch (cleanupErr) {
      console.error(`[RAG File Processor Cleanup Error] ${fileRecord._id}:`, cleanupErr);
    }
    if (!cancelled) {
      try {
        fileRecord.status = 'failed';
        fileRecord.chunkCount = 0;
        fileRecord.errorMessage =
          error instanceof UserFacingError ? error.message : 'Failed to process document.';
        await fileRecord.save();
      } catch (saveErr) {
        console.error(`[RAG File Processor Status Error] ${fileRecord._id}:`, saveErr);
      }
    }
    throw error;
  }
};

export default {
  UserFacingError,
  extractPages,
  chunkPages,
  extractTextFromFile,
  chunkDocumentText,
  processAndIndexFile,
};
