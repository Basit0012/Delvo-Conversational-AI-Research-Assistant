import UsageCounter from '../models/UsageCounter.js';
import { getLimits } from '../config/limits.js';
import { isDuplicateKeyError } from '../utils/http.js';

const FIELD_BY_KIND = { message: 'messages', upload: 'uploads' };

const utcDay = (date = new Date()) => date.toISOString().slice(0, 10);

/**
 * Atomically consume one unit of a user's daily quota.
 * Returns true when the action is allowed, false when the cap is reached.
 * A cap of 0 disables the check.
 *
 * @param {string|import('mongoose').Types.ObjectId} userId
 * @param {'message'|'upload'} kind
 */
export const consumeDailyQuota = async (userId, kind) => {
  const field = FIELD_BY_KIND[kind];
  if (!field) throw new Error(`Unknown quota kind: ${kind}`);

  const limits = getLimits();
  const cap = kind === 'message' ? limits.dailyMessageCap : limits.dailyUploadCap;
  if (!cap) return true;

  const now = new Date();
  const day = utcDay(now);
  const expiresAt = new Date(`${day}T00:00:00.000Z`);
  expiresAt.setUTCDate(expiresAt.getUTCDate() + 2);

  const filter = { userId, day, [field]: { $lt: cap } };
  const update = { $inc: { [field]: 1 } };
  try {
    // Matches only while under the cap. If the day's doc does not exist yet, the upsert
    // creates it. If it exists but is at the cap, the upsert tries to insert a second
    // {userId, day} doc and the unique index rejects it (E11000).
    const doc = await UsageCounter.findOneAndUpdate(
      filter,
      { ...update, $setOnInsert: { expiresAt } },
      { upsert: true, new: true }
    );
    return Boolean(doc);
  } catch (error) {
    if (!isDuplicateKeyError(error)) throw error;
    // E11000 means the doc exists: either at the cap, or a concurrent request created
    // it first. Retry as a plain conditional update, which settles which one it is.
    const doc = await UsageCounter.findOneAndUpdate(filter, update, { new: true });
    return Boolean(doc);
  }
};

export default { consumeDailyQuota };
