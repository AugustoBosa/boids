import { test } from 'node:test';
import assert from 'node:assert/strict';
import { VELOCIDADES, criarRitmo } from './velocidade.js';

// roda `quadros` quadros de `ms` e devolve os passos por segundo na segunda metade
function rodar(ritmo, velocidade, ms, quadros) {
  let passos = 0;
  for (let k = 0; k < quadros; k++) {
    const q = ritmo.quadro(ms, velocidade, false);
    assert.ok(q.fracao >= 0 && q.fracao <= 1);
    if (velocidade >= 1) assert.equal(q.fracao, 1);
    ritmo.feito(q.passos, velocidade);
    if (k >= quadros / 2) passos += q.passos;
  }
  return passos / ((ms * quadros) / 2000);
}

test('velocidade: passos por segundo = 60 × velocidade, em telas de 60 e 144 Hz', () => {
  for (const hz of [60, 144]) for (const v of VELOCIDADES) {
    const r = rodar(criarRitmo(), v, 1000 / hz, hz * 8);
    assert.ok(Math.abs(r / (60 * v) - 1) < 0.03, `${v}x em ${hz} Hz: ${r} passos/s`);
  }
});

test('velocidade: quadro lento reduz os passos até 2 por quadro; depois volta', () => {
  const r = criarRitmo();
  rodar(r, 10, 1000 / 60, 120);
  rodar(r, 10, 200, 20);
  assert.equal(r.quadro(200, 10, false).passos, 2);
  r.feito(2, 10);
  assert.ok(Math.abs(rodar(r, 10, 1000 / 60, 240) - 600) < 20);
});

test('velocidade: em câmera lenta o desenho avança por igual, sem trancos', () => {
  const r = criarRitmo();
  let feitos = 0, antes = null;
  for (let k = 0; k < 40; k++) {
    const q = r.quadro(1000 / 60, 0.25, false);
    r.feito(q.passos, 0.25);
    feitos += q.passos;
    const visto = feitos + q.fracao;
    if (antes !== null) assert.ok(Math.abs(visto - antes - 0.25) < 1e-6);
    antes = visto;
  }
});

test('velocidade: pausado não anda; Passo mostra o passo inteiro', () => {
  const r = criarRitmo();
  assert.equal(r.quadro(500, 10, true).passos, 0);
  r.completar();
  assert.deepEqual(r.quadro(16, 0.5, true), { passos: 0, fracao: 1 });
});
