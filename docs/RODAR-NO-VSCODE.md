# Rodar no VS Code

Passo a passo para ver a loja funcionando no seu computador. Nada é publicado e nenhum pagamento é real.

## 1. Instale os programas (só na primeira vez)

- **VS Code:** <https://code.visualstudio.com>
- **Node.js 22 ou 24**, versão LTS: <https://nodejs.org>
- **MySQL 8.4 LTS**, “MySQL Community Server”: <https://dev.mysql.com/downloads/mysql/>. Na instalação, ele pede para criar a **senha do root**. Anote, porque você vai usar no passo 4. Deixe a porta 3306.

O XAMPP não serve, porque usa MariaDB no lugar do MySQL.

Se o VS Code já estava aberto, feche e abra de novo.

## 2. Abra o projeto

1. Extraia o zip em uma pasta, por exemplo `Documentos`.
2. No VS Code, vá em **Arquivo › Abrir Pasta** e escolha a pasta `seven-store`, a que tem o arquivo `package.json` dentro.
3. Abra **Terminal › Novo Terminal**.
4. No Windows, clique na setinha ao lado do `+` do terminal e escolha **Command Prompt**. No PowerShell, o comando `npm` pode ser bloqueado.

## 3. Instale as dependências

```bash
npm ci
```

## 4. Prepare o banco

```bash
npm run preparar
```

Digite a senha do root do MySQL e aperte Enter. Ela não aparece na tela enquanto você digita. O comando cria o banco, o arquivo `.env`, as tabelas e os produtos de exemplo.

## 5. Crie o seu acesso ao painel

```bash
npm run admin:criar
```

Ele pede nome, e-mail e uma senha de 10 caracteres ou mais.

## 6. Ligue a loja

```bash
npm run dev
```

Abra no navegador:

- **Loja:** <http://localhost:3000>
- **Painel:** <http://localhost:3000/admin>. No primeiro acesso, leia o QR Code com o Google Authenticator ou outro aplicativo de códigos.

Para desligar, clique no terminal e aperte `Ctrl + C`. Nas próximas vezes, basta o passo 6.

## O que muda no seu computador

- O pagamento é **simulado**: a página do pedido tem botões para aprovar ou recusar.
- Os e-mails não são enviados. Eles ficam em `storage/emails`, para abrir no navegador.

Para conferir a loja inteira, siga [Como testar](TESTAR.md).

## Atualizar para uma versão nova

O seu cadastro fica no MySQL, no arquivo `.env` e na pasta `storage`. **Não apague a pasta antiga.**

1. Desligue a loja com `Ctrl + C`.
2. Extraia o zip novo em outro lugar.
3. Copie **o conteúdo** da pasta `seven-store` nova para dentro da antiga, a que tem o `.env`. Escolha **Substituir os arquivos**.
4. No terminal, dentro da pasta antiga, rode:

```bash
npm ci
```

```bash
npm run preparar
```

```bash
npm run dev
```

O `preparar` atualiza o banco e mantém os seus dados.

## Se der erro

| Mensagem | O que fazer |
| --- | --- |
| `npm` não é reconhecido | Instale o Node.js e reinicie o VS Code |
| “a execução de scripts foi desabilitada” | Troque o terminal para **Command Prompt** (passo 2) |
| O MySQL não respondeu | No Windows, abra **Serviços**, procure por MySQL e clique em Iniciar |
| O MySQL recusou a senha | Rode `npm run preparar` de novo com a senha do root |
| `EADDRINUSE` | Outro programa usa a porta 3000. Feche-o ou troque `PORT` e `APP_URL` no `.env` |
| Não encontrou o `package.json` | Você abriu a pasta de fora. Abra a `seven-store` |
