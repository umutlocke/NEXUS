import { workerData, parentPort } from 'node:worker_threads'
import { DatabaseSync } from 'node:sqlite'
import { search } from './results'
const db = new DatabaseSync(workerData.path, { readOnly: true })
try {
  db.exec('PRAGMA busy_timeout=2000')
  parentPort!.postMessage(search(db, workerData.input))
} finally {
  db.close()
}
