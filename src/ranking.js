import { config } from './config.js';

// Fonte do ranking, com interface assíncrona: enviar({ nome, pontos, jogado }) e listar() -> linhas
// { nome, pontos, pos, eu }, da maior pontuação para a menor. Local (rivais inventados, sem rede) por padrão;
// a remota (Supabase) só liga com config.ranking.remote preenchido (docs/ranking-online.md).
const R = config.ranking;

export const cleanName = v => [...String(v ?? '').replace(/\s+/g, ' ').trimStart()].slice(0, R.nameMax).join('');

function local() {
  let mine = { nome: '', pontos: 0, jogado: 0 };
  return {
    async enviar(entry) { mine = entry; },
    async listar() {
      const rows = R.rivals.map(([nome, base, perHour]) => ({ nome, pontos: Math.floor(base + perHour * mine.jogado / 3600), eu: false }));
      rows.push({ nome: mine.nome || 'Você', pontos: mine.pontos, eu: true });
      // empate: o jogador fica atrás (para passar é preciso ter mais)
      return rows.sort((a, b) => b.pontos - a.pontos || a.eu - b.eu).map((r, i) => ({ ...r, pos: i + 1 }));
    },
  };
}

function remote({ url, key, table, top, authKey, every }) {
  let auth = null, mine = { nome: '', pontos: 0 }, sent = 0, read = 0, cache = [];

  async function call(path, { method = 'GET', body, token, headers = {} } = {}) {
    const res = await fetch(url + path, {
      method, body: body && JSON.stringify(body),
      headers: { apikey: key, Authorization: `Bearer ${token ?? key}`, 'Content-Type': 'application/json', ...headers },
    });
    if (!res.ok) throw new Error(`ranking ${res.status}`);
    const text = await res.text();
    return { data: text ? JSON.parse(text) : null, total: Number(res.headers.get('content-range')?.split('/')[1]) || 0 };
  }

  // login anônimo: cada aparelho ganha um id próprio, e o RLS só deixa ele mexer na linha dele
  async function session() {
    try { auth ??= JSON.parse(localStorage.getItem(authKey) || 'null'); } catch (e) { /* sem storage */ }
    if (auth && auth.expires_at * 1000 > Date.now() + 60000) return auth;
    const { data } = auth
      ? await call('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: auth.refresh_token } })
      : await call('/auth/v1/signup', { method: 'POST', body: {} });
    auth = { access_token: data.access_token, refresh_token: data.refresh_token, expires_at: data.expires_at, id: data.user.id };
    try { localStorage.setItem(authKey, JSON.stringify(auth)); } catch (e) { /* sem storage */ }
    return auth;
  }

  const fields = 'select=user_id,apelido,pontos';
  return {
    async enviar(entry) {
      mine = { ...entry, nome: entry.nome || 'Anônimo' };
      if (Date.now() - sent < every * 1000) return;   // o painel pede a cada segundo; o servidor não precisa disso
      const s = await session();
      await call(`/rest/v1/${table}?on_conflict=user_id`, {
        method: 'POST', token: s.access_token, headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: { user_id: s.id, apelido: mine.nome, pontos: mine.pontos },
      });
      sent = Date.now();
    },
    async listar() {
      if (Date.now() - read < every * 1000) return cache;
      const s = await session(), token = s.access_token;
      const row = (d, pos) => ({ nome: d.apelido, pontos: Number(d.pontos), pos, eu: d.user_id === s.id });
      const rows = (await call(`/rest/v1/${table}?${fields}&order=pontos.desc&limit=${top}`, { token })).data.map((d, i) => row(d, i + 1));
      const done = () => { read = Date.now(); return (cache = rows); };
      if (rows.some(r => r.eu)) return done();
      // fora do topo: a linha logo acima e a contagem de quem está na frente dão a posição
      const above = await call(`/rest/v1/${table}?${fields}&pontos=gt.${mine.pontos}&order=pontos.asc&limit=1`, { token, headers: { Prefer: 'count=exact' } });
      const n = above.total;
      if (n > top && above.data[0]) rows.push(row(above.data[0], n));
      rows.push({ nome: mine.nome, pontos: mine.pontos, pos: n + 1, eu: true });
      return done();
    },
  };
}

const L = local(), M = R.remote;
const source = M.enabled && M.url && M.key ? remote(M) : L;

/** envia a pontuação e devolve { rows, offline }: se a fonte remota falhar, cai na local */
export async function ranking(entry) {
  try {
    await source.enviar(entry);
    return { rows: await source.listar(), offline: false };
  } catch (e) {
    console.warn(e);
    await L.enviar(entry);
    return { rows: await L.listar(), offline: true };
  }
}
