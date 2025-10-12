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
create table users {"id": {"type": "number", "required": true}, "name": {"type": "string", "required": true}, "age": {"type": "number", "required": true}, "department": {"type": "string"}}
insert users {"id": 1, "name": "Alice", "age": 30, "department": "Engineering"}
insert users {"id": 2, "name": "Bob", "age": 25, "department": "Sales"}
insert users {"id": 3, "name": "Charlie", "age": 35, "department": "Engineering"}
select users
```

### 2. Create Indexes for Fast Lookups

```
create index users department
select users index department Engineering
```

### 3. Update and Delete Data

```
# Update all rows
update users {"age": 31}

# Update specific rows with WHERE clause
update users where {"department": "Engineering"} set {"salary": 120000}
update users where {"id": 1} set {"age": 32, "department": "Management"}

# Delete all rows
delete users all

# Delete specific rows with WHERE clause
delete users where {"age": 25}
delete users where {"department": "Sales"}
```

### 4. Work with Schemas

```
# Define a schema on an existing table
define schema products {"id": {"type": "number", "required": true}, "name": {"type": "string", "required": true}, "price": {"type": "number"}}
show schema products

# Create a table with a schema in one step
create table customers {"id": {"type": "number", "required": true}, "name": {"type": "string", "required": true}, "email": {"type": "string", "required": true}, "balance": {"type": "number", "default": 0}}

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

### 5. Persistence

```
save ./mydb.json
load ./mydb.json
enable autosave ./mydb.json 10000
disable autosave
```

### 6. Write-Ahead Logging (WAL)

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

simple-db> create table employees {"id": {"type": "number", "required": true}, "name": {"type": "string", "required": true}, "role": {"type": "string", "default": "Employee"}, "salary": {"type": "number"}}
✓ Table 'employees' created with schema

simple-db> insert employees {"id": 1, "name": "Alice", "role": "Engineer", "salary": 100000}
✓ Row inserted into 'employees'

simple-db> insert employees {"id": 2, "name": "Bob", "salary": 120000}
✓ Row inserted into 'employees'
# Note: 'role' defaults to "Employee"

simple-db> select employees

Found 2 row(s):
  id │ name  │ role     │ salary
  ───┼───────┼──────────┼────────
  1  │ Alice │ Engineer │ 100000
  2  │ Bob   │ Employee │ 120000

simple-db> create index employees role
✓ Index created on employees.role

simple-db> select employees index role Engineer

Found 1 row(s):
  id │ name  │ role     │ salary
  ───┼───────┼──────────┼────────
  1  │ Alice │ Engineer │ 100000

simple-db> show schema employees

Schema for 'employees':
  id: number (required)
  name: string (required)
  role: string (default: "Employee")
  salary: number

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
  employees (4 columns)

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
- **Persistence**: Save and load database state
- **Auto-save**: Automatically save at intervals
- **Write-Ahead Logging**: Enable crash recovery
- **Checkpoints**: Create recovery points
- **Colored Output**: Visual feedback for success/errors
- **Table Formatting**: Pretty-printed query results

## Tips

- Use Tab completion (if your terminal supports it)
- JSON must be valid - use double quotes for keys and string values
- For safety, delete requires the `all` keyword: `delete <table> all`
- Index lookups are much faster than full table scans on large datasets
- WAL provides durability - enable it for important data
