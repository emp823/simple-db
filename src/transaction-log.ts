// Transaction Log Implementation for Write-Ahead Logging (WAL)

import * as fs from 'fs/promises';
import * as path from 'path';
import { Row } from './database';

export enum LogEntryType {
  INSERT = 'INSERT',
  UPDATE = 'UPDATE',
  DELETE = 'DELETE',
  CREATE_TABLE = 'CREATE_TABLE',
  DROP_TABLE = 'DROP_TABLE',
  CREATE_INDEX = 'CREATE_INDEX',
  DROP_INDEX = 'DROP_INDEX',
  ADD_CONSTRAINT = 'ADD_CONSTRAINT',
  DROP_CONSTRAINT = 'DROP_CONSTRAINT',
  CHECKPOINT = 'CHECKPOINT',
  BEGIN_TRANSACTION = 'BEGIN_TRANSACTION',
  COMMIT_TRANSACTION = 'COMMIT_TRANSACTION',
  ROLLBACK_TRANSACTION = 'ROLLBACK_TRANSACTION',
}

export interface BaseLogEntry {
  type: LogEntryType;
  timestamp: string;
  sequenceNumber: number;
}

export interface InsertLogEntry extends BaseLogEntry {
  type: LogEntryType.INSERT;
  tableName: string;
  row: Row;
}

export interface UpdateLogEntry extends BaseLogEntry {
  type: LogEntryType.UPDATE;
  tableName: string;
  oldRow: Row;
  newRow: Row;
  rowIndex: number;
}

export interface DeleteLogEntry extends BaseLogEntry {
  type: LogEntryType.DELETE;
  tableName: string;
  row: Row;
  rowIndex: number;
}

export interface CreateTableLogEntry extends BaseLogEntry {
  type: LogEntryType.CREATE_TABLE;
  tableName: string;
  schema?: any; // Serialized schema
}

export interface DropTableLogEntry extends BaseLogEntry {
  type: LogEntryType.DROP_TABLE;
  tableName: string;
}

export interface CreateIndexLogEntry extends BaseLogEntry {
  type: LogEntryType.CREATE_INDEX;
  tableName: string;
  columnName: string;
}

export interface DropIndexLogEntry extends BaseLogEntry {
  type: LogEntryType.DROP_INDEX;
  tableName: string;
  columnName: string;
}

export interface AddConstraintLogEntry extends BaseLogEntry {
  type: LogEntryType.ADD_CONSTRAINT;
  constraint: any; // Serialized constraint
}

export interface DropConstraintLogEntry extends BaseLogEntry {
  type: LogEntryType.DROP_CONSTRAINT;
  tableName: string;
  constraintName: string;
}

export interface CheckpointLogEntry extends BaseLogEntry {
  type: LogEntryType.CHECKPOINT;
  snapshotPath: string;
}

export interface BeginTransactionLogEntry extends BaseLogEntry {
  type: LogEntryType.BEGIN_TRANSACTION;
  transactionId: string;
}

export interface CommitTransactionLogEntry extends BaseLogEntry {
  type: LogEntryType.COMMIT_TRANSACTION;
  transactionId: string;
}

export interface RollbackTransactionLogEntry extends BaseLogEntry {
  type: LogEntryType.ROLLBACK_TRANSACTION;
  transactionId: string;
}

export type LogEntry =
  | InsertLogEntry
  | UpdateLogEntry
  | DeleteLogEntry
  | CreateTableLogEntry
  | DropTableLogEntry
  | CreateIndexLogEntry
  | DropIndexLogEntry
  | AddConstraintLogEntry
  | DropConstraintLogEntry
  | CheckpointLogEntry
  | BeginTransactionLogEntry
  | CommitTransactionLogEntry
  | RollbackTransactionLogEntry;

export interface TransactionLogConfig {
  logPath: string;
  enableFsync?: boolean; // Force sync to disk (default: true for durability)
  maxLogSize?: number; // Max log file size before rotation (bytes, default: 10MB)
  autoCheckpoint?: boolean; // Auto-checkpoint on rotation (default: true)
}

export class TransactionLog {
  private config: Required<TransactionLogConfig>;
  private sequenceNumber: number = 0;
  private fileHandle?: fs.FileHandle | undefined;
  private currentLogSize: number = 0;
  private isEnabled: boolean = false;

  constructor(config: TransactionLogConfig) {
    this.config = {
      logPath: config.logPath,
      enableFsync: config.enableFsync ?? true,
      maxLogSize: config.maxLogSize ?? 10 * 1024 * 1024, // 10MB default
      autoCheckpoint: config.autoCheckpoint ?? true,
    };
  }

  /**
   * Enable the transaction log and open the log file
   */
  async enable(): Promise<void> {
    if (this.isEnabled) {
      return;
    }

    try {
      // Ensure directory exists
      const dir = path.dirname(this.config.logPath);
      await fs.mkdir(dir, { recursive: true });

      // Check if log file exists and get its size
      try {
        const stats = await fs.stat(this.config.logPath);
        this.currentLogSize = stats.size;

        // Read existing log to determine next sequence number
        const content = await fs.readFile(this.config.logPath, 'utf-8');
        const lines = content
          .trim()
          .split('\n')
          .filter((line) => line.trim());

        if (lines.length > 0) {
          const lastLine = lines[lines.length - 1];
          const lastEntry = JSON.parse(lastLine) as LogEntry;
          this.sequenceNumber = lastEntry.sequenceNumber + 1;
        }
      } catch (error) {
        // File doesn't exist, start fresh
        this.currentLogSize = 0;
        this.sequenceNumber = 0;
      }

      // Open file in append mode
      this.fileHandle = await fs.open(this.config.logPath, 'a');
      this.isEnabled = true;
    } catch (error) {
      throw new Error(
        `Failed to enable transaction log: ${(error as Error).message}`
      );
    }
  }

  /**
   * Disable the transaction log and close the log file
   */
  async disable(): Promise<void> {
    if (!this.isEnabled) {
      return;
    }

    if (this.fileHandle) {
      await this.fileHandle.close();
      this.fileHandle = undefined;
    }

    this.isEnabled = false;
  }

  /**
   * Check if the transaction log is enabled
   */
  isActive(): boolean {
    return this.isEnabled;
  }

  /**
   * Append a log entry to the transaction log
   */
  async append(
    entry: Omit<LogEntry, 'timestamp' | 'sequenceNumber'>
  ): Promise<void> {
    if (!this.isEnabled || !this.fileHandle) {
      throw new Error('Transaction log is not enabled');
    }

    const logEntry: LogEntry = {
      ...entry,
      timestamp: new Date().toISOString(),
      sequenceNumber: this.sequenceNumber++,
    } as LogEntry;

    const logLine = JSON.stringify(logEntry) + '\n';
    const buffer = Buffer.from(logLine, 'utf-8');

    try {
      // Write to file
      await this.fileHandle.write(buffer);

      // Force sync to disk for durability
      if (this.config.enableFsync) {
        await this.fileHandle.sync();
      }

      this.currentLogSize += buffer.length;

      // Check if we need to rotate the log
      if (this.currentLogSize >= this.config.maxLogSize) {
        await this.rotateLog();
      }
    } catch (error) {
      throw new Error(
        `Failed to append to transaction log: ${(error as Error).message}`
      );
    }
  }

  /**
   * Read all log entries from the log file
   */
  async readAll(): Promise<LogEntry[]> {
    try {
      const content = await fs.readFile(this.config.logPath, 'utf-8');
      const lines = content
        .trim()
        .split('\n')
        .filter((line) => line.trim());
      return lines.map((line) => JSON.parse(line) as LogEntry);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        return [];
      }
      throw new Error(
        `Failed to read transaction log: ${(error as Error).message}`
      );
    }
  }

  /**
   * Read log entries starting from a specific sequence number
   */
  async readFrom(sequenceNumber: number): Promise<LogEntry[]> {
    const allEntries = await this.readAll();
    return allEntries.filter((entry) => entry.sequenceNumber >= sequenceNumber);
  }

  /**
   * Get the last checkpoint entry
   */
  async getLastCheckpoint(): Promise<CheckpointLogEntry | null> {
    const entries = await this.readAll();

    // Find the last checkpoint entry
    for (let i = entries.length - 1; i >= 0; i--) {
      if (entries[i].type === LogEntryType.CHECKPOINT) {
        return entries[i] as CheckpointLogEntry;
      }
    }

    return null;
  }

  /**
   * Clear the transaction log
   */
  async clear(): Promise<void> {
    if (this.isEnabled && this.fileHandle) {
      await this.fileHandle.close();
    }

    try {
      await fs.unlink(this.config.logPath);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        throw new Error(
          `Failed to clear transaction log: ${(error as Error).message}`
        );
      }
    }

    this.sequenceNumber = 0;
    this.currentLogSize = 0;

    if (this.isEnabled) {
      // Reopen the file
      this.fileHandle = await fs.open(this.config.logPath, 'a');
    }
  }

  /**
   * Rotate the log file (archive old log and start new one)
   */
  private async rotateLog(): Promise<void> {
    if (!this.isEnabled || !this.fileHandle) {
      return;
    }

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const archivePath = `${this.config.logPath}.${timestamp}.archive`;

    try {
      // Close current file
      await this.fileHandle.close();
      this.fileHandle = undefined;

      // Rename current log to archive
      await fs.rename(this.config.logPath, archivePath);

      // Open new log file
      this.fileHandle = await fs.open(this.config.logPath, 'a');
      this.currentLogSize = 0;

      console.log(`Transaction log rotated. Archive: ${archivePath}`);
    } catch (error) {
      throw new Error(
        `Failed to rotate transaction log: ${(error as Error).message}`
      );
    }
  }

  /**
   * Compact the log by removing entries before the last checkpoint
   */
  async compact(): Promise<void> {
    const lastCheckpoint = await this.getLastCheckpoint();

    if (!lastCheckpoint) {
      // No checkpoint found, nothing to compact
      return;
    }

    const entries = await this.readAll();
    const checkpointIndex = entries.findIndex(
      (entry) => entry.sequenceNumber === lastCheckpoint.sequenceNumber
    );

    if (checkpointIndex === -1) {
      return;
    }

    // Keep only entries from the checkpoint onwards
    const entriesToKeep = entries.slice(checkpointIndex);

    // Temporarily disable to rewrite the file
    const wasEnabled = this.isEnabled;
    if (wasEnabled) {
      await this.disable();
    }

    try {
      // Backup current log
      const backupPath = `${this.config.logPath}.backup`;
      await fs.copyFile(this.config.logPath, backupPath);

      // Write compacted log
      const newContent =
        entriesToKeep.map((entry) => JSON.stringify(entry)).join('\n') + '\n';
      await fs.writeFile(this.config.logPath, newContent, 'utf-8');

      // Remove backup
      await fs.unlink(backupPath);

      this.currentLogSize = Buffer.from(newContent, 'utf-8').length;
    } catch (error) {
      throw new Error(
        `Failed to compact transaction log: ${(error as Error).message}`
      );
    } finally {
      // Re-enable if it was enabled before
      if (wasEnabled) {
        await this.enable();
      }
    }
  }

  /**
   * Get the current sequence number
   */
  getCurrentSequenceNumber(): number {
    return this.sequenceNumber;
  }

  /**
   * Get statistics about the transaction log
   */
  async getStats(): Promise<{
    sequenceNumber: number;
    logSize: number;
    entryCount: number;
    lastCheckpoint: CheckpointLogEntry | null;
  }> {
    const entries = await this.readAll();
    const lastCheckpoint = await this.getLastCheckpoint();

    return {
      sequenceNumber: this.sequenceNumber,
      logSize: this.currentLogSize,
      entryCount: entries.length,
      lastCheckpoint,
    };
  }
}
