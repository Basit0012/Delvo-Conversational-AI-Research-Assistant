import mongoose from 'mongoose';

export const CHAT_TITLE_MAX_LENGTH = 100;
export const CHAT_RAW_PROMPT_MAX_LENGTH = 10000;
export const CHAT_PROJECT_ID_MAX_LENGTH = 100;
// Titles that mean "not titled yet": the server replaces them on the first message.
export const PLACEHOLDER_TITLES = ['New Chat', 'New Research Chat', ''];

const chatSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User ID is required'],
    },
    title: {
      type: String,
      default: 'New Chat',
      trim: true,
      maxlength: [CHAT_TITLE_MAX_LENGTH, `Title cannot exceed ${CHAT_TITLE_MAX_LENGTH} characters`],
    },
    rawPrompt: {
      type: String,
      default: '',
      trim: true,
      maxlength: [
        CHAT_RAW_PROMPT_MAX_LENGTH,
        `Prompt cannot exceed ${CHAT_RAW_PROMPT_MAX_LENGTH} characters`,
      ],
    },
    projectId: {
      type: String,
      default: null,
      trim: true,
      maxlength: [
        CHAT_PROJECT_ID_MAX_LENGTH,
        `Project ID cannot exceed ${CHAT_PROJECT_ID_MAX_LENGTH} characters`,
      ],
      index: true,
    },
    isArchived: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

// Index on userId and updatedAt for quick retrieval of user's chats ordered by recency.
// It also serves userId-only lookups, so userId carries no separate single-field index.
chatSchema.index({ userId: 1, updatedAt: -1 });

const Chat = mongoose.model('Chat', chatSchema);
export default Chat;
