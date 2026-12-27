import { q } from '../config/db.js';

export const ativas = () => q('SELECT * FROM frete_regras WHERE ativo = 1 ORDER BY ordem, valor');
