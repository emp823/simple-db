// Simple In-Memory Database Implementation

import * as fs from 'fs/promises';
import * as path from 'path';

export type Row = Record<string, any>;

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

export class SimpleDB {
  private data: Map<string, Row[]> = new Map();
  // Index structure: tableName -> columnName -> value -> Set of row indices
  private indexes: Map<string, Map<string, Map<any, Set<number>>>> = new Map();
  // Schema storage: tableName -> Schema
  private schemas: Map<string, Schema> = new Map();
  // Auto-save state
  private autoSaveInterval?: NodeJS.Timeout | undefined;
  private autoSaveFilepath?: string | undefined;

  // Create a new table
  createTable(tableName: string, schema?: Schema): void {
    if (this.data.has(tableName)) {
      throw new Error(`Table ${tableName} already exists`);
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
  insert(tableName: string, row: Row): void {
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

  // Delete rows matching a condition
  delete(tableName: string, condition: (row: Row) => boolean): number {
    const table = this.data.get(tableName);
    if (!table) {
      throw new Error(`Table ${tableName} does not exist`);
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
  update(
    tableName: string,
    condition: (row: Row) => boolean,
    updates: Partial<Row>
  ): number {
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
  createIndex(tableName: string, columnName: string): void {
    const table = this.data.get(tableName);
    if (!table) {
      throw new Error(`Table ${tableName} does not exist`);
    }

    const tableIndexes = this.indexes.get(tableName)!;
    if (tableIndexes.has(columnName)) {
      throw new Error(`Index on ${tableName}.${columnName} already exists`);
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
  dropIndex(tableName: string, columnName: string): void {
    const table = this.data.get(tableName);
    if (!table) {
      throw new Error(`Table ${tableName} does not exist`);
    }

    const tableIndexes = this.indexes.get(tableName)!;
    if (!tableIndexes.has(columnName)) {
      throw new Error(`Index on ${tableName}.${columnName} does not exist`);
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

  // Drop a table and all its indexes
  dropTable(tableName: string): void {
    if (!this.data.has(tableName)) {
      throw new Error(`Table ${tableName} does not exist`);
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
      schemas: Array.from(this.schemas.entries()).map(([tableName, schema]) => ({
        name: tableName,
        schema: this.serializeSchema(schema),
      })),
      indexes: Array.from(this.indexes.entries()).map(([tableName, tableIndexes]) => ({
        name: tableName,
        columns: Array.from(tableIndexes.keys()),
      })),
    };

    // Write to temporary file first for atomic operation
    const dir = path.dirname(filepath);
    const tempFilepath = path.join(dir, `.${path.basename(filepath)}.tmp`);

    try {
      // Ensure directory exists
      await fs.mkdir(dir, { recursive: true });

      // Write to temp file
      await fs.writeFile(tempFilepath, JSON.stringify(serializedData, null, 2), 'utf-8');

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
          this.data.set(name, rows.map((row: any) => this.deserializeRow(row)));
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
}
