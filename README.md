# Simple DB

A lightweight, in-memory database implementation written in TypeScript. Perfect for prototyping, testing, and small applications that need a simple data store without the complexity of a full database system.

## Features

- **In-Memory Storage**: Fast data operations with Map-based storage
- **Primary Key Enforcement**: Automatic uniqueness constraint on `id` column
- **Schema Validation**: Define column types and validate data on insert/update
- **Indexing Support**: Create indexes on columns for O(1) lookup performance
- **Type-Safe**: Full TypeScript support with strict typing
- **Simple API**: Easy-to-use CRUD operations
- **Zero Dependencies**: No external runtime dependencies
- **Well Tested**: Comprehensive test suite with 100% coverage

## Installation

```bash
npm install simple-db
```

## Interactive CLI

SimpleDB now includes an interactive command-line interface for exploring and testing database features:

```bash
npm run cli
```

The CLI provides a REPL-style interface with:
- Colored output for better readability
- All database operations (create, insert, select, update, delete)
- Index management (create, drop, list)
- Schema definition, validation, and listing
- Persistence (save/load/auto-save)
- Write-Ahead Logging (WAL) with recovery, checkpoints, compaction, and statistics
- Pretty-printed table output
- List operations for tables, schemas, and indexes

See [DEMO.md](DEMO.md) for a complete walkthrough of CLI features.

## Quick Start (Programmatic API)

```typescript
import { SimpleDB } from 'simple-db';

const db = new SimpleDB();

// Create a table
db.createTable('users');

// Insert data
db.insert('users', { id: 1, name: 'Alice', age: 30 });
db.insert('users', { id: 2, name: 'Bob', age: 25 });

// Query data
const allUsers = db.selectAll('users');
const adults = db.select('users', (user) => user.age >= 18);

// Update data
db.update('users', (user) => user.name === 'Bob', { age: 26 });

// Delete data
db.delete('users', (user) => user.age < 18);
```

## API Reference

### `createTable(tableName: string): void`

Creates a new empty table.

```typescript
db.createTable('products');
```

### `insert(tableName: string, row: Row): void`

Inserts a new row into the specified table.

```typescript
db.insert('products', { id: 1, name: 'Laptop', price: 999 });
```

### `selectAll(tableName: string): Row[]`

Returns all rows from the specified table.

```typescript
const allProducts = db.selectAll('products');
```

### `select(tableName: string, condition: (row: Row) => boolean): Row[]`

Returns rows that match the given condition.

```typescript
const expensiveProducts = db.select('products', (row) => row.price > 500);
```

### `update(tableName: string, condition: (row: Row) => boolean, updates: Partial<Row>): number`

Updates rows that match the condition and returns the number of updated rows.

```typescript
const updatedCount = db.update('products', (row) => row.name === 'Laptop', {
  price: 899,
});
```

### `delete(tableName: string, condition: (row: Row) => boolean): number`

Deletes rows that match the condition and returns the number of deleted rows.

```typescript
const deletedCount = db.delete('products', (row) => row.price < 100);
```

### `dropTable(tableName: string): void`

Drops a table and all its associated indexes.

```typescript
db.dropTable('products');
```

## Primary Keys

Simple DB automatically enforces uniqueness on the `id` column when present. This prevents duplicate primary keys without any configuration needed.

### How It Works

Any row with an `id` field will have that value checked for uniqueness:

```typescript
db.createTable('users');

// First insert succeeds
db.insert('users', { id: 1, name: 'Alice' });

// Duplicate id throws an error
db.insert('users', { id: 1, name: 'Bob' });
// Error: Primary key violation: Row with id=1 already exists in table users
```

### Primary Key Features

- **Automatic**: No configuration required - just use an `id` column
- **Type Agnostic**: Works with any data type (number, string, etc.)
- **Update Protection**: Prevents updates that would create duplicates
- **Optional**: Tables without an `id` column work without constraints

```typescript
// Different id values work fine
db.insert('users', { id: 1, name: 'Alice' });
db.insert('users', { id: 2, name: 'Bob' }); // ✓ Success

// Can't update to duplicate id
db.update('users', (row) => row.id === 2, { id: 1 });
// Error: Primary key violation

// Tables without id column are unconstrained
db.createTable('logs');
db.insert('logs', { message: 'Event 1' });
db.insert('logs', { message: 'Event 2' }); // ✓ No id required
```

## Schema Validation

Simple DB supports optional schema validation to ensure data integrity. Define column types, required fields, nullable columns, and default values.

### Defining a Schema

Create a table with a schema to enable validation:

```typescript
import { SimpleDB, ColumnType } from 'simple-db';

const db = new SimpleDB();

// Create table with schema
db.createTable('users', {
  id: { type: ColumnType.NUMBER, required: true },
  name: { type: ColumnType.STRING, required: true },
  email: { type: ColumnType.STRING, required: false, nullable: true },
  age: { type: ColumnType.NUMBER },
  active: { type: ColumnType.BOOLEAN, required: false, defaultValue: true },
  createdAt: { type: ColumnType.DATE },
});

// Or define schema for existing table
db.createTable('products');
db.defineSchema('products', {
  id: { type: ColumnType.NUMBER },
  name: { type: ColumnType.STRING },
  price: { type: ColumnType.NUMBER },
});
```

### Supported Column Types

- `ColumnType.STRING` - String values
- `ColumnType.NUMBER` - Numeric values (integers and floats)
- `ColumnType.BOOLEAN` - Boolean values (true/false)
- `ColumnType.DATE` - Date objects
- `ColumnType.NULL` - Null values

### Column Options

Each column definition supports the following options:

- `type`: Required. The data type for the column
- `required`: Optional. Whether the column must be present (default: `true`)
- `nullable`: Optional. Whether the column can be null (default: `false`)
- `defaultValue`: Optional. Default value when the column is not provided

### Validation Examples

```typescript
// Valid insert - all required fields present
db.insert('users', {
  id: 1,
  name: 'Alice',
  age: 30,
  createdAt: new Date(),
});
// ✓ Success - 'email' is optional, 'active' gets default value true

// Invalid insert - missing required field
db.insert('users', {
  id: 2,
  age: 25,
  createdAt: new Date(),
});
// ✗ Error: Column 'name' is required

// Invalid insert - wrong type
db.insert('users', {
  id: 3,
  name: 'Bob',
  age: '25', // Should be number
  createdAt: new Date(),
});
// ✗ Error: Column 'age' expected type number, got string

// Valid insert - null value for nullable field
db.insert('users', {
  id: 4,
  name: 'Charlie',
  email: null, // email is nullable
  age: 35,
  createdAt: new Date(),
});
// ✓ Success

// Valid update - partial data
db.update('users', (row) => row.id === 1, { age: 31 });
// ✓ Success - only validates the fields being updated

// Invalid update - wrong type
db.update('users', (row) => row.id === 1, { age: '31' });
// ✗ Error: Column 'age' expected type number, got string
```

### Schema Management

```typescript
// Get schema for a table
const schema = db.getSchema('users');

// Define or update schema for existing table
db.defineSchema('users', {
  id: { type: ColumnType.NUMBER },
  name: { type: ColumnType.STRING },
  newField: { type: ColumnType.STRING, required: false },
});
```

### Tables Without Schemas

Tables created without a schema will accept any data structure, maintaining backward compatibility:

```typescript
db.createTable('flexible'); // No schema

// All of these are valid
db.insert('flexible', { foo: 'bar', baz: 123 });
db.insert('flexible', { completely: 'different', structure: true });
```

## Indexing

Indexes dramatically improve query performance by enabling O(1) lookups instead of O(n) table scans. Indexes are automatically maintained when data is inserted, updated, or deleted.

### `createIndex(tableName: string, columnName: string): void`

Creates an index on a specific column for fast lookups.

```typescript
db.createIndex('products', 'category');
```

### `selectByIndex(tableName: string, columnName: string, value: any): Row[]`

Performs an O(1) lookup using an index to find all rows where the column equals the specified value.

```typescript
// Fast O(1) lookup instead of O(n) table scan
const electronics = db.selectByIndex('products', 'category', 'Electronics');
```

### `dropIndex(tableName: string, columnName: string): void`

Removes an index when it's no longer needed.

```typescript
db.dropIndex('products', 'category');
```

### How Indexing Works

- **Index Structure**: Indexes use nested hash maps (`Map<value, Set<rowIndex>>`) for constant-time lookups
- **Automatic Maintenance**: Indexes are automatically updated on insert, update, and delete operations
- **Multiple Indexes**: Tables can have indexes on multiple columns simultaneously
- **Smart Updates**: When updating rows, indexes are only rebuilt if an indexed column is modified
- **Multiple Values**: Supports one-to-many relationships (multiple rows with the same indexed value)

### When to Use Indexes

**Use indexes when:**
- Frequently querying by a specific column (e.g., category, user_id, status)
- Data is mostly read with occasional writes
- Query performance is critical

**Avoid indexes when:**
- The table has very few rows (linear scan is already fast)
- Data changes very frequently (index maintenance overhead)
- The column has mostly unique values and you need range queries

### Indexing Example

```typescript
// Create table and add data
db.createTable('products');
db.insert('products', { id: 1, name: 'Laptop', category: 'Electronics', price: 1000 });
db.insert('products', { id: 2, name: 'Phone', category: 'Electronics', price: 500 });
db.insert('products', { id: 3, name: 'Desk', category: 'Furniture', price: 300 });

// Create index for fast category lookups
db.createIndex('products', 'category');

// O(1) lookup - much faster than filtering all rows
const electronics = db.selectByIndex('products', 'category', 'Electronics');
// Returns: [{ id: 1, name: 'Laptop', ... }, { id: 2, name: 'Phone', ... }]

// Index is automatically maintained on updates
db.update('products', (row) => row.name === 'Phone', { category: 'Mobile' });

// Index reflects the update
const electronicsAfterUpdate = db.selectByIndex('products', 'category', 'Electronics');
// Returns: [{ id: 1, name: 'Laptop', ... }] - Phone is no longer in Electronics

const mobile = db.selectByIndex('products', 'category', 'Mobile');
// Returns: [{ id: 2, name: 'Phone', category: 'Mobile', ... }]
```

## Development

### Prerequisites

- Node.js 16+
- npm or yarn

### Setup

```bash
# Clone the repository
git clone <repository-url>
cd simple-db

# Install dependencies
npm install
```

### Available Scripts

- `npm run build` - Compile TypeScript to JavaScript
- `npm run dev` - Run the example file
- `npm test` - Run the test suite
- `npm run test:watch` - Run tests in watch mode
- `npm run lint` - Check code with ESLint
- `npm run lint:fix` - Fix ESLint issues automatically
- `npm run format` - Format code with Prettier
- `npm run format:check` - Check if code is formatted correctly

### Project Structure

```
simple-db/
├── src/
│   ├── __tests__/
│   │   └── database.test.ts    # Test suite
│   ├── database.ts             # Main database implementation
│   ├── example.ts              # Usage example
│   └── index.ts                # Package exports
├── dist/                       # Compiled JavaScript (generated)
├── package.json
├── tsconfig.json              # TypeScript configuration
├── jest.config.js             # Jest test configuration
├── .eslintrc.json             # ESLint configuration
└── .prettierrc                # Prettier configuration
```

## Contributing

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/new-feature`
3. Make your changes
4. Run the tests: `npm test`
5. Run the linter: `npm run lint`
6. Commit your changes: `git commit -am 'Add new feature'`
7. Push to the branch: `git push origin feature/new-feature`
8. Submit a pull request

## License

MIT License - see the [LICENSE](LICENSE) file for details.

## Limitations

- **In-Memory Only**: Data is not persisted between application restarts
- **Single Process**: Not suitable for distributed or multi-process applications
- **No Transactions**: Operations are not atomic across multiple tables
- **No Range Queries on Indexes**: Indexes only support exact-match lookups (equality), not range queries (>, <, BETWEEN)

For production applications requiring persistence, transactions, or advanced query capabilities, consider using a proper database system like PostgreSQL, MySQL, or SQLite.
