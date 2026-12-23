import { expect, irParaRota, pularTour, test } from './apoio'

// Passo 73: Configurações › Conta Microsoft ensina a ver os apps ligados à conta e avisa do golpe
// do código.

const LINK = 'https://account.microsoft.com/privacy/app-access'

for (const [idioma, textos] of Object.entries({
  'pt-BR': {
    pergunta: 'Viu um app estranho na sua conta?',
    link: 'Ver os apps ligados à conta',
    golpe: /Só digite um código se foi você/
  },
  'en-US': {
    pergunta: 'Seen an app you don’t recognize on your account?',
    link: 'See the apps connected to your account',
    golpe: /Only type a code if you are the one/
  }
})) {
  test(`conta: grupo Segurança com o link e o aviso do código (${idioma})`, async ({ abrir }) => {
    const { janela: j } = await abrir()
    await pularTour(j)
    await irParaRota(j, { pagina: 'Configurações', secao: 'Conta Microsoft' })
    if (idioma !== 'pt-BR') {
      await j.evaluate((i) => window.api.escolherIdioma(i), idioma as 'en-US')
      await irParaRota(j, { pagina: 'Configurações', secao: 'Conta Microsoft' })
    }
    const grupo = j.locator('[data-grupo="Seguranca"]')
    await expect(grupo.getByText(textos.pergunta)).toBeVisible()
    // O aviso fica no grupo da conta, logo abaixo do Entrar.
    const aviso = j.getByRole('status').filter({ hasText: textos.golpe })
    await expect(aviso).toBeVisible()
    await expect(grupo.getByText(textos.golpe)).toHaveCount(0)
    await expect(grupo.getByRole('link', { name: textos.link })).toHaveAttribute('href', LINK)
  })
}
