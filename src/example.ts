import { SimpleDB, ColumnType } from './database';

// Example usage
const db = new SimpleDB();

// Create a users table
db.createTable('users');

// Insert some data
db.insert('users', {
  id: 1,
  name: 'Alice',
  age: 30,
  department: 'Engineering',
});
db.insert('users', { id: 2, name: 'Bob', age: 25, department: 'Sales' });
db.insert('users', {
  id: 3,
  name: 'Charlie',
  age: 35,
  department: 'Engineering',
});
db.insert('users', { id: 4, name: 'Diana', age: 28, department: 'Marketing' });

// Select all users
console.log('All users:', db.selectAll('users'));

// Select users with age > 25
console.log(
  'Users over 25:',
  db.select('users', (row) => row.age > 25)
);

// ===== INDEX EXAMPLES =====

// Create an index on the 'department' column for fast lookups
console.log('\n--- Creating index on department ---');
db.createIndex('users', 'department');

// Use the index for O(1) lookup by department
console.log(
  'Engineering employees (using index):',
  db.selectByIndex('users', 'department', 'Engineering')
);

console.log(
  'Sales employees (using index):',
  db.selectByIndex('users', 'department', 'Sales')
);

// Insert new user - index is automatically maintained
db.insert('users', { id: 5, name: 'Eve', age: 32, department: 'Engineering' });
console.log(
  '\nEngineering employees after insert:',
  db.selectByIndex('users', 'department', 'Engineering')
);

// Create another index on age
db.createIndex('users', 'age');
console.log(
  '\nUsers aged 30 (using index):',
  db.selectByIndex('users', 'age', 30)
);

// Update department - index is automatically updated
const updated = db.update('users', (row) => row.name === 'Bob', {
  department: 'Engineering',
});
console.log(`\nUpdated ${updated} row(s)`);
console.log(
  'Engineering employees after update:',
  db.selectByIndex('users', 'department', 'Engineering')
);

// Delete users - index is automatically maintained
const deleted = db.delete('users', (row) => row.age > 32);
console.log(`\nDeleted ${deleted} row(s)`);
console.log(
  'Engineering employees after delete:',
  db.selectByIndex('users', 'department', 'Engineering')
);

// Drop an index when no longer needed
db.dropIndex('users', 'age');
console.log('\nDropped age index');

// Clean up: drop the table and all its indexes
db.dropTable('users');
console.log('Dropped users table');

// ===== SCHEMA VALIDATION EXAMPLES =====

console.log('\n--- Schema Validation Examples ---');

// Create table with schema
db.createTable('products', {
  id: { type: ColumnType.NUMBER, required: true },
  name: { type: ColumnType.STRING, required: true },
  price: { type: ColumnType.NUMBER, required: true },
  inStock: { type: ColumnType.BOOLEAN, required: false, defaultValue: true },
  category: { type: ColumnType.STRING, nullable: true },
  createdAt: {
    type: ColumnType.DATE,
    required: false,
    defaultValue: new Date('2024-01-01'),
  },
});

console.log('\nInserting valid products...');
db.insert('products', {
  id: 1,
  name: 'Laptop',
  price: 999.99,
  category: 'Electronics',
});
console.log('✓ Product 1 inserted (with defaults applied)');

db.insert('products', {
  id: 2,
  name: 'Desk',
  price: 299.99,
  inStock: false,
  category: null, // Nullable field
  createdAt: new Date('2024-06-01'),
});
console.log('✓ Product 2 inserted');

console.log('\nAll products:', db.selectAll('products'));

// Demonstrate validation errors
console.log('\n--- Validation Error Examples ---');

try {
  // Missing required field
  db.insert('products', {
    id: 3,
    name: 'Chair',
    // Missing 'price' field
  } as any);
} catch (error) {
  console.log('✗ Error (expected):', (error as Error).message);
}

try {
  // Wrong type
  db.insert('products', {
    id: 4,
    name: 'Monitor',
    price: '199.99', // Should be number, not string
  } as any);
} catch (error) {
  console.log('✗ Error (expected):', (error as Error).message);
}

try {
  // Null for non-nullable field
  db.insert('products', {
    id: 5,
    name: null, // name is not nullable
    price: 99.99,
  } as any);
} catch (error) {
  console.log('✗ Error (expected):', (error as Error).message);
}

// Update with validation
console.log('\n--- Update with Validation ---');
db.update('products', (row) => row.id === 1, { price: 899.99 });
console.log('✓ Updated product 1 price');

try {
  db.update('products', (row) => row.id === 1, { price: 'free' } as any);
} catch (error) {
  console.log('✗ Error (expected):', (error as Error).message);
}

console.log('\n--- Schema Management ---');

// Define schema for existing table
db.createTable('inventory');
console.log('Created table without schema');

db.defineSchema('inventory', {
  sku: { type: ColumnType.STRING },
  quantity: { type: ColumnType.NUMBER },
});
console.log('Defined schema for inventory table');

// Get schema
const schema = db.getSchema('products');
console.log('\nProducts table schema:', schema);

console.log('\n--- Cleanup ---');
db.dropTable('products');
db.dropTable('inventory');
console.log('All tables dropped');

// ===== PERSISTENCE EXAMPLES =====

console.log('\n--- Persistence Examples ---');

(async () => {
  const dbFilePath = './data/mydb.json';

  // Create a new database with some data
  const db1 = new SimpleDB();
  db1.createTable('customers', {
    id: { type: ColumnType.NUMBER, required: true },
    name: { type: ColumnType.STRING, required: true },
    email: { type: ColumnType.STRING, nullable: true },
    joinedAt: { type: ColumnType.DATE, defaultValue: new Date('2024-01-01') },
  });

  db1.insert('customers', {
    id: 1,
    name: 'John Doe',
    email: 'john@example.com',
    joinedAt: new Date('2024-03-15'),
  });
  db1.insert('customers', { id: 2, name: 'Jane Smith', email: null });

  db1.createIndex('customers', 'name');

  console.log('Created database with customers table');
  console.log('Customers:', db1.selectAll('customers'));

  // Save to disk
  await db1.save(dbFilePath);
  console.log(`\n✓ Database saved to ${dbFilePath}`);

  // Create a new database instance and load from disk
  const db2 = new SimpleDB();
  await db2.load(dbFilePath);
  console.log('\n✓ Database loaded from disk');

  // Verify data was restored
  console.log('Customers after load:', db2.selectAll('customers'));

  // Verify schema was restored
  const schema = db2.getSchema('customers');
  console.log('Schema restored:', schema ? 'Yes' : 'No');

  // Verify index was restored
  const johnDoe = db2.selectByIndex('customers', 'name', 'John Doe');
  console.log('Index lookup for "John Doe":', johnDoe);

  // Verify Date objects were preserved
  const customer1 = db2.selectAll('customers')[0];
  console.log(
    'Date preserved:',
    customer1.joinedAt instanceof Date ? 'Yes' : 'No'
  );

  console.log('\n✓ All data, schemas, and indexes successfully restored!');

  // Clean up
  const fs = await import('fs/promises');
  await fs.unlink(dbFilePath);
  await fs.rmdir('./data');
  console.log('\n✓ Cleanup complete');
})();
