/** Equivalente a `vi.waitFor`: reintenta `fn` hasta que no lance o se agote el tiempo (el último error se propaga). */
export async function waitFor<T>(fn: () => T | Promise<T>, timeout = 1000, interval = 20): Promise<T> {
  const limite = Date.now() + timeout;
  for (;;) {
    try {
      return await fn();
    } catch (e) {
      if (Date.now() >= limite) throw e;
      await new Promise(r => setTimeout(r, interval));
    }
  }
}
