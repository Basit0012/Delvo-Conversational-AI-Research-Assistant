import mongoose from 'mongoose';

export const isValidObjectId = (value) =>
  typeof value === 'string' && /^[a-f\d]{24}$/i.test(value) && mongoose.Types.ObjectId.isValid(value);

/**
 * Express `router.param` handler that rejects malformed ObjectIds with 400
 * before they reach a Mongo query (which would otherwise throw a CastError → 500).
 */
export const validateObjectIdParam = (label) => (req, res, next, value) => {
  if (!isValidObjectId(value)) {
    return res.status(400).json({ error: `Invalid ${label} ID format` });
  }
  return next();
};

export const isDuplicateKeyError = (error) => error?.code === 11000 || error?.code === 11001;

/**
 * Log the real error server-side and send a generic message to the client.
 * Duplicate-key errors map to 409.
 */
export const sendServerError = (res, tag, error, message = 'Internal Server Error') => {
  if (isDuplicateKeyError(error)) {
    return res.status(409).json({ error: 'Resource already exists' });
  }
  console.error(`[${tag}]:`, error);
  return res.status(500).json({ error: message });
};

export default { isValidObjectId, validateObjectIdParam, isDuplicateKeyError, sendServerError };
