# Simple DB

A lightweight, in-memory database implementation written in TypeScript. Perfect for prototyping, testing, and small applications that need a simple data store without the complexity of a full database system.

## Features

- **In-Memory Storage**: Fast data operations with Map-based storage
- **Type-Safe**: Full TypeScript support with strict typing
- **Simple API**: Easy-to-use CRUD operations
- **Zero Dependencies**: No external runtime dependencies
- **Well Tested**: Comprehensive test suite with 100% coverage

## Installation

```bash
npm install simple-db
```

## Quick Start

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
- **No Indexing**: All queries perform linear scans

For production applications requiring persistence, transactions, or high performance, consider using a proper database system like PostgreSQL, MySQL, or SQLite.
