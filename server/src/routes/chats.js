import express from 'express';
import mongoose from 'mongoose';
import Chat from '../models/Chat.js';
import Message from '../models/Message.js';
import UploadedFile from '../models/UploadedFile.js';
import FileChunk from '../models/FileChunk.js';
import { authenticateToken } from '../middleware/auth.js';

const router = express.Router();

// Protect all chat routes with JWT auth
router.use(authenticateToken);

/**
 * POST /api/chats
 * Create a new chat thread for the authenticated user
 */
router.post('/', async (req, res) => {
  try {
    const { title } = req.body;
    const chat = await Chat.create({
      userId: req.userId,
      title: title?.trim() || 'New Chat',
    });

    return res.status(201).json({ chat });
  } catch (error) {
    console.error('[Create Chat Error]:', error);
    return res.status(500).json({ error: error.message || 'Failed to create chat' });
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
    console.error('[List Chats Error]:', error);
    return res.status(500).json({ error: error.message || 'Failed to list chats' });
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
    console.error('[Get Chat Error]:', error);
    return res.status(500).json({ error: error.message || 'Failed to fetch chat thread' });
  }
});

/**
 * DELETE /api/chats/:id
 * Delete a chat thread and cascade delete all its messages, files, and chunks
 */
router.delete('/:id', async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid chat ID format' });
    }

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
    console.error('[Delete Chat Error]:', error);
    return res.status(500).json({ error: error.message || 'Failed to delete chat thread' });
  }
});

/**
 * PATCH /api/chats/:id
 * Update chat metadata (title, projectId, isArchived)
 */
router.patch('/:id', async (req, res) => {
  try {
    const { title, projectId, isArchived, rawPrompt } = req.body;
    const updates = {};
    if (typeof title === 'string') updates.title = title.trim();
    if (projectId !== undefined) updates.projectId = projectId;
    if (typeof isArchived === 'boolean') updates.isArchived = isArchived;
    if (typeof rawPrompt === 'string') updates.rawPrompt = rawPrompt.trim();

    const chat = await Chat.findOneAndUpdate(
      { _id: req.params.id, userId: req.userId },
      { $set: updates },
      { new: true }
    );

    if (!chat) {
      return res.status(404).json({ error: 'Chat not found or unauthorized' });
    }

    return res.status(200).json({ chat });
  } catch (error) {
    console.error('[Update Chat Error]:', error);
    return res.status(500).json({ error: error.message || 'Failed to update chat' });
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
    console.error('[Duplicate Chat Error]:', error);
    return res.status(500).json({ error: error.message || 'Failed to duplicate chat thread' });
  }
});

export default router;
