import mongoose from 'mongoose';

/**
 * Per-user, per-UTC-day usage counters backing the daily message/upload caps.
 * Documents expire automatically two days after the day they count.
 */
const usageCounterSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  day: {
    type: String, // YYYY-MM-DD (UTC)
    required: true,
  },
  messages: { type: Number, default: 0 },
  uploads: { type: Number, default: 0 },
  expiresAt: { type: Date, required: true },
});

usageCounterSchema.index({ userId: 1, day: 1 }, { unique: true });
usageCounterSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const UsageCounter = mongoose.model('UsageCounter', usageCounterSchema);
export default UsageCounter;
