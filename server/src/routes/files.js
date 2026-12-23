import express from 'express';
import multer from 'multer';
import path from 'path';
import authenticateToken from '../middleware/auth.js';
import Chat from '../models/Chat.js';
import UploadedFile from '../models/UploadedFile.js';
import FileChunk from '../models/FileChunk.js';
import { UserFacingError } from '../services/fileProcessingService.js';
import { getLimits } from '../config/limits.js';
import { consumeDailyQuota } from '../services/usageService.js';
import { decodeOriginalName, sanitizeFileName } from '../utils/fileName.js';
import { sendServerError, validateObjectIdParam } from '../utils/http.js';

// Allowed file extensions and the MIME type we record for each (never trust the client's).
const MIME_BY_EXTENSION = {
  '.pdf': 'application/pdf',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.txt': 'text/plain',
  '.md': 'text/markdown',
};
const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024; // 15MB limit

const PDF_MAGIC = Buffer.from('%PDF-');
const ZIP_MAGIC = Buffer.from([0x50, 0x4b, 0x03, 0x04]);

/**
 * Check the file's leading bytes match its extension.
 * PDF: "%PDF-" within the first 1KB (the spec tolerates leading junk).
 * DOCX: a ZIP local-file header. TXT/MD: no NUL bytes in the first 8KB (i.e. not binary).
 */
export const contentMatchesExtension = (buffer, ext) => {
  if (!buffer || buffer.length === 0) return true; // emptiness is reported by the extractor
  switch (ext) {
    case '.pdf':
      return buffer.subarray(0, 1024).includes(PDF_MAGIC);
    case '.docx':
      return buffer.length >= 4 && buffer.subarray(0, 4).equals(ZIP_MAGIC);
    case '.txt':
    case '.md':
      return !buffer.subarray(0, 8192).includes(0);
    default:
      return false;
  }
};

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 1,
    fields: 5,
    parts: 6,
    fieldNameSize: 100,
    fieldSize: 1024,
    headerPairs: 50,
  },
  fileFilter: (req, file, cb) => {
    file.originalname = decodeOriginalName(file.originalname);
    const ext = path.extname(file.originalname).toLowerCase();
    if (Object.hasOwn(MIME_BY_EXTENSION, ext)) {
      cb(null, true);
    } else {
      cb(
        new UserFacingError(
          'Invalid file type. Only PDF (.pdf), Word (.docx), Plain Text (.txt), and Markdown (.md) are supported.'
        )
      );
    }
  },
});

const MULTER_ERROR_MESSAGES = {
  LIMIT_FILE_SIZE: 'File exceeds maximum allowed size of 15MB. Please upload a smaller document.',
  LIMIT_FILE_COUNT: 'Only one file can be uploaded at a time.',
  LIMIT_UNEXPECTED_FILE: 'Upload the document in the "file" form field.',
};

/**
 * @param {{
 *   uploadLimiter?: import('express').RequestHandler,
 *   ingestion: import('../services/ingestionQueue.js').IngestionQueue,
 * }} options
 */
export const createFileRoutes = ({ uploadLimiter, ingestion }) => {
  const router = express.Router({ mergeParams: true });
  const limitUploads = uploadLimiter || ((req, res, next) => next());

  router.param('chatId', validateObjectIdParam('chat'));
  router.param('fileId', validateObjectIdParam('file'));

  /**
   * POST /api/chats/:chatId/files
   * Accept a document for a chat and index it in the background (RAG-02).
   * Responds 202 with the file in `processing`; the result arrives as `file:status`.
   */
  router.post(
    '/:chatId/files',
    authenticateToken,
    limitUploads,
    (req, res, next) => {
      upload.single('file')(req, res, (err) => {
        if (err instanceof multer.MulterError) {
          return res
            .status(400)
            .json({ error: MULTER_ERROR_MESSAGES[err.code] || 'Invalid upload request.' });
        } else if (err instanceof UserFacingError) {
          return res.status(400).json({ error: err.message });
        } else if (err) {
          console.error('[Upload Parse Error]:', err);
          return res.status(400).json({ error: 'Invalid upload request.' });
        }
        next();
      });
    },
    async (req, res) => {
      const { chatId } = req.params;

      try {
        if (!req.file) {
          return res.status(400).json({ error: 'No file was provided in the upload request.' });
        }

        const ext = path.extname(req.file.originalname).toLowerCase();
        if (!contentMatchesExtension(req.file.buffer, ext)) {
          return res
            .status(400)
            .json({ error: `File content does not match its ${ext} extension.` });
        }

        // Verify chat exists and belongs to requesting user
        const chat = await Chat.findOne({ _id: chatId, userId: req.userId });
        if (!chat) {
          return res.status(404).json({ error: 'Chat not found or access denied.' });
        }

        const { maxFilesPerChat } = getLimits();
        if (maxFilesPerChat && (await UploadedFile.countDocuments({ chatId: chat._id })) >= maxFilesPerChat) {
          return res
            .status(409)
            .json({ error: `A chat can hold at most ${maxFilesPerChat} files. Remove one to upload another.` });
        }

        if (!(await consumeDailyQuota(req.userId, 'upload'))) {
          return res
            .status(429)
            .json({ error: 'Daily upload limit reached. Please try again tomorrow.' });
        }

        const fileRecord = await UploadedFile.create({
          chatId: chat._id,
          userId: req.userId,
          fileName: sanitizeFileName(req.file.originalname, ext),
          mimeType: MIME_BY_EXTENSION[ext],
          fileSize: req.file.size,
          status: 'processing',
        });

        ingestion.enqueue({ fileRecord, buffer: req.file.buffer });

        return res.status(202).json({
          message: `Processing "${fileRecord.fileName}".`,
          file: fileRecord,
        });
      } catch (error) {
        return sendServerError(res, 'Upload Route Error', error, 'Server error during file upload.');
      }
    }
  );

  /**
   * GET /api/chats/:chatId/files
   * List all files uploaded to this chat
   */
  router.get('/:chatId/files', authenticateToken, async (req, res) => {
    const { chatId } = req.params;

    try {
      const chat = await Chat.findOne({ _id: chatId, userId: req.userId });
      if (!chat) {
        return res.status(404).json({ error: 'Chat not found or access denied.' });
      }

      const files = await UploadedFile.find({ chatId: chat._id }).sort({ createdAt: -1 }).lean();

      return res.json({ files });
    } catch (error) {
      return sendServerError(res, 'Get Files Route Error', error, 'Failed to retrieve uploaded files.');
    }
  });

  /**
   * DELETE /api/chats/:chatId/files/:fileId
   * Remove an uploaded file and its corresponding vector chunks
   */
  router.delete('/:chatId/files/:fileId', authenticateToken, async (req, res) => {
    const { chatId, fileId } = req.params;

    try {
      const chat = await Chat.findOne({ _id: chatId, userId: req.userId });
      if (!chat) {
        return res.status(404).json({ error: 'Chat not found or access denied.' });
      }

      const file = await UploadedFile.findOne({ _id: fileId, chatId: chat._id });
      if (!file) {
        return res.status(404).json({ error: 'File not found.' });
      }

      // Stop ingestion first so no chunks are written after the delete, then remove everything.
      ingestion.cancelFile(file._id);
      await UploadedFile.deleteOne({ _id: file._id });
      await FileChunk.deleteMany({ fileId: file._id, chatId: chat._id });

      return res.json({ message: `File "${file.fileName}" and its chunks were deleted.` });
    } catch (error) {
      return sendServerError(res, 'Delete File Route Error', error, 'Failed to delete file.');
    }
  });

  return router;
};

export default createFileRoutes;
