import * as readline from 'readline';
import {
  SimpleDB,
  ColumnType,
  WhereQuery,
  SelectOptions,
  ConstraintType,
  UniqueConstraint,
  CheckConstraint,
  ForeignKeyConstraint,
  ForeignKeyAction,
} from './database';

export class SimpleDBCLI {
  private db: SimpleDB | null = null;
  private rl: readline.Interface;
  private isRunning = false;

  // Color codes for terminal output
  private colors = {
    reset: '\x1b[0m',
    bright: '\x1b[1m',
    dim: '\x1b[2m',
    green: '\x1b[32m',
    yellow: '\x1b[33m',
    blue: '\x1b[34m',
    cyan: '\x1b[36m',
    red: '\x1b[31m',
    magenta: '\x1b[35m',
  };

  constructor() {
    this.rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
      prompt: this.formatPrompt('simple-db> '),
    });
  }

  private formatPrompt(text: string): string {
    return `${this.colors.cyan}${text}${this.colors.reset}`;
  }

  private success(message: string): void {
    console.log(`${this.colors.green}✓${this.colors.reset} ${message}`);
  }

  private error(message: string): void {
    console.log(`${this.colors.red}✗ Error:${this.colors.reset} ${message}`);
  }

  private info(message: string): void {
    console.log(`${this.colors.blue}ℹ${this.colors.reset} ${message}`);
  }

  // private warn(message: string): void {
  //   console.log(`${this.colors.yellow}⚠${this.colors.reset} ${message}`);
  // }

  private highlight(text: string): string {
    return `${this.colors.bright}${text}${this.colors.reset}`;
  }

  private dim(text: string): string {
    return `${this.colors.dim}${text}${this.colors.reset}`;
  }

  async start(): Promise<void> {
    this.isRunning = true;
    this.db = await SimpleDB.create();

    console.log(`${this.colors.bright}${this.colors.cyan}
╔═══════════════════════════════════════════════╗
║         SimpleDB Interactive CLI              ║
║  Lightweight In-Memory Database               ║
╚═══════════════════════════════════════════════╝
${this.colors.reset}`);

    console.log(
      `Type ${this.highlight('help')} for available commands or ${this.highlight('exit')} to quit.\n`
    );

    this.rl.on('line', async (line) => {
      const trimmed = line.trim();

      if (!trimmed) {
        this.rl.prompt();
        return;
      }

      try {
        await this.handleCommand(trimmed);
      } catch (err) {
        this.error((err as Error).message);
      }

      if (this.isRunning) {
        this.rl.prompt();
      }
    });

    this.rl.on('close', () => {
      this.stop();
    });

    this.rl.prompt();
  }

  private async handleCommand(input: string): Promise<void> {
    const parts = this.parseCommand(input);
    const command = parts[0]?.toLowerCase();

    if (!command) return;

    switch (command) {
      case 'help':
        this.showHelp(parts[1]);
        break;

      case 'exit':
      case 'quit':
        this.stop();
        break;

      case 'clear':
        console.clear();
        break;

      case 'create':
        await this.handleCreate(parts.slice(1));
        break;

      case 'drop':
        await this.handleDrop(parts.slice(1));
        break;

      case 'list':
        this.handleList(parts.slice(1));
        break;

      case 'insert':
        await this.handleInsert(parts.slice(1), input);
        break;

      case 'select':
        this.handleSelect(parts.slice(1), input);
        break;

      case 'count':
        this.handleCount(parts.slice(1), input);
        break;

      case 'update':
        await this.handleUpdate(parts.slice(1), input);
        break;

      case 'delete':
        await this.handleDelete(parts.slice(1));
        break;

      case 'define':
        this.handleDefineSchema(parts.slice(1), input);
        break;

      case 'show':
        this.handleShow(parts.slice(1));
        break;

      case 'save':
        await this.handleSave(parts.slice(1));
        break;

      case 'load':
        await this.handleLoad(parts.slice(1));
        break;

      case 'enable':
        await this.handleEnable(parts.slice(1));
        break;

      case 'disable':
        await this.handleDisable(parts.slice(1));
        break;

      case 'checkpoint':
        await this.handleCheckpoint(parts.slice(1));
        break;

      case 'recover':
        await this.handleRecover();
        break;

      case 'wal':
        await this.handleWAL(parts.slice(1));
        break;

      case 'constraint':
        await this.handleConstraint(parts.slice(1), input);
        break;

      default:
        this.error(
          `Unknown command: ${command}. Type 'help' for available commands.`
        );
    }
  }

  private parseCommand(input: string): string[] {
    // Simple tokenizer that respects JSON objects
    const tokens: string[] = [];
    let current = '';
    let inJson = 0;
    let inQuotes = false;

    for (let i = 0; i < input.length; i++) {
      const char = input[i];

      if (char === '"' && input[i - 1] !== '\\') {
        inQuotes = !inQuotes;
        current += char;
      } else if (!inQuotes && char === '{') {
        inJson++;
        current += char;
      } else if (!inQuotes && char === '}') {
        inJson--;
        current += char;
      } else if (!inQuotes && inJson === 0 && char === ' ') {
        if (current) {
          tokens.push(current);
          current = '';
        }
      } else {
        current += char;
      }
    }

    if (current) {
      tokens.push(current);
    }

    return tokens;
  }

  private async handleCreate(args: string[]): Promise<void> {
    if (args.length < 2) {
      this.error('Usage: create table <name> [schema]');
      return;
    }

    if (args[0] === 'table') {
      const tableName = args[1];
      const schemaJson = args[2];

      let schema;
      if (schemaJson) {
        try {
          schema = this.parseSchema(schemaJson);
        } catch (err) {
          this.error(`Invalid schema JSON: ${(err as Error).message}`);
          return;
        }
      }

      await this.db!.createTable(tableName, schema);
      this.success(
        `Table '${tableName}' created${schema ? ' with schema' : ''}`
      );
    } else if (args[0] === 'index') {
      if (args.length < 3) {
        this.error('Usage: create index <table> <column>');
        return;
      }
      const [, tableName, columnName] = args;
      await this.db!.createIndex(tableName, columnName);
      this.success(`Index created on ${tableName}.${columnName}`);
    } else {
      this.error(`Unknown create command. Use: create table|index`);
    }
  }

  private async handleDrop(args: string[]): Promise<void> {
    if (args.length < 2) {
      this.error('Usage: drop table|index <name> [column]');
      return;
    }

    if (args[0] === 'table') {
      await this.db!.dropTable(args[1]);
      this.success(`Table '${args[1]}' dropped`);
    } else if (args[0] === 'index') {
      if (args.length < 3) {
        this.error('Usage: drop index <table> <column>');
        return;
      }
      await this.db!.dropIndex(args[1], args[2]);
      this.success(`Index dropped on ${args[1]}.${args[2]}`);
    } else {
      this.error('Unknown drop command. Use: drop table|index');
    }
  }

  private handleList(args: string[]): void {
    const what = args[0] || 'tables';

    if (what === 'tables') {
      // Access private data via type assertion for listing
      const tables = Array.from((this.db as any).data.keys());

      if (tables.length === 0) {
        this.info('No tables exist');
        return;
      }

      console.log(`\n${this.highlight('Tables:')}`);
      tables.forEach((table) => {
        const rowCount = (this.db as any).data.get(table).length;
        const hasSchema = (this.db as any).schemas.has(table);
        const indexes = Array.from(
          (this.db as any).indexes.get(table)?.keys() || []
        );

        console.log(
          `  ${this.colors.cyan}${table}${this.colors.reset} ${this.dim(`(${rowCount} rows${hasSchema ? ', with schema' : ''}${indexes.length > 0 ? `, indexes: ${indexes.join(', ')}` : ''})`)}`
        );
      });
      console.log();
    } else if (what === 'indexes') {
      if (args.length < 2) {
        this.error('Usage: list indexes <table>');
        return;
      }

      const tableName = args[1];
      const tableIndexes = (this.db as any).indexes.get(tableName);

      if (!tableIndexes) {
        this.error(`Table '${tableName}' does not exist`);
        return;
      }

      const indexColumns = Array.from(tableIndexes.keys());

      if (indexColumns.length === 0) {
        this.info(`No indexes found for table '${tableName}'`);
        return;
      }

      console.log(
        `\n${this.highlight(`Indexes for table '${tableName}':`)}`
      );
      indexColumns.forEach((column) => {
        const valueCount = tableIndexes.get(column)?.size || 0;
        console.log(
          `  ${this.colors.cyan}${column}${this.colors.reset} ${this.dim(`(${valueCount} unique values)`)}`
        );
      });
      console.log();
    } else if (what === 'schemas') {
      // List all tables that have schemas defined
      const schemas = (this.db as any).schemas;
      const tablesWithSchemas = Array.from(schemas.keys());

      if (tablesWithSchemas.length === 0) {
        this.info('No schemas defined');
        return;
      }

      console.log(`\n${this.highlight('Tables with Schemas:')}`);
      tablesWithSchemas.forEach((table) => {
        const schema = schemas.get(table);
        const columnCount = Object.keys(schema).length;
        console.log(
          `  ${this.colors.cyan}${table}${this.colors.reset} ${this.dim(`(${columnCount} columns)`)}`
        );
      });
      console.log();
    } else {
      this.error('Usage: list tables|indexes|schemas');
    }
  }

  private async handleInsert(
    args: string[],
    _fullInput: string
  ): Promise<void> {
    if (args.length < 2) {
      this.error('Usage: insert <table> <json>');
      return;
    }

    const tableName = args[0];
    const jsonMatch = _fullInput.match(/insert\s+\S+\s+({.+})/i);

    if (!jsonMatch) {
      this.error(
        'Invalid JSON data. Usage: insert <table> {"key": "value", ...}'
      );
      return;
    }

    try {
      const data = JSON.parse(jsonMatch[1]);
      await this.db!.insert(tableName, data);
      this.success(`Row inserted into '${tableName}'`);
    } catch (err) {
      this.error((err as Error).message);
    }
  }

  private handleSelect(args: string[], fullInput: string): void {
    if (args.length < 1) {
      this.error('Usage: select <table> [where <query>] [order by <col> <asc|desc>] [limit <n>] [offset <n>] [select [fields]]');
      this.info('Or: select <table> index <column> <value>');
      this.info('Or: select <table> index <column> range <min> <max>');
      return;
    }

    const tableName = args[0];

    try {
      let rows;

      // Check for index-based queries
      if (args[1] === 'index') {
        if (args.length < 4) {
          this.error('Usage: select <table> index <column> <value>');
          this.info('Or: select <table> index <column> range <min> <max>');
          return;
        }
        const columnName = args[2];

        if (args[3] === 'range') {
          // Range query on index
          if (args.length < 6) {
            this.error('Usage: select <table> index <column> range <min> <max>');
            return;
          }
          const min = this.parseValue(args[4]);
          const max = this.parseValue(args[5]);
          rows = this.db!.selectByIndexRange(tableName, columnName, min, max);
        } else {
          // Exact match on index
          const value = this.parseValue(args[3]);
          rows = this.db!.selectByIndex(tableName, columnName, value);
        }
      } else {
        // Parse advanced query syntax
        const options = this.parseSelectOptions(fullInput, tableName);

        if (options) {
          rows = this.db!.selectWithOptions(tableName, options);
        } else {
          // Simple select all
          rows = this.db!.selectAll(tableName);
        }
      }

      if (rows.length === 0) {
        this.info('No rows found');
        return;
      }

      console.log(`\n${this.highlight(`Found ${rows.length} row(s):`)}`);
      this.printTable(rows);
    } catch (err) {
      this.error((err as Error).message);
    }
  }

  /**
   * Parse SELECT options from input string
   * Supports: where {...}, order by col asc/desc, limit N, offset N, select [fields]
   */
  private parseSelectOptions(input: string, _tableName: string): SelectOptions | null {
    const options: SelectOptions = {};
    let hasOptions = false;

    // Extract WHERE clause
    const whereMatch = input.match(/where\s+({.+?})(?:\s+order\s+by|\s+limit|\s+offset|\s+select|$)/i);
    if (whereMatch) {
      try {
        options.where = JSON.parse(whereMatch[1]) as WhereQuery;
        hasOptions = true;
      } catch (err) {
        throw new Error(`Invalid WHERE clause JSON: ${(err as Error).message}`);
      }
    }

    // Extract ORDER BY clause
    const orderByMatch = input.match(/order\s+by\s+(\w+)(?:\s+(asc|desc))?/i);
    if (orderByMatch) {
      options.orderBy = {
        column: orderByMatch[1],
        direction: (orderByMatch[2]?.toLowerCase() as 'asc' | 'desc') || 'asc'
      };
      hasOptions = true;
    }

    // Extract LIMIT
    const limitMatch = input.match(/limit\s+(\d+)/i);
    if (limitMatch) {
      options.limit = parseInt(limitMatch[1], 10);
      hasOptions = true;
    }

    // Extract OFFSET
    const offsetMatch = input.match(/offset\s+(\d+)/i);
    if (offsetMatch) {
      options.offset = parseInt(offsetMatch[1], 10);
      hasOptions = true;
    }

    // Extract SELECT projection
    const selectMatch = input.match(/select\s+\[([^\]]+)\]/i);
    if (selectMatch) {
      options.select = selectMatch[1]
        .split(',')
        .map(field => field.trim().replace(/["']/g, ''));
      hasOptions = true;
    }

    return hasOptions ? options : null;
  }

  private handleCount(args: string[], fullInput: string): void {
    if (args.length < 1) {
      this.error('Usage: count <table> [where <query>]');
      this.info('Example: count users');
      this.info('Example: count users where {"age": {"$gte": 25}}');
      return;
    }

    const tableName = args[0];

    try {
      // Check if there's a WHERE clause
      const whereMatch = fullInput.match(/where\s+({.+})/i);
      let count: number;

      if (whereMatch) {
        try {
          const whereQuery = JSON.parse(whereMatch[1]) as WhereQuery;
          count = this.db!.count(tableName, whereQuery);
        } catch (err) {
          throw new Error(`Invalid WHERE clause JSON: ${(err as Error).message}`);
        }
      } else {
        count = this.db!.count(tableName);
      }

      this.success(`Count: ${count} row(s) in '${tableName}'`);
    } catch (err) {
      this.error((err as Error).message);
    }
  }

  private async handleUpdate(
    args: string[],
    _fullInput: string
  ): Promise<void> {
    // Usage: update <table> where <json_condition> set <json_updates>
    // OR: update <table> <json_updates> (updates all rows)
    if (args.length < 1) {
      this.error(
        'Usage: update <table> [where <json_condition> set] <json_updates>'
      );
      this.info(
        'Example: update users where {"department": "Engineering"} set {"salary": 120000}'
      );
      this.info('Example: update users {"age": 31} (updates all rows)');
      return;
    }

    const tableName = args[0];

    try {
      // Check if this is a WHERE clause syntax
      const whereSetMatch = _fullInput.match(
        /update\s+\S+\s+where\s+({.+?})\s+set\s+({.+})/i
      );

      if (whereSetMatch) {
        // WHERE clause syntax: update <table> where <condition> set <updates>
        const conditionJson = whereSetMatch[1];
        const updatesJson = whereSetMatch[2];

        const condition = this.parseCondition(conditionJson);
        const updates = JSON.parse(updatesJson);

        const count = await this.db!.update(tableName, condition, updates);
        this.success(`Updated ${count} row(s) in '${tableName}'`);
      } else {
        // Simple syntax: update <table> <updates> (updates all rows)
        const jsonMatch = _fullInput.match(/update\s+\S+\s+({.+})/i);

        if (!jsonMatch) {
          this.error(
            'Invalid JSON. Usage: update <table> {"field": value, ...}'
          );
          return;
        }

        const updates = JSON.parse(jsonMatch[1]);
        const count = await this.db!.update(tableName, () => true, updates);
        this.success(`Updated ${count} row(s) in '${tableName}'`);
      }
    } catch (err) {
      this.error((err as Error).message);
    }
  }

  private async handleDelete(args: string[]): Promise<void> {
    // Usage: delete <table> where <json_condition>
    // OR: delete <table> all (deletes all rows)
    if (args.length < 1) {
      this.error('Usage: delete <table> [where <json_condition> | all]');
      this.info('Example: delete users where {"department": "Engineering"}');
      this.info('Example: delete users all (deletes all rows)');
      return;
    }

    const tableName = args[0];

    try {
      // Check for WHERE clause
      if (args[1] === 'where') {
        // Extract JSON condition from full input
        const fullInput = args.join(' ');
        const whereMatch = fullInput.match(/where\s+({.+})/i);

        if (!whereMatch) {
          this.error(
            'Invalid WHERE clause. Usage: delete <table> where {"field": value}'
          );
          return;
        }

        const conditionJson = whereMatch[1];
        const condition = this.parseCondition(conditionJson);

        const count = await this.db!.delete(tableName, condition);
        this.success(`Deleted ${count} row(s) from '${tableName}'`);
      } else if (args[1] === 'all') {
        // Delete all rows
        const count = await this.db!.delete(tableName, () => true);
        this.success(`Deleted ${count} row(s) from '${tableName}'`);
      } else {
        this.error('For safety, use "where" clause or "all" keyword');
        this.info('Usage: delete <table> where {"field": value}');
        this.info('Usage: delete <table> all');
      }
    } catch (err) {
      this.error((err as Error).message);
    }
  }

  private handleDefineSchema(args: string[], fullInput: string): void {
    if (args.length < 2 || args[0] !== 'schema') {
      this.error('Usage: define schema <table> <json>');
      return;
    }

    const tableName = args[1];
    const jsonMatch = fullInput.match(/define\s+schema\s+\S+\s+({.+})/i);

    if (!jsonMatch) {
      this.error('Invalid schema JSON');
      return;
    }

    try {
      const schema = this.parseSchema(jsonMatch[1]);
      this.db!.defineSchema(tableName, schema);
      this.success(`Schema defined for table '${tableName}'`);
    } catch (err) {
      this.error((err as Error).message);
    }
  }

  private handleShow(args: string[]): void {
    if (args.length < 2) {
      this.error('Usage: show schema <table>');
      return;
    }

    if (args[0] === 'schema') {
      const tableName = args[1];
      const schema = this.db!.getSchema(tableName);

      if (!schema) {
        this.info(`No schema defined for table '${tableName}'`);
        return;
      }

      console.log(`\n${this.highlight(`Schema for '${tableName}':`)}`);
      console.log(JSON.stringify(schema, null, 2));
      console.log();
    } else {
      this.error('Usage: show schema <table>');
    }
  }

  private async handleSave(args: string[]): Promise<void> {
    if (args.length < 1) {
      this.error('Usage: save <filepath>');
      return;
    }

    const filepath = args[0];
    await this.db!.save(filepath);
    this.success(`Database saved to '${filepath}'`);
  }

  private async handleLoad(args: string[]): Promise<void> {
    if (args.length < 1) {
      this.error('Usage: load <filepath>');
      return;
    }

    const filepath = args[0];
    await this.db!.load(filepath);
    this.success(`Database loaded from '${filepath}'`);
  }

  private async handleEnable(args: string[]): Promise<void> {
    if (args.length < 1) {
      this.error('Usage: enable autosave|wal <path> [interval]');
      return;
    }

    if (args[0] === 'autosave') {
      if (args.length < 2) {
        this.error('Usage: enable autosave <filepath> [interval_ms]');
        return;
      }
      const filepath = args[1];
      const interval = args[2] ? parseInt(args[2], 10) : 5000;
      this.db!.enableAutoSave(filepath, interval);
      this.success(`Auto-save enabled (${filepath}, every ${interval}ms)`);
    } else if (args[0] === 'wal') {
      if (args.length < 2) {
        this.error('Usage: enable wal <log_path>');
        return;
      }
      const logPath = args[1];
      await this.db!.enableTransactionLog({ logPath });
      this.success(`Write-Ahead Log enabled (${logPath})`);
    } else {
      this.error('Usage: enable autosave|wal');
    }
  }

  private async handleDisable(args: string[]): Promise<void> {
    if (args.length < 1) {
      this.error('Usage: disable autosave|wal');
      return;
    }

    if (args[0] === 'autosave') {
      this.db!.disableAutoSave();
      this.success('Auto-save disabled');
    } else if (args[0] === 'wal') {
      await this.db!.disableTransactionLog();
      this.success('Write-Ahead Log disabled');
    } else {
      this.error('Usage: disable autosave|wal');
    }
  }

  private async handleCheckpoint(args: string[]): Promise<void> {
    if (args.length < 1) {
      this.error('Usage: checkpoint <snapshot_path>');
      return;
    }

    const snapshotPath = args[0];
    await this.db!.checkpoint(snapshotPath);
    this.success(`Checkpoint created at '${snapshotPath}'`);
  }

  private async handleRecover(): Promise<void> {
    await this.db!.recover();
    this.success('Database recovered from transaction log');
  }

  private async handleWAL(args: string[]): Promise<void> {
    if (args.length < 1) {
      this.error('Usage: wal stats|compact|clear');
      return;
    }

    const subcommand = args[0];

    const log = this.db!.getTransactionLog();
    if (!log) {
      this.info('Transaction log is not enabled');
      return;
    }

    switch (subcommand) {
      case 'stats': {
        const stats = await log.getStats();
        console.log(`\n${this.highlight('Transaction Log Statistics:')}`);
        console.log(`  Entry Count: ${stats.entryCount}`);
        console.log(`  Sequence Number: ${stats.sequenceNumber}`);
        console.log(`  Log Size: ${stats.logSize} bytes`);
        if (stats.lastCheckpoint) {
          console.log(`  Last Checkpoint:`);
          console.log(
            `    Sequence: ${stats.lastCheckpoint.sequenceNumber}`
          );
          console.log(
            `    Timestamp: ${stats.lastCheckpoint.timestamp}`
          );
          console.log(
            `    Snapshot: ${stats.lastCheckpoint.snapshotPath}`
          );
        } else {
          console.log(`  Last Checkpoint: None`);
        }
        console.log();
        break;
      }

      case 'compact':
        await log.compact();
        this.success('Transaction log compacted');
        break;

      case 'clear':
        await log.clear();
        this.success('Transaction log cleared');
        break;

      default:
        this.error('Usage: wal stats|compact|clear');
    }
  }

  private async handleConstraint(args: string[], _fullInput: string): Promise<void> {
    if (args.length < 1) {
      this.error('Usage: constraint add|drop|list <args>');
      return;
    }

    const subcommand = args[0];

    switch (subcommand) {
      case 'add': {
        // Usage: constraint add <table> unique <name> <columns>
        // Usage: constraint add <table> check <name> <expression>
        // Usage: constraint add <table> fk <name> <columns> references <ref_table> <ref_columns> [on delete cascade|restrict|set_null]
        if (args.length < 4) {
          this.error('Usage: constraint add <table> <type> <name> <args>');
          this.info('Types: unique, check, fk (foreign key)');
          return;
        }

        const tableName = args[1];
        const constraintType = args[2];
        const constraintName = args[3];

        try {
          if (constraintType === 'unique') {
            // Parse columns: constraint add users unique uk_email email
            // or: constraint add users unique uk_name_email ["name","email"]
            if (args.length < 5) {
              this.error('Usage: constraint add <table> unique <name> <column> or ["col1","col2",...]');
              return;
            }

            let columns: string[];
            const columnsArg = args.slice(4).join(' ');

            if (columnsArg.startsWith('[')) {
              // Parse JSON array
              columns = JSON.parse(columnsArg);
            } else {
              // Single column
              columns = [args[4]];
            }

            const constraint: UniqueConstraint = {
              name: constraintName,
              type: ConstraintType.UNIQUE,
              tableName,
              columns,
            };

            await this.db!.addConstraint(constraint);
            this.success(`Unique constraint '${constraintName}' added to '${tableName}'`);
          } else if (constraintType === 'check') {
            // Parse check expression
            // Note: For CLI, we'll expect the expression as a string that can be eval'd
            this.error('CHECK constraints cannot be added via CLI (function serialization not supported)');
            this.info('Use the programmatic API to add CHECK constraints');
          } else if (constraintType === 'fk') {
            // Parse foreign key: constraint add orders fk fk_user_id ["user_id"] references users ["id"]
            const referencesIndex = args.indexOf('references');
            if (referencesIndex === -1) {
              this.error('Usage: constraint add <table> fk <name> <columns> references <ref_table> <ref_columns>');
              return;
            }

            const columnsArg = args.slice(4, referencesIndex).join(' ');
            const refTable = args[referencesIndex + 1];
            const refColumnsArg = args.slice(referencesIndex + 2).join(' ');

            let columns: string[];
            let refColumns: string[];

            // Parse columns
            if (columnsArg.startsWith('[')) {
              columns = JSON.parse(columnsArg);
            } else {
              columns = [columnsArg];
            }

            // Parse referenced columns
            if (refColumnsArg.startsWith('[')) {
              const onDeleteIndex = args.indexOf('on');
              if (onDeleteIndex !== -1) {
                const refColStr = args.slice(referencesIndex + 2, onDeleteIndex).join(' ');
                refColumns = JSON.parse(refColStr);
              } else {
                refColumns = JSON.parse(refColumnsArg);
              }
            } else {
              refColumns = [refTable ? args[referencesIndex + 2] : refColumnsArg];
            }

            // Parse ON DELETE action
            let onDelete = ForeignKeyAction.RESTRICT;
            const onIndex = args.indexOf('on');
            if (onIndex !== -1 && args[onIndex + 1] === 'delete') {
              const action = args[onIndex + 2]?.toUpperCase();
              if (action === 'CASCADE') {
                onDelete = ForeignKeyAction.CASCADE;
              } else if (action === 'SET_NULL') {
                onDelete = ForeignKeyAction.SET_NULL;
              }
            }

            const constraint: ForeignKeyConstraint = {
              name: constraintName,
              type: ConstraintType.FOREIGN_KEY,
              tableName,
              columns,
              referencedTable: refTable,
              referencedColumns: refColumns,
              onDelete,
            };

            await this.db!.addConstraint(constraint);
            this.success(`Foreign key constraint '${constraintName}' added to '${tableName}'`);
          } else {
            this.error(`Unknown constraint type: ${constraintType}`);
            this.info('Supported types: unique, fk');
          }
        } catch (err) {
          this.error((err as Error).message);
        }
        break;
      }

      case 'drop': {
        // Usage: constraint drop <table> <name>
        if (args.length < 3) {
          this.error('Usage: constraint drop <table> <name>');
          return;
        }

        const tableName = args[1];
        const constraintName = args[2];

        try {
          await this.db!.dropConstraint(tableName, constraintName);
          this.success(`Constraint '${constraintName}' dropped from '${tableName}'`);
        } catch (err) {
          this.error((err as Error).message);
        }
        break;
      }

      case 'list': {
        // Usage: constraint list <table>
        if (args.length < 2) {
          this.error('Usage: constraint list <table>');
          return;
        }

        const tableName = args[1];

        try {
          const constraints = this.db!.listConstraints(tableName);

          if (constraints.length === 0) {
            this.info(`No constraints defined for table '${tableName}'`);
            return;
          }

          console.log(`\n${this.highlight(`Constraints for '${tableName}':`)}`);
          constraints.forEach((constraint) => {
            let description = '';
            switch (constraint.type) {
              case ConstraintType.UNIQUE:
                const uc = constraint as UniqueConstraint;
                description = `UNIQUE (${uc.columns.join(', ')})`;
                break;
              case ConstraintType.CHECK:
                const cc = constraint as CheckConstraint;
                description = `CHECK ${cc.checkExpression || '(function)'}`;
                break;
              case ConstraintType.FOREIGN_KEY:
                const fk = constraint as ForeignKeyConstraint;
                description = `FOREIGN KEY (${fk.columns.join(', ')}) REFERENCES ${fk.referencedTable}(${fk.referencedColumns.join(', ')})`;
                if (fk.onDelete) {
                  description += ` ON DELETE ${fk.onDelete}`;
                }
                break;
            }
            console.log(
              `  ${this.colors.cyan}${constraint.name}${this.colors.reset} ${this.dim(description)}`
            );
          });
          console.log();
        } catch (err) {
          this.error((err as Error).message);
        }
        break;
      }

      default:
        this.error('Usage: constraint add|drop|list');
    }
  }

  private parseSchema(json: string): any {
    const parsed = JSON.parse(json);
    const schema: any = {};

    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value === 'string') {
        // Simple form: { "name": "string" }
        schema[key] = { type: this.parseColumnType(value) };
      } else {
        // Complex form: { "name": { "type": "string", "required": true, "autoIncrement": true } }
        const def = value as any;
        schema[key] = {
          type: this.parseColumnType(def.type),
          required: def.required,
          nullable: def.nullable,
          defaultValue: def.defaultValue,
          autoIncrement: def.autoIncrement,
        };
      }
    }

    return schema;
  }

  private parseColumnType(type: string): ColumnType {
    switch (type.toLowerCase()) {
      case 'string':
        return ColumnType.STRING;
      case 'number':
        return ColumnType.NUMBER;
      case 'boolean':
        return ColumnType.BOOLEAN;
      case 'date':
        return ColumnType.DATE;
      default:
        throw new Error(`Unknown column type: ${type}`);
    }
  }

  private parseValue(str: string): any {
    // Try to parse as number
    if (!isNaN(Number(str))) {
      return Number(str);
    }

    // Try to parse as boolean
    if (str === 'true') return true;
    if (str === 'false') return false;

    // Try to parse as null
    if (str === 'null') return null;

    // Return as string (remove quotes if present)
    return str.replace(/^["']|["']$/g, '');
  }

  /**
   * Parse a JSON condition object into a filter function
   * Example: {"department": "Engineering", "age": 30} => (row) => row.department === "Engineering" && row.age === 30
   */
  private parseCondition(conditionJson: string): (row: any) => boolean {
    const condition = JSON.parse(conditionJson);

    return (row: any) => {
      // Check all key-value pairs in the condition (AND logic)
      for (const [key, value] of Object.entries(condition)) {
        if (row[key] !== value) {
          return false;
        }
      }
      return true;
    };
  }

  private printTable(rows: any[]): void {
    if (rows.length === 0) return;

    // Get all unique keys
    const keys = Array.from(new Set(rows.flatMap((row) => Object.keys(row))));

    // Calculate column widths
    const widths: { [key: string]: number } = {};
    keys.forEach((key) => {
      widths[key] = Math.max(
        key.length,
        ...rows.map((row) => String(row[key] ?? 'null').length)
      );
    });

    // Print header
    const header = keys.map((key) => key.padEnd(widths[key])).join(' │ ');
    console.log(`  ${this.colors.bright}${header}${this.colors.reset}`);
    console.log(`  ${keys.map((key) => '─'.repeat(widths[key])).join('─┼─')}`);

    // Print rows
    rows.forEach((row) => {
      const line = keys
        .map((key) => {
          const value = row[key];
          const str =
            value instanceof Date
              ? value.toISOString()
              : String(value ?? 'null');
          return str.padEnd(widths[key]);
        })
        .join(' │ ');
      console.log(`  ${line}`);
    });
    console.log();
  }

  private showHelp(command?: string): void {
    if (!command) {
      console.log(`
${this.highlight('Available Commands:')}

${this.colors.cyan}Table Management:${this.colors.reset}
  create table <name> [schema]    Create a new table (auto-increment: {"id":{"type":"number","autoIncrement":true}})
  drop table <name>               Drop a table
  list tables                     List all tables
  list schemas                    List tables with schemas
  list indexes <table>            List indexes for a table

${this.colors.cyan}Data Operations:${this.colors.reset}
  insert <table> <json>                      Insert a row
  select <table>                             Select all rows
  select <table> where <query>               Select with WHERE clause
  select <table> where <q> order by <col>    Select with sorting
  select <table> where <q> limit <n>         Select with limit
  select <table> where <q> offset <n>        Select with offset
  select <table> where <q> select [fields]   Select specific fields
  select <table> index <col> <val>           Select using index
  select <table> index <col> range <min> <max> Range query on index
  count <table>                              Count all rows
  count <table> where <query>                Count matching rows
  update <table> <json>                      Update all rows
  update <table> where <cond> set <upd>      Update matching rows
  delete <table> all                         Delete all rows
  delete <table> where <cond>                Delete matching rows

${this.colors.cyan}Index Management:${this.colors.reset}
  create index <table> <column>   Create an index
  drop index <table> <column>     Drop an index

${this.colors.cyan}Schema:${this.colors.reset}
  define schema <table> <json>    Define table schema
  show schema <table>             Show table schema

${this.colors.cyan}Constraints:${this.colors.reset}
  constraint add <table> unique <name> <column>           Add unique constraint
  constraint add <table> unique <name> ["col1","col2"]    Add composite unique
  constraint add <table> fk <name> <col> references <ref_table> <ref_col>
                                                          Add foreign key
  constraint drop <table> <name>                          Drop constraint
  constraint list <table>                                 List constraints

${this.colors.cyan}Persistence:${this.colors.reset}
  save <path>                     Save database to file
  load <path>                     Load database from file
  enable autosave <path> [ms]     Enable auto-save
  disable autosave                Disable auto-save

${this.colors.cyan}Write-Ahead Log:${this.colors.reset}
  enable wal <path>               Enable transaction log
  disable wal                     Disable transaction log
  checkpoint <path>               Create checkpoint
  recover                         Recover from log
  wal stats                       Show log statistics
  wal compact                     Compact transaction log
  wal clear                       Clear transaction log

${this.colors.cyan}Utility:${this.colors.reset}
  help [command]                  Show help
  clear                           Clear screen
  exit                            Exit CLI

${this.dim('Type "help <command>" for detailed help on a specific command')}
`);
    } else {
      // Could add detailed help for specific commands
      this.info(`Help for command: ${command}`);
    }
  }

  stop(): void {
    this.isRunning = false;
    console.log(`\n${this.colors.cyan}Goodbye!${this.colors.reset}`);
    this.rl.close();
    process.exit(0);
  }
}

// Export function to start CLI
export function startCLI(): void {
  const cli = new SimpleDBCLI();
  cli.start().catch((err) => {
    console.error('Failed to start CLI:', err);
    process.exit(1);
  });
}
