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
});
