import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import { after, before, beforeEach, test } from 'node:test';
import { createApp } from './app.js';

let server: Server;
let backendUrl: string;
let upstreamUrls: string[] = [];

before(async () => {
  const app = createApp({
    rtcApiUrl: 'http://rtc.test/api/calculadora',
    frontendOrigin: 'http://localhost:3000',
    fetchImplementation: async (input) => {
      const url = String(input);
      upstreamUrls.push(url);

      if (url.includes('/aliquota-uniao') && url.includes('data=2027')) {
        return Response.json({ status: 404, detail: 'Alíquota não encontrada' }, { status: 404 });
      }
      if (url.includes('/ncm?')) {
        return Response.json({ ncm: '22030000', tributadoPeloImpostoSeletivo: true }, {
          headers: { 'x-warning-dados-simulados': 'IS' }
        });
      }
      return Response.json([{ url }]);
    }
  });

  server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert(address && typeof address !== 'string');
  backendUrl = `http://127.0.0.1:${address.port}`;
});

beforeEach(() => {
  upstreamUrls = [];
});

after(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
});

test('mapeia as rotas de tabelas para /dados-abertos da Receita', async () => {
  const casos: Array<[string, string]> = [
    ['/tabelas/ufs', '/dados-abertos/ufs'],
    ['/tabelas/municipios?siglaUf=RS', '/dados-abertos/ufs/municipios?siglaUf=RS'],
    ['/tabelas/cst?data=2026-05-01', '/dados-abertos/situacoes-tributarias/cbs-ibs?data=2026-05-01'],
    ['/tabelas/cclasstrib?data=2026-05-01', '/dados-abertos/classificacoes-tributarias/cbs-ibs?data=2026-05-01'],
    ['/tabelas/cclasstrib?data=2026-05-01&cst=200', '/dados-abertos/classificacoes-tributarias/cbs-ibs/200?data=2026-05-01'],
    ['/tabelas/cclasstrib/200003?data=2026-05-01', '/dados-abertos/classificacoes-tributarias/cbs-ibs/class-trib/200003?data=2026-05-01'],
    ['/tabelas/nbs?nbs=122011200&data=2026-05-01', '/dados-abertos/nbs?data=2026-05-01&nbs=122011200'],
    ['/tabelas/aliquotas/uniao?data=2026-05-01', '/dados-abertos/aliquota-uniao?data=2026-05-01'],
    ['/tabelas/aliquotas/uf?codigoUf=43&data=2026-05-01', '/dados-abertos/aliquota-uf?data=2026-05-01&codigoUf=43'],
    ['/tabelas/aliquotas/municipio?codigoMunicipio=4314902&data=2026-05-01',
      '/dados-abertos/aliquota-municipio?data=2026-05-01&codigoMunicipio=4314902']
  ];

  for (const [rota, esperado] of casos) {
    const response = await fetch(`${backendUrl}${rota}`);
    assert.equal(response.status, 200, rota);
    assert.deepEqual(await response.json(), [{ url: `http://rtc.test/api/calculadora${esperado}` }], rota);
  }
});

test('usa o cache em consultas repetidas e repassa o aviso de dados simulados', async () => {
  for (let i = 0; i < 2; i++) {
    const response = await fetch(`${backendUrl}/tabelas/ncm?ncm=22030000&data=2026-06-01`);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('x-warning-dados-simulados'), 'IS');
    assert.equal((await response.json() as { ncm: string }).ncm, '22030000');
  }
  assert.equal(upstreamUrls.length, 1);
});

test('repassa 404 da Receita sem guardar no cache', async () => {
  for (let i = 0; i < 2; i++) {
    const response = await fetch(`${backendUrl}/tabelas/aliquotas/uniao?data=2027-01-01`);
    assert.equal(response.status, 404);
  }
  assert.equal(upstreamUrls.length, 2);
});

test('rejeita parâmetros inválidos sem chamar a Receita', async () => {
  for (const rota of [
    '/tabelas/ncm?ncm=22030000',
    '/tabelas/ncm?ncm=abc&data=2026-06-01',
    '/tabelas/cclasstrib/12?data=2026-06-01',
    '/tabelas/municipios?siglaUf=rs'
  ]) {
    const response = await fetch(`${backendUrl}${rota}`);
    assert.equal(response.status, 400, rota);
  }
  assert.equal(upstreamUrls.length, 0);
});

test('expõe o header de aviso para o navegador via CORS', async () => {
  const response = await fetch(`${backendUrl}/health`, { headers: { origin: 'http://localhost:3000' } });
  assert.match(response.headers.get('access-control-expose-headers') ?? '', /x-warning-dados-simulados/);
});
