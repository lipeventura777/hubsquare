// Passo 64, parte B: religar sozinho se o servidor cair. Regras puras (tests/religarRegras.test.ts).
import type { QuedaServidor } from './tipos'

// Esperas antes da 1ª, 2ª e 3ª tentativa de religar.
export const ESPERAS_RELIGAR = [10_000, 30_000, 60_000]
// No máximo 3 quedas nesta janela; na quarta, o app para e avisa.
export const JANELA_QUEDAS = 10 * 60_000

// Como o Java fechou. Só conta como queda o que ninguém pediu e não foi falha ao ligar.
export interface FimDoJava {
  normal: boolean // o desligou foi normal (sem erro)
  pedido: boolean // alguém pediu para desligar: a pessoa, a automação, o celular ou o "stop"
  forcado: boolean // "Forçar desligamento"
  saindo: boolean // o app está fechando
  aoLigar: boolean // fechou enquanto ligava ou o Java nem abriu (naoLigou e consertos)
}

export function ehQueda(f: FimDoJava): boolean {
  return !f.normal && !f.pedido && !f.forcado && !f.saindo && !f.aoLigar
}

// Depois de uma queda em `agora`: as quedas que ainda contam e quanto esperar para religar.
// esperaMs null = já são 4 quedas em 10 minutos: não religa.
export function proximaTentativa(
  quedasAntes: number[],
  agora: number
): { quedas: number[]; esperaMs: number | null } {
  const quedas = [...quedasAntes.filter((q) => agora - q < JANELA_QUEDAS), agora]
  return { quedas, esperaMs: ESPERAS_RELIGAR[quedas.length - 1] ?? null }
}

// Passo 65 (A3): quem está ligando o servidor. "religando" = o próximo "ligando" é do app.
// "falhou" = o religar fechou ao ligar; se o conserto automático liga de novo, ainda é o app,
// e a contagem de quedas continua. Qualquer outro "ligando" é da pessoa e zera a contagem.
export interface MarcaReligar {
  religando: boolean
  falhou: boolean
}
export type FatoReligar = 'desligado' | 'ligando' | 'ligado' | 'desligando' | 'consertando'
export type EfeitoReligar = 'pessoaLigou' | 'religou' | 'naoReligou' | null

export function passoReligar(
  m: MarcaReligar,
  fato: FatoReligar
): { marca: MarcaReligar; efeito: EfeitoReligar } {
  if (fato === 'consertando')
    return { marca: m.falhou ? { religando: true, falhou: false } : m, efeito: null }
  if (fato === 'ligando')
    return m.religando
      ? { marca: m, efeito: null }
      : { marca: { religando: false, falhou: false }, efeito: 'pessoaLigou' }
  if (fato === 'ligado' && m.religando)
    return { marca: { religando: false, falhou: false }, efeito: 'religou' }
  if (fato === 'desligado' && m.religando)
    return { marca: { religando: false, falhou: true }, efeito: 'naoReligou' }
  return { marca: m, efeito: null }
}

// Passo 65 (A5): o aviso de queda guardado em queda.json, lido ao abrir o app. Só vale com a
// forma certa. Se o app fechou enquanto esperava para religar, ele não religou.
export function quedaGuardada(v: unknown): QuedaServidor | null {
  if (!v || typeof v !== 'object') return null
  const q = v as Record<string, unknown>
  const resultados = ['esperando', 'religou', 'parou', 'naoReligou']
  if (typeof q.quando !== 'number' || !Number.isFinite(q.quando)) return null
  if (typeof q.resultado !== 'string' || !resultados.includes(q.resultado)) return null
  if (typeof q.relatorio !== 'boolean') return null
  if (q.motivo !== undefined && typeof q.motivo !== 'string') return null
  return {
    quando: q.quando,
    resultado:
      q.resultado === 'esperando' ? 'naoReligou' : (q.resultado as QuedaServidor['resultado']),
    relatorio: q.relatorio,
    ...(typeof q.motivo === 'string' ? { motivo: q.motivo.slice(0, 500) } : {})
  }
}
