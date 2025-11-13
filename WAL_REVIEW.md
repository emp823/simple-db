# Write-Ahead Log Review

## Findings

- **High – Log rotation discards recovery history**: Rotating renames the only log file into an `.archive` that recovery never reads, so a crash after rotation but before a checkpoint loses earlier operations; `autoCheckpoint` is defined but never invoked, so the default does not mitigate the risk (src/transaction-log.ts:68, src/transaction-log.ts:312, src/database.ts:706).
- **High – Truncated entries break startup/recovery**: `enable()` and `readAll()` blindly `JSON.parse` every line; a crash mid-write leaves a partial JSON line that throws and prevents the DB from enabling or replaying the log (src/transaction-log.ts:154, src/transaction-log.ts:241).
- **Medium – Compaction can corrupt the active log**: When compaction fails after truncating the live file we never restore the `.backup`, leaving a truncated WAL behind (src/transaction-log.ts:370).
- **Medium – Sequence numbers can skip after write failures**: `sequenceNumber` increments before verifying the append succeeded, so an error causes gaps and keeps `currentLogSize` inflated (src/transaction-log.ts:207).
- **Medium – Partial writes are ignored**: We discard the `bytesWritten` result from `fileHandle.write`, so short writes go unnoticed and corrupt the tail entry (src/transaction-log.ts:217).
- **Low – Library prints to stdout**: `rotateLog` logs directly to the console, which can spam hosts and breaks library etiquette (src/transaction-log.ts:332).
- **Low – `autoCheckpoint` flag is unused**: The config declares `autoCheckpoint` but the implementation never branches on it, so caller expectations go unmet (src/transaction-log.ts:67).

## Questions

- Do we intend to support recovering from archived logs, or should rotation always be preceded by DB-managed checkpoints?

## Suggested Improvements

- Consume archived segments during recovery or block rotation until after a durable checkpoint has been captured; otherwise remove rotation or warn callers.
- Harden parsing by tolerating a final partial line (ignore or retry up to the last full newline) and handling JSON parsing errors per-line.
- During compaction, write into a temporary file and `rename` atomically, and restore the backup on failure.
- Update `append` to increase `sequenceNumber` only after a fully written append (loop while `bytesWritten < buffer.length`), and roll back `currentLogSize` on error.
- Replace console logging with an optional logger callback and either implement or drop the `autoCheckpoint` hook.
