import { workerData, parentPort } from 'node:worker_threads'
import { DatabaseSync } from 'node:sqlite'
import { search } from './results'
import { findLetters } from './letter-search'
const db = new DatabaseSync(workerData.path, { readOnly: true })
try {
  db.exec('PRAGMA busy_timeout=2000')
  const { find, input } = workerData
  parentPort!.postMessage(find ? findLetters(db, find) : search(db, input))
} finally {
  db.close()
}
