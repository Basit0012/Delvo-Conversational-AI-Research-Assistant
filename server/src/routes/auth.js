import express from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import User, { BCRYPT_COST, PASSWORD_MAX_BYTES, PASSWORD_MIN_LENGTH } from '../models/User.js';
import { authenticateToken } from '../middleware/auth.js';
import { signToken } from '../config/jwt.js';
import { isDuplicateKeyError, sendServerError } from '../utils/http.js';

const router = express.Router();

const GENERIC_LOGIN_ERROR = 'Invalid email or password';
const GENERIC_REGISTER_ERROR =
  'Unable to create an account with these details. If you already have an account, please log in.';

const passwordSchema = z
  .string({ invalid_type_error: 'Password must be a string', required_error: 'Password is required' })
  .min(PASSWORD_MIN_LENGTH, `Password must be at least ${PASSWORD_MIN_LENGTH} characters`)
  .refine(
    (value) => Buffer.byteLength(value, 'utf8') <= PASSWORD_MAX_BYTES,
    `Password cannot exceed ${PASSWORD_MAX_BYTES} bytes`
  );

const emailSchema = z
  .string({ invalid_type_error: 'Email must be a string', required_error: 'Email is required' })
  .trim()
  .toLowerCase()
  .min(1, 'Email is required')
  .max(254, 'Email is too long');

const registerSchema = z.object({
  username: z
    .string({ invalid_type_error: 'Username must be a string', required_error: 'Username is required' })
    .trim()
    .min(3, 'Username must be at least 3 characters')
    .max(30, 'Username cannot exceed 30 characters'),
  email: emailSchema,
  password: passwordSchema,
});

const loginSchema = z.object({
  email: emailSchema,
  password: z
    .string({ invalid_type_error: 'Password must be a string', required_error: 'Password is required' })
    .min(1, 'Password is required')
    .max(1024, GENERIC_LOGIN_ERROR),
});

const firstIssue = (result) => result.error.issues[0]?.message || 'Invalid request body';

// Hash compared against when the account does not exist, so a missing user costs the
// same bcrypt work as a wrong password (no timing-based account enumeration).
let dummyHashPromise = null;
const getDummyHash = () => {
  if (!dummyHashPromise) {
    dummyHashPromise = bcrypt.hash('delvo-dummy-password-for-timing', BCRYPT_COST);
  }
  return dummyHashPromise;
};

/**
 * POST /api/auth/register
 * Register a new user account and return safe user object + JWT
 */
router.post('/register', async (req, res) => {
  const parsed = registerSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    return res.status(400).json({ error: firstIssue(parsed) });
  }
  const { username, email, password } = parsed.data;

  try {
    // Rely on User model pre-save hook for password hashing; the unique email index
    // rejects duplicates atomically (E11000).
    const user = await User.create({ username, email, password });
    return res.status(201).json({
      user: user.toJSON(),
      token: signToken(user._id),
    });
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      return res.status(409).json({ error: GENERIC_REGISTER_ERROR });
    }
    if (error?.name === 'ValidationError') {
      const message = Object.values(error.errors)[0]?.message || 'Invalid registration details';
      return res.status(400).json({ error: message });
    }
    return sendServerError(res, 'Auth Register Error', error, 'Failed to register user');
  }
});

/**
 * POST /api/auth/login
 * Authenticate existing user and return JWT
 */
router.post('/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    return res.status(400).json({ error: firstIssue(parsed) });
  }
  const { email, password } = parsed.data;

  try {
    const user = await User.findOne({ email });
    if (!user) {
      await bcrypt.compare(password, await getDummyHash());
      return res.status(401).json({ error: GENERIC_LOGIN_ERROR });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({ error: GENERIC_LOGIN_ERROR });
    }

    return res.status(200).json({
      user: user.toJSON(),
      token: signToken(user._id),
    });
  } catch (error) {
    return sendServerError(res, 'Auth Login Error', error, 'Failed to log in');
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
    return sendServerError(res, 'Auth Me Error', error, 'Failed to fetch user profile');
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
