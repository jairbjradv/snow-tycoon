import { prize } from './retention.js';
import { config } from './config.js';

// Clientes raros e álbum (lógica; a fila fica em customers.js e o painel em panels.js).
const R = config.rares;
export const album = { found: [], wait: R.first, news: false, avatar: null };   // news: novidade ainda não vista no painel; avatar: id do raro em uso (null = pinguim)
export const has = id => album.found.includes(id);
const P = config.theme.penguin;
/** o pinguim do jogador, no formato dos raros (para o retrato) */
export const original = { id: 'pinguim', name: 'Pinguim', species: 'penguin', coat: P.coat, belly: P.belly, scarf: P.scarf, acc: 'pompom', accColor: P.beanie };
export const avatarDef = () => R.list.find(d => d.id === album.avatar) || original;
/** só os já conquistados (ou o pinguim) */
export const setAvatar = id => { album.avatar = has(id) ? id : null; };
export const complete = () => R.list.every(d => has(d.id));

// atendente de cada barraca: null = automático (o i-ésimo conquistado, se houver), 'padrao' = o da casa, ou o id de um raro
export const stalls = config.attendants.looks.map(() => null);
export const stallDef = i => {
  const id = stalls[i] ?? album.found[i];
  return R.list.find(d => d.id === id && has(d.id)) ?? config.attendants.looks[i];
};
/** passa para o próximo: o da casa e os conquistados, em roda */
export function cycleStall(i) {
  const ids = ['padrao', ...album.found], now = stallDef(i).id;
  stalls[i] = ids[(Math.max(0, ids.indexOf(now)) + 1) % ids.length];
}
export const restoreStalls = v => stalls.forEach((_, i) => { stalls[i] = v?.[i] === 'padrao' || has(v?.[i]) ? v[i] : null; });
export const albumMul = () => (complete() ? 1 + R.completeBonus : 1);
export const albumReward = () => prize(R.reward);

/** sorteia o próximo raro (de preferência um que falta) e rearma a espera */
export function nextRare() {
  album.wait = R.gap[0] + Math.random() * (R.gap[1] - R.gap[0]);
  const missing = R.list.filter(d => !has(d.id));
  const pool = missing.length && Math.random() < R.newChance ? missing : R.list;
  return pool[Math.floor(Math.random() * pool.length)];
}

/** raro atendido: na 1ª vez entra no álbum e dá prêmio */
export function collect(state, def) {
  if (has(def.id)) return;
  album.found.push(def.id);
  album.news = true;
  const coins = albumReward();
  state.addMoney(coins);
  state.emit('albumNew', { id: def.id });
  state.emit('tip', { text: `Novo no álbum: ${def.name}! +${coins} moedas` });
  if (complete()) state.emit('tip', { text: `Álbum completo! Preço +${Math.round(R.completeBonus * 100)}% para sempre.` });
}

export function restore(ids, avatar) {   // save antigo não tem os campos: álbum vazio, pinguim
  album.found = Array.isArray(ids) ? R.list.map(d => d.id).filter(id => ids.includes(id)) : [];
  setAvatar(avatar);
}
