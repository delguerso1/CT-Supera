import { readStoredUser } from './auth';

describe('readStoredUser', () => {
  beforeEach(() => localStorage.clear());

  test('retorna null sem usuário salvo', () => {
    expect(readStoredUser()).toBeNull();
  });

  test('retorna o usuário salvo', () => {
    localStorage.setItem('user', JSON.stringify({ id: 1, tipo: 'aluno' }));
    expect(readStoredUser()).toEqual({ id: 1, tipo: 'aluno' });
  });

  test('conteúdo corrompido limpa a sessão e retorna null', () => {
    localStorage.setItem('user', '{quebrado');
    localStorage.setItem('token', 'abc');
    expect(readStoredUser()).toBeNull();
    expect(localStorage.getItem('user')).toBeNull();
    expect(localStorage.getItem('token')).toBeNull();
  });
});
