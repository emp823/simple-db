import { SimpleDB, Row } from '../database';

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
});
