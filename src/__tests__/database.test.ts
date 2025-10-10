import { SimpleDB, Row, ColumnType, Schema } from '../database';

describe('SimpleDB', () => {
  let db: SimpleDB;

  beforeEach(() => {
    db = new SimpleDB();
  });

  describe('createTable', () => {
    it('should create a new table', () => {
      expect(() => db.createTable('users')).not.toThrow();
      expect(db.selectAll('users')).toEqual([]);
    });

    it('should throw error when creating table that already exists', () => {
      db.createTable('users');
      expect(() => db.createTable('users')).toThrow(
        'Table users already exists'
      );
    });
  });

  describe('insert', () => {
    beforeEach(() => {
      db.createTable('users');
    });

    it('should insert a row into existing table', () => {
      const row = { id: 1, name: 'Alice', age: 30 };
      db.insert('users', row);
      expect(db.selectAll('users')).toEqual([row]);
    });

    it('should create a copy of the inserted row', () => {
      const row = { id: 1, name: 'Alice', age: 30 };
      db.insert('users', row);
      row.name = 'Bob'; // Mutate original
      expect(db.selectAll('users')[0].name).toBe('Alice');
    });

    it('should throw error when inserting into non-existent table', () => {
      expect(() => db.insert('nonexistent', { id: 1 })).toThrow(
        'Table nonexistent does not exist'
      );
    });
  });

  describe('selectAll', () => {
    beforeEach(() => {
      db.createTable('users');
    });

    it('should return empty array for empty table', () => {
      expect(db.selectAll('users')).toEqual([]);
    });

    it('should return all rows from table', () => {
      const row1 = { id: 1, name: 'Alice' };
      const row2 = { id: 2, name: 'Bob' };
      db.insert('users', row1);
      db.insert('users', row2);
      expect(db.selectAll('users')).toEqual([row1, row2]);
    });

    it('should return copies of rows', () => {
      db.insert('users', { id: 1, name: 'Alice' });
      const result = db.selectAll('users');
      result[0].name = 'Bob';
      expect(db.selectAll('users')[0].name).toBe('Alice');
    });

    it('should throw error for non-existent table', () => {
      expect(() => db.selectAll('nonexistent')).toThrow(
        'Table nonexistent does not exist'
      );
    });
  });

  describe('select', () => {
    beforeEach(() => {
      db.createTable('users');
      db.insert('users', { id: 1, name: 'Alice', age: 30 });
      db.insert('users', { id: 2, name: 'Bob', age: 25 });
      db.insert('users', { id: 3, name: 'Charlie', age: 35 });
    });

    it('should return rows matching condition', () => {
      const result = db.select('users', (row: Row) => row.age > 25);
      expect(result).toHaveLength(2);
      expect(result).toEqual([
        { id: 1, name: 'Alice', age: 30 },
        { id: 3, name: 'Charlie', age: 35 },
      ]);
    });

    it('should return empty array when no rows match', () => {
      const result = db.select('users', (row: Row) => row.age > 50);
      expect(result).toEqual([]);
    });

    it('should return copies of rows', () => {
      const result = db.select('users', (row: Row) => row.name === 'Alice');
      result[0].name = 'Modified';
      expect(db.selectAll('users')[0].name).toBe('Alice');
    });

    it('should throw error for non-existent table', () => {
      expect(() =>
        db.select('nonexistent', (row: Row) => row.id === 1)
      ).toThrow('Table nonexistent does not exist');
    });
  });

  describe('delete', () => {
    beforeEach(() => {
      db.createTable('users');
      db.insert('users', { id: 1, name: 'Alice', age: 30 });
      db.insert('users', { id: 2, name: 'Bob', age: 25 });
      db.insert('users', { id: 3, name: 'Charlie', age: 35 });
    });

    it('should delete rows matching condition and return count', () => {
      const deletedCount = db.delete('users', (row: Row) => row.age > 30);
      expect(deletedCount).toBe(1);
      expect(db.selectAll('users')).toHaveLength(2);
      expect(db.selectAll('users')).toEqual([
        { id: 1, name: 'Alice', age: 30 },
        { id: 2, name: 'Bob', age: 25 },
      ]);
    });

    it('should return 0 when no rows match condition', () => {
      const deletedCount = db.delete('users', (row: Row) => row.age > 50);
      expect(deletedCount).toBe(0);
      expect(db.selectAll('users')).toHaveLength(3);
    });

    it('should delete all rows when all match condition', () => {
      const deletedCount = db.delete('users', () => true);
      expect(deletedCount).toBe(3);
      expect(db.selectAll('users')).toEqual([]);
    });

    it('should throw error for non-existent table', () => {
      expect(() =>
        db.delete('nonexistent', (row: Row) => row.id === 1)
      ).toThrow('Table nonexistent does not exist');
    });
  });

  describe('update', () => {
    beforeEach(() => {
      db.createTable('users');
      db.insert('users', { id: 1, name: 'Alice', age: 30 });
      db.insert('users', { id: 2, name: 'Bob', age: 25 });
      db.insert('users', { id: 3, name: 'Charlie', age: 35 });
    });

    it('should update rows matching condition and return count', () => {
      const updatedCount = db.update(
        'users',
        (row: Row) => row.name === 'Bob',
        { age: 26 }
      );
      expect(updatedCount).toBe(1);

      const bob = db.select('users', (row: Row) => row.name === 'Bob')[0];
      expect(bob.age).toBe(26);
    });

    it('should update multiple rows when multiple match', () => {
      const updatedCount = db.update('users', (row: Row) => row.age >= 30, {
        status: 'senior',
      });
      expect(updatedCount).toBe(2);

      const seniors = db.select('users', (row: Row) => row.status === 'senior');
      expect(seniors).toHaveLength(2);
    });

    it('should return 0 when no rows match condition', () => {
      const updatedCount = db.update('users', (row: Row) => row.age > 50, {
        status: 'elderly',
      });
      expect(updatedCount).toBe(0);
    });

    it('should partially update rows', () => {
      db.update('users', (row: Row) => row.name === 'Alice', { age: 31 });

      const alice = db.select('users', (row: Row) => row.name === 'Alice')[0];
      expect(alice).toEqual({ id: 1, name: 'Alice', age: 31 });
    });

    it('should throw error for non-existent table', () => {
      expect(() =>
        db.update('nonexistent', (row: Row) => row.id === 1, { name: 'test' })
      ).toThrow('Table nonexistent does not exist');
    });
  });

  describe('integration tests', () => {
    it('should handle complex workflow', () => {
      // Create multiple tables
      db.createTable('users');
      db.createTable('posts');

      // Insert data
      db.insert('users', { id: 1, name: 'Alice', role: 'admin' });
      db.insert('users', { id: 2, name: 'Bob', role: 'user' });
      db.insert('posts', { id: 1, title: 'Hello World', authorId: 1 });
      db.insert('posts', { id: 2, title: 'TypeScript Tips', authorId: 1 });

      // Query and verify
      expect(db.selectAll('users')).toHaveLength(2);
      expect(db.selectAll('posts')).toHaveLength(2);

      // Update and verify
      db.update('users', (row: Row) => row.id === 2, { role: 'moderator' });
      const bob = db.select('users', (row: Row) => row.id === 2)[0];
      expect(bob.role).toBe('moderator');

      // Delete and verify
      const deletedPosts = db.delete('posts', (row: Row) => row.authorId === 1);
      expect(deletedPosts).toBe(2);
      expect(db.selectAll('posts')).toHaveLength(0);
    });
  });

  describe('createIndex', () => {
    beforeEach(() => {
      db.createTable('users');
      db.insert('users', { id: 1, name: 'Alice', age: 30 });
      db.insert('users', { id: 2, name: 'Bob', age: 25 });
      db.insert('users', { id: 3, name: 'Charlie', age: 30 });
    });

    it('should create an index on a column', () => {
      expect(() => db.createIndex('users', 'age')).not.toThrow();
    });

    it('should throw error when creating duplicate index', () => {
      db.createIndex('users', 'age');
      expect(() => db.createIndex('users', 'age')).toThrow(
        'Index on users.age already exists'
      );
    });

    it('should throw error when creating index on non-existent table', () => {
      expect(() => db.createIndex('nonexistent', 'age')).toThrow(
        'Table nonexistent does not exist'
      );
    });

    it('should build index from existing data', () => {
      db.createIndex('users', 'age');
      const result = db.selectByIndex('users', 'age', 30);
      expect(result).toHaveLength(2);
      expect(result).toEqual([
        { id: 1, name: 'Alice', age: 30 },
        { id: 3, name: 'Charlie', age: 30 },
      ]);
    });
  });

  describe('dropIndex', () => {
    beforeEach(() => {
      db.createTable('users');
      db.createIndex('users', 'age');
    });

    it('should drop an existing index', () => {
      expect(() => db.dropIndex('users', 'age')).not.toThrow();
    });

    it('should throw error when dropping non-existent index', () => {
      expect(() => db.dropIndex('users', 'name')).toThrow(
        'Index on users.name does not exist'
      );
    });

    it('should throw error when dropping index on non-existent table', () => {
      expect(() => db.dropIndex('nonexistent', 'age')).toThrow(
        'Table nonexistent does not exist'
      );
    });
  });

  describe('selectByIndex', () => {
    beforeEach(() => {
      db.createTable('users');
      db.insert('users', { id: 1, name: 'Alice', age: 30 });
      db.insert('users', { id: 2, name: 'Bob', age: 25 });
      db.insert('users', { id: 3, name: 'Charlie', age: 30 });
      db.createIndex('users', 'age');
    });

    it('should select rows using index', () => {
      const result = db.selectByIndex('users', 'age', 30);
      expect(result).toHaveLength(2);
      expect(result).toEqual([
        { id: 1, name: 'Alice', age: 30 },
        { id: 3, name: 'Charlie', age: 30 },
      ]);
    });

    it('should return empty array when no rows match', () => {
      const result = db.selectByIndex('users', 'age', 50);
      expect(result).toEqual([]);
    });

    it('should return copies of rows', () => {
      const result = db.selectByIndex('users', 'age', 25);
      result[0].name = 'Modified';
      expect(db.selectAll('users')[1].name).toBe('Bob');
    });

    it('should throw error when index does not exist', () => {
      expect(() => db.selectByIndex('users', 'name', 'Alice')).toThrow(
        'Index on users.name does not exist'
      );
    });

    it('should throw error for non-existent table', () => {
      expect(() => db.selectByIndex('nonexistent', 'age', 30)).toThrow(
        'Table nonexistent does not exist'
      );
    });
  });

  describe('index maintenance', () => {
    beforeEach(() => {
      db.createTable('users');
      db.createIndex('users', 'age');
    });

    it('should update index when inserting new rows', () => {
      db.insert('users', { id: 1, name: 'Alice', age: 30 });
      db.insert('users', { id: 2, name: 'Bob', age: 30 });

      const result = db.selectByIndex('users', 'age', 30);
      expect(result).toHaveLength(2);
    });

    it('should update index when deleting rows', () => {
      db.insert('users', { id: 1, name: 'Alice', age: 30 });
      db.insert('users', { id: 2, name: 'Bob', age: 30 });
      db.insert('users', { id: 3, name: 'Charlie', age: 25 });

      db.delete('users', (row: Row) => row.age === 30);

      const result = db.selectByIndex('users', 'age', 30);
      expect(result).toEqual([]);

      const result25 = db.selectByIndex('users', 'age', 25);
      expect(result25).toHaveLength(1);
    });

    it('should update index when updating indexed column', () => {
      db.insert('users', { id: 1, name: 'Alice', age: 30 });
      db.insert('users', { id: 2, name: 'Bob', age: 25 });

      db.update('users', (row: Row) => row.name === 'Bob', { age: 30 });

      const result = db.selectByIndex('users', 'age', 30);
      expect(result).toHaveLength(2);

      const result25 = db.selectByIndex('users', 'age', 25);
      expect(result25).toEqual([]);
    });

    it('should not rebuild index when updating non-indexed column', () => {
      db.insert('users', { id: 1, name: 'Alice', age: 30, status: 'active' });

      // This update should not rebuild the index since 'status' is not indexed
      db.update('users', (row: Row) => row.id === 1, { status: 'inactive' });

      const result = db.selectByIndex('users', 'age', 30);
      expect(result).toHaveLength(1);
      expect(result[0].status).toBe('inactive');
    });
  });

  describe('dropTable', () => {
    beforeEach(() => {
      db.createTable('users');
      db.insert('users', { id: 1, name: 'Alice' });
      db.createIndex('users', 'name');
    });

    it('should drop table and its indexes', () => {
      expect(() => db.dropTable('users')).not.toThrow();
      expect(() => db.selectAll('users')).toThrow('Table users does not exist');
    });

    it('should throw error when dropping non-existent table', () => {
      expect(() => db.dropTable('nonexistent')).toThrow(
        'Table nonexistent does not exist'
      );
    });
  });

  describe('index integration tests', () => {
    it('should handle complex index workflow', () => {
      // Create table and add data
      db.createTable('products');
      db.insert('products', {
        id: 1,
        name: 'Laptop',
        category: 'Electronics',
        price: 1000,
      });
      db.insert('products', {
        id: 2,
        name: 'Phone',
        category: 'Electronics',
        price: 500,
      });
      db.insert('products', {
        id: 3,
        name: 'Desk',
        category: 'Furniture',
        price: 300,
      });

      // Create index on category
      db.createIndex('products', 'category');

      // Query using index
      const electronics = db.selectByIndex(
        'products',
        'category',
        'Electronics'
      );
      expect(electronics).toHaveLength(2);

      // Insert new row and verify index is updated
      db.insert('products', {
        id: 4,
        name: 'Tablet',
        category: 'Electronics',
        price: 400,
      });
      const electronicsAfterInsert = db.selectByIndex(
        'products',
        'category',
        'Electronics'
      );
      expect(electronicsAfterInsert).toHaveLength(3);

      // Update category and verify index is updated
      db.update('products', (row: Row) => row.name === 'Tablet', {
        category: 'Mobile',
      });
      const electronicsAfterUpdate = db.selectByIndex(
        'products',
        'category',
        'Electronics'
      );
      expect(electronicsAfterUpdate).toHaveLength(2);

      const mobile = db.selectByIndex('products', 'category', 'Mobile');
      expect(mobile).toHaveLength(1);

      // Delete and verify index is updated
      db.delete('products', (row: Row) => row.category === 'Electronics');
      const electronicsAfterDelete = db.selectByIndex(
        'products',
        'category',
        'Electronics'
      );
      expect(electronicsAfterDelete).toEqual([]);
    });
  });

  describe('Primary Key Enforcement', () => {
    beforeEach(() => {
      db.createTable('users');
    });

    it('should prevent inserting duplicate id values', () => {
      db.insert('users', { id: 1, name: 'Alice' });
      expect(() => db.insert('users', { id: 1, name: 'Bob' })).toThrow(
        'Primary key violation: Row with id=1 already exists in table users'
      );
    });

    it('should allow inserting different id values', () => {
      db.insert('users', { id: 1, name: 'Alice' });
      db.insert('users', { id: 2, name: 'Bob' });
      expect(db.selectAll('users')).toHaveLength(2);
    });

    it('should prevent updating to duplicate id value', () => {
      db.insert('users', { id: 1, name: 'Alice' });
      db.insert('users', { id: 2, name: 'Bob' });
      expect(() =>
        db.update('users', (row) => row.id === 2, { id: 1 })
      ).toThrow(
        'Primary key violation: Row with id=1 already exists in table users'
      );
    });

    it('should allow updating id to same value (no-op)', () => {
      db.insert('users', { id: 1, name: 'Alice' });
      expect(() =>
        db.update('users', (row) => row.id === 1, {
          id: 1,
          name: 'Alice Updated',
        })
      ).not.toThrow();
      expect(db.selectAll('users')[0].name).toBe('Alice Updated');
    });

    it('should allow tables without id column to work as before', () => {
      db.createTable('logs');
      db.insert('logs', { message: 'Log 1', timestamp: Date.now() });
      db.insert('logs', { message: 'Log 2', timestamp: Date.now() });
      expect(db.selectAll('logs')).toHaveLength(2);
    });
  });

  describe('Schema Validation', () => {
    describe('defineSchema and getSchema', () => {
      it('should define and retrieve schema', () => {
        db.createTable('users');
        const schema: Schema = {
          id: { type: ColumnType.NUMBER, required: true },
          name: { type: ColumnType.STRING, required: true },
          age: { type: ColumnType.NUMBER, required: true },
        };
        db.defineSchema('users', schema);
        expect(db.getSchema('users')).toEqual(schema);
      });

      it('should create table with schema', () => {
        const schema: Schema = {
          id: { type: ColumnType.NUMBER },
          name: { type: ColumnType.STRING },
        };
        db.createTable('users', schema);
        expect(db.getSchema('users')).toEqual(schema);
      });

      it('should throw error when defining schema for non-existent table', () => {
        const schema: Schema = {
          id: { type: ColumnType.NUMBER },
        };
        expect(() => db.defineSchema('nonexistent', schema)).toThrow(
          'Table nonexistent does not exist'
        );
      });

      it('should return undefined for table without schema', () => {
        db.createTable('users');
        expect(db.getSchema('users')).toBeUndefined();
      });
    });

    describe('Type validation', () => {
      beforeEach(() => {
        const schema: Schema = {
          id: { type: ColumnType.NUMBER },
          name: { type: ColumnType.STRING },
          age: { type: ColumnType.NUMBER },
          active: { type: ColumnType.BOOLEAN },
          createdAt: { type: ColumnType.DATE },
        };
        db.createTable('users', schema);
      });

      it('should accept valid data types', () => {
        const row = {
          id: 1,
          name: 'Alice',
          age: 30,
          active: true,
          createdAt: new Date('2024-01-01'),
        };
        expect(() => db.insert('users', row)).not.toThrow();
        expect(db.selectAll('users')).toEqual([row]);
      });

      it('should reject invalid string type', () => {
        const row = {
          id: 1,
          name: 123, // Should be string
          age: 30,
          active: true,
          createdAt: new Date(),
        };
        expect(() => db.insert('users', row)).toThrow(
          "Validation error in table users: Column 'name' expected type string, got number"
        );
      });

      it('should reject invalid number type', () => {
        const row = {
          id: '1', // Should be number
          name: 'Alice',
          age: 30,
          active: true,
          createdAt: new Date(),
        };
        expect(() => db.insert('users', row)).toThrow(
          "Validation error in table users: Column 'id' expected type number, got string"
        );
      });

      it('should reject invalid boolean type', () => {
        const row = {
          id: 1,
          name: 'Alice',
          age: 30,
          active: 'yes', // Should be boolean
          createdAt: new Date(),
        };
        expect(() => db.insert('users', row)).toThrow(
          "Validation error in table users: Column 'active' expected type boolean, got string"
        );
      });

      it('should reject invalid date type', () => {
        const row = {
          id: 1,
          name: 'Alice',
          age: 30,
          active: true,
          createdAt: '2024-01-01', // Should be Date object
        };
        expect(() => db.insert('users', row)).toThrow(
          "Validation error in table users: Column 'createdAt' expected type date, got string"
        );
      });
    });

    describe('Required fields', () => {
      beforeEach(() => {
        const schema: Schema = {
          id: { type: ColumnType.NUMBER, required: true },
          name: { type: ColumnType.STRING, required: true },
          email: { type: ColumnType.STRING, required: false },
        };
        db.createTable('users', schema);
      });

      it('should accept row with all required fields', () => {
        const row = { id: 1, name: 'Alice' };
        expect(() => db.insert('users', row)).not.toThrow();
      });

      it('should reject row missing required field', () => {
        const row = { id: 1 }; // Missing name
        expect(() => db.insert('users', row)).toThrow(
          "Validation error in table users: Column 'name' is required"
        );
      });

      it('should accept row missing optional field', () => {
        const row = { id: 1, name: 'Alice' }; // Email is optional
        expect(() => db.insert('users', row)).not.toThrow();
        expect(db.selectAll('users')).toEqual([row]);
      });

      it('should accept row with optional field included', () => {
        const row = { id: 1, name: 'Alice', email: 'alice@example.com' };
        expect(() => db.insert('users', row)).not.toThrow();
        expect(db.selectAll('users')).toEqual([row]);
      });
    });

    describe('Nullable fields', () => {
      beforeEach(() => {
        const schema: Schema = {
          id: { type: ColumnType.NUMBER },
          name: { type: ColumnType.STRING, nullable: false },
          email: { type: ColumnType.STRING, nullable: true },
        };
        db.createTable('users', schema);
      });

      it('should reject null value for non-nullable field', () => {
        const row = { id: 1, name: null, email: 'alice@example.com' };
        expect(() => db.insert('users', row)).toThrow(
          "Validation error in table users: Column 'name' cannot be null"
        );
      });

      it('should accept null value for nullable field', () => {
        const row = { id: 1, name: 'Alice', email: null };
        expect(() => db.insert('users', row)).not.toThrow();
        expect(db.selectAll('users')).toEqual([row]);
      });

      it('should accept non-null value for nullable field', () => {
        const row = { id: 1, name: 'Alice', email: 'alice@example.com' };
        expect(() => db.insert('users', row)).not.toThrow();
        expect(db.selectAll('users')).toEqual([row]);
      });
    });

    describe('Default values', () => {
      beforeEach(() => {
        const schema: Schema = {
          id: { type: ColumnType.NUMBER },
          name: { type: ColumnType.STRING },
          status: {
            type: ColumnType.STRING,
            required: false,
            defaultValue: 'active',
          },
          createdAt: {
            type: ColumnType.DATE,
            required: false,
            defaultValue: new Date('2024-01-01'),
          },
        };
        db.createTable('users', schema);
      });

      it('should apply default value when field is missing', () => {
        const row = { id: 1, name: 'Alice' };
        db.insert('users', row);
        const result = db.selectAll('users')[0];
        expect(result.status).toBe('active');
        expect(result.createdAt).toEqual(new Date('2024-01-01'));
      });

      it('should not apply default value when field is provided', () => {
        const customDate = new Date('2024-06-01');
        const row = {
          id: 1,
          name: 'Alice',
          status: 'inactive',
          createdAt: customDate,
        };
        db.insert('users', row);
        const result = db.selectAll('users')[0];
        expect(result.status).toBe('inactive');
        expect(result.createdAt).toEqual(customDate);
      });

      it('should apply default for one field but not another', () => {
        const row = { id: 1, name: 'Alice', status: 'pending' };
        db.insert('users', row);
        const result = db.selectAll('users')[0];
        expect(result.status).toBe('pending');
        expect(result.createdAt).toEqual(new Date('2024-01-01'));
      });
    });

    describe('Validation on update', () => {
      beforeEach(() => {
        const schema: Schema = {
          id: { type: ColumnType.NUMBER },
          name: { type: ColumnType.STRING },
          age: { type: ColumnType.NUMBER },
          active: { type: ColumnType.BOOLEAN },
        };
        db.createTable('users', schema);
        db.insert('users', { id: 1, name: 'Alice', age: 30, active: true });
      });

      it('should accept valid update', () => {
        expect(() =>
          db.update('users', (row) => row.id === 1, { age: 31 })
        ).not.toThrow();
        expect(db.selectAll('users')[0].age).toBe(31);
      });

      it('should reject update with wrong type', () => {
        expect(() =>
          db.update('users', (row) => row.id === 1, { age: '31' as any })
        ).toThrow(
          "Validation error in table users: Column 'age' expected type number, got string"
        );
      });

      it('should allow partial update without all required fields', () => {
        // Updates can be partial - only the fields being updated are validated
        expect(() =>
          db.update('users', (row) => row.id === 1, { name: 'Bob' })
        ).not.toThrow();
        const result = db.selectAll('users')[0];
        expect(result.name).toBe('Bob');
        expect(result.age).toBe(30); // Unchanged
      });

      it('should reject null value for non-nullable field in update', () => {
        const schema: Schema = {
          id: { type: ColumnType.NUMBER },
          name: { type: ColumnType.STRING, nullable: false },
        };
        db.createTable('products', schema);
        db.insert('products', { id: 1, name: 'Product 1' });

        expect(() =>
          db.update('products', (row) => row.id === 1, { name: null })
        ).toThrow(
          "Validation error in table products: Column 'name' cannot be null"
        );
      });
    });

    describe('Schema validation with indexes', () => {
      it('should maintain indexes with validated data', () => {
        const schema: Schema = {
          id: { type: ColumnType.NUMBER },
          category: { type: ColumnType.STRING },
          price: { type: ColumnType.NUMBER },
        };
        db.createTable('products', schema);
        db.createIndex('products', 'category');

        db.insert('products', {
          id: 1,
          category: 'Electronics',
          price: 100,
        });
        db.insert('products', { id: 2, category: 'Electronics', price: 200 });

        const result = db.selectByIndex('products', 'category', 'Electronics');
        expect(result).toHaveLength(2);
      });

      it('should reject invalid data even with index', () => {
        const schema: Schema = {
          id: { type: ColumnType.NUMBER },
          category: { type: ColumnType.STRING },
        };
        db.createTable('products', schema);
        db.createIndex('products', 'category');

        expect(() => db.insert('products', { id: 1, category: 123 })).toThrow(
          "Validation error in table products: Column 'category' expected type string, got number"
        );
      });
    });

    describe('Tables without schema', () => {
      it('should allow any data when no schema is defined', () => {
        db.createTable('untyped');

        // Should accept any shape of data
        db.insert('untyped', { foo: 'bar', baz: 123 });
        db.insert('untyped', { completely: 'different', structure: true });
        db.insert('untyped', { a: 1, b: 2, c: 3, d: 4 });

        expect(db.selectAll('untyped')).toHaveLength(3);
      });
    });

    describe('Complex validation scenarios', () => {
      it('should handle all column types together', () => {
        const schema: Schema = {
          id: { type: ColumnType.NUMBER, required: true },
          name: { type: ColumnType.STRING, required: true },
          age: { type: ColumnType.NUMBER, nullable: true },
          active: {
            type: ColumnType.BOOLEAN,
            required: false,
            defaultValue: true,
          },
          createdAt: { type: ColumnType.DATE, required: false },
          notes: {
            type: ColumnType.STRING,
            required: false,
            nullable: true,
          },
        };
        db.createTable('users', schema);

        // Insert with all fields
        db.insert('users', {
          id: 1,
          name: 'Alice',
          age: 30,
          active: false,
          createdAt: new Date('2024-01-01'),
          notes: 'Test user',
        });

        // Insert with minimal fields
        db.insert('users', {
          id: 2,
          name: 'Bob',
          age: null,
        });

        // Insert with some optional fields
        db.insert('users', {
          id: 3,
          name: 'Charlie',
          age: 25,
          notes: null,
        });

        const users = db.selectAll('users');
        expect(users).toHaveLength(3);
        expect(users[0].active).toBe(false);
        expect(users[1].active).toBe(true); // Default value applied
        expect(users[1].age).toBeNull();
        expect(users[2].notes).toBeNull();
      });
    });
  });

  describe('Persistence', () => {
    const testDbPath = './test-db.json';

    // Clean up test file after each test
    afterEach(async () => {
      const fs = await import('fs/promises');
      try {
        await fs.unlink(testDbPath);
      } catch {
        // Ignore if file doesn't exist
      }
    });

    describe('save and load', () => {
      it('should save and load an empty database', async () => {
        await db.save(testDbPath);

        const db2 = new SimpleDB();
        await db2.load(testDbPath);

        expect(db2.selectAll).toBeDefined();
      });

      it('should save and load tables with data', async () => {
        db.createTable('users');
        db.insert('users', { id: 1, name: 'Alice', age: 30 });
        db.insert('users', { id: 2, name: 'Bob', age: 25 });

        await db.save(testDbPath);

        const db2 = new SimpleDB();
        await db2.load(testDbPath);

        expect(db2.selectAll('users')).toEqual([
          { id: 1, name: 'Alice', age: 30 },
          { id: 2, name: 'Bob', age: 25 },
        ]);
      });

      it('should save and load multiple tables', async () => {
        db.createTable('users');
        db.createTable('posts');
        db.insert('users', { id: 1, name: 'Alice' });
        db.insert('posts', { id: 1, title: 'Hello World', authorId: 1 });

        await db.save(testDbPath);

        const db2 = new SimpleDB();
        await db2.load(testDbPath);

        expect(db2.selectAll('users')).toEqual([{ id: 1, name: 'Alice' }]);
        expect(db2.selectAll('posts')).toEqual([
          { id: 1, title: 'Hello World', authorId: 1 },
        ]);
      });

      it('should preserve schemas', async () => {
        const schema: Schema = {
          id: { type: ColumnType.NUMBER, required: true },
          name: { type: ColumnType.STRING, nullable: false },
          age: { type: ColumnType.NUMBER, required: false },
        };
        db.createTable('users', schema);

        await db.save(testDbPath);

        const db2 = new SimpleDB();
        await db2.load(testDbPath);

        expect(db2.getSchema('users')).toEqual(schema);
      });

      it('should preserve default values in schema', async () => {
        const schema: Schema = {
          id: { type: ColumnType.NUMBER },
          status: {
            type: ColumnType.STRING,
            required: false,
            defaultValue: 'active',
          },
        };
        db.createTable('users', schema);

        await db.save(testDbPath);

        const db2 = new SimpleDB();
        await db2.load(testDbPath);

        // Insert should use default value
        db2.insert('users', { id: 1 });
        expect(db2.selectAll('users')[0].status).toBe('active');
      });

      it('should preserve Date objects', async () => {
        db.createTable('events');
        const testDate = new Date('2024-03-15T10:30:00Z');
        db.insert('events', { id: 1, name: 'Meeting', date: testDate });

        await db.save(testDbPath);

        const db2 = new SimpleDB();
        await db2.load(testDbPath);

        const event = db2.selectAll('events')[0];
        expect(event.date).toBeInstanceOf(Date);
        expect(event.date.toISOString()).toBe(testDate.toISOString());
      });

      it('should preserve Date objects in schema default values', async () => {
        const defaultDate = new Date('2024-01-01');
        const schema: Schema = {
          id: { type: ColumnType.NUMBER },
          createdAt: {
            type: ColumnType.DATE,
            required: false,
            defaultValue: defaultDate,
          },
        };
        db.createTable('records', schema);

        await db.save(testDbPath);

        const db2 = new SimpleDB();
        await db2.load(testDbPath);

        db2.insert('records', { id: 1 });
        const record = db2.selectAll('records')[0];
        expect(record.createdAt).toBeInstanceOf(Date);
        expect(record.createdAt.toISOString()).toBe(defaultDate.toISOString());
      });

      it('should rebuild indexes after loading', async () => {
        db.createTable('products');
        db.insert('products', { id: 1, category: 'Electronics', price: 100 });
        db.insert('products', { id: 2, category: 'Electronics', price: 200 });
        db.insert('products', { id: 3, category: 'Books', price: 20 });
        db.createIndex('products', 'category');

        await db.save(testDbPath);

        const db2 = new SimpleDB();
        await db2.load(testDbPath);

        const electronics = db2.selectByIndex(
          'products',
          'category',
          'Electronics'
        );
        expect(electronics).toHaveLength(2);
        expect(electronics).toEqual([
          { id: 1, category: 'Electronics', price: 100 },
          { id: 2, category: 'Electronics', price: 200 },
        ]);
      });

      it('should rebuild multiple indexes', async () => {
        db.createTable('products');
        db.insert('products', {
          id: 1,
          category: 'Electronics',
          brand: 'Apple',
          price: 100,
        });
        db.insert('products', {
          id: 2,
          category: 'Electronics',
          brand: 'Samsung',
          price: 200,
        });
        db.createIndex('products', 'category');
        db.createIndex('products', 'brand');

        await db.save(testDbPath);

        const db2 = new SimpleDB();
        await db2.load(testDbPath);

        const electronics = db2.selectByIndex(
          'products',
          'category',
          'Electronics'
        );
        expect(electronics).toHaveLength(2);

        const apple = db2.selectByIndex('products', 'brand', 'Apple');
        expect(apple).toHaveLength(1);
        expect(apple[0].brand).toBe('Apple');
      });

      it('should handle null values correctly', async () => {
        const schema: Schema = {
          id: { type: ColumnType.NUMBER },
          email: { type: ColumnType.STRING, nullable: true },
        };
        db.createTable('users', schema);
        db.insert('users', { id: 1, email: null });
        db.insert('users', { id: 2, email: 'test@example.com' });

        await db.save(testDbPath);

        const db2 = new SimpleDB();
        await db2.load(testDbPath);

        const users = db2.selectAll('users');
        expect(users[0].email).toBeNull();
        expect(users[1].email).toBe('test@example.com');
      });

      it('should throw error when loading non-existent file', async () => {
        const db2 = new SimpleDB();
        await expect(db2.load('./nonexistent.json')).rejects.toThrow(
          'Database file not found'
        );
      });

      it('should throw error when loading invalid JSON', async () => {
        const fs = await import('fs/promises');
        await fs.writeFile(testDbPath, 'invalid json', 'utf-8');

        const db2 = new SimpleDB();
        await expect(db2.load(testDbPath)).rejects.toThrow(
          'Failed to load database'
        );
      });

      it('should throw error for unsupported version', async () => {
        const fs = await import('fs/promises');
        await fs.writeFile(
          testDbPath,
          JSON.stringify({ version: '2.0', tables: [] }),
          'utf-8'
        );

        const db2 = new SimpleDB();
        await expect(db2.load(testDbPath)).rejects.toThrow(
          'Unsupported database file version'
        );
      });

      it('should save to nested directory path', async () => {
        const nestedPath = './test-data/nested/db.json';
        db.createTable('users');
        db.insert('users', { id: 1, name: 'Alice' });

        await db.save(nestedPath);

        const db2 = new SimpleDB();
        await db2.load(nestedPath);

        expect(db2.selectAll('users')).toEqual([{ id: 1, name: 'Alice' }]);

        // Cleanup
        const fs = await import('fs/promises');
        await fs.unlink(nestedPath);
        await fs.rmdir('./test-data/nested');
        await fs.rmdir('./test-data');
      });

      it('should handle complex data types in rows', async () => {
        db.createTable('data');
        db.insert('data', {
          id: 1,
          string: 'hello',
          number: 42,
          boolean: true,
          date: new Date('2024-01-01'),
          nullValue: null,
        });

        await db.save(testDbPath);

        const db2 = new SimpleDB();
        await db2.load(testDbPath);

        const row = db2.selectAll('data')[0];
        expect(row.string).toBe('hello');
        expect(row.number).toBe(42);
        expect(row.boolean).toBe(true);
        expect(row.date).toBeInstanceOf(Date);
        expect(row.nullValue).toBeNull();
      });
    });

    describe('enableAutoSave and disableAutoSave', () => {
      it('should auto-save at intervals', async () => {
        db.createTable('users');
        db.enableAutoSave(testDbPath, 100); // 100ms interval

        db.insert('users', { id: 1, name: 'Alice' });

        // Wait for auto-save to happen
        await new Promise((resolve) => setTimeout(resolve, 150));

        db.disableAutoSave();

        // Verify file was created and contains data
        const db2 = new SimpleDB();
        await db2.load(testDbPath);
        expect(db2.selectAll('users')).toEqual([{ id: 1, name: 'Alice' }]);
      });

      it('should disable auto-save', async () => {
        db.createTable('users');
        db.enableAutoSave(testDbPath, 100);
        db.disableAutoSave();

        db.insert('users', { id: 1, name: 'Alice' });

        // Wait to ensure no auto-save happens
        await new Promise((resolve) => setTimeout(resolve, 150));

        // File should not exist
        const fs = await import('fs/promises');
        await expect(fs.access(testDbPath)).rejects.toThrow();
      });

      it('should replace existing auto-save when called again', async () => {
        const path1 = './test-db-1.json';
        const path2 = './test-db-2.json';

        db.createTable('users');
        db.enableAutoSave(path1, 100);
        db.enableAutoSave(path2, 100); // Should replace the first one

        db.insert('users', { id: 1, name: 'Alice' });

        // Wait for auto-save
        await new Promise((resolve) => setTimeout(resolve, 150));

        db.disableAutoSave();

        // Check that only path2 was saved
        const fs = await import('fs/promises');
        await expect(fs.access(path2)).resolves.not.toThrow();

        // Cleanup
        try {
          await fs.unlink(path1);
        } catch {
          // Expected to not exist
        }
        await fs.unlink(path2);
      });
    });

    describe('Atomic writes', () => {
      it('should not corrupt existing file on save error', async () => {
        db.createTable('users');
        db.insert('users', { id: 1, name: 'Alice' });
        await db.save(testDbPath);

        // Try to save to an invalid path (directory instead of file)
        // This simulates a save error
        const invalidPath = '/invalid/path/that/does/not/exist/db.json';
        await expect(db.save(invalidPath)).rejects.toThrow(
          'Failed to save database'
        );

        // Original file should still be intact
        const db2 = new SimpleDB();
        await db2.load(testDbPath);
        expect(db2.selectAll('users')).toEqual([{ id: 1, name: 'Alice' }]);
      });
    });
  });
});
