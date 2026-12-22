import { ForbiddenException } from '@nestjs/common';
import { HttpExceptionFilter } from './http-exception.filter';

it('403 do login pendente leva o código do erro e a prova do cadastro para a tela', () => {
  const json = jest.fn();
  const response = { status: jest.fn().mockReturnValue({ json }) };
  const host: any = { switchToHttp: () => ({ getResponse: () => response, getRequest: () => ({ url: '/api/auth/login' }) }) };

  new HttpExceptionFilter({ record: jest.fn() } as any).catch(
    new ForbiddenException({ message: 'Confirme seu e-mail', code: 'EMAIL_NOT_VERIFIED', signupToken: 'prova-1' }),
    host,
  );

  expect(json).toHaveBeenCalledWith(expect.objectContaining({ code: 'EMAIL_NOT_VERIFIED', signupToken: 'prova-1' }));
});
