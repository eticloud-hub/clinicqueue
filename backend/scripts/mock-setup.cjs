/**
 * Mock setup file - runs BEFORE any other imports via --import flag
 * This intercepts the database module before it's loaded
 */

const { mockPool } = require('./mock-db.cjs');
const path = require('path');

// Pre-load the mock into require cache so static imports get it
const dbPath = path.resolve('./src/config/db.js');

// Create a mock module in the require cache
const mockModule = {
  exports: { pool: mockPool },
  id: dbPath,
  filename: dbPath,
  loaded: true,
  parent: null,
  children: [],
  paths: [],
};

require.cache[dbPath] = mockModule;

// Also try without .js extension
const dbPathTs = path.resolve('./src/config/db.ts');
require.cache[dbPathTs] = mockModule;

console.log('[MOCK] Database module mocked');