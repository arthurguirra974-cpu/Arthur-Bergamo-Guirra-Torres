# Sapekas Optimizer — Guia de Publicação Permanente (Render / Railway) + Executável

## Arquitetura Final
- **`SapekasOptimizer.exe` (para enviar ao cliente)**:
  - Abre direto em **janela própria (WebView2)** sem abrir Chrome, Edge ou navegador.
  - Contém toda a interface visual embutida dentro do executável.
  - **Não contém chaves secretas** (`SESSION_SECRET`, `SAPEKAS_KEY_SECRET` e `SAPEKAS_ADMIN_KEY` ficam somente no servidor).
  - Conecta-se automaticamente ao backend online (`https://...`) via WinHTTP para validar License Keys, HWID, expiração e revogação.
  - Se o servidor ficar offline temporariamente, o painel continua abrindo e exibe o aviso com o botão **Tentar reconectar**.
- **Backend Online (Node.js 22 + SQLite)**:
  - Gerencia conta Admin exclusiva no navegador, criação/revogação/reset de HWID das keys, banco `sapekas.db` em disco persistente e geração sob demanda de `SapekasOptimizer.exe`.

---

## Passo 1 — Publicar no Render ou Railway (24/7 permanente)

### Opção 1: Render (recomendado — já configurado via `render.yaml`)
1. Suba esta pasta do projeto para um repositório privado no **GitHub**.
2. Acesse **https://dashboard.render.com** → **New +** → **Blueprint** e selecione seu repositório.
3. O Render lerá automaticamente o arquivo `render.yaml`, configurando:
   - **Runtime**: Node 22 (`.nvmrc`)
   - **Build**: `npm install --include=dev && npm run build`
   - **Start**: `NODE_ENV=production node server.ts`
   - **Health Check**: `/api/health`
   - **Disco Persistente**: `/var/data` (salva o SQLite `sapekas.db` permanentemente entre deploys)
   - **Segredos**: `SESSION_SECRET` e `SAPEKAS_KEY_SECRET` gerados automaticamente pelo Render.
4. *(Opcional)* Defina `SAPEKAS_ADMIN_KEY` caso queira uma Master Key fixa de backup para o Painel Admin.
5. Ao concluir o deploy, copie a URL HTTPS gerada pelo Render (ex.: `https://sapekas-optimizer-backend.onrender.com`).

### Opção 2: Railway (já configurado via `railway.json`)
1. Suba a pasta do projeto para um repositório privado no **GitHub**.
2. Em **https://railway.app**, crie **New Project → Deploy from GitHub Repo** (o Railway detecta `railway.json` e `.node-version`).
3. Em **Volumes**, adicione um Volume montado em `/var/data`.
4. Em **Variables**, adicione:
   - `NODE_ENV=production`
   - `SAPEKAS_DATA_DIR=/var/data`
   - `SESSION_SECRET=` *(gere uma senha longa aleatória de 64 caracteres)*
   - `SAPEKAS_KEY_SECRET=` *(gere outra senha longa aleatória de 64 caracteres)*
5. Em **Settings → Networking**, gere o domínio público HTTPS (ex.: `https://sapekas-backend.up.railway.app`).

---

## Passo 2 — Gerar e Baixar o `SapekasOptimizer.exe` Definitivo

Assim que o servidor online estiver no ar (teste acessando `https://seu-dominio/api/health` no navegador — deve responder `{"ok":true,"backendOnline":true,"database":"sqlite"}`):

1. Acesse `https://seu-dominio` no navegador e crie/entre na sua conta de **Administrador**.
2. Vá em **Conta & Keys**.
3. Confirme que o campo **Endereço do Backend Online** está com a sua URL definitiva (`https://seu-dominio`, nunca `localhost` nem `ais-dev-*.run.app`).
4. Clique em **Baixar SapekasOptimizer.exe**.
5. Envie **somente esse `SapekasOptimizer.exe` + a License Key (`SPK-...`)** para o seu cliente. Ele dá 2 cliques e usa sem abrir navegador e sem configurar nada.

*(Alternativa via terminal na pasta do projeto: `npm run build:exe -- https://seu-dominio` gera o mesmo arquivo em `desktop/release/SapekasOptimizer.exe`.)*
