import express from 'express';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { authenticateToken } from '../middleware/auth.js';
import { getJwtSecret, getJwtExpiresIn } from '../config/jwt.js';

const router = express.Router();

const generateToken = (userId) => {
  const secret = getJwtSecret();
  const expiresIn = getJwtExpiresIn();
  return jwt.sign({ userId }, secret, { expiresIn });
};

/**
 * POST /api/auth/register
 * Register a new user account and return safe user object + JWT
 */
router.post('/register', async (req, res) => {
  try {
    const { username, email, password } = req.body;

    if (!username || !email || !password) {
      return res.status(400).json({ error: 'Username, email, and password are required' });
    }

    if (username.trim().length < 3) {
      return res.status(400).json({ error: 'Username must be at least 3 characters' });
    }

    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }

    const existingUser = await User.findOne({ email: email.toLowerCase().trim() });
    if (existingUser) {
      return res.status(409).json({ error: 'A user with this email already exists' });
    }

    // Rely on User model pre-save hook for password hashing
    const user = await User.create({
      username: username.trim(),
      email: email.toLowerCase().trim(),
      password,
    });

    const token = generateToken(user._id);

    return res.status(201).json({
      user: user.toJSON(),
      token,
    });
  } catch (error) {
    console.error('[Auth Register Error]:', error);
    return res.status(500).json({ error: error.message || 'Failed to register user' });
  }
});

/**
 * POST /api/auth/login
 * Authenticate existing user and return JWT
 */
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const user = await User.findOne({ email: email.toLowerCase().trim() });
    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const token = generateToken(user._id);

    return res.status(200).json({
      user: user.toJSON(),
      token,
    });
  } catch (error) {
    console.error('[Auth Login Error]:', error);
    return res.status(500).json({ error: error.message || 'Failed to log in' });
  }
});

/**
 * GET /api/auth/me
 * Fetch current authenticated user's profile
 */
router.get('/me', authenticateToken, async (req, res) => {
  try {
    const user = await User.findById(req.userId);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    return res.status(200).json({
      user: user.toJSON(),
    });
  } catch (error) {
    console.error('[Auth Me Error]:', error);
    return res.status(500).json({ error: error.message || 'Failed to fetch user profile' });
  }
});

/**
 * POST /api/auth/social-login
 * Disabled: Rejects unverified social login requests to prevent authentication bypass.
 * Real third-party OAuth provider token verification must be configured before enabling.
 */
router.post('/social-login', (req, res) => {
  return res.status(501).json({
    error: 'Social authentication is disabled. Please register or log in using email and password.',
  });
});

export default router;
