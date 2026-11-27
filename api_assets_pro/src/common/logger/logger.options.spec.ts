import type { IncomingMessage, ServerResponse } from 'node:http';
import { requestIdMiddleware, resolveRequestId } from './logger.options';

function call(header?: string | string[]): {
  requestId: string;
  setHeader: jest.Mock;
} {
  const setHeader = jest.fn();
  const req = {
    headers: header === undefined ? {} : { 'x-request-id': header },
  } as unknown as IncomingMessage;
  const res = { setHeader } as unknown as ServerResponse;
  return { requestId: resolveRequestId(req, res), setHeader };
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('resolveRequestId', () => {
  it('génère un UUID en l’absence d’en-tête et le renvoie au client', () => {
    const { requestId, setHeader } = call();
    expect(requestId).toMatch(UUID_PATTERN);
    expect(setHeader).toHaveBeenCalledWith('X-Request-Id', requestId);
  });

  it('réutilise un identifiant client valide', () => {
    expect(call('front-0123456789').requestId).toBe('front-0123456789');
    expect(call(['trace.abcdefgh', 'autre']).requestId).toBe('trace.abcdefgh');
  });

  it('est attribué à la requête par le middleware avant la suite du traitement', () => {
    const req = {
      headers: { 'x-request-id': 'client-abcdefgh' },
    } as unknown as IncomingMessage & { id?: string };
    const res = { setHeader: jest.fn() } as unknown as ServerResponse;
    const next = jest.fn();

    requestIdMiddleware(req, res, next);

    expect(req.id).toBe('client-abcdefgh');
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('remplace un identifiant client trop court ou dangereux', () => {
    expect(call('abc').requestId).toMatch(UUID_PATTERN);
    expect(call('id\r\nSet-Cookie: x=1').requestId).toMatch(UUID_PATTERN);
    expect(call('x'.repeat(101)).requestId).toMatch(UUID_PATTERN);
  });
});
