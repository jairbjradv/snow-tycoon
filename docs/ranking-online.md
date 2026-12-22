# Ranking online (desligado por padrão)

O jogo usa o ranking local (rivais inventados). O código remoto já está em `src/ranking.js`
e só liga quando `config.ranking.remote` tem `enabled: true`, `url` e `key`.

## Banco (Supabase, SQL Editor)

```sql
create table public.ranking (
  user_id uuid primary key references auth.users (id) on delete cascade,
  apelido text not null check (char_length(apelido) between 1 and 14),
  pontos  bigint not null check (pontos between 0 and 1000000000000),
  atualizado_em timestamptz not null default now()
);
create index ranking_pontos_idx on public.ranking (pontos desc);

alter table public.ranking enable row level security;

grant select, insert, update on public.ranking to authenticated;

create policy "ler ranking" on public.ranking
  for select to authenticated using (true);
create policy "criar a propria linha" on public.ranking
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "atualizar a propria linha" on public.ranking
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
```

Sem política de `delete`: ninguém apaga linhas pelo jogo.

## Como ligar

1. Crie o projeto no Supabase e rode o SQL acima.
2. Em Authentication, habilite **Anonymous Sign-Ins** (o jogo entra sem cadastro; o RLS usa o id anônimo).
3. Em `src/config.js`, `ranking.remote`: `enabled: true`, `url: 'https://SEU-PROJETO.supabase.co'`,
   `key:` a chave pública (anon/publishable). **Nunca** a `service_role`.
4. `python versionar.py`, teste e publique.

Se o servidor falhar, o painel avisa e mostra o ranking local. A tabela mostra apelidos de
desconhecidos (o jogo escapa o texto ao exibir); avalie um filtro de palavras e um CAPTCHA no login anônimo.

## Aviso: dá para trapacear

O jogo roda no navegador: qualquer pessoa pode editar o save ou chamar a API com a pontuação que quiser.
O RLS só impede mexer na linha dos outros e os `check` só barram valores absurdos. Para um ranking que
valha prêmio, é preciso validar no servidor (Edge Function que recalcula ou limita o ganho por tempo) e
retirar o `insert`/`update` direto da tabela.
