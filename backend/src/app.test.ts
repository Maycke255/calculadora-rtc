import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import { after, before, test } from 'node:test';
import { createApp } from './app.js';

const upstreamResponse = {
  objetos: [{ nObj: 1, estadoItem: 'CALCULO_SIMULADO' }],
  total: { tribCalc: {} }
};

let server: Server;
let backendUrl: string;
let receivedPayload: Record<string, unknown> | undefined;
let upstreamCalls = 0;

before(async () => {
  const app = createApp({
    rtcApiUrl: 'http://rtc.test/api/calculadora',
    frontendOrigin: 'http://localhost:3000',
    fetchImplementation: async (_input, init) => {
      upstreamCalls += 1;
      receivedPayload = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return new Response(JSON.stringify(upstreamResponse), {
        status: 200,
        headers: {
          'content-type': 'application/json',
          'x-warning-dados-simulados': 'ALIQ_NOMINAL'
        }
      });
    }
  });

  server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert(address && typeof address !== 'string');
  backendUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
});

test('valida, completa e encaminha a operação e repassa resposta e aviso', async () => {
  const response = await fetch(`${backendUrl}/calculo`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      tipoDocumento: 'NFE',
      uf: 'RS',
      municipio: 4314902,
      dhFatoGerador: '2027-03-10T10:00:00-03:00',
      itens: [{
        ncm: '10063021',
        cst: '200',
        cClassTrib: '200003',
        quantidade: 20,
        unidade: 'KG',
        valorUnitario: 5,
        aliquotasNominais: { cbs: 8.8, ibsEstadual: 0.05, ibsMunicipal: 0.05 }
      }]
    })
  });

  assert.equal(response.status, 200);
  assert.equal(response.headers.get('x-warning-dados-simulados'), 'ALIQ_NOMINAL');
  const { resumoNota, ...respostaReceita } = await response.json() as Record<string, unknown>;
  assert.deepEqual(respostaReceita, upstreamResponse);
  assert.ok(resumoNota, 'a resposta deve trazer o resumo da nota');
  assert.equal(receivedPayload?.uf, 'RS');
  assert.match(String(receivedPayload?.id), /^[0-9a-f]{32}$/);
  assert.equal(receivedPayload?.versao, '1.0.0');
  assert.equal(receivedPayload?.tpDoc, 55);
  assert.deepEqual(receivedPayload?.itens, [{
    ncm: '10063021',
    cst: '200',
    cClassTrib: '200003',
    quantidade: 20,
    unidade: 'KG',
    gComponentesBC: { vProd: 100 },
    aliquotasNominais: { cbs: 8.8, ibsEstadual: 0.05, ibsMunicipal: 0.05 },
    numero: 1
  }]);
});

test('rejeita alíquotas nominais antes de 2027 sem chamar a Receita', async () => {
  const callsBefore = upstreamCalls;
  const response = await fetch(`${backendUrl}/calculo`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      tipoDocumento: 'NFE',
      uf: 'RS',
      municipio: 4314902,
      dhFatoGerador: '2026-03-10T10:00:00-03:00',
      itens: [{
        ncm: '10063021',
        quantidade: 1,
        unidade: 'UN',
        valorUnitario: 10,
        cst: '200',
        cClassTrib: '200003',
        aliquotasNominais: { cbs: 8.8 }
      }]
    })
  });

  assert.equal(response.status, 400);
  assert.equal(upstreamCalls, callsBefore);
});
