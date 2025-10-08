// Simple In-Memory Database Implementation

export type Row = Record<string, any>;

export class SimpleDB {
  private data: Map<string, Row[]> = new Map();

  // Create a new table
  createTable(tableName: string): void {
    if (this.data.has(tableName)) {
      throw new Error(`Table ${tableName} already exists`);
    }
    this.data.set(tableName, []);
  }

  // Insert a row into a table
  insert(tableName: string, row: Row): void {
    const table = this.data.get(tableName);
    if (!table) {
      throw new Error(`Table ${tableName} does not exist`);
    }
    table.push({ ...row }); // Create a copy to avoid mutation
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
    let count = 0;
    table.forEach((row) => {
      if (condition(row)) {
        Object.assign(row, updates);
        count++;
      }
    });
    return count;
  }
}
