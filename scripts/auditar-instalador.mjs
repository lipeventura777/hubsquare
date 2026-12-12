// Passo 70: o npm audit do CI só olha o que vai para o instalador: as dependências de produção
// e o Electron, que fica em devDependencies mas vai dentro do app. Falha com alta ou crítica.
import { spawnSync } from 'node:child_process'

const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm'
const rodar = (args) =>
  spawnSync(npm, ['audit', ...args], {
    encoding: 'utf8',
    shell: process.platform === 'win32',
    maxBuffer: 1 << 28
  })

const producao = rodar(['--omit=dev', '--audit-level=high'])
process.stdout.write(producao.stdout)
let falhou = producao.status !== 0

const consulta = rodar(['--json'])
let tudo
try {
  tudo = JSON.parse(consulta.stdout)
} catch {
  tudo = null
}
// Sem o relatório de vulnerabilidades (erro do npm, sem rede), a checagem do Electron não vale.
if (!tudo?.vulnerabilities) {
  console.error('npm audit --json não devolveu um relatório; o Electron não foi conferido.')
  process.exit(1)
}
const electron = tudo.vulnerabilities.electron
if (electron && ['high', 'critical'].includes(electron.severity)) {
  console.error(`electron: ${electron.severity} (vai no instalador)`)
  falhou = true
} else {
  console.log('electron: sem alta nem crítica.')
}
process.exit(falhou ? 1 : 0)
