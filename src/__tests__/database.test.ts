import { SimpleDB, Row, ColumnType, Schema } from '../database';

describe('SimpleDB', () => {
  let db: SimpleDB;

  beforeEach(() => {
    db = new SimpleDB();
  });

  describe('createTable', () => {
    it('should create a new table', async () => {
      await expect(db.createTable('users')).resolves.not.toThrow();
      expect(db.selectAll('users')).toEqual([]);
    });

    it('should throw error when creating table that already exists', async () => {
      await db.createTable('users');
      await expect(db.createTable('users')).rejects.toThrow(
        'Table users already exists'
      );
    });
  });

  describe('insert', () => {
    beforeEach(async () => {
      await db.createTable('users');
    });

    it('should insert a row into existing table', async () => {
      const row = { id: 1, name: 'Alice', age: 30 };
      await db.insert('users', row);
      expect(db.selectAll('users')).toEqual([row]);
    });

    it('should create a copy of the inserted row', async () => {
      const row = { id: 1, name: 'Alice', age: 30 };
      await db.insert('users', row);
      row.name = 'Bob'; // Mutate original
      expect(db.selectAll('users')[0].name).toBe('Alice');
    });

    it('should throw error when inserting into non-existent table', async () => {
      await expect(db.insert('nonexistent', { id: 1 })).rejects.toThrow(
        'Table nonexistent does not exist'
      );
    });
  });

  describe('selectAll', () => {
    beforeEach(async () => {
      await db.createTable('users');
    });

    it('should return empty array for empty table', () => {
      expect(db.selectAll('users')).toEqual([]);
    });

    it('should return all rows from table', async () => {
      const row1 = { id: 1, name: 'Alice' };
      const row2 = { id: 2, name: 'Bob' };
      await db.insert('users', row1);
      await db.insert('users', row2);
      expect(db.selectAll('users')).toEqual([row1, row2]);
    });

    it('should return copies of rows', async () => {
      await db.insert('users', { id: 1, name: 'Alice' });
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
    beforeEach(async () => {
      await db.createTable('users');
      await db.insert('users', { id: 1, name: 'Alice', age: 30 });
      await db.insert('users', { id: 2, name: 'Bob', age: 25 });
      await db.insert('users', { id: 3, name: 'Charlie', age: 35 });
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
    beforeEach(async () => {
      await db.createTable('users');
      await db.insert('users', { id: 1, name: 'Alice', age: 30 });
      await db.insert('users', { id: 2, name: 'Bob', age: 25 });
      await db.insert('users', { id: 3, name: 'Charlie', age: 35 });
    });

    it('should delete rows matching condition and return count', async () => {
      const deletedCount = await db.delete('users', (row: Row) => row.age > 30);
      expect(deletedCount).toBe(1);
      expect(db.selectAll('users')).toHaveLength(2);
      expect(db.selectAll('users')).toEqual([
        { id: 1, name: 'Alice', age: 30 },
        { id: 2, name: 'Bob', age: 25 },
      ]);
    });

    it('should return 0 when no rows match condition', async () => {
      const deletedCount = await db.delete('users', (row: Row) => row.age > 50);
      expect(deletedCount).toBe(0);
      expect(db.selectAll('users')).toHaveLength(3);
    });

    it('should delete all rows when all match condition', async () => {
      const deletedCount = await db.delete('users', () => true);
      expect(deletedCount).toBe(3);
      expect(db.selectAll('users')).toEqual([]);
    });

    it('should throw error for non-existent table', async () => {
      await expect(
        db.delete('nonexistent', (row: Row) => row.id === 1)
      ).rejects.toThrow('Table nonexistent does not exist');
    });
  });

  describe('update', () => {
    beforeEach(async () => {
      await db.createTable('users');
      await db.insert('users', { id: 1, name: 'Alice', age: 30 });
      await db.insert('users', { id: 2, name: 'Bob', age: 25 });
      await db.insert('users', { id: 3, name: 'Charlie', age: 35 });
    });

    it('should update rows matching condition and return count', async () => {
      const updatedCount = await db.update(
        'users',
        (row: Row) => row.name === 'Bob',
        { age: 26 }
      );
      expect(updatedCount).toBe(1);

      const bob = db.select('users', (row: Row) => row.name === 'Bob')[0];
      expect(bob.age).toBe(26);
    });

    it('should update multiple rows when multiple match', async () => {
      const updatedCount = await db.update(
        'users',
        (row: Row) => row.age >= 30,
        {
          status: 'senior',
        }
      );
      expect(updatedCount).toBe(2);

      const seniors = db.select('users', (row: Row) => row.status === 'senior');
      expect(seniors).toHaveLength(2);
    });

    it('should return 0 when no rows match condition', async () => {
      const updatedCount = await db.update(
        'users',
        (row: Row) => row.age > 50,
        {
          status: 'elderly',
        }
      );
      expect(updatedCount).toBe(0);
    });

    it('should partially update rows', async () => {
      await db.update('users', (row: Row) => row.name === 'Alice', { age: 31 });

      const alice = db.select('users', (row: Row) => row.name === 'Alice')[0];
      expect(alice).toEqual({ id: 1, name: 'Alice', age: 31 });
    });

    it('should throw error for non-existent table', async () => {
      await expect(
        db.update('nonexistent', (row: Row) => row.id === 1, { name: 'test' })
      ).rejects.toThrow('Table nonexistent does not exist');
    });
  });

  describe('integration tests', () => {
    it('should handle complex workflow', async () => {
      // Create multiple tables
      await db.createTable('users');
      await db.createTable('posts');

      // Insert data
      await db.insert('users', { id: 1, name: 'Alice', role: 'admin' });
      await db.insert('users', { id: 2, name: 'Bob', role: 'user' });
      await db.insert('posts', { id: 1, title: 'Hello World', authorId: 1 });
      await db.insert('posts', {
        id: 2,
        title: 'TypeScript Tips',
        authorId: 1,
      });

      // Query and verify
      expect(db.selectAll('users')).toHaveLength(2);
      expect(db.selectAll('posts')).toHaveLength(2);

      // Update and verify
      await db.update('users', (row: Row) => row.id === 2, {
        role: 'moderator',
      });
      const bob = db.select('users', (row: Row) => row.id === 2)[0];
      expect(bob.role).toBe('moderator');

      // Delete and verify
      const deletedPosts = await db.delete(
        'posts',
        (row: Row) => row.authorId === 1
      );
      expect(deletedPosts).toBe(2);
      expect(db.selectAll('posts')).toHaveLength(0);
    });
  });

  describe('createIndex', () => {
    beforeEach(async () => {
      await db.createTable('users');
      await db.insert('users', { id: 1, name: 'Alice', age: 30 });
      await db.insert('users', { id: 2, name: 'Bob', age: 25 });
      await db.insert('users', { id: 3, name: 'Charlie', age: 30 });
    });

    it('should create an index on a column', async () => {
      await expect(db.createIndex('users', 'age')).resolves.not.toThrow();
    });

    it('should throw error when creating duplicate index', async () => {
      await db.createIndex('users', 'age');
      await expect(db.createIndex('users', 'age')).rejects.toThrow(
        'Index on users.age already exists'
      );
    });

    it('should throw error when creating index on non-existent table', async () => {
      await expect(db.createIndex('nonexistent', 'age')).rejects.toThrow(
        'Table nonexistent does not exist'
      );
    });

    it('should build index from existing data', async () => {
      await db.createIndex('users', 'age');
      const result = db.selectByIndex('users', 'age', 30);
      expect(result).toHaveLength(2);
      expect(result).toEqual([
        { id: 1, name: 'Alice', age: 30 },
        { id: 3, name: 'Charlie', age: 30 },
      ]);
    });
  });

  describe('dropIndex', () => {
    beforeEach(async () => {
      await db.createTable('users');
      await db.createIndex('users', 'age');
    });

    it('should drop an existing index', async () => {
      await expect(db.dropIndex('users', 'age')).resolves.not.toThrow();
    });

    it('should throw error when dropping non-existent index', async () => {
      await expect(db.dropIndex('users', 'name')).rejects.toThrow(
        'Index on users.name does not exist'
      );
    });

    it('should throw error when dropping index on non-existent table', async () => {
      await expect(db.dropIndex('nonexistent', 'age')).rejects.toThrow(
        'Table nonexistent does not exist'
      );
    });
  });

  describe('selectByIndex', () => {
    beforeEach(async () => {
      await db.createTable('users');
      await db.insert('users', { id: 1, name: 'Alice', age: 30 });
      await db.insert('users', { id: 2, name: 'Bob', age: 25 });
      await db.insert('users', { id: 3, name: 'Charlie', age: 30 });
      await db.createIndex('users', 'age');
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
    beforeEach(async () => {
      await db.createTable('users');
      await db.createIndex('users', 'age');
    });

    it('should update index when inserting new rows', async () => {
      await db.insert('users', { id: 1, name: 'Alice', age: 30 });
      await db.insert('users', { id: 2, name: 'Bob', age: 30 });

      const result = db.selectByIndex('users', 'age', 30);
      expect(result).toHaveLength(2);
    });

    it('should update index when deleting rows', async () => {
      await db.insert('users', { id: 1, name: 'Alice', age: 30 });
      await db.insert('users', { id: 2, name: 'Bob', age: 30 });
      await db.insert('users', { id: 3, name: 'Charlie', age: 25 });

      await db.delete('users', (row: Row) => row.age === 30);

      const result = db.selectByIndex('users', 'age', 30);
      expect(result).toEqual([]);

      const result25 = db.selectByIndex('users', 'age', 25);
      expect(result25).toHaveLength(1);
    });

    it('should update index when updating indexed column', async () => {
      await db.insert('users', { id: 1, name: 'Alice', age: 30 });
      await db.insert('users', { id: 2, name: 'Bob', age: 25 });

      await db.update('users', (row: Row) => row.name === 'Bob', { age: 30 });

      const result = db.selectByIndex('users', 'age', 30);
      expect(result).toHaveLength(2);

      const result25 = db.selectByIndex('users', 'age', 25);
      expect(result25).toEqual([]);
    });

    it('should not rebuild index when updating non-indexed column', async () => {
      await db.insert('users', {
        id: 1,
        name: 'Alice',
        age: 30,
        status: 'active',
      });

      // This update should not rebuild the index since 'status' is not indexed
      await db.update('users', (row: Row) => row.id === 1, {
        status: 'inactive',
      });

      const result = db.selectByIndex('users', 'age', 30);
      expect(result).toHaveLength(1);
      expect(result[0].status).toBe('inactive');
    });
  });

  describe('dropTable', () => {
    beforeEach(async () => {
      await db.createTable('users');
      await db.insert('users', { id: 1, name: 'Alice' });
      await db.createIndex('users', 'name');
    });

    it('should drop table and its indexes', async () => {
      await expect(db.dropTable('users')).resolves.not.toThrow();
      expect(() => db.selectAll('users')).toThrow('Table users does not exist');
    });

    it('should throw error when dropping non-existent table', async () => {
      await expect(db.dropTable('nonexistent')).rejects.toThrow(
        'Table nonexistent does not exist'
      );
    });
  });

  describe('index integration tests', () => {
    it('should handle complex index workflow', async () => {
      // Create table and add data
      await db.createTable('products');
      await db.insert('products', {
        id: 1,
        name: 'Laptop',
        category: 'Electronics',
        price: 1000,
      });
      await db.insert('products', {
        id: 2,
        name: 'Phone',
        category: 'Electronics',
        price: 500,
      });
      await db.insert('products', {
        id: 3,
        name: 'Desk',
        category: 'Furniture',
        price: 300,
      });

      // Create index on category
      await db.createIndex('products', 'category');

      // Query using index
      const electronics = db.selectByIndex(
        'products',
        'category',
        'Electronics'
      );
      expect(electronics).toHaveLength(2);

      // Insert new row and verify index is updated
      await db.insert('products', {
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
      await db.update('products', (row: Row) => row.name === 'Tablet', {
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
      await db.delete('products', (row: Row) => row.category === 'Electronics');
      const electronicsAfterDelete = db.selectByIndex(
        'products',
        'category',
        'Electronics'
      );
      expect(electronicsAfterDelete).toEqual([]);
    });
  });

  describe('Primary Key Enforcement', () => {
    beforeEach(async () => {
      await db.createTable('users');
    });

    it('should prevent inserting duplicate id values', async () => {
      await db.insert('users', { id: 1, name: 'Alice' });
      await expect(db.insert('users', { id: 1, name: 'Bob' })).rejects.toThrow(
        'Primary key violation: Row with id=1 already exists in table users'
      );
    });

    it('should allow inserting different id values', async () => {
      await db.insert('users', { id: 1, name: 'Alice' });
      await db.insert('users', { id: 2, name: 'Bob' });
      expect(db.selectAll('users')).toHaveLength(2);
    });

    it('should prevent updating to duplicate id value', async () => {
      await db.insert('users', { id: 1, name: 'Alice' });
      await db.insert('users', { id: 2, name: 'Bob' });
      await expect(
        db.update('users', (row) => row.id === 2, { id: 1 })
      ).rejects.toThrow(
        'Primary key violation: Row with id=1 already exists in table users'
      );
    });

    it('should allow updating id to same value (no-op)', async () => {
      await db.insert('users', { id: 1, name: 'Alice' });
      await expect(
        db.update('users', (row) => row.id === 1, {
          id: 1,
          name: 'Alice Updated',
        })
      ).resolves.not.toThrow();
      expect(db.selectAll('users')[0].name).toBe('Alice Updated');
    });

    it('should allow tables without id column to work as before', async () => {
      await db.createTable('logs');
      await db.insert('logs', { message: 'Log 1', timestamp: Date.now() });
      await db.insert('logs', { message: 'Log 2', timestamp: Date.now() });
      expect(db.selectAll('logs')).toHaveLength(2);
    });
  });

  describe('Schema Validation', () => {
    describe('defineSchema and getSchema', () => {
      it('should define and retrieve schema', async () => {
        await db.createTable('users');
        const schema: Schema = {
          id: { type: ColumnType.NUMBER, required: true },
          name: { type: ColumnType.STRING, required: true },
          age: { type: ColumnType.NUMBER, required: true },
        };
        db.defineSchema('users', schema);
        expect(db.getSchema('users')).toEqual(schema);
      });

      it('should create table with schema', async () => {
        const schema: Schema = {
          id: { type: ColumnType.NUMBER },
          name: { type: ColumnType.STRING },
        };
        await db.createTable('users', schema);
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

      it('should return undefined for table without schema', async () => {
        await db.createTable('users');
        expect(db.getSchema('users')).toBeUndefined();
      });
    });

    describe('Type validation', () => {
      beforeEach(async () => {
        const schema: Schema = {
          id: { type: ColumnType.NUMBER },
          name: { type: ColumnType.STRING },
          age: { type: ColumnType.NUMBER },
          active: { type: ColumnType.BOOLEAN },
          createdAt: { type: ColumnType.DATE },
        };
        await db.createTable('users', schema);
      });

      it('should accept valid data types', async () => {
        const row = {
          id: 1,
          name: 'Alice',
          age: 30,
          active: true,
          createdAt: new Date('2024-01-01'),
        };
        await expect(db.insert('users', row)).resolves.not.toThrow();
        expect(db.selectAll('users')).toEqual([row]);
      });

      it('should reject invalid string type', async () => {
        const row = {
          id: 1,
          name: 123, // Should be string
          age: 30,
          active: true,
          createdAt: new Date(),
        };
        await expect(db.insert('users', row)).rejects.toThrow(
          "Validation error in table users: Column 'name' expected type string, got number"
        );
      });

      it('should reject invalid number type', async () => {
        const row = {
          id: '1', // Should be number
          name: 'Alice',
          age: 30,
          active: true,
          createdAt: new Date(),
        };
        await expect(db.insert('users', row)).rejects.toThrow(
          "Validation error in table users: Column 'id' expected type number, got string"
        );
      });

      it('should reject invalid boolean type', async () => {
        const row = {
          id: 1,
          name: 'Alice',
          age: 30,
          active: 'yes', // Should be boolean
          createdAt: new Date(),
        };
        await expect(db.insert('users', row)).rejects.toThrow(
          "Validation error in table users: Column 'active' expected type boolean, got string"
        );
      });

      it('should reject invalid date type', async () => {
        const row = {
          id: 1,
          name: 'Alice',
          age: 30,
          active: true,
          createdAt: '2024-01-01', // Should be Date object
        };
        await expect(db.insert('users', row)).rejects.toThrow(
          "Validation error in table users: Column 'createdAt' expected type date, got string"
        );
      });
    });

    describe('Required fields', () => {
      beforeEach(async () => {
        const schema: Schema = {
          id: { type: ColumnType.NUMBER, required: true },
          name: { type: ColumnType.STRING, required: true },
          email: { type: ColumnType.STRING, required: false },
        };
        await db.createTable('users', schema);
      });

      it('should accept row with all required fields', async () => {
        const row = { id: 1, name: 'Alice' };
        await expect(db.insert('users', row)).resolves.not.toThrow();
      });

      it('should reject row missing required field', async () => {
        const row = { id: 1 }; // Missing name
        await expect(db.insert('users', row)).rejects.toThrow(
          "Validation error in table users: Column 'name' is required"
        );
      });

      it('should accept row missing optional field', async () => {
        const row = { id: 1, name: 'Alice' }; // Email is optional
        await expect(db.insert('users', row)).resolves.not.toThrow();
        expect(db.selectAll('users')).toEqual([row]);
      });

      it('should accept row with optional field included', async () => {
        const row = { id: 1, name: 'Alice', email: 'alice@example.com' };
        await expect(db.insert('users', row)).resolves.not.toThrow();
        expect(db.selectAll('users')).toEqual([row]);
      });
    });

    describe('Nullable fields', () => {
      beforeEach(async () => {
        const schema: Schema = {
          id: { type: ColumnType.NUMBER },
          name: { type: ColumnType.STRING, nullable: false },
          email: { type: ColumnType.STRING, nullable: true },
        };
        await db.createTable('users', schema);
      });

      it('should reject null value for non-nullable field', async () => {
        const row = { id: 1, name: null, email: 'alice@example.com' };
        await expect(db.insert('users', row)).rejects.toThrow(
          "Validation error in table users: Column 'name' cannot be null"
        );
      });

      it('should accept null value for nullable field', async () => {
        const row = { id: 1, name: 'Alice', email: null };
        await expect(db.insert('users', row)).resolves.not.toThrow();
        expect(db.selectAll('users')).toEqual([row]);
      });

      it('should accept non-null value for nullable field', async () => {
        const row = { id: 1, name: 'Alice', email: 'alice@example.com' };
        await expect(db.insert('users', row)).resolves.not.toThrow();
        expect(db.selectAll('users')).toEqual([row]);
      });
    });

    describe('Default values', () => {
      beforeEach(async () => {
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
        await db.createTable('users', schema);
      });

      it('should apply default value when field is missing', async () => {
        const row = { id: 1, name: 'Alice' };
        await db.insert('users', row);
        const result = db.selectAll('users')[0];
        expect(result.status).toBe('active');
        expect(result.createdAt).toEqual(new Date('2024-01-01'));
      });

      it('should not apply default value when field is provided', async () => {
        const customDate = new Date('2024-06-01');
        const row = {
          id: 1,
          name: 'Alice',
          status: 'inactive',
          createdAt: customDate,
        };
        await db.insert('users', row);
        const result = db.selectAll('users')[0];
        expect(result.status).toBe('inactive');
        expect(result.createdAt).toEqual(customDate);
      });

      it('should apply default for one field but not another', async () => {
        const row = { id: 1, name: 'Alice', status: 'pending' };
        await db.insert('users', row);
        const result = db.selectAll('users')[0];
        expect(result.status).toBe('pending');
        expect(result.createdAt).toEqual(new Date('2024-01-01'));
      });
    });

    describe('Validation on update', () => {
      beforeEach(async () => {
        const schema: Schema = {
          id: { type: ColumnType.NUMBER },
          name: { type: ColumnType.STRING },
          age: { type: ColumnType.NUMBER },
          active: { type: ColumnType.BOOLEAN },
        };
        await db.createTable('users', schema);
        await db.insert('users', {
          id: 1,
          name: 'Alice',
          age: 30,
          active: true,
        });
      });

      it('should accept valid update', async () => {
        await expect(
          db.update('users', (row) => row.id === 1, { age: 31 })
        ).resolves.not.toThrow();
        expect(db.selectAll('users')[0].age).toBe(31);
      });

      it('should reject update with wrong type', async () => {
        await expect(
          db.update('users', (row) => row.id === 1, { age: '31' as any })
        ).rejects.toThrow(
          "Validation error in table users: Column 'age' expected type number, got string"
        );
      });

      it('should allow partial update without all required fields', async () => {
        // Updates can be partial - only the fields being updated are validated
        await expect(
          db.update('users', (row) => row.id === 1, { name: 'Bob' })
        ).resolves.not.toThrow();
        const result = db.selectAll('users')[0];
        expect(result.name).toBe('Bob');
        expect(result.age).toBe(30); // Unchanged
      });

      it('should reject null value for non-nullable field in update', async () => {
        const schema: Schema = {
          id: { type: ColumnType.NUMBER },
          name: { type: ColumnType.STRING, nullable: false },
        };
        await db.createTable('products', schema);
        await db.insert('products', { id: 1, name: 'Product 1' });

        await expect(
          db.update('products', (row) => row.id === 1, { name: null })
        ).rejects.toThrow(
          "Validation error in table products: Column 'name' cannot be null"
        );
      });
    });

    describe('Schema validation with indexes', () => {
      it('should maintain indexes with validated data', async () => {
        const schema: Schema = {
          id: { type: ColumnType.NUMBER },
          category: { type: ColumnType.STRING },
          price: { type: ColumnType.NUMBER },
        };
        await db.createTable('products', schema);
        await db.createIndex('products', 'category');

        await db.insert('products', {
          id: 1,
          category: 'Electronics',
          price: 100,
        });
        await db.insert('products', {
          id: 2,
          category: 'Electronics',
          price: 200,
        });

        const result = db.selectByIndex('products', 'category', 'Electronics');
        expect(result).toHaveLength(2);
      });

      it('should reject invalid data even with index', async () => {
        const schema: Schema = {
          id: { type: ColumnType.NUMBER },
          category: { type: ColumnType.STRING },
        };
        await db.createTable('products', schema);
        await db.createIndex('products', 'category');

        await expect(
          db.insert('products', { id: 1, category: 123 })
        ).rejects.toThrow(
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

  describe('Query Operators', () => {
    beforeEach(async () => {
      await db.createTable('products');
      await db.insert('products', {
        id: 1,
        name: 'Laptop',
        price: 1200,
        category: 'Electronics',
        stock: 5,
      });
      await db.insert('products', {
        id: 2,
        name: 'Mouse',
        price: 25,
        category: 'Electronics',
        stock: 50,
      });
      await db.insert('products', {
        id: 3,
        name: 'Desk',
        price: 350,
        category: 'Furniture',
        stock: 10,
      });
      await db.insert('products', {
        id: 4,
        name: 'Chair',
        price: 150,
        category: 'Furniture',
        stock: 20,
      });
      await db.insert('products', {
        id: 5,
        name: 'Monitor',
        price: 400,
        category: 'Electronics',
        stock: 0,
      });
    });

    describe('Comparison operators', () => {
      it('should filter with $eq (explicit equality)', () => {
        const results = db.selectWhere('products', { price: { $eq: 25 } });
        expect(results).toHaveLength(1);
        expect(results[0].name).toBe('Mouse');
      });

      it('should filter with implicit equality', () => {
        const results = db.selectWhere('products', { category: 'Electronics' });
        expect(results).toHaveLength(3);
      });

      it('should filter with $ne (not equal)', () => {
        const results = db.selectWhere('products', {
          category: { $ne: 'Electronics' },
        });
        expect(results).toHaveLength(2);
        expect(results.every((r) => r.category === 'Furniture')).toBe(true);
      });

      it('should filter with $gt (greater than)', () => {
        const results = db.selectWhere('products', { price: { $gt: 300 } });
        expect(results).toHaveLength(3);
        expect(results.every((r) => r.price > 300)).toBe(true);
      });

      it('should filter with $gte (greater than or equal)', () => {
        const results = db.selectWhere('products', { price: { $gte: 350 } });
        expect(results).toHaveLength(3);
        expect(results.every((r) => r.price >= 350)).toBe(true);
      });

      it('should filter with $lt (less than)', () => {
        const results = db.selectWhere('products', { price: { $lt: 200 } });
        expect(results).toHaveLength(2);
        expect(results.every((r) => r.price < 200)).toBe(true);
      });

      it('should filter with $lte (less than or equal)', () => {
        const results = db.selectWhere('products', { stock: { $lte: 10 } });
        expect(results).toHaveLength(3);
        expect(results.every((r) => r.stock <= 10)).toBe(true);
      });
    });

    describe('Array operators', () => {
      it('should filter with $in', () => {
        const results = db.selectWhere('products', {
          category: { $in: ['Electronics', 'Furniture'] },
        });
        expect(results).toHaveLength(5);
      });

      it('should filter with $in on numbers', () => {
        const results = db.selectWhere('products', { id: { $in: [1, 3, 5] } });
        expect(results).toHaveLength(3);
        expect(results.map((r) => r.id).sort()).toEqual([1, 3, 5]);
      });

      it('should filter with $nin (not in)', () => {
        const results = db.selectWhere('products', { id: { $nin: [1, 2, 3] } });
        expect(results).toHaveLength(2);
        expect(results.map((r) => r.id).sort()).toEqual([4, 5]);
      });
    });

    describe('String operators', () => {
      it('should filter with $startsWith', () => {
        const results = db.selectWhere('products', {
          name: { $startsWith: 'M' },
        });
        expect(results).toHaveLength(2);
        expect(results.every((r) => r.name.startsWith('M'))).toBe(true);
      });

      it('should filter with $endsWith', () => {
        const results = db.selectWhere('products', {
          name: { $endsWith: 'r' },
        });
        expect(results).toHaveLength(2);
        expect(results.map((r) => r.name).sort()).toEqual(['Chair', 'Monitor']);
      });

      it('should filter with $contains', () => {
        const results = db.selectWhere('products', {
          name: { $contains: 'o' },
        });
        expect(results).toHaveLength(3);
      });

      it('should filter with $regex', () => {
        const results = db.selectWhere('products', {
          name: { $regex: /^[MC]/ },
        });
        expect(results).toHaveLength(3);
      });

      it('should filter with $regex as string', () => {
        const results = db.selectWhere('products', { name: { $regex: '^D' } });
        expect(results).toHaveLength(1);
        expect(results[0].name).toBe('Desk');
      });
    });

    describe('Range operator', () => {
      it('should filter with $between', () => {
        const results = db.selectWhere('products', {
          price: { $between: [100, 400] },
        });
        expect(results).toHaveLength(3);
        expect(results.every((r) => r.price >= 100 && r.price <= 400)).toBe(
          true
        );
      });

      it('should filter with $between on boundaries', () => {
        const results = db.selectWhere('products', {
          price: { $between: [25, 25] },
        });
        expect(results).toHaveLength(1);
        expect(results[0].name).toBe('Mouse');
      });
    });

    describe('Existence operator', () => {
      it('should filter with $exists true', async () => {
        await db.insert('products', { id: 6, name: 'Table' }); // No price field
        const results = db.selectWhere('products', {
          price: { $exists: true },
        });
        expect(results).toHaveLength(5);
      });

      it('should filter with $exists false', async () => {
        await db.insert('products', { id: 6, name: 'Table' }); // No stock field missing? Actually it has all fields from previous inserts
        const results = db.selectWhere('products', {
          description: { $exists: false },
        });
        expect(results).toHaveLength(6); // All products lack description
      });
    });

    describe('Type operator', () => {
      it('should filter with $type', async () => {
        const results = db.selectWhere('products', {
          price: { $type: 'number' },
        });
        expect(results).toHaveLength(5);
      });
    });

    describe('Logical operators', () => {
      it('should filter with $and', () => {
        const results = db.selectWhere('products', {
          $and: [{ category: 'Electronics' }, { price: { $gte: 400 } }],
        });
        expect(results).toHaveLength(2);
        expect(results.map((r) => r.name).sort()).toEqual([
          'Laptop',
          'Monitor',
        ]);
      });

      it('should filter with $or', () => {
        const results = db.selectWhere('products', {
          $or: [{ price: { $lt: 50 } }, { category: 'Furniture' }],
        });
        expect(results).toHaveLength(3);
      });

      it('should filter with $not', () => {
        const results = db.selectWhere('products', {
          $not: { category: 'Electronics' },
        });
        expect(results).toHaveLength(2);
        expect(results.every((r) => r.category === 'Furniture')).toBe(true);
      });

      it('should filter with complex nested logical operators', () => {
        const results = db.selectWhere('products', {
          $and: [
            {
              $or: [{ category: 'Electronics' }, { price: { $lt: 200 } }],
            },
            { stock: { $gt: 0 } },
          ],
        });
        // Matches: Laptop (Electronics, stock 5), Mouse (Electronics, stock 50), Chair (Furniture, price 150, stock 20)
        // Does NOT match: Desk (Furniture, price 350 not < 200), Monitor (Electronics but stock 0)
        expect(results).toHaveLength(3);
      });
    });

    describe('Compound queries', () => {
      it('should filter with multiple field conditions (implicit AND)', () => {
        const results = db.selectWhere('products', {
          category: 'Electronics',
          price: { $lt: 500 },
        });
        expect(results).toHaveLength(2);
        expect(results.map((r) => r.name).sort()).toEqual(['Monitor', 'Mouse']);
      });

      it('should filter with multiple operators on same field', () => {
        const results = db.selectWhere('products', {
          price: { $gte: 100, $lte: 400 },
        });
        expect(results).toHaveLength(3);
      });
    });
  });

  describe('selectWithOptions', () => {
    beforeEach(async () => {
      await db.createTable('employees');
      await db.insert('employees', {
        id: 1,
        name: 'Alice',
        age: 30,
        department: 'Engineering',
        salary: 90000,
      });
      await db.insert('employees', {
        id: 2,
        name: 'Bob',
        age: 25,
        department: 'Sales',
        salary: 70000,
      });
      await db.insert('employees', {
        id: 3,
        name: 'Charlie',
        age: 35,
        department: 'Engineering',
        salary: 95000,
      });
      await db.insert('employees', {
        id: 4,
        name: 'Diana',
        age: 28,
        department: 'Marketing',
        salary: 75000,
      });
      await db.insert('employees', {
        id: 5,
        name: 'Eve',
        age: 32,
        department: 'Engineering',
        salary: 92000,
      });
    });

    describe('Sorting', () => {
      it('should sort by single column ascending', () => {
        const results = db.selectWithOptions('employees', {
          orderBy: { column: 'age', direction: 'asc' },
        });
        expect(results.map((r) => r.age)).toEqual([25, 28, 30, 32, 35]);
      });

      it('should sort by single column descending', () => {
        const results = db.selectWithOptions('employees', {
          orderBy: { column: 'salary', direction: 'desc' },
        });
        expect(results.map((r) => r.salary)).toEqual([
          95000, 92000, 90000, 75000, 70000,
        ]);
      });

      it('should sort by multiple columns', () => {
        const results = db.selectWithOptions('employees', {
          orderBy: [
            { column: 'department', direction: 'asc' },
            { column: 'age', direction: 'desc' },
          ],
        });
        expect(results[0].name).toBe('Charlie'); // Engineering, age 35
        expect(results[1].name).toBe('Eve'); // Engineering, age 32
        expect(results[2].name).toBe('Alice'); // Engineering, age 30
      });
    });

    describe('Pagination', () => {
      it('should limit results', () => {
        const results = db.selectWithOptions('employees', { limit: 2 });
        expect(results).toHaveLength(2);
      });

      it('should offset results', () => {
        const results = db.selectWithOptions('employees', { offset: 2 });
        expect(results).toHaveLength(3);
      });

      it('should combine limit and offset', () => {
        const results = db.selectWithOptions('employees', {
          orderBy: { column: 'age', direction: 'asc' },
          limit: 2,
          offset: 1,
        });
        expect(results).toHaveLength(2);
        expect(results.map((r) => r.age)).toEqual([28, 30]);
      });

      it('should handle offset beyond result set', () => {
        const results = db.selectWithOptions('employees', { offset: 10 });
        expect(results).toHaveLength(0);
      });
    });

    describe('Projection', () => {
      it('should select specific fields', () => {
        const results = db.selectWithOptions('employees', {
          select: ['name', 'age'],
        });
        expect(results).toHaveLength(5);
        expect(Object.keys(results[0]).sort()).toEqual(['age', 'name']);
      });

      it('should handle projection with non-existent fields', () => {
        const results = db.selectWithOptions('employees', {
          select: ['name', 'nonexistent'],
        });
        expect(results).toHaveLength(5);
        expect(Object.keys(results[0])).toEqual(['name']);
      });
    });

    describe('Combined options', () => {
      it('should filter, sort, limit, and project', () => {
        const results = db.selectWithOptions('employees', {
          where: { department: 'Engineering' },
          orderBy: { column: 'salary', direction: 'desc' },
          limit: 2,
          select: ['name', 'salary'],
        });
        expect(results).toHaveLength(2);
        expect(results[0]).toEqual({ name: 'Charlie', salary: 95000 });
        expect(results[1]).toEqual({ name: 'Eve', salary: 92000 });
      });

      it('should apply all options in correct order', () => {
        const results = db.selectWithOptions('employees', {
          where: { age: { $gte: 28 } },
          orderBy: { column: 'age', direction: 'asc' },
          offset: 1,
          limit: 2,
          select: ['name', 'age'],
        });
        expect(results).toHaveLength(2);
        expect(results[0]).toEqual({ name: 'Alice', age: 30 });
        expect(results[1]).toEqual({ name: 'Eve', age: 32 });
      });
    });
  });

  describe('count', () => {
    beforeEach(async () => {
      await db.createTable('orders');
      await db.insert('orders', { id: 1, status: 'pending', amount: 100 });
      await db.insert('orders', { id: 2, status: 'completed', amount: 250 });
      await db.insert('orders', { id: 3, status: 'pending', amount: 75 });
      await db.insert('orders', { id: 4, status: 'completed', amount: 300 });
      await db.insert('orders', { id: 5, status: 'cancelled', amount: 150 });
    });

    it('should count all rows without query', () => {
      const count = db.count('orders');
      expect(count).toBe(5);
    });

    it('should count rows matching simple query', () => {
      const count = db.count('orders', { status: 'pending' });
      expect(count).toBe(2);
    });

    it('should count rows matching complex query', () => {
      const count = db.count('orders', {
        $and: [
          { status: { $in: ['pending', 'completed'] } },
          { amount: { $gte: 100 } },
        ],
      });
      expect(count).toBe(3);
    });

    it('should return 0 for no matches', () => {
      const count = db.count('orders', { status: 'refunded' });
      expect(count).toBe(0);
    });
  });

  describe('selectByIndexRange', () => {
    beforeEach(async () => {
      await db.createTable('sales');
      await db.insert('sales', { id: 1, year: 2020, revenue: 50000 });
      await db.insert('sales', { id: 2, year: 2021, revenue: 75000 });
      await db.insert('sales', { id: 3, year: 2022, revenue: 90000 });
      await db.insert('sales', { id: 4, year: 2023, revenue: 110000 });
      await db.insert('sales', { id: 5, year: 2024, revenue: 130000 });
      await db.createIndex('sales', 'year');
    });

    it('should select rows in range (inclusive)', () => {
      const results = db.selectByIndexRange('sales', 'year', 2021, 2023);
      expect(results).toHaveLength(3);
      expect(results.map((r) => r.year).sort()).toEqual([2021, 2022, 2023]);
    });

    it('should select rows in range (exclusive min)', () => {
      const results = db.selectByIndexRange('sales', 'year', 2021, 2023, {
        minInclusive: false,
        maxInclusive: true,
      });
      expect(results).toHaveLength(2);
      expect(results.map((r) => r.year).sort()).toEqual([2022, 2023]);
    });

    it('should select rows in range (exclusive max)', () => {
      const results = db.selectByIndexRange('sales', 'year', 2021, 2023, {
        minInclusive: true,
        maxInclusive: false,
      });
      expect(results).toHaveLength(2);
      expect(results.map((r) => r.year).sort()).toEqual([2021, 2022]);
    });

    it('should select rows in range (both exclusive)', () => {
      const results = db.selectByIndexRange('sales', 'year', 2020, 2024, {
        minInclusive: false,
        maxInclusive: false,
      });
      expect(results).toHaveLength(3);
      expect(results.map((r) => r.year).sort()).toEqual([2021, 2022, 2023]);
    });

    it('should return empty array for no matches', () => {
      const results = db.selectByIndexRange('sales', 'year', 2030, 2040);
      expect(results).toHaveLength(0);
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
        await fs.rm('./test-data', { recursive: true });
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

    describe('Auto-load on startup', () => {
      it('should create empty database when no dataFilePath provided', async () => {
        const db = await SimpleDB.create();
        expect(() => db.selectAll('users')).toThrow(
          'Table users does not exist'
        );
      });

      it('should auto-load from existing file', async () => {
        // Create and save a database
        const db1 = await SimpleDB.create();
        await db1.createTable('users');
        await db1.insert('users', { id: 1, name: 'Alice', age: 30 });
        await db1.insert('users', { id: 2, name: 'Bob', age: 25 });
        await db1.save(testDbPath);

        // Create new instance with auto-load
        const db2 = await SimpleDB.create({ dataFilePath: testDbPath });

        // Verify data was loaded
        expect(db2.selectAll('users')).toEqual([
          { id: 1, name: 'Alice', age: 30 },
          { id: 2, name: 'Bob', age: 25 },
        ]);
      });

      it('should start empty when file does not exist', async () => {
        const nonExistentPath = './nonexistent-db.json';
        const db = await SimpleDB.create({ dataFilePath: nonExistentPath });

        // Should be able to create tables on empty database
        await db.createTable('users');
        expect(db.selectAll('users')).toEqual([]);
      });

      it('should auto-load schemas and indexes', async () => {
        // Create database with schema and index
        const db1 = await SimpleDB.create();
        const schema: Schema = {
          id: { type: ColumnType.NUMBER, required: true },
          name: { type: ColumnType.STRING, required: true },
          email: { type: ColumnType.STRING, nullable: true },
        };
        await db1.createTable('users', schema);
        await db1.insert('users', {
          id: 1,
          name: 'Alice',
          email: 'alice@test.com',
        });
        await db1.insert('users', { id: 2, name: 'Bob', email: null });
        await db1.createIndex('users', 'name');
        await db1.save(testDbPath);

        // Create new instance with auto-load
        const db2 = await SimpleDB.create({ dataFilePath: testDbPath });

        // Verify schema was loaded
        expect(db2.getSchema('users')).toEqual(schema);

        // Verify index works
        const alice = db2.selectByIndex('users', 'name', 'Alice');
        expect(alice).toEqual([
          { id: 1, name: 'Alice', email: 'alice@test.com' },
        ]);
      });

      it('should auto-load Date objects correctly', async () => {
        // Create database with Date objects
        const db1 = await SimpleDB.create();
        await db1.createTable('events');
        const testDate = new Date('2024-03-15T10:30:00Z');
        await db1.insert('events', { id: 1, name: 'Meeting', date: testDate });
        await db1.save(testDbPath);

        // Create new instance with auto-load
        const db2 = await SimpleDB.create({ dataFilePath: testDbPath });

        // Verify Date object was preserved
        const event = db2.selectAll('events')[0];
        expect(event.date).toBeInstanceOf(Date);
        expect(event.date.toISOString()).toBe(testDate.toISOString());
      });

      it('should auto-load multiple tables', async () => {
        // Create database with multiple tables
        const db1 = await SimpleDB.create();
        await db1.createTable('users');
        await db1.createTable('posts');
        await db1.createTable('comments');
        await db1.insert('users', { id: 1, name: 'Alice' });
        await db1.insert('posts', { id: 1, title: 'Hello', authorId: 1 });
        await db1.insert('comments', { id: 1, text: 'Nice post!', postId: 1 });
        await db1.save(testDbPath);

        // Create new instance with auto-load
        const db2 = await SimpleDB.create({ dataFilePath: testDbPath });

        // Verify all tables were loaded
        expect(db2.selectAll('users')).toEqual([{ id: 1, name: 'Alice' }]);
        expect(db2.selectAll('posts')).toEqual([
          { id: 1, title: 'Hello', authorId: 1 },
        ]);
        expect(db2.selectAll('comments')).toEqual([
          { id: 1, text: 'Nice post!', postId: 1 },
        ]);
      });

      it('should throw error for invalid file content', async () => {
        // Write invalid JSON to file
        const fs = await import('fs/promises');
        await fs.writeFile(testDbPath, 'invalid json', 'utf-8');

        // Should throw error when trying to auto-load
        await expect(
          SimpleDB.create({ dataFilePath: testDbPath })
        ).rejects.toThrow('Failed to load database');
      });

      it('should throw error for unsupported version', async () => {
        // Write file with unsupported version
        const fs = await import('fs/promises');
        await fs.writeFile(
          testDbPath,
          JSON.stringify({ version: '99.0', tables: [] }),
          'utf-8'
        );

        // Should throw error when trying to auto-load
        await expect(
          SimpleDB.create({ dataFilePath: testDbPath })
        ).rejects.toThrow('Unsupported database file version');
      });
    });
  });

  describe('Auto-Increment', () => {
    const testDbPath = './test-autoincrement-db.json';

    afterEach(async () => {
      const fs = await import('fs/promises');
      try {
        await fs.unlink(testDbPath);
      } catch {
        // Ignore if file doesn't exist
      }
    });

    describe('Schema validation', () => {
      it('should accept autoIncrement on id column with NUMBER type', async () => {
        const schema: Schema = {
          id: { type: ColumnType.NUMBER, autoIncrement: true },
          name: { type: ColumnType.STRING },
        };
        await expect(db.createTable('users', schema)).resolves.not.toThrow();
      });

      it('should reject autoIncrement on non-id column', async () => {
        const schema: Schema = {
          id: { type: ColumnType.NUMBER },
          sequence: { type: ColumnType.NUMBER, autoIncrement: true },
        };
        await expect(db.createTable('users', schema)).rejects.toThrow(
          "autoIncrement can only be used on 'id' column, not 'sequence'"
        );
      });

      it('should reject autoIncrement with non-NUMBER type', async () => {
        const schema: Schema = {
          id: { type: ColumnType.STRING, autoIncrement: true },
          name: { type: ColumnType.STRING },
        };
        await expect(db.createTable('users', schema)).rejects.toThrow(
          "autoIncrement requires NUMBER type, but 'id' column has type string"
        );
      });
    });

    describe('Auto-generation', () => {
      beforeEach(async () => {
        const schema: Schema = {
          id: { type: ColumnType.NUMBER, autoIncrement: true },
          name: { type: ColumnType.STRING },
        };
        await db.createTable('users', schema);
      });

      it('should auto-generate sequential IDs', async () => {
        await db.insert('users', { name: 'Alice' });
        await db.insert('users', { name: 'Bob' });
        await db.insert('users', { name: 'Charlie' });

        const users = db.selectAll('users');
        expect(users).toEqual([
          { id: 1, name: 'Alice' },
          { id: 2, name: 'Bob' },
          { id: 3, name: 'Charlie' },
        ]);
      });

      it('should allow manual ID assignment', async () => {
        await db.insert('users', { name: 'Alice' }); // id: 1
        await db.insert('users', { id: 100, name: 'Bob' }); // Manual id
        await db.insert('users', { name: 'Charlie' }); // id: 101

        const users = db.selectAll('users');
        expect(users[0].id).toBe(1);
        expect(users[1].id).toBe(100);
        expect(users[2].id).toBe(101);
      });

      it('should update sequence after manual ID', async () => {
        await db.insert('users', { id: 50, name: 'Alice' });
        await db.insert('users', { name: 'Bob' }); // Should be 51

        const users = db.selectAll('users');
        expect(users[0].id).toBe(50);
        expect(users[1].id).toBe(51);
      });

      it('should handle gaps in sequence', async () => {
        await db.insert('users', { name: 'Alice' }); // id: 1
        await db.insert('users', { id: 10, name: 'Bob' }); // Manual gap
        await db.insert('users', { name: 'Charlie' }); // id: 11

        const users = db.selectAll('users');
        expect(users.map((u) => u.id)).toEqual([1, 10, 11]);
      });

      it('should not auto-generate when id is null or undefined', async () => {
        await db.insert('users', { name: 'Alice' });
        await db.insert('users', { id: null, name: 'Bob' });
        await db.insert('users', { id: undefined, name: 'Charlie' });

        const users = db.selectAll('users');
        expect(users).toHaveLength(3);
        expect(users[0].id).toBe(1);
        expect(users[1].id).toBe(2);
        expect(users[2].id).toBe(3);
      });
    });

    describe('Primary key enforcement with auto-increment', () => {
      beforeEach(async () => {
        const schema: Schema = {
          id: { type: ColumnType.NUMBER, autoIncrement: true },
          name: { type: ColumnType.STRING },
        };
        await db.createTable('users', schema);
      });

      it('should prevent duplicate manually assigned IDs', async () => {
        await db.insert('users', { id: 5, name: 'Alice' });
        await expect(
          db.insert('users', { id: 5, name: 'Bob' })
        ).rejects.toThrow(
          'Primary key violation: Row with id=5 already exists'
        );
      });

      it('should prevent auto-generated ID from conflicting with manual ID', async () => {
        await db.insert('users', { id: 1, name: 'Alice' });
        await db.insert('users', { name: 'Bob' }); // Should be id: 2, not 1

        const users = db.selectAll('users');
        expect(users).toHaveLength(2);
        expect(users[0].id).toBe(1);
        expect(users[1].id).toBe(2);
      });
    });

    describe('Persistence', () => {
      it('should save and restore sequence state', async () => {
        const schema: Schema = {
          id: { type: ColumnType.NUMBER, autoIncrement: true },
          name: { type: ColumnType.STRING },
        };
        await db.createTable('users', schema);
        await db.insert('users', { name: 'Alice' });
        await db.insert('users', { name: 'Bob' });

        await db.save(testDbPath);

        const db2 = new SimpleDB();
        await db2.load(testDbPath);
        await db2.insert('users', { name: 'Charlie' });

        const users = db2.selectAll('users');
        expect(users).toHaveLength(3);
        expect(users[2].id).toBe(3);
      });

      it('should handle sequences after manual IDs on reload', async () => {
        const schema: Schema = {
          id: { type: ColumnType.NUMBER, autoIncrement: true },
          name: { type: ColumnType.STRING },
        };
        await db.createTable('users', schema);
        await db.insert('users', { name: 'Alice' }); // id: 1
        await db.insert('users', { id: 50, name: 'Bob' }); // Manual

        await db.save(testDbPath);

        const db2 = new SimpleDB();
        await db2.load(testDbPath);
        await db2.insert('users', { name: 'Charlie' });

        const users = db2.selectAll('users');
        expect(users[2].id).toBe(51);
      });
    });

    describe('defineSchema with autoIncrement', () => {
      it('should initialize sequence for existing table', async () => {
        await db.createTable('users');
        await db.insert('users', { id: 10, name: 'Alice' });
        await db.insert('users', { id: 20, name: 'Bob' });

        const schema: Schema = {
          id: { type: ColumnType.NUMBER, autoIncrement: true },
          name: { type: ColumnType.STRING },
        };
        db.defineSchema('users', schema);

        await db.insert('users', { name: 'Charlie' });

        const users = db.selectAll('users');
        expect(users[2].id).toBe(21); // Should be max(existing IDs) + 1
      });

      it('should remove sequence when autoIncrement disabled', async () => {
        const schema1: Schema = {
          id: { type: ColumnType.NUMBER, autoIncrement: true },
          name: { type: ColumnType.STRING },
        };
        await db.createTable('users', schema1);
        await db.insert('users', { name: 'Alice' }); // id: 1

        const schema2: Schema = {
          id: { type: ColumnType.NUMBER, required: false },
          name: { type: ColumnType.STRING },
        };
        db.defineSchema('users', schema2);

        // Should now require manual ID (or allow missing if required: false)
        await db.insert('users', { id: 2, name: 'Bob' });
        const users = db.selectAll('users');
        expect(users).toHaveLength(2);
        expect(users[0].id).toBe(1);
        expect(users[1].id).toBe(2);
      });
    });

    describe('dropTable', () => {
      it('should remove sequence when table is dropped', async () => {
        const schema: Schema = {
          id: { type: ColumnType.NUMBER, autoIncrement: true },
          name: { type: ColumnType.STRING },
        };
        await db.createTable('users', schema);
        await db.insert('users', { name: 'Alice' });

        await db.dropTable('users');

        // Recreate table - should start from 1 again
        await db.createTable('users', schema);
        await db.insert('users', { name: 'Bob' });

        const users = db.selectAll('users');
        expect(users[0].id).toBe(1);
      });
    });
  });
});
