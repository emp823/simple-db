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
  autoIncrement?: boolean; // Default: false. Only valid for 'id' column with NUMBER type
}

export type Schema = Record<string, ColumnDefinition>;

// Constraint types
export enum ConstraintType {
  UNIQUE = 'UNIQUE',
  CHECK = 'CHECK',
  FOREIGN_KEY = 'FOREIGN_KEY',
}

export interface BaseConstraint {
  name: string;
  type: ConstraintType;
  tableName: string;
}

export interface UniqueConstraint extends BaseConstraint {
  type: ConstraintType.UNIQUE;
  columns: string[];
}

export interface CheckConstraint extends BaseConstraint {
  type: ConstraintType.CHECK;
  check: (row: Row) => boolean;
  checkExpression?: string; // Optional string representation for serialization
}

export enum ForeignKeyAction {
  RESTRICT = 'RESTRICT', // Prevent deletion (default)
  CASCADE = 'CASCADE', // Delete dependent rows
  SET_NULL = 'SET_NULL', // Set foreign key to null
}

export interface ForeignKeyConstraint extends BaseConstraint {
  type: ConstraintType.FOREIGN_KEY;
  columns: string[];
  referencedTable: string;
  referencedColumns: string[];
  onDelete?: ForeignKeyAction;
  onUpdate?: ForeignKeyAction;
}

export type Constraint =
  | UniqueConstraint
  | CheckConstraint
  | ForeignKeyConstraint;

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
      if (typeof value !== 'string' || !value.includes(operators.$contains!))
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
  private static getValueType(value: any): ColumnType | 'null' | 'undefined' {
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
  // Constraint storage: tableName -> Constraint[]
  private constraints: Map<string, Constraint[]> = new Map();
  // Auto-increment sequences: tableName -> next ID value
  private sequences: Map<string, number> = new Map();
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

    // Validate autoIncrement if schema provided
    if (schema) {
      this.validateAutoIncrementSchema(schema);

      // Initialize sequence if autoIncrement is enabled on 'id' column
      if (schema.id?.autoIncrement) {
        this.sequences.set(tableName, 1);
      }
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
    this.constraints.set(tableName, []);
    if (schema) {
      this.schemas.set(tableName, schema);
    }
  }

  // Define or update schema for an existing table
  defineSchema(tableName: string, schema: Schema): void {
    if (!this.data.has(tableName)) {
      throw new Error(`Table ${tableName} does not exist`);
    }

    // Validate autoIncrement
    this.validateAutoIncrementSchema(schema);

    // Initialize or update sequence if autoIncrement is enabled on 'id' column
    if (schema.id?.autoIncrement) {
      if (!this.sequences.has(tableName)) {
        // Find the max existing id value to initialize sequence
        const table = this.data.get(tableName)!;
        let maxId = 0;
        for (const row of table) {
          if (typeof row.id === 'number' && row.id > maxId) {
            maxId = row.id;
          }
        }
        this.sequences.set(tableName, maxId + 1);
      }
    } else {
      // Remove sequence if autoIncrement is disabled
      this.sequences.delete(tableName);
    }

    this.schemas.set(tableName, schema);
  }

  // Validate autoIncrement schema configuration
  private validateAutoIncrementSchema(schema: Schema): void {
    for (const [columnName, columnDef] of Object.entries(schema)) {
      if (columnDef.autoIncrement) {
        // autoIncrement can only be used on 'id' column
        if (columnName !== 'id') {
          throw new Error(
            `autoIncrement can only be used on 'id' column, not '${columnName}'`
          );
        }
        // autoIncrement requires NUMBER type
        if (columnDef.type !== ColumnType.NUMBER) {
          throw new Error(
            `autoIncrement requires NUMBER type, but 'id' column has type ${columnDef.type}`
          );
        }
      }
    }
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

  // Validate constraints for a row
  private validateConstraints(
    tableName: string,
    row: Row,
    isUpdate: boolean = false,
    oldRow?: Row
  ): void {
    const constraints = this.constraints.get(tableName) || [];

    for (const constraint of constraints) {
      switch (constraint.type) {
        case ConstraintType.UNIQUE:
          this.validateUniqueConstraint(
            tableName,
            constraint as UniqueConstraint,
            row,
            isUpdate,
            oldRow
          );
          break;

        case ConstraintType.CHECK:
          this.validateCheckConstraint(constraint as CheckConstraint, row);
          break;

        case ConstraintType.FOREIGN_KEY:
          this.validateForeignKeyConstraint(
            constraint as ForeignKeyConstraint,
            row
          );
          break;
      }
    }
  }

  // Validate unique constraint
  private validateUniqueConstraint(
    tableName: string,
    constraint: UniqueConstraint,
    row: Row,
    isUpdate: boolean,
    oldRow?: Row
  ): void {
    const table = this.data.get(tableName)!;
    const values = constraint.columns.map((col) => row[col]);

    // If update, check if values actually changed
    if (isUpdate && oldRow) {
      const oldValues = constraint.columns.map((col) => oldRow[col]);
      const valuesChanged = values.some((val, idx) => val !== oldValues[idx]);
      if (!valuesChanged) {
        // Values didn't change, no need to check uniqueness
        return;
      }
    }

    // Check for existing row with same values
    const exists = table.some((existingRow) => {
      // Skip the row being updated
      if (isUpdate && oldRow && existingRow === oldRow) {
        return false;
      }

      return constraint.columns.every((col) => existingRow[col] === row[col]);
    });

    if (exists) {
      const columnList = constraint.columns.join(', ');
      const valueList = values.map((v) => String(v)).join(', ');
      throw new Error(
        `Unique constraint '${constraint.name}' violated: (${columnList}) = (${valueList}) already exists in table ${tableName}`
      );
    }
  }

  // Validate check constraint
  private validateCheckConstraint(constraint: CheckConstraint, row: Row): void {
    if (!constraint.check(row)) {
      throw new Error(
        `Check constraint '${constraint.name}' violated${constraint.checkExpression ? `: ${constraint.checkExpression}` : ''}`
      );
    }
  }

  // Validate foreign key constraint
  private validateForeignKeyConstraint(
    constraint: ForeignKeyConstraint,
    row: Row
  ): void {
    const referencedTable = this.data.get(constraint.referencedTable);
    if (!referencedTable) {
      throw new Error(
        `Referenced table '${constraint.referencedTable}' does not exist`
      );
    }

    // Get foreign key values from row
    const fkValues = constraint.columns.map((col) => row[col]);

    // Check if all FK values are null (null is allowed for FK)
    const allNull = fkValues.every((val) => val === null);
    if (allNull) {
      return; // Null foreign keys are allowed
    }

    // Find matching row in referenced table
    const exists = referencedTable.some((refRow) =>
      constraint.referencedColumns.every(
        (refCol, idx) => refRow[refCol] === fkValues[idx]
      )
    );

    if (!exists) {
      const columnList = constraint.columns.join(', ');
      const refColumnList = constraint.referencedColumns.join(', ');
      const valueList = fkValues.map((v) => String(v)).join(', ');
      throw new Error(
        `Foreign key constraint '${constraint.name}' violated: (${columnList}) = (${valueList}) does not exist in ${constraint.referencedTable}(${refColumnList})`
      );
    }
  }

  // Check if a row deletion would violate foreign key constraints
  private checkForeignKeyViolationsOnDelete(
    tableName: string,
    row: Row
  ): ForeignKeyConstraint[] {
    const violations: ForeignKeyConstraint[] = [];

    // Check all tables for foreign keys referencing this table
    for (const [otherTable, constraints] of this.constraints.entries()) {
      for (const constraint of constraints) {
        if (
          constraint.type === ConstraintType.FOREIGN_KEY &&
          (constraint as ForeignKeyConstraint).referencedTable === tableName
        ) {
          const fkConstraint = constraint as ForeignKeyConstraint;
          const otherTableData = this.data.get(otherTable)!;

          // Check if any row in other table references this row
          const hasReference = otherTableData.some((otherRow) =>
            fkConstraint.columns.every((col, idx) => {
              const refCol = fkConstraint.referencedColumns[idx];
              return otherRow[col] === row[refCol];
            })
          );

          if (hasReference) {
            violations.push(fkConstraint);
          }
        }
      }
    }

    return violations;
  }

  // Handle foreign key actions on delete
  private async handleForeignKeyOnDelete(
    tableName: string,
    row: Row
  ): Promise<void> {
    // Find all foreign keys that reference this table
    for (const [otherTable, constraints] of this.constraints.entries()) {
      for (const constraint of constraints) {
        if (
          constraint.type === ConstraintType.FOREIGN_KEY &&
          (constraint as ForeignKeyConstraint).referencedTable === tableName
        ) {
          const fkConstraint = constraint as ForeignKeyConstraint;
          const action = fkConstraint.onDelete || ForeignKeyAction.RESTRICT;

          switch (action) {
            case ForeignKeyAction.RESTRICT: {
              // Already checked in checkForeignKeyViolationsOnDelete
              break;
            }

            case ForeignKeyAction.CASCADE: {
              // Delete dependent rows
              const otherTableData = this.data.get(otherTable)!;
              const rowsToDelete = otherTableData.filter((otherRow) =>
                fkConstraint.columns.every((col, idx) => {
                  const refCol = fkConstraint.referencedColumns[idx];
                  return otherRow[col] === row[refCol];
                })
              );

              for (const rowToDelete of rowsToDelete) {
                await this.delete(otherTable, (r) => r === rowToDelete);
              }
              break;
            }

            case ForeignKeyAction.SET_NULL: {
              // Set foreign key columns to null
              const updates: Partial<Row> = {};
              fkConstraint.columns.forEach((col) => {
                updates[col] = null;
              });

              await this.update(
                otherTable,
                (otherRow) =>
                  fkConstraint.columns.every((col, idx) => {
                    const refCol = fkConstraint.referencedColumns[idx];
                    return otherRow[col] === row[refCol];
                  }),
                updates
              );
              break;
            }
          }
        }
      }
    }
  }

  // Insert a row into a table
  async insert(tableName: string, row: Row): Promise<void> {
    const table = this.data.get(tableName);
    if (!table) {
      throw new Error(`Table ${tableName} does not exist`);
    }

    // Handle auto-increment for 'id' column
    const rowToInsert = { ...row };
    const schema = this.schemas.get(tableName);
    if (schema?.id?.autoIncrement) {
      if (
        !('id' in rowToInsert) ||
        rowToInsert.id === undefined ||
        rowToInsert.id === null
      ) {
        // Auto-generate ID
        const nextId = this.sequences.get(tableName) || 1;
        rowToInsert.id = nextId;
        this.sequences.set(tableName, nextId + 1);
      } else if (typeof rowToInsert.id === 'number') {
        // Manual ID provided - update sequence if needed
        const currentSeq = this.sequences.get(tableName) || 1;
        if (rowToInsert.id >= currentSeq) {
          this.sequences.set(tableName, rowToInsert.id + 1);
        }
      }
    }

    // Validate row against schema
    const validatedRow = this.validateRow(tableName, rowToInsert, false);

    // Enforce primary key uniqueness on 'id' column
    if ('id' in validatedRow) {
      const existingRow = table.find((r) => r.id === validatedRow.id);
      if (existingRow) {
        throw new Error(
          `Primary key violation: Row with id=${validatedRow.id} already exists in table ${tableName}`
        );
      }
    }

    // Validate constraints
    this.validateConstraints(tableName, validatedRow, false);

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

    // Check foreign key constraints for rows to be deleted
    const rowsToDelete = table.filter(condition);
    for (const row of rowsToDelete) {
      const violations = this.checkForeignKeyViolationsOnDelete(tableName, row);

      // Only throw error for RESTRICT actions
      const restrictViolations = violations.filter(
        (fk) =>
          (fk.onDelete || ForeignKeyAction.RESTRICT) ===
          ForeignKeyAction.RESTRICT
      );

      if (restrictViolations.length > 0) {
        const constraintNames = restrictViolations
          .map((fk) => fk.name)
          .join(', ');
        throw new Error(
          `Cannot delete row from '${tableName}': foreign key constraint(s) ${constraintNames} would be violated`
        );
      }

      // Handle CASCADE and SET_NULL actions
      await this.handleForeignKeyOnDelete(tableName, row);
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

    // Validate constraints for each row that will be updated
    for (let i = 0; i < table.length; i++) {
      if (condition(table[i])) {
        const oldRow = { ...table[i] };
        const newRow = { ...oldRow, ...validatedUpdates };
        this.validateConstraints(tableName, newRow, true, oldRow);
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
    this.constraints.delete(tableName);
    this.sequences.delete(tableName);
  }

  // ===== CONSTRAINT MANAGEMENT METHODS =====

  /**
   * Add a constraint to a table
   * @param constraint The constraint to add
   */
  async addConstraint(constraint: Constraint): Promise<void> {
    const table = this.data.get(constraint.tableName);
    if (!table) {
      throw new Error(`Table ${constraint.tableName} does not exist`);
    }

    // Check if constraint with same name already exists
    const existingConstraints =
      this.constraints.get(constraint.tableName) || [];
    if (existingConstraints.some((c) => c.name === constraint.name)) {
      throw new Error(
        `Constraint '${constraint.name}' already exists on table ${constraint.tableName}`
      );
    }

    // For unique constraints, create an index automatically
    if (constraint.type === ConstraintType.UNIQUE) {
      const uniqueConstraint = constraint as UniqueConstraint;
      for (const column of uniqueConstraint.columns) {
        const tableIndexes = this.indexes.get(constraint.tableName)!;
        if (!tableIndexes.has(column)) {
          await this.createIndex(constraint.tableName, column);
        }
      }
    }

    // For foreign key constraints, validate that referenced table and columns exist
    if (constraint.type === ConstraintType.FOREIGN_KEY) {
      const fkConstraint = constraint as ForeignKeyConstraint;
      const refTable = this.data.get(fkConstraint.referencedTable);
      if (!refTable) {
        throw new Error(
          `Referenced table '${fkConstraint.referencedTable}' does not exist`
        );
      }

      // Validate that referenced columns exist in referenced table
      if (refTable.length > 0) {
        const firstRow = refTable[0];
        for (const refCol of fkConstraint.referencedColumns) {
          if (!(refCol in firstRow)) {
            throw new Error(
              `Referenced column '${refCol}' does not exist in table '${fkConstraint.referencedTable}'`
            );
          }
        }
      }
    }

    // Validate existing data against the new constraint
    for (const row of table) {
      switch (constraint.type) {
        case ConstraintType.CHECK:
          this.validateCheckConstraint(constraint as CheckConstraint, row);
          break;

        case ConstraintType.FOREIGN_KEY:
          this.validateForeignKeyConstraint(
            constraint as ForeignKeyConstraint,
            row
          );
          break;

        case ConstraintType.UNIQUE:
          // Uniqueness will be validated as we check each row
          break;
      }
    }

    // For unique constraints, validate uniqueness of existing data
    if (constraint.type === ConstraintType.UNIQUE) {
      const uniqueConstraint = constraint as UniqueConstraint;
      const seen = new Set<string>();

      for (const row of table) {
        const values = uniqueConstraint.columns.map((col) => row[col]);
        const key = JSON.stringify(values);

        if (seen.has(key)) {
          const columnList = uniqueConstraint.columns.join(', ');
          const valueList = values.map((v) => String(v)).join(', ');
          throw new Error(
            `Cannot add unique constraint '${constraint.name}': duplicate values exist (${columnList}) = (${valueList})`
          );
        }

        seen.add(key);
      }
    }

    // Log the operation
    if (this.transactionLog?.isActive()) {
      await this.transactionLog.append({
        type: LogEntryType.ADD_CONSTRAINT,
        constraint: this.serializeConstraint(constraint),
      } as any);
    }

    // Add constraint
    existingConstraints.push(constraint);
    this.constraints.set(constraint.tableName, existingConstraints);
  }

  /**
   * Drop a constraint from a table
   * @param tableName The table name
   * @param constraintName The constraint name
   */
  async dropConstraint(
    tableName: string,
    constraintName: string
  ): Promise<void> {
    const table = this.data.get(tableName);
    if (!table) {
      throw new Error(`Table ${tableName} does not exist`);
    }

    const existingConstraints = this.constraints.get(tableName) || [];
    const constraintIndex = existingConstraints.findIndex(
      (c) => c.name === constraintName
    );

    if (constraintIndex === -1) {
      throw new Error(
        `Constraint '${constraintName}' does not exist on table ${tableName}`
      );
    }

    // Log the operation
    if (this.transactionLog?.isActive()) {
      await this.transactionLog.append({
        type: LogEntryType.DROP_CONSTRAINT,
        tableName,
        constraintName,
      } as any);
    }

    // Remove constraint
    existingConstraints.splice(constraintIndex, 1);
    this.constraints.set(tableName, existingConstraints);
  }

  /**
   * List all constraints for a table
   * @param tableName The table name
   * @returns Array of constraints
   */
  listConstraints(tableName: string): Constraint[] {
    const table = this.data.get(tableName);
    if (!table) {
      throw new Error(`Table ${tableName} does not exist`);
    }

    return [...(this.constraints.get(tableName) || [])];
  }

  /**
   * Get a specific constraint by name
   * @param tableName The table name
   * @param constraintName The constraint name
   * @returns The constraint or undefined
   */
  getConstraint(
    tableName: string,
    constraintName: string
  ): Constraint | undefined {
    const constraints = this.constraints.get(tableName) || [];
    return constraints.find((c) => c.name === constraintName);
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
      constraints: Array.from(this.constraints.entries()).map(
        ([tableName, constraints]) => ({
          name: tableName,
          constraints: constraints.map((c) => this.serializeConstraint(c)),
        })
      ),
      sequences: Array.from(this.sequences.entries()).map(
        ([tableName, nextId]) => ({
          name: tableName,
          nextId,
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
      this.constraints.clear();
      this.sequences.clear();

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

      // Restore constraints
      if (data.constraints) {
        for (const { name, constraints } of data.constraints) {
          const deserializedConstraints = [];
          for (const serializedConstraint of constraints) {
            try {
              deserializedConstraints.push(
                this.deserializeConstraint(serializedConstraint)
              );
            } catch (error) {
              // Skip CHECK constraints that can't be deserialized
              console.warn(
                `Warning: Could not restore constraint '${serializedConstraint.name}': ${(error as Error).message}`
              );
            }
          }
          if (deserializedConstraints.length > 0) {
            this.constraints.set(name, deserializedConstraints);
          }
        }
      }

      // Restore sequences
      if (data.sequences) {
        for (const { name, nextId } of data.sequences) {
          this.sequences.set(name, nextId);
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
        autoIncrement: columnDef.autoIncrement,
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
        autoIncrement: def.autoIncrement,
      };
    }
    return deserialized;
  }

  private serializeConstraint(constraint: Constraint): any {
    const serialized: any = {
      name: constraint.name,
      type: constraint.type,
      tableName: constraint.tableName,
    };

    let checkConstraint: CheckConstraint;
    let fkConstraint: ForeignKeyConstraint;

    switch (constraint.type) {
      case ConstraintType.UNIQUE:
        serialized.columns = (constraint as UniqueConstraint).columns;
        break;

      case ConstraintType.CHECK:
        checkConstraint = constraint as CheckConstraint;
        serialized.checkExpression = checkConstraint.checkExpression;
        // Note: The check function cannot be serialized, must be recreated
        break;

      case ConstraintType.FOREIGN_KEY:
        fkConstraint = constraint as ForeignKeyConstraint;
        serialized.columns = fkConstraint.columns;
        serialized.referencedTable = fkConstraint.referencedTable;
        serialized.referencedColumns = fkConstraint.referencedColumns;
        serialized.onDelete = fkConstraint.onDelete;
        serialized.onUpdate = fkConstraint.onUpdate;
        break;
    }

    return serialized;
  }

  private deserializeConstraint(serialized: any): Constraint {
    const base = {
      name: serialized.name,
      type: serialized.type,
      tableName: serialized.tableName,
    };

    switch (serialized.type) {
      case ConstraintType.UNIQUE:
        return {
          ...base,
          type: ConstraintType.UNIQUE,
          columns: serialized.columns,
        } as UniqueConstraint;

      case ConstraintType.CHECK:
        // Note: Check functions cannot be serialized/deserialized automatically
        // They must be recreated by the application
        throw new Error(
          `Cannot deserialize CHECK constraint '${serialized.name}': check function must be recreated manually`
        );

      case ConstraintType.FOREIGN_KEY:
        return {
          ...base,
          type: ConstraintType.FOREIGN_KEY,
          columns: serialized.columns,
          referencedTable: serialized.referencedTable,
          referencedColumns: serialized.referencedColumns,
          onDelete: serialized.onDelete,
          onUpdate: serialized.onUpdate,
        } as ForeignKeyConstraint;

      default:
        throw new Error(`Unknown constraint type: ${serialized.type}`);
    }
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
      this.constraints.clear();
      this.sequences.clear();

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
            // Initialize sequence if autoIncrement is enabled
            if (schema.id?.autoIncrement) {
              this.sequences.set(entry.tableName, 1);
            }
          }
          break;
        }

        case LogEntryType.DROP_TABLE:
          this.data.delete(entry.tableName);
          this.indexes.delete(entry.tableName);
          this.schemas.delete(entry.tableName);
          this.sequences.delete(entry.tableName);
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

          // Update sequence if row has an id and autoIncrement is enabled
          const schema = this.schemas.get(entry.tableName);
          if (schema?.id?.autoIncrement && typeof row.id === 'number') {
            const currentSeq = this.sequences.get(entry.tableName) || 1;
            if (row.id >= currentSeq) {
              this.sequences.set(entry.tableName, row.id + 1);
            }
          }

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

        case LogEntryType.ADD_CONSTRAINT: {
          const constraint = this.deserializeConstraint(entry.constraint);
          const constraints = this.constraints.get(constraint.tableName) || [];
          constraints.push(constraint);
          this.constraints.set(constraint.tableName, constraints);
          break;
        }

        case LogEntryType.DROP_CONSTRAINT: {
          const constraints = this.constraints.get(entry.tableName) || [];
          const index = constraints.findIndex(
            (c) => c.name === entry.constraintName
          );
          if (index !== -1) {
            constraints.splice(index, 1);
            this.constraints.set(entry.tableName, constraints);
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
