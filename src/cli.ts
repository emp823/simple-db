import * as readline from 'readline';
import { SimpleDB, ColumnType } from './database';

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

  private warn(message: string): void {
    console.log(`${this.colors.yellow}⚠${this.colors.reset} ${message}`);
  }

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
        this.handleSelect(parts.slice(1));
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
    } else {
      this.error('Usage: list [tables]');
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

  private handleSelect(args: string[]): void {
    if (args.length < 1) {
      this.error('Usage: select <table> [index <column> <value>]');
      return;
    }

    const tableName = args[0];

    try {
      let rows;

      if (args[1] === 'index') {
        if (args.length < 4) {
          this.error('Usage: select <table> index <column> <value>');
          return;
        }
        const columnName = args[2];
        const value = this.parseValue(args[3]);
        rows = this.db!.selectByIndex(tableName, columnName, value);
      } else {
        rows = this.db!.selectAll(tableName);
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

  private async handleUpdate(
    args: string[],
    _fullInput: string
  ): Promise<void> {
    // Usage: update <table> where <json_condition> set <json_updates>
    if (args.length < 1) {
      this.error('Usage: update <table> <json_updates>');
      this.info('Example: update users {"age": 31} (updates all rows)');
      return;
    }

    const tableName = args[0];
    const jsonMatch = _fullInput.match(/update\s+\S+\s+({.+})/i);

    if (!jsonMatch) {
      this.error('Invalid JSON. Usage: update <table> {"field": value, ...}');
      return;
    }

    try {
      const updates = JSON.parse(jsonMatch[1]);
      const count = await this.db!.update(tableName, () => true, updates);
      this.success(`Updated ${count} row(s) in '${tableName}'`);
    } catch (err) {
      this.error((err as Error).message);
    }
  }

  private async handleDelete(args: string[]): Promise<void> {
    if (args.length < 1) {
      this.error('Usage: delete <table> [all]');
      this.warn('This will delete ALL rows. Use: delete <table> all');
      return;
    }

    const tableName = args[0];

    if (args[1] !== 'all') {
      this.error('For safety, you must specify "all" to delete all rows');
      this.info('Usage: delete <table> all');
      return;
    }

    try {
      const count = await this.db!.delete(tableName, () => true);
      this.success(`Deleted ${count} row(s) from '${tableName}'`);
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
    if (args.length < 1 || args[0] !== 'stats') {
      this.error('Usage: wal stats');
      return;
    }

    const log = this.db!.getTransactionLog();
    if (!log) {
      this.info('Transaction log is not enabled');
      return;
    }

    const stats = await log.getStats();
    console.log(`\n${this.highlight('Transaction Log Statistics:')}`);
    console.log(`  Entry Count: ${stats.entryCount}`);
    console.log(`  Sequence Number: ${stats.sequenceNumber}`);
    console.log(`  Log Size: ${stats.logSize} bytes`);
    console.log();
  }

  private parseSchema(json: string): any {
    const parsed = JSON.parse(json);
    const schema: any = {};

    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value === 'string') {
        // Simple form: { "name": "string" }
        schema[key] = { type: this.parseColumnType(value) };
      } else {
        // Complex form: { "name": { "type": "string", "required": true } }
        const def = value as any;
        schema[key] = {
          type: this.parseColumnType(def.type),
          required: def.required,
          nullable: def.nullable,
          defaultValue: def.defaultValue,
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
  create table <name> [schema]    Create a new table
  drop table <name>               Drop a table
  list [tables]                   List all tables

${this.colors.cyan}Data Operations:${this.colors.reset}
  insert <table> <json>           Insert a row
  select <table>                  Select all rows
  select <table> index <col> <val> Select using index
  update <table> <json>           Update all rows
  delete <table> all              Delete all rows

${this.colors.cyan}Index Management:${this.colors.reset}
  create index <table> <column>   Create an index
  drop index <table> <column>     Drop an index

${this.colors.cyan}Schema:${this.colors.reset}
  define schema <table> <json>    Define table schema
  show schema <table>             Show table schema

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
