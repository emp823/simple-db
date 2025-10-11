import { SimpleDB, ColumnType } from './database';

// Example usage
(async () => {
  const db = await SimpleDB.create();

  // Create a users table
  await db.createTable('users');

  // Insert some data
  await db.insert('users', {
    id: 1,
    name: 'Alice',
    age: 30,
    department: 'Engineering',
  });
  await db.insert('users', {
    id: 2,
    name: 'Bob',
    age: 25,
    department: 'Sales',
  });
  await db.insert('users', {
    id: 3,
    name: 'Charlie',
    age: 35,
    department: 'Engineering',
  });
  await db.insert('users', {
    id: 4,
    name: 'Diana',
    age: 28,
    department: 'Marketing',
  });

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
  await db.createIndex('users', 'department');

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
  await db.insert('users', {
    id: 5,
    name: 'Eve',
    age: 32,
    department: 'Engineering',
  });
  console.log(
    '\nEngineering employees after insert:',
    db.selectByIndex('users', 'department', 'Engineering')
  );

  // Create another index on age
  await db.createIndex('users', 'age');
  console.log(
    '\nUsers aged 30 (using index):',
    db.selectByIndex('users', 'age', 30)
  );

  // Update department - index is automatically updated
  const updated = await db.update('users', (row) => row.name === 'Bob', {
    department: 'Engineering',
  });
  console.log(`\nUpdated ${updated} row(s)`);
  console.log(
    'Engineering employees after update:',
    db.selectByIndex('users', 'department', 'Engineering')
  );

  // Delete users - index is automatically maintained
  const deleted = await db.delete('users', (row) => row.age > 32);
  console.log(`\nDeleted ${deleted} row(s)`);
  console.log(
    'Engineering employees after delete:',
    db.selectByIndex('users', 'department', 'Engineering')
  );

  // Drop an index when no longer needed
  await db.dropIndex('users', 'age');
  console.log('\nDropped age index');

  // Clean up: drop the table and all its indexes
  await db.dropTable('users');
  console.log('Dropped users table');

})();

// ===== SCHEMA VALIDATION EXAMPLES =====

console.log('\n--- Schema Validation Examples ---');

(async () => {
  const db = await SimpleDB.create();

  // Create table with schema
  await db.createTable('products', {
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
  await db.insert('products', {
    id: 1,
    name: 'Laptop',
    price: 999.99,
    category: 'Electronics',
  });
  console.log('✓ Product 1 inserted (with defaults applied)');

  await db.insert('products', {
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
    await db.insert('products', {
      id: 3,
      name: 'Chair',
      // Missing 'price' field
    } as any);
  } catch (error) {
    console.log('✗ Error (expected):', (error as Error).message);
  }

  try {
    // Wrong type
    await db.insert('products', {
      id: 4,
      name: 'Monitor',
      price: '199.99', // Should be number, not string
    } as any);
  } catch (error) {
    console.log('✗ Error (expected):', (error as Error).message);
  }

  try {
    // Null for non-nullable field
    await db.insert('products', {
      id: 5,
      name: null, // name is not nullable
      price: 99.99,
    } as any);
  } catch (error) {
    console.log('✗ Error (expected):', (error as Error).message);
  }

  // Update with validation
  console.log('\n--- Update with Validation ---');
  await db.update('products', (row) => row.id === 1, { price: 899.99 });
  console.log('✓ Updated product 1 price');

  try {
    await db.update('products', (row) => row.id === 1, {
      price: 'free',
    } as any);
  } catch (error) {
    console.log('✗ Error (expected):', (error as Error).message);
  }

  console.log('\n--- Schema Management ---');

  // Define schema for existing table
  await db.createTable('inventory');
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
  await db.dropTable('products');
  await db.dropTable('inventory');
  console.log('All tables dropped');
})();

// ===== PERSISTENCE EXAMPLES =====

console.log('\n--- Persistence Examples ---');

(async () => {
  const dbFilePath = './data/mydb.json';

  // Create a new database with some data
  const db1 = await SimpleDB.create();
  await db1.createTable('customers', {
    id: { type: ColumnType.NUMBER, required: true },
    name: { type: ColumnType.STRING, required: true },
    email: { type: ColumnType.STRING, nullable: true },
    joinedAt: { type: ColumnType.DATE, defaultValue: new Date('2024-01-01') },
  });

  await db1.insert('customers', {
    id: 1,
    name: 'John Doe',
    email: 'john@example.com',
    joinedAt: new Date('2024-03-15'),
  });
  await db1.insert('customers', { id: 2, name: 'Jane Smith', email: null });

  await db1.createIndex('customers', 'name');

  console.log('Created database with customers table');
  console.log('Customers:', db1.selectAll('customers'));

  // Save to disk
  await db1.save(dbFilePath);
  console.log(`\n✓ Database saved to ${dbFilePath}`);

  // Create a new database instance with auto-load from disk
  const db2 = await SimpleDB.create({ dataFilePath: dbFilePath });
  console.log('\n✓ Database auto-loaded from disk on startup');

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

  // Demonstrate auto-load with non-existent file (graceful handling)
  console.log('\n--- Auto-Load with Non-Existent File ---');
  const tempPath = './data/new-db.json';
  const db3 = await SimpleDB.create({ dataFilePath: tempPath });
  console.log('✓ Database created (file did not exist, starting empty)');

  // Add some data and save
  await db3.createTable('test');
  await db3.insert('test', { id: 1, value: 'hello' });
  await db3.save(tempPath);
  console.log('✓ Data saved to new file');

  // Now auto-load should work
  const db4 = await SimpleDB.create({ dataFilePath: tempPath });
  console.log('✓ Database auto-loaded from newly created file');
  console.log('Test data:', db4.selectAll('test'));

  // Clean up
  const fs = await import('fs/promises');
  await fs.rm('./data', { recursive: true, force: true });
  console.log('\n✓ Cleanup complete');
})();

// ===== TRANSACTION LOG EXAMPLES =====

console.log('\n--- Transaction Log Examples ---');

(async () => {
  const fs = await import('fs/promises');
  const logPath = './data/transaction.log';
  const checkpointPath = './data/checkpoint.json';

  // Create a new database with transaction logging enabled
  const db = await SimpleDB.create();
  await db.enableTransactionLog({ logPath });

  console.log('\n✓ Transaction log enabled');

  // Create a table and insert some data
  await db.createTable('orders', {
    id: { type: ColumnType.NUMBER, required: true },
    product: { type: ColumnType.STRING, required: true },
    quantity: { type: ColumnType.NUMBER, required: true },
    total: { type: ColumnType.NUMBER, required: true },
  });

  await db.insert('orders', {
    id: 1,
    product: 'Laptop',
    quantity: 2,
    total: 1999.98,
  });
  await db.insert('orders', {
    id: 2,
    product: 'Mouse',
    quantity: 5,
    total: 49.95,
  });
  await db.insert('orders', {
    id: 3,
    product: 'Keyboard',
    quantity: 3,
    total: 299.97,
  });

  console.log('Orders after inserts:', db.selectAll('orders'));

  // Create a checkpoint
  await db.checkpoint(checkpointPath);
  console.log('\n✓ Checkpoint created');

  // Continue making changes after checkpoint
  await db.update('orders', (row) => row.id === 1, {
    quantity: 3,
    total: 2999.97,
  });
  await db.insert('orders', {
    id: 4,
    product: 'Monitor',
    quantity: 1,
    total: 399.99,
  });
  await db.delete('orders', (row) => row.id === 2);

  console.log('\nOrders after additional changes:', db.selectAll('orders'));

  // Get transaction log stats
  const log = db.getTransactionLog();
  if (log) {
    const stats = await log.getStats();
    console.log('\nTransaction log stats:', {
      entryCount: stats.entryCount,
      sequenceNumber: stats.sequenceNumber,
      logSize: `${stats.logSize} bytes`,
    });
  }

  // Simulate a crash and recovery
  console.log('\n--- Simulating Crash and Recovery ---');

  // Save the expected state
  const expectedOrders = db.selectAll('orders');

  // Create a new database instance (simulating a restart after crash)
  const db2 = await SimpleDB.create();
  await db2.enableTransactionLog({ logPath });

  console.log('Database before recovery:', 'Empty');

  // Recover from the transaction log
  await db2.recover();
  console.log('✓ Recovery complete');

  // Verify data was recovered correctly
  try {
    const recoveredOrders = db2.selectAll('orders');
    console.log('\nRecovered orders:', recoveredOrders);

    const recoverySuccess =
      JSON.stringify(expectedOrders.sort((a, b) => a.id - b.id)) ===
      JSON.stringify(recoveredOrders.sort((a, b) => a.id - b.id));

    console.log(
      recoverySuccess
        ? '✓ Data recovered successfully!'
        : '✗ Recovery failed - data mismatch'
    );
  } catch (error) {
    console.log('✗ Recovery failed:', (error as Error).message);
  }

  // Demonstrate log inspection
  console.log('\n--- Transaction Log Inspection ---');
  if (log) {
    const allEntries = await log.readAll();
    console.log(`\nTotal log entries: ${allEntries.length}`);
    console.log('\nFirst 5 log entries:');
    allEntries.slice(0, 5).forEach((entry) => {
      console.log(
        `  [${entry.sequenceNumber}] ${entry.type} - ${entry.timestamp}`
      );
    });
  }

  // Clean up
  await db2.disableTransactionLog();
  await fs.rm('./data', { recursive: true, force: true });
  console.log('\n✓ Cleanup complete');
})();
