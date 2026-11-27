import { AsyncLocalStorage } from 'node:async_hooks';

export interface RequestActor {
  userId: string | null;
  ip: string | null;
  userAgent: string | null;
}

const storage = new AsyncLocalStorage<RequestActor>();

export function runWithRequestActor<T>(actor: RequestActor, work: () => T): T {
  return storage.run(actor, work);
}

export function currentRequestActor(): RequestActor {
  return storage.getStore() ?? { userId: null, ip: null, userAgent: null };
}
