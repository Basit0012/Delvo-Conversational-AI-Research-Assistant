import jwt from 'jsonwebtoken';
import { getJwtSecret } from '../config/jwt.js';

/**
 * JWT Authentication Middleware
 * Validates 'Authorization: Bearer <token>' header and attaches req.userId
 */
export const authenticateToken = (req, res, next) => {
  try {
    const authHeader = req.headers['authorization'];
    if (!authHeader) {
      return res.status(401).json({ error: 'Unauthorized: Missing Authorization header' });
    }

    const parts = authHeader.split(' ');
    if (parts.length !== 2 || parts[0] !== 'Bearer') {
      return res.status(401).json({ error: 'Unauthorized: Invalid authorization format. Expected Bearer <token>' });
    }

    const token = parts[1];
    const secret = getJwtSecret();

    jwt.verify(token, secret, (err, decoded) => {
      if (err) {
        return res.status(401).json({ error: 'Unauthorized: Invalid or expired token' });
      }

      req.userId = decoded.userId;
      next();
    });
  } catch (error) {
    if (error.message?.includes('JWT_SECRET')) {
      console.error('[Auth Middleware Error]:', error.message);
      return res.status(500).json({ error: 'Internal Server Error: Authentication configuration error' });
    }
    return res.status(401).json({ error: 'Unauthorized: Authentication failed' });
  }
};

export default authenticateToken;
