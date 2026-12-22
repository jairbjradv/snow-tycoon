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
export const albumMul = () => (complete() ? 1 + R.completeBonus : 1);
export const albumReward = state => R.reward.base + R.reward.perLevel * (state.level - 1);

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
  const prize = albumReward(state);
  state.addMoney(prize);
  state.emit('albumNew', { id: def.id });
  state.emit('tip', { text: `Novo no álbum: ${def.name}! +${prize} moedas` });
  if (complete()) state.emit('tip', { text: `Álbum completo! Preço +${Math.round(R.completeBonus * 100)}% para sempre.` });
}

export function restore(ids, avatar) {   // save antigo não tem os campos: álbum vazio, pinguim
  album.found = Array.isArray(ids) ? R.list.map(d => d.id).filter(id => ids.includes(id)) : [];
  setAvatar(avatar);
}
