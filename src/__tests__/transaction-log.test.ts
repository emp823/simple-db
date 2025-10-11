import { SimpleDB, ColumnType } from '../database';
import {
  TransactionLog,
  LogEntryType,
  CreateTableLogEntry,
  UpdateLogEntry,
  DeleteLogEntry,
} from '../transaction-log';
import * as fs from 'fs/promises';
import * as path from 'path';

describe('TransactionLog', () => {
  const testDir = './test-data-transaction-log';
  const logPath = path.join(testDir, 'test.log');

  beforeEach(async () => {
    // Create test directory
    await fs.mkdir(testDir, { recursive: true });
  });

  afterEach(async () => {
    // Clean up test directory
    try {
      const files = await fs.readdir(testDir);
      for (const file of files) {
        await fs.unlink(path.join(testDir, file));
      }
      await fs.rmdir(testDir);
    } catch (error) {
      // Ignore cleanup errors
    }
  });

  describe('Basic Operations', () => {
    test('should enable and disable transaction log', async () => {
      const log = new TransactionLog({ logPath });

      expect(log.isActive()).toBe(false);

      await log.enable();
      expect(log.isActive()).toBe(true);

      await log.disable();
      expect(log.isActive()).toBe(false);
    });

    test('should persist log entries to disk', async () => {
      const log1 = new TransactionLog({ logPath });
      await log1.enable();

      await log1.append({
        type: LogEntryType.CREATE_TABLE,
        tableName: 'products',
      } as any);

      await log1.disable();

      // Read from a new log instance
      const log2 = new TransactionLog({ logPath });
      const entries = await log2.readAll();

      expect(entries).toHaveLength(1);
      expect(entries[0].type).toBe(LogEntryType.CREATE_TABLE);
    });
  });
});

describe('SimpleDB Transaction Log Integration', () => {
  const testDir = './test-data-transaction-log-integration';
  const logPath = path.join(testDir, 'db.log');
  const checkpointPath = path.join(testDir, 'checkpoint.json');

  beforeEach(async () => {
    await fs.mkdir(testDir, { recursive: true });
  });

  afterEach(async () => {
    try {
      const files = await fs.readdir(testDir);
      for (const file of files) {
        await fs.unlink(path.join(testDir, file));
      }
      await fs.rmdir(testDir);
    } catch (error) {
      // Ignore cleanup errors
    }
  });

  describe('Logging Operations', () => {
    test('should log table creation', async () => {
      const db = new SimpleDB();
      await db.enableTransactionLog({ logPath });

      await db.createTable('users');

      const log = db.getTransactionLog();
      const entries = await log!.readAll();

      expect(entries).toHaveLength(1);
      expect(entries[0].type).toBe(LogEntryType.CREATE_TABLE);
      const createEntry = entries[0] as CreateTableLogEntry;
      expect(createEntry.tableName).toBe('users');

      await db.disableTransactionLog();
    });

    test('should log insert operations', async () => {
      const db = new SimpleDB();
      await db.enableTransactionLog({ logPath });

      await db.createTable('users');
      await db.insert('users', { id: 1, name: 'Alice' });
      await db.insert('users', { id: 2, name: 'Bob' });

      const log = db.getTransactionLog();
      const entries = await log!.readAll();

      const insertEntries = entries.filter(
        (e) => e.type === LogEntryType.INSERT
      );
      expect(insertEntries).toHaveLength(2);

      await db.disableTransactionLog();
    });

    test('should log update operations', async () => {
      const db = new SimpleDB();
      await db.enableTransactionLog({ logPath });

      await db.createTable('users');
      await db.insert('users', { id: 1, name: 'Alice', age: 30 });
      await db.update('users', (row) => row.id === 1, { age: 31 });

      const log = db.getTransactionLog();
      const entries = await log!.readAll();

      const updateEntries = entries.filter(
        (e) => e.type === LogEntryType.UPDATE
      ) as UpdateLogEntry[];
      expect(updateEntries).toHaveLength(1);
      expect(updateEntries[0].oldRow.age).toBe(30);
      expect(updateEntries[0].newRow.age).toBe(31);

      await db.disableTransactionLog();
    });

    test('should log delete operations', async () => {
      const db = new SimpleDB();
      await db.enableTransactionLog({ logPath });

      await db.createTable('users');
      await db.insert('users', { id: 1, name: 'Alice' });
      await db.insert('users', { id: 2, name: 'Bob' });
      await db.delete('users', (row) => row.id === 1);

      const log = db.getTransactionLog();
      const entries = await log!.readAll();

      const deleteEntries = entries.filter(
        (e) => e.type === LogEntryType.DELETE
      ) as DeleteLogEntry[];
      expect(deleteEntries).toHaveLength(1);
      expect(deleteEntries[0].row.id).toBe(1);

      await db.disableTransactionLog();
    });

    test('should log index operations', async () => {
      const db = new SimpleDB();
      await db.enableTransactionLog({ logPath });

      await db.createTable('users');
      await db.createIndex('users', 'name');
      await db.dropIndex('users', 'name');

      const log = db.getTransactionLog();
      const entries = await log!.readAll();

      const createIndexEntries = entries.filter(
        (e) => e.type === LogEntryType.CREATE_INDEX
      );
      const dropIndexEntries = entries.filter(
        (e) => e.type === LogEntryType.DROP_INDEX
      );

      expect(createIndexEntries).toHaveLength(1);
      expect(dropIndexEntries).toHaveLength(1);

      await db.disableTransactionLog();
    });
  });

  describe('Recovery', () => {
    test('should recover data from log without checkpoint', async () => {
      // Setup: Create database with data
      const db1 = new SimpleDB();
      await db1.enableTransactionLog({ logPath });

      await db1.createTable('users', {
        id: { type: ColumnType.NUMBER, required: true },
        name: { type: ColumnType.STRING, required: true },
      });

      await db1.insert('users', { id: 1, name: 'Alice' });
      await db1.insert('users', { id: 2, name: 'Bob' });
      await db1.insert('users', { id: 3, name: 'Charlie' });

      const expectedData = db1.selectAll('users');

      await db1.disableTransactionLog();

      // Recovery: Create new database and recover
      const db2 = new SimpleDB();
      await db2.enableTransactionLog({ logPath });
      await db2.recover();

      const recoveredData = db2.selectAll('users');

      expect(recoveredData).toHaveLength(expectedData.length);
      expect(recoveredData).toEqual(expect.arrayContaining(expectedData));

      await db2.disableTransactionLog();
    });

    test('should recover data from checkpoint and subsequent log entries', async () => {
      // Setup: Create database with checkpoint
      const db1 = new SimpleDB();
      await db1.enableTransactionLog({ logPath });

      await db1.createTable('products', {
        id: { type: ColumnType.NUMBER, required: true },
        name: { type: ColumnType.STRING, required: true },
      });

      await db1.insert('products', { id: 1, name: 'Laptop' });
      await db1.insert('products', { id: 2, name: 'Mouse' });

      // Create checkpoint
      await db1.checkpoint(checkpointPath);

      // Add more data after checkpoint
      await db1.insert('products', { id: 3, name: 'Keyboard' });
      await db1.update('products', (row) => row.id === 1, {
        name: 'Gaming Laptop',
      });
      await db1.delete('products', (row) => row.id === 2);

      const expectedData = db1.selectAll('products');

      await db1.disableTransactionLog();

      // Recovery: Create new database and recover
      const db2 = new SimpleDB();
      await db2.enableTransactionLog({ logPath });
      await db2.recover();

      const recoveredData = db2.selectAll('products');

      expect(recoveredData).toHaveLength(expectedData.length);
      expect(recoveredData).toEqual(expect.arrayContaining(expectedData));

      await db2.disableTransactionLog();
    });
  });

  describe('Checkpoint', () => {
    test('should create checkpoint', async () => {
      const db = new SimpleDB();
      await db.enableTransactionLog({ logPath });

      await db.createTable('items');
      await db.insert('items', { id: 1, name: 'Item 1' });

      await db.checkpoint(checkpointPath);

      const log = db.getTransactionLog();
      const checkpoint = await log!.getLastCheckpoint();

      expect(checkpoint).not.toBeNull();
      expect(checkpoint?.snapshotPath).toBe(checkpointPath);

      // Verify checkpoint file was created
      const checkpointExists = await fs
        .access(checkpointPath)
        .then(() => true)
        .catch(() => false);
      expect(checkpointExists).toBe(true);

      await db.disableTransactionLog();
    });
  });
});
