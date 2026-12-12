import jwt from 'jsonwebtoken';

export const JWT_ALGORITHM = 'HS256';

/**
 * Returns the configured JWT secret.
 * Throws a fatal configuration error if JWT_SECRET is unset or empty.
 * Never falls back to hardcoded default strings.
 *
 * @returns {string}
 */
export const getJwtSecret = () => {
  const secret = process.env.JWT_SECRET;
  if (!secret || typeof secret !== 'string' || secret.trim().length === 0) {
    throw new Error(
      '[Security Config Error]: JWT_SECRET environment variable is missing or empty. Server cannot safely issue or verify tokens.'
    );
  }
  return secret.trim();
};

export const getJwtExpiresIn = () => {
  return process.env.JWT_EXPIRES_IN || '7d';
};

export const signToken = (userId) =>
  jwt.sign({ userId: String(userId) }, getJwtSecret(), {
    algorithm: JWT_ALGORITHM,
    expiresIn: getJwtExpiresIn(),
  });

/**
 * Verify a token with the algorithm pinned to HS256.
 * @returns {{ userId: string }} decoded payload
 */
export const verifyToken = (token) =>
  jwt.verify(token, getJwtSecret(), { algorithms: [JWT_ALGORITHM] });

export default {
  JWT_ALGORITHM,
  getJwtSecret,
  getJwtExpiresIn,
  signToken,
  verifyToken,
};
