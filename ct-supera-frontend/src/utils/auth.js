// Leitura segura do usuário salvo no localStorage.
// Se o conteúdo estiver corrompido, limpa a sessão e retorna null
// em vez de quebrar a página com erro de JSON.parse.
export function readStoredUser() {
  const storedUser = localStorage.getItem('user');
  if (!storedUser) return null;
  try {
    return JSON.parse(storedUser);
  } catch (error) {
    console.error('Erro ao parsear usuário do localStorage:', error);
    localStorage.removeItem('user');
    localStorage.removeItem('token');
    return null;
  }
}
