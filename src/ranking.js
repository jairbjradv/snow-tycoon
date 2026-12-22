import { config } from './config.js';

// Fonte do ranking, com interface assíncrona: enviar({ nome, pontos, jogado }) e listar() -> linhas
// { nome, pontos, pos, eu }, da maior pontuação para a menor. Local (rivais inventados, sem rede) por padrão;
// a remota (Supabase) só liga com config.ranking.remote preenchido (docs/ranking-online.md) e depois que o jogador
// aceita no painel: antes disso nada sai do aparelho.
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

function remote({ url, key, authKey, every, timeout }) {
  let sent = 0, read = 0, cache = [], refused = false;

  async function call(path, body, token) {
    const res = await fetch(url + path, {
      method: 'POST', body: JSON.stringify(body), signal: AbortSignal.timeout(timeout * 1000), referrerPolicy: 'no-referrer',
      headers: { apikey: key, 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },   // a chave pública não vai em Authorization
    });
    if (!res.ok) throw Object.assign(new Error(`ranking ${res.status}`), { status: res.status });
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  }

  const stored = () => { try { return JSON.parse(localStorage.getItem(authKey) || 'null'); } catch (e) { return null; } };
  const keep = a => { if (a) localStorage.setItem(authKey, JSON.stringify(a)); else localStorage.removeItem(authKey); return a; };
  // login anônimo: cada aparelho ganha um id próprio. Lê sempre do storage: outra aba pode ter renovado o token
  async function session(create = true) {
    let a = stored(), d = null;
    if (a && a.expires_at * 1000 > Date.now() + 60000) return a;
    if (a) try { d = await call('/auth/v1/token?grant_type=refresh_token', { refresh_token: a.refresh_token }); } catch (e) {
      if (![400, 401, 403].includes(e.status)) throw e;   // sem rede: tenta depois; recusado: a conta não existe mais
      keep(null);
    }
    if (!d && create) d = await call('/auth/v1/signup', {});
    return d && keep({ access_token: d.access_token, refresh_token: d.refresh_token, expires_at: d.expires_at });
  }
  async function rpc(name, body) {
    const a = await session();
    try { return await call(`/rest/v1/rpc/${name}`, body, a.access_token); } catch (e) {
      if ([401, 409].includes(e.status)) keep({ ...a, expires_at: 0 });   // conta apagada no servidor: renova ou recomeça
      throw e;
    }
  }

  return {
    async enviar({ nome, pontos, jogado }) {
      if (Date.now() - sent < every * 1000) return;   // o painel pede a cada segundo; o servidor não precisa disso
      const r = await rpc('ranking_enviar', { p_apelido: nome, p_pontos: Math.floor(pontos), p_jogado: Math.floor(jogado) });
      sent = Date.now(); refused = r?.situacao === 'recusado';
    },
    async listar() {
      if (Date.now() - read < every * 1000) return { rows: cache, refused };
      const rows = (await rpc('ranking_listar', {})).map(d => ({ nome: String(d.apelido), pontos: Number(d.pontos) || 0, pos: Number(d.pos) || 0, eu: d.eu === true }));
      if (!rows.some(r => r.eu)) throw new Error('ranking: sem a própria linha');   // servidor lotado
      cache = rows; read = Date.now();
      return { rows, refused };
    },
    /** apaga no servidor a conta anônima e a pontuação */
    async apagar() {
      const a = await session(false);
      if (a) await call('/rest/v1/rpc/ranking_apagar', {}, a.access_token);
      keep(null); sent = read = 0; cache = [];
    },
  };
}

const L = local(), M = R.remote;
const source = M.enabled && M.url && M.key && M.privacy ? remote(M) : null;   // sem aviso de privacidade não liga
let retryAt = 0;

/** participação no ranking online: `available` = configurado; só há contato com o servidor depois de join() */
export const online = {
  available: !!source,
  joined() { try { return !!source && localStorage.getItem(M.joinKey) === '1'; } catch (e) { return false; } },
  join() { retryAt = 0; try { localStorage.setItem(M.joinKey, '1'); } catch (e) { /* sem storage */ } },
  /** apaga os dados do servidor e volta ao local; lança erro se não deu (continua participando) */
  async leave() { await source.apagar(); localStorage.removeItem(M.joinKey); },
};

/** envia a pontuação e devolve { rows, offline, refused }: se a fonte remota falhar, cai na local e espera para tentar de novo */
export async function ranking(entry) {
  const on = online.joined();
  if (on && Date.now() >= retryAt) try {
    await source.enviar(entry);
    return { offline: false, ...await source.listar() };
  } catch (e) {
    console.warn(e);
    retryAt = Date.now() + M.retry * 1000;
  }
  await L.enviar(entry);
  return { rows: await L.listar(), offline: on, refused: false };
}
