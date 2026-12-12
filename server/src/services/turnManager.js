import { randomUUID } from 'node:crypto';

/**
 * Tracks running agent turns: one turn per chat at a time (FR-AGENT-09), each with its
 * own AbortController so it can be stopped by the user, by disconnect, or by deleting
 * the chat (FR-AGENT-07/14).
 */
export class TurnManager {
  constructor() {
    /** @type {Map<string, { turnId: string, userId: string, socketId: string|null, controller: AbortController, reason: string|null }>} */
    this.byChat = new Map();
  }

  /**
   * Reserve the chat for a new turn. Returns null when a turn is already running.
   * @returns {{ turnId: string, signal: AbortSignal, release: () => void, reason: () => string|null } | null}
   */
  begin({ chatId, userId, socketId = null }) {
    const key = String(chatId);
    if (this.byChat.has(key)) return null;
    const entry = {
      turnId: randomUUID(),
      userId: String(userId),
      socketId,
      controller: new AbortController(),
      reason: null,
    };
    this.byChat.set(key, entry);
    return {
      turnId: entry.turnId,
      signal: entry.controller.signal,
      reason: () => entry.reason,
      release: () => {
        if (this.byChat.get(key) === entry) this.byChat.delete(key);
      },
    };
  }

  isRunning(chatId) {
    return this.byChat.has(String(chatId));
  }

  /** Abort the chat's turn if it belongs to userId. Returns true when one was aborted. */
  cancel(chatId, userId, reason = 'user') {
    const entry = this.byChat.get(String(chatId));
    if (!entry || (userId && entry.userId !== String(userId))) return false;
    return this.#abort(entry, reason);
  }

  /** Abort every turn started from a socket (on disconnect). */
  cancelForSocket(socketId, reason = 'disconnect') {
    let count = 0;
    for (const entry of this.byChat.values()) {
      if (entry.socketId === socketId && this.#abort(entry, reason)) count += 1;
    }
    return count;
  }

  /** Abort all turns (shutdown). */
  cancelAll(reason = 'shutdown') {
    for (const entry of this.byChat.values()) this.#abort(entry, reason);
  }

  #abort(entry, reason) {
    if (entry.controller.signal.aborted) return false;
    entry.reason = reason;
    entry.controller.abort(new Error(`Turn aborted: ${reason}`));
    return true;
  }
}

export default TurnManager;
