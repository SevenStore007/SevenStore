import { q } from '../config/db.js';

export const encerrarDoUsuario = (area, usuarioId, exceto = '') => q('DELETE FROM sessoes WHERE area = ? AND usuario_id = ? AND id <> ?', [area, usuarioId, exceto]);
export const limparVencidas = () => q('DELETE FROM sessoes WHERE expira_em < UTC_TIMESTAMP()');
