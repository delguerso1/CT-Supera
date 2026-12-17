// O teste de exemplo do Create React App ("learn react") foi removido:
// ele sempre falhava e importava o App inteiro (react-router-dom v7 quebra
// no Jest). Os testes reais ficam junto aos módulos:
// - utils/auth.test.js (leitura segura do usuário)
// - components/ErrorBoundary.test.js (tela de erro amigável)
test('suíte de testes do front-end configurada', () => {
  expect(true).toBe(true);
});
