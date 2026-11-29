# Vorelio

**Uma plataforma web de comunicação para comunidades.** O Vorelio roda no navegador — React + Vite — com um workspace responsivo de quatro colunas, autenticação Firebase, servidores/canais e conversa de texto em tempo real.

## Etapa 1 — base web

Implementada no código nesta etapa:

- Conta Firebase por e-mail/senha e Google; perfil com avatar no Storage, nome e presença via Realtime Database.
- Criar, editar e excluir servidor; ícone; convite por link/código e entrada por convite.
- Categorias e canais: criar, editar, excluir e reordenar. Canais de texto já conversam; voz e palco aparecem como etapas futuras, sem simular uma chamada ativa.
- Chat Firestore em tempo real com paginação, resposta, edição e exclusão, reações, menções, indicação de digitação e envio de imagens/PDF/texto.
- Lista lateral com cargos e presença. As regras de segurança restringem leitura e escrita por membership e papel.
- Regras de Firestore, Storage e Realtime Database, índices Firestore, emuladores configurados e Firebase Hosting com fallback SPA.

Ainda pendentes: DMs e sistema de amigos, notificações/contadores de não lidas, gestão visual de cargos/permissões, banimentos e preferências de áudio/dispositivos. Esta entrega **não** inclui voz/WebRTC nem transmissão de tela; elas vêm na etapa seguinte.

## Stack

- React 19 + TypeScript + Vite
- Firebase Authentication (e-mail/senha e Google)
- Cloud Firestore (`onSnapshot`) para perfil, servidores, canais, mensagens, cargos, convites e reações
- Firebase Storage para avatares, ícones e anexos privados
- Firebase Realtime Database para presença com `/.info/connected` e `onDisconnect`
- Firebase Hosting para o site

## Estrutura

```text
src/
  pages/            # tela de entrada/cadastro do site
  components/       # workspace, canais, chat, mensagens e diálogos
  hooks/            # auth, servidores, membros e presença
  services/         # Firebase Auth, Firestore, Storage e mensagens
  styles/           # layout browser-first, acessível e responsivo
  types/            # modelos dos documentos Firebase
public/             # marca Vorelio e favicon SVG próprios
firestore.rules     # acesso por auth/membership/cargo/canal
firestore.indexes.json
storage.rules       # avatar, ícone e arquivos limitados por membro/canal
database.rules.json  # presença própria em RTDB
storage.cors.json   # origens necessárias para download autenticado por getBlob
firebase.json       # Hosting, rules e emuladores
```

### Estrutura Firestore

- `users/{uid}` — perfil público mínimo (nome, caminho do avatar, status; **sem e-mail**).
- `users/{uid}/serverLinks/{serverId}` — índice privado por usuário para listar comunidades rapidamente.
- `servers/{serverId}` — nome, descrição, ícone e `ownerId`.
- `servers/{serverId}/members/{uid}` — cargo e data de entrada.
- `servers/{serverId}/categories/{categoryId}` e `channels/{channelId}` — ordem, tipo e permissões por cargo.
- `servers/{serverId}/invites/{code}` — convite aleatório, expiração e limite de usos. Entrar e consumir o convite ocorre em uma transação.
- `servers/{serverId}/channels/{channelId}/messages/{messageId}` — texto, resposta, menções e caminhos de anexos; `reactions/{uid_emoji}` abaixo de cada mensagem.
- `servers/{serverId}/channels/{channelId}/typing/{uid}` — sinal transitório com expiração.

As consultas atuais usam apenas índices simples, ativados por padrão no Firestore; por isso `firestore.indexes.json` começa sem índices compostos. Se futuras telas adicionarem filtros combinados, o Firebase exibirá o link para gerar o índice correspondente.

Storage:
- `users/{uid}/avatar/{arquivo}`
- `servers/{serverId}/icon/{uid}/{arquivo}`
- `servers/{serverId}/channels/{channelId}/{uid}/{arquivo}`

Presença:
- Realtime Database `/status/{uid}` com `online|offline` e `lastChanged`; `onDisconnect` marca offline. Ausente/não perturbe/invisível são preferências de perfil no Firestore e a presença invisível aparece offline aos outros.

## Preparar Firebase e executar

1. Crie um projeto no [Firebase Console](https://console.firebase.google.com/).
2. Registre um **app Web** e copie seus identificadores para as variáveis `VITE_FIREBASE_*` abaixo. Essas configurações de cliente (incluindo `apiKey`) não são credenciais de administrador; a proteção real está nas Rules. **Nunca** coloque service-account JSON ou chave privada no site.
3. Em **Authentication → Sign-in method**, habilite Email/Password e Google. Configure a tela de consentimento Google e adicione `localhost` e seu domínio em domínios autorizados.
4. Crie Firestore em modo produção e ative Storage e Realtime Database. As regras deste repositório devem ser implantadas antes de abrir o site para usuários.
5. Copie `.env.example` para `.env` e preencha os valores do app Web, incluindo a URL exata do RTDB (copiada do Console).

```bash
cd /home/joao/workspace/vorelio
cp .env.example .env
# Edite .env com o Firebase Web App
npm install --include=dev
npm run dev
```

Abra `http://localhost:5173`. Sem configuração Firebase, o site mostra a tela de acesso e orienta a conectar o projeto; os botões de autenticação ficam desabilitados, sem simular uma sessão.

### Storage CORS para arquivos privados

O chat usa `getBlob()` para que cada leitura de imagem/arquivo passe pelas Storage Rules (em vez de publicar URLs de download portadoras de token). Configure CORS no bucket para os domínios locais e de Hosting:

```bash
gcloud storage buckets update gs://SEU_BUCKET_FIREBASE --cors-file=storage.cors.json
```

Edite os domínios de exemplo em `storage.cors.json` antes de aplicar. O bucket aparece em `VITE_FIREBASE_STORAGE_BUCKET`.

### Firebase Emulators (opcional)

O Firebase CLI está incluído como dependência de desenvolvimento; rode:

```bash
npm run firebase:emulators
```

`firebase.json` define os ports 9099, 8080, 9000, 9199 e 5000. Para a app apontar aos emuladores, defina `VITE_FIREBASE_USE_EMULATORS=true` em `.env` e mantenha o CLI em execução. Eles são úteis para validar as Rules antes de deploy; o projeto do Firebase ainda precisa ser configurado.

## Testes e build

```bash
npm test
npm run typecheck
npm run build
npm run preview
```

Os testes de utilitário passaram (3/3), o typecheck passou e o build Vite gerou `dist/`. O build separa módulos Firebase em chunks para reduzir o primeiro arquivo do site. Sem credenciais de um projeto Firebase, não é possível validar login real, listeners, upload ou as Rules contra o serviço/emulador nesta sessão.

## Publicar no Firebase Hosting

1. Instale o CLI, copie `.firebaserc.example` para `.firebaserc` (`cp .firebaserc.example .firebaserc`) e substitua `your-firebase-project-id` pelo ID correto.
2. Faça login e escolha o projeto:

```bash
npx firebase login
npx firebase use --add
```

3. Edite `storage.cors.json` com seus domínios e aplique a CORS do bucket. O site é estático e usa SDK cliente; não há servidor próprio para implantar. Depois implante primeiro as regras/dados e então o site:

```bash
npx firebase deploy --only firestore,database,storage
npm run build
npx firebase deploy --only hosting
```

O `firebase.json` publica `dist/` e redireciona rotas do browser para `index.html`. Nenhum deploy foi feito: o projeto Firebase, o domínio e a autorização do CLI ainda precisam ser fornecidos/configurados pelo proprietário.

## GitHub Pages

O repositório inclui `.github/workflows/pages.yml`. Depois de enviar o projeto para um repositório chamado `vorelio`, selecione **Settings → Pages → Build and deployment → GitHub Actions**. O workflow compila o site e publica o conteúdo de `dist/` na branch `main`; o Vite ajusta automaticamente a base `/vorelio/` para o caminho de Pages.

Para habilitar Firebase no site publicado, cadastre as variáveis abaixo em **Settings → Secrets and variables → Actions → Variables**. São identificadores públicos do Firebase Web App, não chaves administrativas. Não adicione `.env`, tokens de CLI nem JSON de service account ao repositório.

- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`
- `VITE_FIREBASE_DATABASE_URL`

Adicione o domínio `SEU_USUARIO.github.io` aos domínios autorizados do Firebase Authentication e à lista de origens de `storage.cors.json`. Sem essas variáveis, o site publicado continua acessível, mas o login permanece desabilitado e exibe a orientação de configuração. O deploy no GitHub Pages ainda não foi feito nesta etapa.

## Etapa seguinte: voz e compartilhamento de tela

A próxima etapa usará `getUserMedia()` e `getDisplayMedia()`, signaling transacional no Firestore e servidores STUN públicos do Google. O plano é iniciar com malha P2P e impor um limite pequeno de espectadores (recomendado: 3–5, variando por máquina/rede); redes restritivas podem precisar de TURN. Para escalar transmissão para mais pessoas, migrar mídia para um SFU como LiveKit. Nada disso está marcado como ativo nesta etapa.
