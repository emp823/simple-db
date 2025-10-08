import { SimpleDB } from './database';

// Example usage
const db = new SimpleDB();

// Create a users table
db.createTable('users');

// Insert some data
db.insert('users', { id: 1, name: 'Alice', age: 30 });
db.insert('users', { id: 2, name: 'Bob', age: 25 });
db.insert('users', { id: 3, name: 'Charlie', age: 35 });

// Select all users
console.log('All users:', db.selectAll('users'));

// Select users with age > 25
console.log(
  'Users over 25:',
  db.select('users', (row) => row.age > 25)
);

// Update Bob's age
const updated = db.update('users', (row) => row.name === 'Bob', { age: 26 });
console.log(`Updated ${updated} row(s)`);
console.log('After update:', db.selectAll('users'));

// Delete users over 30
const deleted = db.delete('users', (row) => row.age > 30);
console.log(`Deleted ${deleted} row(s)`);
console.log('After delete:', db.selectAll('users'));
