import { HttpException } from '@nestjs/common';
import type { Request, Response } from 'express';
import {
  bodyParserErrorMiddleware,
  bodyParserErrorToHttpException,
  isBodyParserError,
} from './body-parser-error';

describe('body-parser-error', () => {
  const parseError = Object.assign(
    new SyntaxError('Unexpected token } in JSON at position 8'),
    { type: 'entity.parse.failed', status: 400 },
  );

  it('reconnaît les erreurs du body-parser', () => {
    expect(isBodyParserError(parseError)).toBe(true);
    expect(isBodyParserError(new Error('autre'))).toBe(false);
    expect(isBodyParserError(null)).toBe(false);
  });

  it('remplace le message anglais du parseur par un message français', () => {
    const exception = bodyParserErrorToHttpException(parseError);
    expect(exception.getStatus()).toBe(400);
    expect(exception.message).toBe(
      "Le corps de la requête n'est pas un JSON valide.",
    );
  });

  it('traduit les autres types en conservant un statut client', () => {
    expect(
      bodyParserErrorToHttpException({
        type: 'entity.too.large',
        status: 413,
      }).getStatus(),
    ).toBe(413);
    expect(
      bodyParserErrorToHttpException({
        type: 'charset.unsupported',
        status: 415,
      }).getStatus(),
    ).toBe(415);
    expect(
      bodyParserErrorToHttpException({
        type: 'inattendu',
        status: 200,
      }).getStatus(),
    ).toBe(400);
  });

  it('transmet une HttpException traduite ou laisse passer les autres erreurs', () => {
    const next = jest.fn();
    const req = {} as Request;
    const res = {} as Response;

    bodyParserErrorMiddleware(parseError, req, res, next);
    expect(next.mock.calls[0][0]).toBeInstanceOf(HttpException);

    const other = new Error('autre');
    bodyParserErrorMiddleware(other, req, res, next);
    expect(next.mock.calls[1][0]).toBe(other);
  });
});
