// Primeiro import de api/index.js: o site se reconhece na Vercel mesmo se o projeto lá não informar as variáveis
// de sistema. Precisa vir antes de env.js.
process.env.VERCEL ||= '1';
