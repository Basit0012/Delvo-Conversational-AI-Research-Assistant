import mongoose from 'mongoose';

const sourceSchema = new mongoose.Schema(
  {
    // Number used by the [n] markers in the answer (1-based, unique per message).
    n: { type: Number },
    kind: { type: String, enum: ['web', 'doc'], default: 'web' },
    title: { type: String, default: '' },
    url: { type: String, default: '' },
    snippet: { type: String, default: '' },
    fileId: { type: mongoose.Schema.Types.ObjectId, ref: 'UploadedFile', default: undefined },
    page: { type: Number, default: undefined },
  },
  { _id: false }
);

const messageSchema = new mongoose.Schema(
  {
    chatId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Chat',
      required: [true, 'Chat ID is required'],
    },
    role: {
      type: String,
      enum: ['user', 'assistant', 'system'],
      required: [true, 'Message role is required'],
    },
    content: {
      type: String,
      required: [true, 'Message content cannot be empty'],
    },
    // Kept for older clients: true when either kind of search contributed.
    usedSearch: {
      type: Boolean,
      default: false,
    },
    usedWebSearch: { type: Boolean, default: false },
    usedDocs: { type: Boolean, default: false },
    // The user stopped the turn; content is the partial answer.
    stopped: { type: Boolean, default: false },
    sources: {
      type: [sourceSchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

// Compound index on chatId and createdAt for efficient chronological pagination/history retrieval
messageSchema.index({ chatId: 1, createdAt: 1 });

const Message = mongoose.model('Message', messageSchema);
export default Message;
