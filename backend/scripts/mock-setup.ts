/**
 * Mock setup file - runs BEFORE any other imports via --import flag
 * This sets the global mock pool that db.ts will use
 */

import { mockPool } from './mock-db.ts';

// Set global mock pool before any other imports
globalThis.__MOCK_POOL__ = mockPool;

console.log('[MOCK SETUP] Mock pool registered globally');