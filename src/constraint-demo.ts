import {
  SimpleDB,
  ConstraintType,
  UniqueConstraint,
  CheckConstraint,
  ForeignKeyConstraint,
  ForeignKeyAction,
} from './database';

async function demo() {
  const db = await SimpleDB.create();

  console.log('=== Constraint Demo ===\n');

  // Create tables
  await db.createTable('users');
  await db.createTable('posts');

  console.log('1. UNIQUE Constraint Demo');
  console.log('Adding unique constraint on email...');

  // Add unique constraint on email
  const emailUniqueConstraint: UniqueConstraint = {
    name: 'uk_user_email',
    type: ConstraintType.UNIQUE,
    tableName: 'users',
    columns: ['email'],
  };
  await db.addConstraint(emailUniqueConstraint);

  // Insert users
  await db.insert('users', { id: 1, name: 'Alice', email: 'alice@example.com' });
  console.log('✓ Inserted user: Alice');

  try {
    await db.insert('users', { id: 2, name: 'Bob', email: 'alice@example.com' });
  } catch (error) {
    console.log('✗ Correctly prevented duplicate email:', (error as Error).message);
  }

  await db.insert('users', { id: 2, name: 'Bob', email: 'bob@example.com' });
  console.log('✓ Inserted user: Bob\n');

  console.log('2. CHECK Constraint Demo');
  console.log('Adding check constraint for age > 0...');

  // Add check constraint for age
  const ageCheckConstraint: CheckConstraint = {
    name: 'ck_age_positive',
    type: ConstraintType.CHECK,
    tableName: 'users',
    check: (row) => row.age === undefined || row.age > 0,
    checkExpression: 'age > 0',
  };
  await db.addConstraint(ageCheckConstraint);

  await db.insert('users', { id: 3, name: 'Charlie', email: 'charlie@example.com', age: 25 });
  console.log('✓ Inserted user: Charlie (age 25)');

  try {
    await db.insert('users', { id: 4, name: 'Dave', email: 'dave@example.com', age: -5 });
  } catch (error) {
    console.log('✗ Correctly prevented negative age:', (error as Error).message);
  }
  console.log();

  console.log('3. FOREIGN KEY Constraint Demo');
  console.log('Adding foreign key from posts to users...');

  // Add foreign key constraint
  const fkConstraint: ForeignKeyConstraint = {
    name: 'fk_post_author',
    type: ConstraintType.FOREIGN_KEY,
    tableName: 'posts',
    columns: ['author_id'],
    referencedTable: 'users',
    referencedColumns: ['id'],
    onDelete: ForeignKeyAction.CASCADE,
  };
  await db.addConstraint(fkConstraint);

  await db.insert('posts', { id: 1, title: 'Hello World', author_id: 1 });
  console.log('✓ Inserted post by Alice');

  try {
    await db.insert('posts', { id: 2, title: 'Invalid Post', author_id: 999 });
  } catch (error) {
    console.log('✗ Correctly prevented post with non-existent author:', (error as Error).message);
  }
  console.log();

  console.log('4. CASCADE DELETE Demo');
  console.log('Deleting user Alice (should cascade to posts)...');
  const beforeDelete = db.selectAll('posts').length;
  await db.delete('users', (row) => row.id === 1);
  const afterDelete = db.selectAll('posts').length;
  console.log(`✓ Posts before delete: ${beforeDelete}, after delete: ${afterDelete}`);
  console.log();

  console.log('5. List Constraints');
  const constraints = db.listConstraints('users');
  console.log(`Users table has ${constraints.length} constraints:`);
  constraints.forEach((c) => {
    console.log(`  - ${c.name} (${c.type})`);
  });
  console.log();

  console.log('=== Demo Complete ===');
}

demo().catch(console.error);
