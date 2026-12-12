import express from 'express';
import { z } from 'zod';
import Chat from '../models/Chat.js';
import Message from '../models/Message.js';
import UploadedFile from '../models/UploadedFile.js';
import FileChunk from '../models/FileChunk.js';
import { authenticateToken } from '../middleware/auth.js';
import { sendServerError, validateObjectIdParam } from '../utils/http.js';
import {
  CHAT_TITLE_MAX_LENGTH,
  CHAT_RAW_PROMPT_MAX_LENGTH,
  CHAT_PROJECT_ID_MAX_LENGTH,
} from '../models/Chat.js';

const router = express.Router();

// Protect all chat routes with JWT auth
router.use(authenticateToken);

// Reject malformed ids with 400 before they reach Mongo
router.param('id', validateObjectIdParam('chat'));

const createChatSchema = z.object({
  title: z.string().trim().max(CHAT_TITLE_MAX_LENGTH).optional(),
});

const updateChatSchema = z.object({
  title: z.string().trim().max(CHAT_TITLE_MAX_LENGTH).optional(),
  projectId: z.string().trim().max(CHAT_PROJECT_ID_MAX_LENGTH).nullable().optional(),
  isArchived: z.boolean().optional(),
  rawPrompt: z.string().trim().max(CHAT_RAW_PROMPT_MAX_LENGTH).optional(),
});

const firstIssue = (result) => {
  const issue = result.error.issues[0];
  const field = issue?.path?.join('.');
  return field ? `Invalid ${field}: ${issue.message}` : 'Invalid request body';
};

/**
 * POST /api/chats
 * Create a new chat thread for the authenticated user
 */
router.post('/', async (req, res) => {
  try {
    const parsed = createChatSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({ error: firstIssue(parsed) });
    }
    const chat = await Chat.create({
      userId: req.userId,
      title: parsed.data.title || 'New Chat',
    });

    return res.status(201).json({ chat });
  } catch (error) {
    return sendServerError(res, 'Create Chat Error', error, 'Failed to create chat');
  }
});

/**
 * GET /api/chats
 * List all chats for the authenticated user ordered by recency
 */
router.get('/', async (req, res) => {
  try {
    const chats = await Chat.find({ userId: req.userId }).sort({ updatedAt: -1 });
    return res.status(200).json({ chats });
  } catch (error) {
    return sendServerError(res, 'List Chats Error', error, 'Failed to list chats');
  }
});

/**
 * GET /api/chats/:id
 * Fetch a single chat thread and all its messages in chronological order
 */
router.get('/:id', async (req, res) => {
  try {
    const chat = await Chat.findOne({ _id: req.params.id, userId: req.userId });
    if (!chat) {
      return res.status(404).json({ error: 'Chat not found or unauthorized' });
    }

    const messages = await Message.find({ chatId: chat._id }).sort({ createdAt: 1 });

    return res.status(200).json({
      chat,
      messages,
    });
  } catch (error) {
    return sendServerError(res, 'Get Chat Error', error, 'Failed to fetch chat thread');
  }
});

/**
 * DELETE /api/chats/:id
 * Delete a chat thread and cascade delete all its messages, files, and chunks
 */
router.delete('/:id', async (req, res) => {
  try {
    // Verify chat exists and belongs to the authenticated user before deletion
    const chat = await Chat.findOne({ _id: req.params.id, userId: req.userId });
    if (!chat) {
      return res.status(404).json({ error: 'Chat not found or unauthorized' });
    }

    // Cascade delete associated messages, uploaded files, and vector chunks first
    await Promise.all([
      Message.deleteMany({ chatId: chat._id }),
      UploadedFile.deleteMany({ chatId: chat._id, userId: req.userId }),
      FileChunk.deleteMany({ chatId: chat._id }),
    ]);

    // Finally delete the parent chat thread
    await Chat.deleteOne({ _id: chat._id });

    return res.status(200).json({
      message: 'Chat and associated messages, files, and chunks deleted successfully',
      chatId: chat._id,
    });
  } catch (error) {
    return sendServerError(res, 'Delete Chat Error', error, 'Failed to delete chat thread');
  }
});

/**
 * PATCH /api/chats/:id
 * Update chat metadata (title, projectId, isArchived)
 */
router.patch('/:id', async (req, res) => {
  try {
    const parsed = updateChatSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({ error: firstIssue(parsed) });
    }
    const { title, projectId, isArchived, rawPrompt } = parsed.data;
    const updates = {};
    if (title !== undefined) updates.title = title || 'New Chat';
    if (projectId !== undefined) updates.projectId = projectId || null;
    if (isArchived !== undefined) updates.isArchived = isArchived;
    if (rawPrompt !== undefined) updates.rawPrompt = rawPrompt;

    const chat = await Chat.findOneAndUpdate(
      { _id: req.params.id, userId: req.userId },
      { $set: updates },
      { new: true, runValidators: true }
    );

    if (!chat) {
      return res.status(404).json({ error: 'Chat not found or unauthorized' });
    }

    return res.status(200).json({ chat });
  } catch (error) {
    return sendServerError(res, 'Update Chat Error', error, 'Failed to update chat');
  }
});

/**
 * POST /api/chats/:id/duplicate
 * Duplicate a chat thread and all its messages
 */
router.post('/:id/duplicate', async (req, res) => {
  try {
    const originalChat = await Chat.findOne({ _id: req.params.id, userId: req.userId });
    if (!originalChat) {
      return res.status(404).json({ error: 'Original chat not found or unauthorized' });
    }

    const duplicatedChat = await Chat.create({
      userId: req.userId,
      title: `${originalChat.title} (Copy)`,
      rawPrompt: originalChat.rawPrompt || '',
      projectId: originalChat.projectId || null,
      isArchived: false,
    });

    // Copy associated messages
    const originalMessages = await Message.find({ chatId: originalChat._id }).sort({ createdAt: 1 });
    if (originalMessages.length > 0) {
      const clonedMessages = originalMessages.map((msg) => ({
        chatId: duplicatedChat._id,
        role: msg.role,
        content: msg.content,
        usedSearch: msg.usedSearch || false,
        sources: msg.sources || [],
      }));
      await Message.insertMany(clonedMessages);
    }

    return res.status(201).json({ chat: duplicatedChat });
  } catch (error) {
    return sendServerError(res, 'Duplicate Chat Error', error, 'Failed to duplicate chat thread');
  }
});

export default router;
