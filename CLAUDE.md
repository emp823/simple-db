# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Simple DB is a lightweight, in-memory database implementation written in TypeScript with features including schema validation, indexing, persistence, and transaction logging with write-ahead logging (WAL) recovery.

## Development Commands

### Testing
- `npm test` - Run the full Jest test suite
- `npm run test:watch` - Run tests in watch mode for development
- Run a single test file: `npx jest src/__tests__/database.test.ts`
- Run a specific test: `npx jest -t "test name pattern"`

### Building and Running
- `npm run build` - Compile TypeScript to JavaScript (output in `dist/`)
- `npm run dev` - Run the example file (`src/example.ts`) with ts-node
- `npm run clean` - Remove the `dist/` directory

### Code Quality
- `npm run lint` - Check code with ESLint
- `npm run lint:fix` - Auto-fix ESLint issues
- `npm run format` - Format code with Prettier
- `npm run format:check` - Check code formatting without modifying files

### Publishing
- `npm run prepublishOnly` - Clean and rebuild before publishing (runs automatically)

## Architecture

### Core Data Structures

**SimpleDB Class** (`src/database.ts`)
- `data: Map<tableName, Row[]>` - Main storage: table name maps to array of rows
- `indexes: Map<tableName, Map<columnName, Map<value, Set<rowIndex>>>>` - Three-level nested index structure for O(1) lookups
- `schemas: Map<tableName, Schema>` - Optional schema definitions for validation
- `sequences: Map<tableName, number>` - Auto-increment sequences: next ID value per table
- `transactionLog?: TransactionLog` - Optional WAL transaction log for recovery
- `autoSaveInterval?: NodeJS.Timeout` - Auto-save timer when persistence is enabled

### Key Design Patterns

**Primary Key Enforcement**: Automatic uniqueness constraint on the `id` column (if present) without explicit configuration. Checked during insert and update operations.

**Auto-Increment Sequences**: Automatic ID generation when `autoIncrement: true` is set on the `id` column in schema. Sequences start at 1, support manual ID assignment, and persist with the database. The sequence is updated whenever a manual ID >= current sequence is inserted.

**Index Maintenance**: Indexes are automatically updated on insert, update, and delete operations. The system smartly rebuilds indexes only when indexed columns are modified during updates.

**Schema Validation**: Optional type checking with support for required fields, nullable fields, default values, and auto-increment. Validation occurs during insert (full validation) and update (partial validation for changed fields only).

**Copy-on-Read**: All select operations return copies of rows to prevent external mutation of internal data.

### Persistence System

**Save/Load** (`src/database.ts:1448-1559`)
- Atomic writes using temporary files with rename for crash safety
- Serialization handles Date objects specially with `__type: 'Date'` markers
- Schemas, indexes, and sequences are saved as metadata and reconstructed on load
- Version field (`1.0`) for future compatibility

**Transaction Log** (`src/transaction-log.ts`)
- Write-Ahead Logging (WAL) implementation for durability and crash recovery
- Each operation appended as JSON line with sequence number and timestamp
- Checkpoint support: save database snapshot and mark position in log
- Recovery: load last checkpoint, then replay log entries from checkpoint forward
- Log rotation when size exceeds `maxLogSize` (default 10MB)
- Compaction: remove log entries before last checkpoint

### Transaction Log Recovery Flow

1. Find last `CHECKPOINT` entry in log
2. Load database snapshot from checkpoint path
3. Read all log entries after checkpoint sequence number
4. Replay each entry in order using `replayLogEntry()`
5. Rebuild indexes as entries are replayed

### Testing Strategy

Tests are organized by feature in `src/__tests__/database.test.ts`:
- Basic CRUD operations
- Primary key enforcement
- Auto-increment (schema validation, ID generation, manual assignment, persistence)
- Schema validation (type checking, required fields, nullable fields, defaults)
- Index creation, usage, and automatic maintenance
- Persistence (save/load, auto-save, Date serialization)
- Transaction log and recovery

All database operations that modify data (insert, update, delete, createTable, dropTable, createIndex, dropIndex) are async and return Promises. Select operations are synchronous.

## Implementation Notes

### When Adding New Features

**New Table Operations**:
- Add to transaction log enum `LogEntryType` in `src/transaction-log.ts`
- Log operation in the method before applying changes
- Implement replay logic in `replayLogEntry()` for recovery

**New Column Types**:
- Add to `ColumnType` enum
- Update `getValueType()` method to detect the type
- Handle serialization in `serializeRow()`/`deserializeRow()` if special handling needed (like Date)

**Schema Changes**:
- Remember schema validation applies only to tables with defined schemas
- Updates are partial - only validate fields being changed
- Default values are applied during insert, not update

**Auto-Increment Implementation** (`src/database.ts:784-800`):
- `validateAutoIncrementSchema()` ensures autoIncrement is only on 'id' column with NUMBER type
- Sequences are initialized to 1 when a schema with autoIncrement is defined
- During insert, if id is missing/null/undefined, auto-generate from sequence
- If manual ID provided and >= current sequence, update sequence to ID + 1
- Sequences are saved/loaded with database in JSON format
- WAL recovery restores sequences from CREATE_TABLE and INSERT operations
- dropTable() removes the sequence for that table

### Important Constraints

- Index structure is three-level nested Maps: `tableName -> columnName -> value -> Set<rowIndex>`
- Row indices in indexes must stay in sync with array positions - deletions rebuild entire index
- Primary key check happens after schema validation but before inserting into table
- Transaction log must append BEFORE applying operations (write-ahead)
- All file operations use async/await - never mix sync methods
