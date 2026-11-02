import dotenv from 'dotenv';
dotenv.config();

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

export default {
  getJwtSecret,
  getJwtExpiresIn,
};

