# Ranking online (desligado por padrão)

O jogo usa o ranking local (rivais inventados). O código remoto está pronto em `src/ranking.js` e só liga quando
`config.ranking.remote` tem `enabled: true`, `url`, `key` e `privacy` (página do aviso de privacidade).
Mesmo ligado, nada sai do aparelho antes de o jogador tocar em "Entrar no ranking online".

## Como ligar

O SQL não fica neste repositório: está com o responsável pelo jogo, em `ref/online/ranking.sql` (pasta local, fora do git).

1. Crie no Supabase um projeto **só do jogo** (plano Free, região São Paulo).
2. No SQL Editor, rode o `ranking.sql` inteiro. As tabelas ficam fora da API; o jogo só chama três funções:
   `ranking_enviar`, `ranking_listar` e `ranking_apagar`.
3. Em Integrations > Cron, ligue o `pg_cron` e rode o agendamento da limpeza que está no fim do arquivo.
4. Em Authentication, ligue **Anonymous Sign-Ins** e desligue os outros provedores (e-mail incluído).
5. Rode o Security Advisor. O único aviso esperado é o das três funções acima, abertas a quem fez login de propósito.
6. Preencha nome e contato em `docs/privacidade.md`, publique o texto como página e anote o endereço.
7. Em `src/config.js`, `ranking.remote`: `enabled: true`, `url: 'https://SEU-PROJETO.supabase.co'`,
   `key:` a chave **publishable** (`sb_publishable_...`) e `privacy:` o endereço do passo 6.
   **Nunca** use a chave secreta (`sb_secret_...`) nem a `service_role`: elas ignoram toda a proteção.
8. `python versionar.py` (ele libera o endereço do servidor na CSP do `index.html`), teste e publique.

## Como desligar
`enabled: false`, `python versionar.py` e publique. O jogo volta ao ranking local. Para apagar os dados, exclua o projeto no Supabase.

## Se o servidor cair
O painel avisa, mostra o ranking local e tenta de novo mais tarde. O progresso do jogo não depende do servidor.

## Limite honesto
O jogo roda no navegador, então a pontuação pode ser falsificada. O servidor barra valores absurdos e excesso de envios,
mas não prova que alguém jogou. Não use este ranking para dar prêmio.
