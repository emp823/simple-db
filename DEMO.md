# SimpleDB CLI Demo

## Getting Started

Run the interactive CLI:

```bash
npm run cli
```

## Quick Demo

Here's a quick demonstration of what you can do with the SimpleDB CLI:

### 1. Create a Table and Insert Data

```
create table users {"id": {"type": "number", "required": true, "autoIncrement": true}, "name": {"type": "string", "required": true}, "age": {"type": "number", "required": true}, "department": {"type": "string"}, "email": {"type": "string", "required": true}}
insert users {"name": "Alice", "age": 30, "department": "Engineering", "email": "alice@example.com"}
insert users {"name": "Bob", "age": 25, "department": "Sales", "email": "bob@example.com"}
insert users {"name": "Charlie", "age": 35, "department": "Engineering", "email": "charlie@example.com"}
insert users {"name": "Dave", "age": 35, "department": "Test", "email": "dave@example.com"}
select users
```

### 2. Create Indexes for Fast Lookups

```
create index users department
select users index department Engineering
```

### 3. Update and Delete Data

```
# Update specific rows with WHERE clause
update users where {"id": 1} set {"age": 31}
update users where {"department": "Engineering"} set {"salary": 120000}
update users where {"id": 1} set {"department": "Management"}

# Insert a temporary user for deletion demo
insert users {"name": "Dave", "age": 28, "department": "Marketing", "email": "dave@example.com"}

# Delete specific rows with WHERE clause
delete users where {"id": 4}

# You can also delete all rows (be careful!)
# delete users all
```

### 4. Work with Schemas

```
# Create a table first, then define schema
create table products
insert products {"id": 100, "name": "Widget", "price": 29.99}
define schema products {"id": {"type": "number", "required": true, "autoIncrement": true}, "name": {"type": "string", "required": true}, "price": {"type": "number"}}
show schema products

# Create a table with a schema in one step
create table customers {"id": {"type": "number", "required": true, "autoIncrement": true}, "name": {"type": "string", "required": true}, "email": {"type": "string", "required": true}, "balance": {"type": "number", "default": 0}}

# Schema validation in action
insert customers {"id": 1, "name": "Alice", "email": "alice@example.com"}
# balance will default to 0

insert customers {"id": 2, "name": "Bob"}
# Error: Missing required field 'email'

# Create a table with nullable fields
create table orders {"id": {"type": "number", "required": true}, "customer_id": {"type": "number", "required": true}, "status": {"type": "string", "default": "pending"}, "notes": {"type": "string", "nullable": true}}

# Insert with nullable field
insert orders {"id": 1, "customer_id": 1, "notes": null}
# status defaults to "pending", notes can be null
```

### 5. Auto-Increment Primary Keys

Automatically generate sequential IDs without manual tracking:

```
# Create a table with auto-increment
create table tasks {"id": {"type": "number", "autoIncrement": true}, "title": {"type": "string", "required": true}, "status": {"type": "string", "default": "pending"}}

# Insert without providing ID - it's generated automatically
insert tasks {"title": "Write documentation"}
# ID: 1

insert tasks {"title": "Review pull requests"}
# ID: 2

insert tasks {"title": "Fix bugs"}
# ID: 3

select tasks
# Shows:
# id │ title                    │ status
# ───┼──────────────────────────┼─────────
# 1  │ Write documentation      │ pending
# 2  │ Review pull requests     │ pending
# 3  │ Fix bugs                 │ pending

# You can still manually assign IDs if needed
insert tasks {"id": 100, "title": "Special task"}
# ID: 100

# Next auto-generated ID continues from 100
insert tasks {"title": "Another task"}
# ID: 101

# Auto-increment state is saved with the database
save ./tasks.json
# Sequence state persists across load/save cycles

# After loading, new inserts continue from where they left off
load ./tasks.json
insert tasks {"title": "New task after reload"}
# ID: 102
```

**Auto-Increment Notes:**

- Only works on the `id` column with `NUMBER` type
- IDs start from 1 and increment sequentially
- Manual ID assignment updates the sequence automatically
- Sequence state is saved/loaded with the database
- Still enforces primary key uniqueness

### 6. Constraints

Enforce data integrity with UNIQUE, CHECK, and FOREIGN KEY constraints.

#### UNIQUE Constraints

```
# Add unique constraint on email
constraint add users unique uk_user_email email

# Try to insert duplicate email - will fail
insert users {"id": 5, "name": "Dave", "age": 40, "department": "Sales", "email": "alice@example.com"}
# Error: Unique constraint violation

# Composite unique constraint (multiple columns)
constraint add users unique uk_user_name_dept name,department

# List constraints
constraint list users
```

#### CHECK Constraints

```
# Add check constraint for age validation
constraint add users check ck_age_positive "age > 0"

# Try to insert invalid age - will fail
insert users {"id": 6, "name": "Eve", "age": -5, "department": "IT", "email": "eve@example.com"}
# Error: Check constraint violation

# Check constraints work on updates too
update users where {"id": 2} set {"age": -1}
# Error: Check constraint violation
```

**Note:** CHECK constraints use JavaScript functions and cannot be persisted to disk. You must re-add them after loading a database.

#### FOREIGN KEY Constraints

```
# Create related tables
create table posts {"id": {"type": "number", "required": true}, "title": {"type": "string", "required": true}, "author_id": {"type": "number", "required": true}}

# Add foreign key constraint (users exist from Section 1)
constraint add posts fk fk_post_author author_id references users id

# Try to insert post with non-existent author - will fail
insert posts {"id": 1, "title": "Hello World", "author_id": 999}
# Error: Foreign key constraint violation

# Insert valid posts referencing existing users (Alice=1, Bob=2, Charlie=3)
insert posts {"id": 1, "title": "Hello World", "author_id": 1}
insert posts {"id": 2, "title": "Database Design", "author_id": 3}
# Success!
```

#### Foreign Key Actions

```
# The foreign key we added above uses RESTRICT (default) - prevents deletion if references exist
# Try to delete a user with posts - will fail
delete users where {"id": 1}
# Error: Foreign key constraint would be violated

# To demonstrate CASCADE, we need to drop and recreate the constraint
constraint drop posts fk_post_author

# CASCADE - automatically delete related rows
constraint add posts fk fk_post_author author_id references users id --on-delete cascade

# Now deleting user 1 (Alice) will also delete their posts
delete users where {"id": 1}
# Also deletes all posts by this author (post id=1)

# For SET_NULL demonstration on a new table:
# create table comments {"id": {"type": "number", "required": true}, "text": {"type": "string", "required": true}, "user_id": {"type": "number", "nullable": true}}
# constraint add comments fk fk_comment_user user_id references users id --on-delete set-null
# delete users where {"id": 2}
# Sets user_id to null for all comments by this user
```

#### Constraint Management

```
# List all constraints for a table
constraint list users

# Drop a constraint
constraint drop users uk_user_email

# List constraints after dropping
constraint list users
```

### 7. Persistence

```
save ./mydb.json
load ./mydb.json
enable autosave ./mydb.json 10000
disable autosave
```

### 8. Write-Ahead Logging (WAL)

```
enable wal ./transaction.log
checkpoint ./checkpoint.json
wal stats
wal compact
wal clear
recover
disable wal
```

## Example Session

```bash
$ npm run cli

╔═══════════════════════════════════════════════╗
║         SimpleDB Interactive CLI              ║
║  Lightweight In-Memory Database               ║
╚═══════════════════════════════════════════════╝

Type help for available commands or exit to quit.

simple-db> create table employees {"id": {"type": "number", "required": true}, "name": {"type": "string", "required": true}, "role": {"type": "string", "default": "Employee"}, "salary": {"type": "number"}, "email": {"type": "string", "required": true}}
✓ Table 'employees' created with schema

simple-db> insert employees {"id": 1, "name": "Alice", "role": "Engineer", "salary": 100000, "email": "alice@company.com"}
✓ Row inserted into 'employees'

simple-db> insert employees {"id": 2, "name": "Bob", "salary": 120000, "email": "bob@company.com"}
✓ Row inserted into 'employees'
# Note: 'role' defaults to "Employee"

simple-db> select employees

Found 2 row(s):
  id │ name  │ role     │ salary  │ email
  ───┼───────┼──────────┼─────────┼─────────────────────
  1  │ Alice │ Engineer │ 100000  │ alice@company.com
  2  │ Bob   │ Employee │ 120000  │ bob@company.com

simple-db> create index employees role
✓ Index created on employees.role

simple-db> select employees index role Engineer

Found 1 row(s):
  id │ name  │ role     │ salary  │ email
  ───┼───────┼──────────┼─────────┼─────────────────────
  1  │ Alice │ Engineer │ 100000  │ alice@company.com

simple-db> show schema employees

Schema for 'employees':
  id: number (required)
  name: string (required)
  role: string (default: "Employee")
  salary: number
  email: string (required)

simple-db> save ./demo-db.json
✓ Database saved to './demo-db.json'

simple-db> list tables

Tables:
  employees (2 rows, indexes: role, schema: defined)

simple-db> list indexes employees

Indexes for table 'employees':
  role (2 unique values)

simple-db> list schemas

Tables with Schemas:
  employees (5 columns)

simple-db> help

Available Commands:

Table Management:
  create table <name> [schema]    Create a new table
  drop table <name>               Drop a table
  list tables                     List all tables
  list schemas                    List tables with schemas
  list indexes <table>            List indexes for a table

Data Operations:
  insert <table> <json>                 Insert a row
  select <table>                        Select all rows
  select <table> index <col> <val>      Select using index
  update <table> <json>                 Update all rows
  update <table> where <cond> set <upd> Update matching rows
  delete <table> all                    Delete all rows
  delete <table> where <cond>           Delete matching rows

Index Management:
  create index <table> <column>   Create an index
  drop index <table> <column>     Drop an index

Schema:
  define schema <table> <json>    Define table schema
  show schema <table>             Show table schema

Constraints:
  constraint add <table> unique <name> <columns>              Add unique constraint
  constraint add <table> check <name> <expression>            Add check constraint
  constraint add <table> fk <name> <cols> references <table> <cols> [--on-delete action]
                                                              Add foreign key constraint
  constraint drop <table> <name>                              Drop a constraint
  constraint list <table>                                     List constraints

Persistence:
  save <path>                     Save database to file
  load <path>                     Load database from file
  enable autosave <path> [ms]     Enable auto-save
  disable autosave                Disable auto-save

Write-Ahead Log:
  enable wal <path>               Enable transaction log
  disable wal                     Disable transaction log
  checkpoint <path>               Create checkpoint
  recover                         Recover from log
  wal stats                       Show log statistics
  wal compact                     Compact transaction log
  wal clear                       Clear transaction log

Utility:
  help [command]                  Show help
  clear                           Clear screen
  exit                            Exit CLI

simple-db> exit
Goodbye!
```

## Features Demonstrated

- **Table Management**: Create and drop tables
- **CRUD Operations**: Insert, select, update, delete
- **Indexing**: Create indexes for O(1) lookups
- **Schema Validation**: Define and enforce schemas
- **Auto-Increment**: Automatic ID generation with configurable sequences
- **Constraints**: UNIQUE, CHECK, and FOREIGN KEY constraints with CASCADE/SET_NULL actions
- **Persistence**: Save and load database state
- **Auto-save**: Automatically save at intervals
- **Write-Ahead Logging**: Enable crash recovery
- **Checkpoints**: Create recovery points
- **Colored Output**: Visual feedback for success/errors
- **Table Formatting**: Pretty-printed query results

## Advanced Query Features

Simple DB now supports powerful MongoDB-style query operators and SQL-like features for sophisticated data filtering, sorting, and pagination.

### Query Operators

#### Comparison Operators

```
# Equality (explicit)
select products where {"price": {"$eq": 100}}

# Not equal
select products where {"category": {"$ne": "Electronics"}}

# Greater than
select products where {"price": {"$gt": 50}}

# Greater than or equal
select products where {"price": {"$gte": 100}}

# Less than
select products where {"stock": {"$lt": 10}}

# Less than or equal
select products where {"price": {"$lte": 500}}
```

#### Array Operators

```
# In array
select products where {"category": {"$in": ["Electronics", "Furniture"]}}

# Not in array
select products where {"id": {"$nin": [1, 2, 3]}}
```

#### String Operators

```
# Starts with
select products where {"name": {"$startsWith": "Lap"}}

# Ends with
select products where {"name": {"$endsWith": "top"}}

# Contains
select products where {"name": {"$contains": "Mobile"}}

# Regular expression (use string pattern)
select products where {"name": {"$regex": "^[A-Z]"}}
```

#### Range Operator

```
# Between (inclusive)
select products where {"price": {"$between": [100, 500]}}
```

#### Existence and Type Operators

```
# Field exists
select products where {"discount": {"$exists": true}}

# Field doesn't exist
select products where {"discount": {"$exists": false}}

# Type checking
select products where {"price": {"$type": "number"}}
```

#### Logical Operators

```
# AND - All conditions must match
select products where {"$and": [{"category": "Electronics"}, {"price": {"$lt": 1000}}]}

# OR - At least one condition must match
select products where {"$or": [{"category": "Electronics"}, {"price": {"$lt": 100}}]}

# NOT - Negate a condition
select products where {"$not": {"category": "Electronics"}}

# Complex nested logic
select products where {"$and": [{"$or": [{"category": "Electronics"}, {"price": {"$lt": 200}}]}, {"stock": {"$gt": 0}}]}
```

#### Multiple Operators on Same Field

```
# Price between 100 and 500 (using multiple operators)
select products where {"price": {"$gte": 100, "$lte": 500}}
```

### Sorting (ORDER BY)

```
# Sort ascending
select products where {"category": "Electronics"} order by price asc

# Sort descending
select products order by stock desc

# Default is ascending
select products order by name
```

### Pagination (LIMIT and OFFSET)

```
# Limit results
select products limit 10

# Skip first N results
select products offset 5

# Combine for pagination (page 3, 10 items per page)
select products order by id asc limit 10 offset 20

# With filters
select products where {"category": "Electronics"} order by price desc limit 5
```

### Field Projection (SELECT specific fields)

```
# Select only specific fields
select products where {"category": "Electronics"} select [name, price]

# Combined with other options
select products where {"stock": {"$gt": 0}} order by price asc limit 10 select [name, price, stock]
```

### Index Range Queries

```
# Create an index first
create index products price

# Query exact value (O(1) lookup)
select products index price 100

# Range query on indexed column (fast!)
select products index price range 100 500

# Range queries work great for dates, numbers, etc.
create index orders created_year
select orders index created_year range 2020 2023
```

### Count Command

```
# Count all rows
count products

# Count matching rows
count products where {"category": "Electronics"}

# Count with complex queries
count orders where {"$and": [{"status": "completed"}, {"amount": {"$gte": 100}}]}
```

### Real-World Query Examples

#### E-Commerce Product Search

```
# Find affordable electronics in stock
select products where {"$and": [{"category": "Electronics"}, {"price": {"$lte": 500}}, {"stock": {"$gt": 0}}]} order by price asc limit 20

# Search by name and filter
select products where {"$and": [{"name": {"$contains": "Phone"}}, {"price": {"$between": [200, 800]}}]} order by price asc

# Get product count by category
count products where {"category": "Electronics"}
```

#### User Management

```
# Find active admin users
select users where {"$and": [{"role": "admin"}, {"status": "active"}]} order by last_login desc

# Find users who haven't logged in recently (assuming login_date field)
select users where {"last_login": {"$lt": "2024-01-01"}} order by last_login asc

# Paginated user list
select users order by username asc limit 50 offset 0
```

#### Order Analytics

```
# High-value completed orders
select orders where {"$and": [{"status": "completed"}, {"amount": {"$gte": 1000}}]} order by amount desc

# Orders in specific date range with index
create index orders year
select orders index year range 2023 2024

# Count pending orders
count orders where {"status": "pending"}
```

## Tips

- Use Tab completion (if your terminal supports it)
- JSON must be valid - use double quotes for keys and string values
- For safety, delete requires the `all` keyword: `delete <table> all`
- Index lookups are much faster than full table scans on large datasets
- WAL provides durability - enable it for important data
- Create indexes on columns you frequently filter or sort by
- Use range queries on indexed columns for best performance
- Combine WHERE, ORDER BY, LIMIT, and OFFSET for powerful queries
- Projection (select [fields]) reduces data transfer in large result sets
