import UploadedFile from '../models/UploadedFile.js';
import { processAndIndexFile, UserFacingError } from './fileProcessingService.js';

/**
 * In-process background ingestion (RAG-02): uploads return 202 straight away and
 * extraction/chunking/embedding run here with bounded concurrency. Each job can be
 * cancelled (file or chat deleted), and status changes are pushed with `file:status`.
 *
 * Jobs live in memory: if the process restarts, files left in `processing` are marked
 * failed on startup (see `recoverInterrupted`). Replaceable by a real queue later.
 */
export class IngestionQueue {
  /**
   * @param {{ concurrency?: number, notify?: (userId: string, event: string, payload: object) => void }} [options]
   */
  constructor({ concurrency = 2, notify = () => {} } = {}) {
    this.concurrency = concurrency;
    this.notify = notify;
    this.pending = [];
    /** @type {Map<string, { fileId: string, chatId: string, controller: AbortController }>} */
    this.jobs = new Map();
    this.running = 0;
    this.idleWaiters = [];
  }

  /**
   * @param {{ fileRecord: import('mongoose').Document, buffer: Buffer }} job
   */
  enqueue({ fileRecord, buffer }) {
    const fileId = String(fileRecord._id);
    const controller = new AbortController();
    this.jobs.set(fileId, { fileId, chatId: String(fileRecord.chatId), controller });
    this.pending.push({ fileRecord, buffer, controller });
    this.#drain();
  }

  /** Cancel one file's ingestion. */
  cancelFile(fileId) {
    const job = this.jobs.get(String(fileId));
    if (!job) return false;
    job.controller.abort(new Error('File deleted'));
    return true;
  }

  /** Cancel every ingestion job for a chat. */
  cancelChat(chatId) {
    let count = 0;
    for (const job of this.jobs.values()) {
      if (job.chatId === String(chatId)) {
        job.controller.abort(new Error('Chat deleted'));
        count += 1;
      }
    }
    return count;
  }

  cancelAll() {
    for (const job of this.jobs.values()) job.controller.abort(new Error('Shutting down'));
  }

  /** Resolves when no job is queued or running (tests, shutdown). */
  onIdle() {
    if (this.running === 0 && this.pending.length === 0) return Promise.resolve();
    return new Promise((resolve) => this.idleWaiters.push(resolve));
  }

  #drain() {
    while (this.running < this.concurrency && this.pending.length > 0) {
      const job = this.pending.shift();
      this.running += 1;
      this.#run(job).finally(() => {
        this.running -= 1;
        this.jobs.delete(String(job.fileRecord._id));
        if (this.running === 0 && this.pending.length === 0) {
          const waiters = this.idleWaiters.splice(0);
          waiters.forEach((resolve) => resolve());
        } else {
          this.#drain();
        }
      });
    }
  }

  async #run({ fileRecord, buffer, controller }) {
    const base = { chatId: String(fileRecord.chatId), fileId: String(fileRecord._id) };
    const userId = String(fileRecord.userId);
    if (controller.signal.aborted) return;
    try {
      const result = await processAndIndexFile({ fileRecord, buffer, signal: controller.signal });
      this.notify(userId, 'file:status', { ...base, status: 'ready', chunkCount: result.chunkCount });
    } catch (error) {
      if (controller.signal.aborted) return; // deleted: nothing to report
      this.notify(userId, 'file:status', {
        ...base,
        status: 'failed',
        error: error instanceof UserFacingError ? error.message : 'Failed to process document.',
      });
    }
  }
}

/** Mark files stuck in `processing` (e.g. after a crash) as failed. */
export const recoverInterrupted = async () => {
  const res = await UploadedFile.updateMany(
    { status: 'processing' },
    { $set: { status: 'failed', errorMessage: 'Processing was interrupted. Please upload the file again.' } }
  );
  return res.modifiedCount || 0;
};

export default IngestionQueue;
