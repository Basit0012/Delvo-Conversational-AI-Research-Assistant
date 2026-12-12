import { verifyToken } from '../config/jwt.js';
import User from '../models/User.js';
import { isValidObjectId } from '../utils/http.js';

/**
 * Resolve a bearer token to the id of a user that still exists.
 * Returns null for any invalid, expired, wrongly-signed or orphaned token.
 * Throws only on configuration/database errors.
 *
 * @param {unknown} token
 * @returns {Promise<string|null>}
 */
export const resolveUserIdFromToken = async (token) => {
  if (typeof token !== 'string' || token.length === 0 || token.length > 4096) return null;

  let decoded;
  try {
    decoded = verifyToken(token);
  } catch (err) {
    if (err.message?.includes('JWT_SECRET')) throw err;
    return null;
  }

  const userId = decoded?.userId;
  if (!isValidObjectId(typeof userId === 'string' ? userId : String(userId ?? ''))) return null;

  const exists = await User.exists({ _id: userId });
  return exists ? String(userId) : null;
};

/**
 * JWT Authentication Middleware
 * Validates 'Authorization: Bearer <token>' header and attaches req.userId
 */
export const authenticateToken = async (req, res, next) => {
  const authHeader = req.headers['authorization'];
  if (!authHeader) {
    return res.status(401).json({ error: 'Unauthorized: Missing Authorization header' });
  }

  const parts = authHeader.split(' ');
  if (parts.length !== 2 || parts[0] !== 'Bearer') {
    return res
      .status(401)
      .json({ error: 'Unauthorized: Invalid authorization format. Expected Bearer <token>' });
  }

  try {
    const userId = await resolveUserIdFromToken(parts[1]);
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized: Invalid or expired token' });
    }
    req.userId = userId;
    return next();
  } catch (error) {
    console.error('[Auth Middleware Error]:', error);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
};

export default authenticateToken;
