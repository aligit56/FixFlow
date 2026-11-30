// Isolated test environment configuration for Jest
process.env.JWT_SECRET =
  process.env.JWT_SECRET || 'jest-isolated-test-secret-key-2026';
process.env.JWT_EXPIRY = process.env.JWT_EXPIRY || '1h';
process.env.AUTO_SEED = 'false';
