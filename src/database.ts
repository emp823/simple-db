// Simple In-Memory Database Implementation

import * as fs from 'fs/promises';
import * as path from 'path';
import {
  TransactionLog,
  TransactionLogConfig,
  LogEntryType,
} from './transaction-log';

export type Row = Record<string, any>;

// Query operator types
export interface ComparisonOperator {
  $eq?: any;
  $ne?: any;
  $gt?: any;
  $gte?: any;
  $lt?: any;
  $lte?: any;
}

export interface ArrayOperator {
  $in?: any[];
  $nin?: any[];
}

export interface StringOperator {
  $regex?: RegExp | string;
  $startsWith?: string;
  $endsWith?: string;
  $contains?: string;
}

export interface RangeOperator {
  $between?: [any, any];
}

export interface ExistenceOperator {
  $exists?: boolean;
}

export interface TypeOperator {
  $type?: ColumnType | 'null' | 'undefined';
}

export type FieldQuery =
  | any // Direct value for equality
  | (ComparisonOperator &
      ArrayOperator &
      StringOperator &
      RangeOperator &
      ExistenceOperator &
      TypeOperator);

export interface LogicalOperator {
  $and?: WhereQuery[];
  $or?: WhereQuery[];
  $not?: WhereQuery;
}

export type WhereQuery = {
  [field: string]: FieldQuery;
} & Partial<LogicalOperator>;

export interface SortOrder {
  column: string;
  direction: 'asc' | 'desc';
}

export interface SelectOptions {
  where?: WhereQuery;
  orderBy?: SortOrder | SortOrder[];
  limit?: number;
  offset?: number;
  select?: string[]; // Field projection
}

// Schema validation types
export enum ColumnType {
  STRING = 'string',
  NUMBER = 'number',
  BOOLEAN = 'boolean',
  DATE = 'date',
  NULL = 'null',
}

export interface ColumnDefinition {
  type: ColumnType;
  required?: boolean; // Default: true
  nullable?: boolean; // Default: false
  defaultValue?: any;
}

export type Schema = Record<string, ColumnDefinition>;

export interface SimpleDBOptions {
  dataFilePath?: string;
}

/**
 * QueryEvaluator - Evaluates query operators against row data
 */
class QueryEvaluator {
  /**
   * Evaluate a WhereQuery against a row
   */
  static evaluate(row: Row, query: WhereQuery): boolean {
    // Handle logical operators first
    if (query.$and) {
      return query.$and.every((subQuery) =>
        QueryEvaluator.evaluate(row, subQuery)
      );
    }

    if (query.$or) {
      return query.$or.some((subQuery) =>
        QueryEvaluator.evaluate(row, subQuery)
      );
    }

    if (query.$not) {
      return !QueryEvaluator.evaluate(row, query.$not);
    }

    // Evaluate field conditions
    for (const [field, condition] of Object.entries(query)) {
      // Skip logical operators
      if (field === '$and' || field === '$or' || field === '$not') {
        continue;
      }

      if (!QueryEvaluator.evaluateField(row[field], condition)) {
        return false;
      }
    }

    return true;
  }

  /**
   * Evaluate a field condition
   */
  private static evaluateField(value: any, condition: FieldQuery): boolean {
    // Handle direct value (equality check)
    if (
      condition === null ||
      condition === undefined ||
      typeof condition !== 'object' ||
      condition instanceof Date ||
      condition instanceof RegExp ||
      Array.isArray(condition)
    ) {
      return this.compareValues(value, condition);
    }

    // Handle operators
    const operators = condition as ComparisonOperator &
      ArrayOperator &
      StringOperator &
      RangeOperator &
      ExistenceOperator &
      TypeOperator;

    // Comparison operators
    if ('$eq' in operators) {
      if (!this.compareValues(value, operators.$eq)) return false;
    }

    if ('$ne' in operators) {
      if (this.compareValues(value, operators.$ne)) return false;
    }

    if ('$gt' in operators) {
      if (value <= operators.$gt) return false;
    }

    if ('$gte' in operators) {
      if (value < operators.$gte) return false;
    }

    if ('$lt' in operators) {
      if (value >= operators.$lt) return false;
    }

    if ('$lte' in operators) {
      if (value > operators.$lte) return false;
    }

    // Array operators
    if ('$in' in operators) {
      if (!operators.$in?.includes(value)) return false;
    }

    if ('$nin' in operators) {
      if (operators.$nin?.includes(value)) return false;
    }

    // String operators
    if ('$regex' in operators) {
      const regex =
        typeof operators.$regex === 'string'
          ? new RegExp(operators.$regex)
          : operators.$regex;
      if (typeof value !== 'string' || !regex?.test(value)) return false;
    }

    if ('$startsWith' in operators) {
      if (
        typeof value !== 'string' ||
        !value.startsWith(operators.$startsWith!)
      )
        return false;
    }

    if ('$endsWith' in operators) {
      if (typeof value !== 'string' || !value.endsWith(operators.$endsWith!))
        return false;
    }

    if ('$contains' in operators) {
      if (
        typeof value !== 'string' ||
        !value.includes(operators.$contains!)
      )
        return false;
    }

    // Range operator
    if ('$between' in operators) {
      const [min, max] = operators.$between!;
      if (value < min || value > max) return false;
    }

    // Existence operator
    if ('$exists' in operators) {
      const exists = value !== undefined;
      if (exists !== operators.$exists) return false;
    }

    // Type operator
    if ('$type' in operators) {
      const actualType = this.getValueType(value);
      if (actualType !== operators.$type) return false;
    }

    return true;
  }

  /**
   * Compare two values for equality (handles Date objects)
   */
  private static compareValues(a: any, b: any): boolean {
    if (a instanceof Date && b instanceof Date) {
      return a.getTime() === b.getTime();
    }
    return a === b;
  }

  /**
   * Get the type of a value
   */
  private static getValueType(
    value: any
  ): ColumnType | 'null' | 'undefined' {
    if (value === null) return 'null';
    if (value === undefined) return 'undefined';
    if (value instanceof Date) return ColumnType.DATE;

    const jsType = typeof value;
    switch (jsType) {
      case 'string':
        return ColumnType.STRING;
      case 'number':
        return ColumnType.NUMBER;
      case 'boolean':
        return ColumnType.BOOLEAN;
      default:
        return 'undefined';
    }
  }
}

export class SimpleDB {
  private data: Map<string, Row[]> = new Map();
  // Index structure: tableName -> columnName -> value -> Set of row indices
  private indexes: Map<string, Map<string, Map<any, Set<number>>>> = new Map();
  // Schema storage: tableName -> Schema
  private schemas: Map<string, Schema> = new Map();
  // Auto-save state
  private autoSaveInterval?: NodeJS.Timeout | undefined;
  private autoSaveFilepath?: string | undefined;
  // Transaction log
  private transactionLog?: TransactionLog | undefined;

  /**
   * Create a new SimpleDB instance with optional auto-load from disk
   * @param options Configuration options including optional dataFilePath for auto-load
   * @returns Promise resolving to initialized SimpleDB instance
   */
  static async create(options?: SimpleDBOptions): Promise<SimpleDB> {
    const db = new SimpleDB();

    if (options?.dataFilePath) {
      // Try to load from disk if file exists
      try {
        await db.load(options.dataFilePath);
      } catch (error) {
        // File doesn't exist - start with empty database
        if ((error as Error).message.includes('Database file not found')) {
          // Silently start with empty database
          return db;
        }
        // Re-throw other errors (invalid JSON, unsupported version, etc.)
        throw error;
      }
    }

    return db;
  }

  // Create a new table
  async createTable(tableName: string, schema?: Schema): Promise<void> {
    if (this.data.has(tableName)) {
      throw new Error(`Table ${tableName} already exists`);
    }

    // Log the operation
    if (this.transactionLog?.isActive()) {
      await this.transactionLog.append({
        type: LogEntryType.CREATE_TABLE,
        tableName,
        schema: schema ? this.serializeSchema(schema) : undefined,
      } as any);
    }

    this.data.set(tableName, []);
    this.indexes.set(tableName, new Map());
    if (schema) {
      this.schemas.set(tableName, schema);
    }
  }

  // Define or update schema for an existing table
  defineSchema(tableName: string, schema: Schema): void {
    if (!this.data.has(tableName)) {
      throw new Error(`Table ${tableName} does not exist`);
    }
    this.schemas.set(tableName, schema);
  }

  // Get schema for a table
  getSchema(tableName: string): Schema | undefined {
    return this.schemas.get(tableName);
  }

  // Validate a row against a schema
  private validateRow(
    tableName: string,
    row: Row,
    isPartialUpdate: boolean = false
  ): Row {
    const schema = this.schemas.get(tableName);
    if (!schema) {
      // No schema defined, skip validation
      return row;
    }

    const validatedRow: Row = { ...row };

    // Check all schema columns
    for (const [columnName, columnDef] of Object.entries(schema)) {
      const value = validatedRow[columnName];
      const hasValue = columnName in validatedRow;
      const isRequired = columnDef.required !== false; // Default to true
      const isNullable = columnDef.nullable === true; // Default to false

      // Handle missing values
      if (!hasValue) {
        if (isPartialUpdate) {
          // For updates, missing fields are OK
          continue;
        }

        if (columnDef.defaultValue !== undefined) {
          // Apply default value
          validatedRow[columnName] = columnDef.defaultValue;
          continue;
        }

        if (isRequired) {
          throw new Error(
            `Validation error in table ${tableName}: Column '${columnName}' is required`
          );
        }

        // Optional column without default value - skip validation
        continue;
      }

      // Handle null values
      if (value === null) {
        if (!isNullable) {
          throw new Error(
            `Validation error in table ${tableName}: Column '${columnName}' cannot be null`
          );
        }
        continue;
      }

      // Validate type
      const actualType = this.getValueType(value);
      if (actualType !== columnDef.type) {
        throw new Error(
          `Validation error in table ${tableName}: Column '${columnName}' expected type ${columnDef.type}, got ${actualType}`
        );
      }
    }

    return validatedRow;
  }

  // Get the ColumnType for a value
  private getValueType(value: any): ColumnType {
    if (value === null) {
      return ColumnType.NULL;
    }

    if (value instanceof Date) {
      return ColumnType.DATE;
    }

    const jsType = typeof value;
    switch (jsType) {
      case 'string':
        return ColumnType.STRING;
      case 'number':
        return ColumnType.NUMBER;
      case 'boolean':
        return ColumnType.BOOLEAN;
      default:
        throw new Error(`Unsupported value type: ${jsType}`);
    }
  }

  // Insert a row into a table
  async insert(tableName: string, row: Row): Promise<void> {
    const table = this.data.get(tableName);
    if (!table) {
      throw new Error(`Table ${tableName} does not exist`);
    }

    // Validate row against schema
    const validatedRow = this.validateRow(tableName, row, false);

    // Enforce primary key uniqueness on 'id' column
    if ('id' in validatedRow) {
      const existingRow = table.find((r) => r.id === validatedRow.id);
      if (existingRow) {
        throw new Error(
          `Primary key violation: Row with id=${validatedRow.id} already exists in table ${tableName}`
        );
      }
    }

    // Log the operation before applying
    if (this.transactionLog?.isActive()) {
      await this.transactionLog.append({
        type: LogEntryType.INSERT,
        tableName,
        row: this.serializeRow(validatedRow),
      } as any);
    }

    const rowIndex = table.length;
    table.push({ ...validatedRow }); // Create a copy to avoid mutation

    // Update all indexes for this table
    const tableIndexes = this.indexes.get(tableName)!;
    tableIndexes.forEach((columnIndex, columnName) => {
      const value = validatedRow[columnName];
      if (!columnIndex.has(value)) {
        columnIndex.set(value, new Set());
      }
      columnIndex.get(value)!.add(rowIndex);
    });
  }

  // Select all rows from a table
  selectAll(tableName: string): Row[] {
    const table = this.data.get(tableName);
    if (!table) {
      throw new Error(`Table ${tableName} does not exist`);
    }
    return table.map((row) => ({ ...row })); // Return copies
  }

  // Select rows matching a simple condition
  select(tableName: string, condition: (row: Row) => boolean): Row[] {
    const table = this.data.get(tableName);
    if (!table) {
      throw new Error(`Table ${tableName} does not exist`);
    }
    return table.filter(condition).map((row) => ({ ...row }));
  }

  // Select rows matching a WHERE query
  selectWhere(tableName: string, query: WhereQuery): Row[] {
    const table = this.data.get(tableName);
    if (!table) {
      throw new Error(`Table ${tableName} does not exist`);
    }
    return table
      .filter((row) => QueryEvaluator.evaluate(row, query))
      .map((row) => ({ ...row }));
  }

  // Select rows with advanced options (where, orderBy, limit, offset, select)
  selectWithOptions(tableName: string, options: SelectOptions = {}): Row[] {
    const table = this.data.get(tableName);
    if (!table) {
      throw new Error(`Table ${tableName} does not exist`);
    }

    // Step 1: Filter by where clause
    let results = table;
    if (options.where) {
      results = results.filter((row) =>
        QueryEvaluator.evaluate(row, options.where!)
      );
    }

    // Step 2: Sort
    if (options.orderBy) {
      const sortOrders = Array.isArray(options.orderBy)
        ? options.orderBy
        : [options.orderBy];

      results = [...results].sort((a, b) => {
        for (const { column, direction } of sortOrders) {
          const aVal = a[column];
          const bVal = b[column];

          let comparison = 0;
          if (aVal < bVal) comparison = -1;
          else if (aVal > bVal) comparison = 1;

          if (comparison !== 0) {
            return direction === 'asc' ? comparison : -comparison;
          }
        }
        return 0;
      });
    }

    // Step 3: Pagination
    const startIndex = options.offset ?? 0;
    const endIndex =
      options.limit !== undefined ? startIndex + options.limit : undefined;
    results = results.slice(startIndex, endIndex);

    // Step 4: Projection
    if (options.select && options.select.length > 0) {
      results = results.map((row) => {
        const projected: Row = {};
        for (const field of options.select!) {
          if (field in row) {
            projected[field] = row[field];
          }
        }
        return projected;
      });
    }

    // Step 5: Return copies
    return results.map((row) => ({ ...row }));
  }

  // Count rows matching a WHERE query
  count(tableName: string, query?: WhereQuery): number {
    const table = this.data.get(tableName);
    if (!table) {
      throw new Error(`Table ${tableName} does not exist`);
    }

    if (!query) {
      return table.length;
    }

    return table.filter((row) => QueryEvaluator.evaluate(row, query)).length;
  }

  // Delete rows matching a condition
  async delete(
    tableName: string,
    condition: (row: Row) => boolean
  ): Promise<number> {
    const table = this.data.get(tableName);
    if (!table) {
      throw new Error(`Table ${tableName} does not exist`);
    }

    // Log deletions before applying
    if (this.transactionLog?.isActive()) {
      for (let i = 0; i < table.length; i++) {
        if (condition(table[i])) {
          await this.transactionLog.append({
            type: LogEntryType.DELETE,
            tableName,
            row: this.serializeRow(table[i]),
            rowIndex: i,
          } as any);
        }
      }
    }

    const initialLength = table.length;
    const filtered = table.filter((row) => !condition(row));
    this.data.set(tableName, filtered);

    // Rebuild all indexes for this table after deletion
    const tableIndexes = this.indexes.get(tableName)!;
    tableIndexes.forEach((columnIndex, columnName) => {
      columnIndex.clear();
      filtered.forEach((row, index) => {
        const value = row[columnName];
        if (!columnIndex.has(value)) {
          columnIndex.set(value, new Set());
        }
        columnIndex.get(value)!.add(index);
      });
    });

    return initialLength - filtered.length;
  }

  // Update rows matching a condition
  async update(
    tableName: string,
    condition: (row: Row) => boolean,
    updates: Partial<Row>
  ): Promise<number> {
    const table = this.data.get(tableName);
    if (!table) {
      throw new Error(`Table ${tableName} does not exist`);
    }

    // Validate updates against schema (partial update)
    const validatedUpdates = this.validateRow(tableName, updates, true);

    // Check for primary key violations if updating 'id'
    if ('id' in validatedUpdates) {
      const conflictingRow = table.find(
        (r) => r.id === validatedUpdates.id && !condition(r)
      );
      if (conflictingRow) {
        throw new Error(
          `Primary key violation: Row with id=${validatedUpdates.id} already exists in table ${tableName}`
        );
      }
    }

    // Log updates before applying
    if (this.transactionLog?.isActive()) {
      for (let i = 0; i < table.length; i++) {
        if (condition(table[i])) {
          const oldRow = { ...table[i] };
          const newRow = { ...oldRow, ...validatedUpdates };
          await this.transactionLog.append({
            type: LogEntryType.UPDATE,
            tableName,
            oldRow: this.serializeRow(oldRow),
            newRow: this.serializeRow(newRow),
            rowIndex: i,
          } as any);
        }
      }
    }

    const tableIndexes = this.indexes.get(tableName)!;
    const indexedColumns = Array.from(tableIndexes.keys());
    const affectsIndexedColumns = indexedColumns.some(
      (col) => col in validatedUpdates
    );

    let count = 0;
    table.forEach((row) => {
      if (condition(row)) {
        Object.assign(row, validatedUpdates);
        count++;
      }
    });

    // Rebuild indexes if any indexed column was updated
    if (affectsIndexedColumns) {
      tableIndexes.forEach((columnIndex, columnName) => {
        columnIndex.clear();
        table.forEach((row, index) => {
          const value = row[columnName];
          if (!columnIndex.has(value)) {
            columnIndex.set(value, new Set());
          }
          columnIndex.get(value)!.add(index);
        });
      });
    }

    return count;
  }

  // Create an index on a specific column
  async createIndex(tableName: string, columnName: string): Promise<void> {
    const table = this.data.get(tableName);
    if (!table) {
      throw new Error(`Table ${tableName} does not exist`);
    }

    const tableIndexes = this.indexes.get(tableName)!;
    if (tableIndexes.has(columnName)) {
      throw new Error(`Index on ${tableName}.${columnName} already exists`);
    }

    // Log the operation
    if (this.transactionLog?.isActive()) {
      await this.transactionLog.append({
        type: LogEntryType.CREATE_INDEX,
        tableName,
        columnName,
      } as any);
    }

    // Build the index from existing data
    const columnIndex = new Map<any, Set<number>>();
    table.forEach((row, index) => {
      const value = row[columnName];
      if (!columnIndex.has(value)) {
        columnIndex.set(value, new Set());
      }
      columnIndex.get(value)!.add(index);
    });

    tableIndexes.set(columnName, columnIndex);
  }

  // Drop an index on a specific column
  async dropIndex(tableName: string, columnName: string): Promise<void> {
    const table = this.data.get(tableName);
    if (!table) {
      throw new Error(`Table ${tableName} does not exist`);
    }

    const tableIndexes = this.indexes.get(tableName)!;
    if (!tableIndexes.has(columnName)) {
      throw new Error(`Index on ${tableName}.${columnName} does not exist`);
    }

    // Log the operation
    if (this.transactionLog?.isActive()) {
      await this.transactionLog.append({
        type: LogEntryType.DROP_INDEX,
        tableName,
        columnName,
      } as any);
    }

    tableIndexes.delete(columnName);
  }

  // Select rows using an index (O(1) lookup)
  selectByIndex(tableName: string, columnName: string, value: any): Row[] {
    const table = this.data.get(tableName);
    if (!table) {
      throw new Error(`Table ${tableName} does not exist`);
    }

    const tableIndexes = this.indexes.get(tableName)!;
    if (!tableIndexes.has(columnName)) {
      throw new Error(`Index on ${tableName}.${columnName} does not exist`);
    }

    const columnIndex = tableIndexes.get(columnName)!;
    const rowIndices = columnIndex.get(value);

    if (!rowIndices) {
      return [];
    }

    return Array.from(rowIndices).map((index) => ({ ...table[index] }));
  }

  // Select rows using an index with range query
  selectByIndexRange(
    tableName: string,
    columnName: string,
    min: any,
    max: any,
    options?: { minInclusive?: boolean; maxInclusive?: boolean }
  ): Row[] {
    const table = this.data.get(tableName);
    if (!table) {
      throw new Error(`Table ${tableName} does not exist`);
    }

    const tableIndexes = this.indexes.get(tableName)!;
    if (!tableIndexes.has(columnName)) {
      throw new Error(`Index on ${tableName}.${columnName} does not exist`);
    }

    const minInclusive = options?.minInclusive ?? true;
    const maxInclusive = options?.maxInclusive ?? true;

    const columnIndex = tableIndexes.get(columnName)!;
    const matchingIndices = new Set<number>();

    // Iterate through all values in the index
    for (const [value, rowIndices] of columnIndex.entries()) {
      let inRange = false;

      if (minInclusive && maxInclusive) {
        inRange = value >= min && value <= max;
      } else if (minInclusive && !maxInclusive) {
        inRange = value >= min && value < max;
      } else if (!minInclusive && maxInclusive) {
        inRange = value > min && value <= max;
      } else {
        inRange = value > min && value < max;
      }

      if (inRange) {
        rowIndices.forEach((idx) => matchingIndices.add(idx));
      }
    }

    return Array.from(matchingIndices)
      .sort((a, b) => a - b) // Maintain original row order
      .map((index) => ({ ...table[index] }));
  }

  // Drop a table and all its indexes
  async dropTable(tableName: string): Promise<void> {
    if (!this.data.has(tableName)) {
      throw new Error(`Table ${tableName} does not exist`);
    }

    // Log the operation
    if (this.transactionLog?.isActive()) {
      await this.transactionLog.append({
        type: LogEntryType.DROP_TABLE,
        tableName,
      } as any);
    }

    this.data.delete(tableName);
    this.indexes.delete(tableName);
    this.schemas.delete(tableName);
  }

  // ===== PERSISTENCE METHODS =====

  /**
   * Save the entire database state to a file
   * @param filepath Path to save the database file
   */
  async save(filepath: string): Promise<void> {
    // Prepare serializable data structure
    const serializedData = {
      version: '1.0',
      tables: Array.from(this.data.entries()).map(([tableName, rows]) => ({
        name: tableName,
        rows: rows.map((row) => this.serializeRow(row)),
      })),
      schemas: Array.from(this.schemas.entries()).map(
        ([tableName, schema]) => ({
          name: tableName,
          schema: this.serializeSchema(schema),
        })
      ),
      indexes: Array.from(this.indexes.entries()).map(
        ([tableName, tableIndexes]) => ({
          name: tableName,
          columns: Array.from(tableIndexes.keys()),
        })
      ),
    };

    // Write to temporary file first for atomic operation
    const dir = path.dirname(filepath);
    const tempFilepath = path.join(dir, `.${path.basename(filepath)}.tmp`);

    try {
      // Ensure directory exists
      await fs.mkdir(dir, { recursive: true } as any);

      // Write to temp file
      await fs.writeFile(
        tempFilepath,
        JSON.stringify(serializedData, null, 2),
        'utf-8'
      );

      // Atomic rename
      await fs.rename(tempFilepath, filepath);
    } catch (error) {
      // Clean up temp file if it exists
      try {
        await fs.unlink(tempFilepath);
      } catch {
        // Ignore cleanup errors
      }
      throw new Error(`Failed to save database: ${(error as Error).message}`);
    }
  }

  /**
   * Load database state from a file
   * @param filepath Path to the database file
   */
  async load(filepath: string): Promise<void> {
    try {
      const content = await fs.readFile(filepath, 'utf-8');
      const data = JSON.parse(content);

      // Validate version
      if (!data.version || data.version !== '1.0') {
        throw new Error('Unsupported database file version');
      }

      // Clear current state
      this.data.clear();
      this.indexes.clear();
      this.schemas.clear();

      // Restore schemas first
      if (data.schemas) {
        for (const { name, schema } of data.schemas) {
          this.schemas.set(name, this.deserializeSchema(schema));
        }
      }

      // Restore tables
      if (data.tables) {
        for (const { name, rows } of data.tables) {
          this.data.set(
            name,
            rows.map((row: any) => this.deserializeRow(row))
          );
          this.indexes.set(name, new Map());
        }
      }

      // Rebuild indexes
      if (data.indexes) {
        for (const { name, columns } of data.indexes) {
          for (const columnName of columns) {
            this.createIndex(name, columnName);
          }
        }
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        throw new Error(`Database file not found: ${filepath}`);
      }
      throw new Error(`Failed to load database: ${(error as Error).message}`);
    }
  }

  /**
   * Enable auto-save functionality
   * @param filepath Path where the database will be automatically saved
   * @param intervalMs Interval in milliseconds between saves (default: 5000ms)
   */
  enableAutoSave(filepath: string, intervalMs: number = 5000): void {
    // Disable any existing auto-save
    this.disableAutoSave();

    this.autoSaveFilepath = filepath;
    this.autoSaveInterval = setInterval(async () => {
      try {
        await this.save(this.autoSaveFilepath!);
      } catch (error) {
        console.error('Auto-save failed:', (error as Error).message);
      }
    }, intervalMs);
  }

  /**
   * Disable auto-save functionality
   */
  disableAutoSave(): void {
    if (this.autoSaveInterval) {
      clearInterval(this.autoSaveInterval);
      this.autoSaveInterval = undefined;
      this.autoSaveFilepath = undefined;
    }
  }

  // Helper methods for serialization

  private serializeRow(row: Row): any {
    const serialized: any = {};
    for (const [key, value] of Object.entries(row)) {
      if (value instanceof Date) {
        serialized[key] = { __type: 'Date', value: value.toISOString() };
      } else {
        serialized[key] = value;
      }
    }
    return serialized;
  }

  private deserializeRow(row: any): Row {
    const deserialized: Row = {};
    for (const [key, value] of Object.entries(row)) {
      if (
        value &&
        typeof value === 'object' &&
        '__type' in value &&
        (value as any).__type === 'Date'
      ) {
        deserialized[key] = new Date((value as any).value);
      } else {
        deserialized[key] = value;
      }
    }
    return deserialized;
  }

  private serializeSchema(schema: Schema): any {
    const serialized: any = {};
    for (const [columnName, columnDef] of Object.entries(schema)) {
      serialized[columnName] = {
        type: columnDef.type,
        required: columnDef.required,
        nullable: columnDef.nullable,
        defaultValue:
          columnDef.defaultValue instanceof Date
            ? { __type: 'Date', value: columnDef.defaultValue.toISOString() }
            : columnDef.defaultValue,
      };
    }
    return serialized;
  }

  private deserializeSchema(schema: any): Schema {
    const deserialized: Schema = {};
    for (const [columnName, columnDef] of Object.entries(schema)) {
      const def = columnDef as any;
      deserialized[columnName] = {
        type: def.type,
        required: def.required,
        nullable: def.nullable,
        defaultValue:
          def.defaultValue &&
          typeof def.defaultValue === 'object' &&
          '__type' in def.defaultValue &&
          def.defaultValue.__type === 'Date'
            ? new Date(def.defaultValue.value)
            : def.defaultValue,
      };
    }
    return deserialized;
  }

  // ===== TRANSACTION LOG METHODS =====

  /**
   * Enable transaction logging
   * @param config Transaction log configuration
   */
  async enableTransactionLog(config: TransactionLogConfig): Promise<void> {
    if (this.transactionLog) {
      await this.transactionLog.disable();
    }

    this.transactionLog = new TransactionLog(config);
    await this.transactionLog.enable();
  }

  /**
   * Disable transaction logging
   */
  async disableTransactionLog(): Promise<void> {
    if (this.transactionLog) {
      await this.transactionLog.disable();
    }
    this.transactionLog = undefined;
  }

  /**
   * Get the transaction log instance
   */
  getTransactionLog(): TransactionLog | undefined {
    return this.transactionLog;
  }

  /**
   * Create a checkpoint - save current database state and mark it in the log
   * @param snapshotPath Path to save the checkpoint snapshot
   */
  async checkpoint(snapshotPath: string): Promise<void> {
    if (!this.transactionLog?.isActive()) {
      throw new Error('Transaction log is not enabled');
    }

    // Save the current database state
    await this.save(snapshotPath);

    // Log the checkpoint
    await this.transactionLog.append({
      type: LogEntryType.CHECKPOINT,
      snapshotPath,
    } as any);
  }

  /**
   * Recover the database from the transaction log
   * Replays all operations since the last checkpoint
   */
  async recover(): Promise<void> {
    if (!this.transactionLog?.isActive()) {
      throw new Error('Transaction log is not enabled');
    }

    // Find the last checkpoint
    const lastCheckpoint = await this.transactionLog.getLastCheckpoint();

    if (lastCheckpoint) {
      // Load the checkpoint snapshot
      await this.load(lastCheckpoint.snapshotPath);

      // Replay log entries after the checkpoint
      const entries = await this.transactionLog.readFrom(
        lastCheckpoint.sequenceNumber + 1
      );

      for (const entry of entries) {
        await this.replayLogEntry(entry);
      }
    } else {
      // No checkpoint found, replay all entries from scratch
      const entries = await this.transactionLog.readAll();

      // Clear current state
      this.data.clear();
      this.indexes.clear();
      this.schemas.clear();

      for (const entry of entries) {
        await this.replayLogEntry(entry);
      }
    }
  }

  /**
   * Replay a single log entry to restore database state
   */
  private async replayLogEntry(entry: any): Promise<void> {
    try {
      switch (entry.type) {
        case LogEntryType.CREATE_TABLE: {
          const schema = entry.schema
            ? this.deserializeSchema(entry.schema)
            : undefined;
          this.data.set(entry.tableName, []);
          this.indexes.set(entry.tableName, new Map());
          if (schema) {
            this.schemas.set(entry.tableName, schema);
          }
          break;
        }

        case LogEntryType.DROP_TABLE:
          this.data.delete(entry.tableName);
          this.indexes.delete(entry.tableName);
          this.schemas.delete(entry.tableName);
          break;

        case LogEntryType.INSERT: {
          const table = this.data.get(entry.tableName);
          if (!table) {
            throw new Error(
              `Table ${entry.tableName} does not exist during replay`
            );
          }
          const row = this.deserializeRow(entry.row);
          const rowIndex = table.length;
          table.push(row);

          // Update indexes
          const tableIndexes = this.indexes.get(entry.tableName)!;
          tableIndexes.forEach((columnIndex, columnName) => {
            const value = row[columnName];
            if (!columnIndex.has(value)) {
              columnIndex.set(value, new Set());
            }
            columnIndex.get(value)!.add(rowIndex);
          });
          break;
        }

        case LogEntryType.UPDATE: {
          const table = this.data.get(entry.tableName);
          if (!table) {
            throw new Error(
              `Table ${entry.tableName} does not exist during replay`
            );
          }
          const newRow = this.deserializeRow(entry.newRow);
          table[entry.rowIndex] = newRow;

          // Rebuild indexes for this table
          const tableIndexes = this.indexes.get(entry.tableName)!;
          tableIndexes.forEach((columnIndex) => {
            columnIndex.clear();
          });
          tableIndexes.forEach((columnIndex, columnName) => {
            table.forEach((row, index) => {
              const value = row[columnName];
              if (!columnIndex.has(value)) {
                columnIndex.set(value, new Set());
              }
              columnIndex.get(value)!.add(index);
            });
          });
          break;
        }

        case LogEntryType.DELETE: {
          const table = this.data.get(entry.tableName);
          if (!table) {
            throw new Error(
              `Table ${entry.tableName} does not exist during replay`
            );
          }
          // Note: During recovery, we need to be careful with index-based deletions
          // Since we replay in order, we mark the row as deleted and rebuild later
          table.splice(entry.rowIndex, 1);

          // Rebuild indexes
          const tableIndexes = this.indexes.get(entry.tableName)!;
          tableIndexes.forEach((columnIndex) => {
            columnIndex.clear();
          });
          tableIndexes.forEach((columnIndex, columnName) => {
            table.forEach((row, index) => {
              const value = row[columnName];
              if (!columnIndex.has(value)) {
                columnIndex.set(value, new Set());
              }
              columnIndex.get(value)!.add(index);
            });
          });
          break;
        }

        case LogEntryType.CREATE_INDEX: {
          const table = this.data.get(entry.tableName);
          if (!table) {
            throw new Error(
              `Table ${entry.tableName} does not exist during replay`
            );
          }
          const tableIndexes = this.indexes.get(entry.tableName)!;
          const columnIndex = new Map<any, Set<number>>();
          table.forEach((row, index) => {
            const value = row[entry.columnName];
            if (!columnIndex.has(value)) {
              columnIndex.set(value, new Set());
            }
            columnIndex.get(value)!.add(index);
          });
          tableIndexes.set(entry.columnName, columnIndex);
          break;
        }

        case LogEntryType.DROP_INDEX: {
          const tableIndexes = this.indexes.get(entry.tableName);
          if (tableIndexes) {
            tableIndexes.delete(entry.columnName);
          }
          break;
        }

        case LogEntryType.CHECKPOINT:
          // Checkpoint entries are markers, no action needed during replay
          break;

        default:
          console.warn(`Unknown log entry type during replay: ${entry.type}`);
      }
    } catch (error) {
      throw new Error(
        `Failed to replay log entry ${entry.sequenceNumber}: ${(error as Error).message}`
      );
    }
  }
}
