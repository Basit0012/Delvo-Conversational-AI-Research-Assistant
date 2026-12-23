export class TimeoutError extends Error {
  constructor(message = 'Operation timed out') {
    super(message);
    this.name = 'TimeoutError';
  }
}

export const isAbortError = (error) =>
  error?.name === 'AbortError' || error?.name === 'CanceledError' || /abort/i.test(error?.message || '');

/**
 * Race a promise against a timeout and an optional abort signal. The underlying work may
 * not be cancellable (e.g. a third-party SDK), but the caller stops waiting immediately.
 *
 * @template T
 * @param {(signal: AbortSignal) => Promise<T>} fn
 * @param {{ timeoutMs: number, signal?: AbortSignal }} options
 * @returns {Promise<T>}
 */
export const withTimeout = (fn, { timeoutMs, signal }) => {
  const controller = new AbortController();
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      controller.abort(signal?.reason);
      const err = new Error('Aborted');
      err.name = 'AbortError';
      reject(err);
    };
    if (signal?.aborted) return onAbort();
    signal?.addEventListener('abort', onAbort, { once: true });

    const timer = setTimeout(() => {
      controller.abort();
      reject(new TimeoutError());
    }, timeoutMs);

    Promise.resolve()
      .then(() => fn(controller.signal))
      .then(resolve, reject)
      .finally(() => {
        clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
      });
  });
};

export default { withTimeout, isAbortError, TimeoutError };
