const required = ['MONGODB_URI', 'JWT_SECRET'];

function validateEnv() {
  const missing = required.filter((key) => !process.env[key]);
  if (process.env.NODE_ENV === 'production' && missing.length) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  }

  if (process.env.NODE_ENV === 'production') {
    if (process.env.JWT_SECRET.length < 32) {
      throw new Error('JWT_SECRET must be at least 32 characters in production');
    }
    if (!process.env.CORS_ORIGINS || !process.env.CORS_ORIGINS.trim()) {
      throw new Error('CORS_ORIGINS must contain the deployed frontend origin in production');
    }
    const origins = process.env.CORS_ORIGINS.split(',').map((origin) => origin.trim());
    const invalidOrigin = origins.find((origin) => {
      try {
        const parsed = new URL(origin);
        return parsed.protocol !== 'https:' || parsed.origin !== origin;
      } catch {
        return true;
      }
    });
    if (invalidOrigin) throw new Error('CORS_ORIGINS must contain exact HTTPS origins in production');
  }
}

module.exports = { validateEnv };
