import { SimpleDB, ColumnType } from '../database';

// Test the new CLI functionality by testing the underlying database methods
// that the CLI commands use

describe('CLI Feature Tests', () => {
  describe('WAL Operations', () => {
    let db: SimpleDB;
    const logPath = './test-data/test-wal.log';
    const checkpointPath = './test-data/test-checkpoint.json';

    beforeEach(async () => {
      db = await SimpleDB.create();
      await db.enableTransactionLog({ logPath });
    });

    afterEach(async () => {
      await db.disableTransactionLog();
      const fs = await import('fs/promises');
      await fs.rm('./test-data', { recursive: true, force: true });
    });

    test('wal stats - should show log statistics with checkpoint info', async () => {
      // Create table and insert data
      await db.createTable('test');
      await db.insert('test', { id: 1, value: 'test' });

      // Create checkpoint
      await db.checkpoint(checkpointPath);

      // Get stats
      const log = db.getTransactionLog();
      expect(log).toBeDefined();

      const stats = await log!.getStats();
      expect(stats.entryCount).toBeGreaterThan(0);
      expect(stats.sequenceNumber).toBeGreaterThan(0);
      expect(stats.logSize).toBeGreaterThan(0);
      expect(stats.lastCheckpoint).toBeDefined();
      expect(stats.lastCheckpoint?.snapshotPath).toBe(checkpointPath);
    });

    test('wal compact - should compact transaction log', async () => {
      // Create table and insert data
      await db.createTable('test');
      await db.insert('test', { id: 1, value: 'test1' });
      await db.insert('test', { id: 2, value: 'test2' });

      // Create checkpoint
      await db.checkpoint(checkpointPath);

      // Add more data after checkpoint
      await db.insert('test', { id: 3, value: 'test3' });

      const log = db.getTransactionLog();
      expect(log).toBeDefined();

      // Get stats before compaction
      const statsBefore = await log!.getStats();
      const entryCountBefore = statsBefore.entryCount;

      // Compact log
      await log!.compact();

      // Get stats after compaction
      const statsAfter = await log!.getStats();
      const entryCountAfter = statsAfter.entryCount;

      // Entry count should be less after compaction
      expect(entryCountAfter).toBeLessThan(entryCountBefore);
    });

    test('wal clear - should clear transaction log', async () => {
      // Create table and insert data
      await db.createTable('test');
      await db.insert('test', { id: 1, value: 'test' });

      const log = db.getTransactionLog();
      expect(log).toBeDefined();

      // Verify log has entries
      const statsBefore = await log!.getStats();
      expect(statsBefore.entryCount).toBeGreaterThan(0);

      // Clear log
      await log!.clear();

      // Verify log is empty
      const statsAfter = await log!.getStats();
      expect(statsAfter.entryCount).toBe(0);
      expect(statsAfter.sequenceNumber).toBe(0);
    });
  });

  describe('List Operations', () => {
    let db: SimpleDB;

    beforeEach(async () => {
      db = await SimpleDB.create();
    });

    test('list tables - should access tables via internal data structure', async () => {
      // Create multiple tables
      await db.createTable('users');
      await db.createTable('products');
      await db.createTable('orders');

      // Access internal data structure (same way CLI does)
      const tables = Array.from((db as any).data.keys());

      expect(tables).toHaveLength(3);
      expect(tables).toContain('users');
      expect(tables).toContain('products');
      expect(tables).toContain('orders');
    });

    test('list indexes <table> - should list all indexes for a table', async () => {
      // Create table with data
      await db.createTable('products');
      await db.insert('products', {
        id: 1,
        name: 'Laptop',
        category: 'Electronics',
      });

      // Create indexes
      await db.createIndex('products', 'name');
      await db.createIndex('products', 'category');

      // Access internal indexes structure (same way CLI does)
      const tableIndexes = (db as any).indexes.get('products');
      expect(tableIndexes).toBeDefined();

      const indexColumns = Array.from(tableIndexes.keys());
      expect(indexColumns).toHaveLength(2);
      expect(indexColumns).toContain('name');
      expect(indexColumns).toContain('category');

      // Verify unique value counts
      const nameIndex = tableIndexes.get('name');
      expect(nameIndex.size).toBe(1); // 1 unique value
    });

    test('list indexes <table> - should handle table with no indexes', async () => {
      await db.createTable('users');

      const tableIndexes = (db as any).indexes.get('users');
      expect(tableIndexes).toBeDefined();

      const indexColumns = Array.from(tableIndexes.keys());
      expect(indexColumns).toHaveLength(0);
    });

    test('list schemas - should list all tables with schemas', async () => {
      // Create tables with and without schemas
      await db.createTable('users', {
        id: { type: ColumnType.NUMBER, required: true },
        name: { type: ColumnType.STRING, required: true },
      });

      await db.createTable('products', {
        id: { type: ColumnType.NUMBER },
        name: { type: ColumnType.STRING },
        price: { type: ColumnType.NUMBER },
      });

      await db.createTable('logs'); // No schema

      // Access internal schemas structure (same way CLI does)
      const schemas = (db as any).schemas;
      const tablesWithSchemas = Array.from(schemas.keys());

      expect(tablesWithSchemas).toHaveLength(2);
      expect(tablesWithSchemas).toContain('users');
      expect(tablesWithSchemas).toContain('products');
      expect(tablesWithSchemas).not.toContain('logs');

      // Verify column counts
      const usersSchema = schemas.get('users');
      expect(Object.keys(usersSchema)).toHaveLength(2);

      const productsSchema = schemas.get('products');
      expect(Object.keys(productsSchema)).toHaveLength(3);
    });

    test('list schemas - should handle database with no schemas', async () => {
      await db.createTable('table1');
      await db.createTable('table2');

      const schemas = (db as any).schemas;
      const tablesWithSchemas = Array.from(schemas.keys());

      expect(tablesWithSchemas).toHaveLength(0);
    });
  });

  describe('Integration - List commands with data', () => {
    let db: SimpleDB;

    beforeEach(async () => {
      db = await SimpleDB.create();
    });

    test('should show complete table information', async () => {
      // Create table with schema
      await db.createTable('employees', {
        id: { type: ColumnType.NUMBER, required: true },
        name: { type: ColumnType.STRING, required: true },
        department: { type: ColumnType.STRING },
        salary: { type: ColumnType.NUMBER },
      });

      // Add data
      await db.insert('employees', {
        id: 1,
        name: 'Alice',
        department: 'Engineering',
        salary: 100000,
      });
      await db.insert('employees', {
        id: 2,
        name: 'Bob',
        department: 'Engineering',
        salary: 120000,
      });
      await db.insert('employees', {
        id: 3,
        name: 'Charlie',
        department: 'Sales',
        salary: 80000,
      });

      // Create indexes
      await db.createIndex('employees', 'department');

      // Verify all information accessible
      const tables = Array.from((db as any).data.keys());
      expect(tables).toContain('employees');

      const rowCount = (db as any).data.get('employees').length;
      expect(rowCount).toBe(3);

      const hasSchema = (db as any).schemas.has('employees');
      expect(hasSchema).toBe(true);

      const indexes = Array.from(
        (db as any).indexes.get('employees')?.keys() || []
      );
      expect(indexes).toContain('department');

      // Verify index unique values
      const tableIndexes = (db as any).indexes.get('employees');
      const deptIndex = tableIndexes.get('department');
      expect(deptIndex.size).toBe(2); // Engineering and Sales
    });
  });

  describe('TransactionLog methods exposed via database', () => {
    let db: SimpleDB;
    const logPath = './test-data/methods-test.log';

    beforeEach(async () => {
      db = await SimpleDB.create();
      await db.enableTransactionLog({ logPath });
    });

    afterEach(async () => {
      await db.disableTransactionLog();
      const fs = await import('fs/promises');
      await fs.rm('./test-data', { recursive: true, force: true });
    });

    test('getTransactionLog should return log instance when enabled', () => {
      const log = db.getTransactionLog();
      expect(log).toBeDefined();
      expect(log?.isActive()).toBe(true);
    });

    test('getTransactionLog should return undefined when disabled', async () => {
      await db.disableTransactionLog();
      const log = db.getTransactionLog();
      expect(log).toBeUndefined();
    });

    test('compact should be accessible through transaction log', async () => {
      await db.createTable('test');
      await db.insert('test', { id: 1, value: 'test' });

      const log = db.getTransactionLog();
      expect(log).toBeDefined();

      // Should not throw
      await expect(log!.compact()).resolves.not.toThrow();
    });

    test('clear should be accessible through transaction log', async () => {
      await db.createTable('test');
      await db.insert('test', { id: 1, value: 'test' });

      const log = db.getTransactionLog();
      expect(log).toBeDefined();

      // Should not throw
      await expect(log!.clear()).resolves.not.toThrow();

      // Verify log is cleared
      const stats = await log!.getStats();
      expect(stats.entryCount).toBe(0);
    });
  });
});
