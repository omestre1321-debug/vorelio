# Vorelio

**Uma plataforma web de comunicação para comunidades.** Vorelio é um site React + Vite que roda no navegador — não um aplicativo mobile ou desktop. O site está publicado em [GitHub Pages](https://omestre1321-debug.github.io/vorelio/) e o código está em [omestre1321-debug/vorelio](https://github.com/omestre1321-debug/vorelio).

## Etapa base implementada

- Landing page responsiva, login/cadastro com validação de e-mail e senha e acesso com Google; perfil com nome, avatar compacto e presença.
- Identidade SVG própria (três direções documentadas, favicon e variantes monocromáticas); veja `docs/brand-preview.html`.
- ID público imutável de 8 caracteres, pedidos de amizade, amigos/online/pendentes/bloqueados, presença social e DMs com não lidas, visto, respostas, edição e anexos compactados.
- Comunidades, imagens, categorias/canais e convites por link com validade, limite de usos e revogação; convites também podem ser enviados a amigos por DM em cartão e abertos em `/convite/{codigo}`.
- Chat Firestore em tempo real com paginação, resposta, edição/exclusão, reações, menções, indicador de digitação e anexos pequenos.
- Voz, câmera e compartilhamento de tela P2P com WebRTC, sinalização Firestore e lista de participantes em tempo real no Firestore; heartbeat de 20 s expira participantes inativos em 60 s. Limite inicial de cinco pessoas.
- Quatro colunas no desktop e navegação adaptada para celular.
- Rules de Firestore e Realtime Database, Hosting para SPA e workflow GitHub Pages.

O WebRTC usa STUN público e conexões diretas; redes restritivas podem exigir TURN. Ainda faltam gestão visual de cargos/permissões, banimentos e preferências avançadas de dispositivos.

## Sem Firebase Storage

O bucket de Storage exige faturamento no projeto, então Vorelio **não usa Firebase Storage**. Avatares, ícones e anexos pequenos são comprimidos no navegador e guardados como data URLs em documentos Firestore.

Limites intencionais: avatares até 90 KB, ícones até 120 KB, no máximo 2 anexos por mensagem; imagens compactadas até 120 KB e PDF/texto até 100 KB cada. Assim o documento fica abaixo do limite de 1 MiB do Firestore, mas anexos são lidos junto com as mensagens e consomem a cota de leitura/tráfego. Não é adequado para arquivos grandes. Para uso intenso, Storage ou um serviço equivalente será necessário.

## Estrutura Firebase

```text
users/{uid}                                      # perfil mínimo, publicId, sem e-mail
users/{uid}/serverLinks/{serverId}                # índice de comunidades por usuário
users/{uid}/friends/{friendUid}                   # amizades recíprocas
users/{uid}/blocked/{blockedUid}                  # bloqueios do proprietário
userIds/{publicId}                                # reserva imutável do ID público
friendRequests/{fromUid}~{toUid}                  # pedidos direcionais
servers/{serverId}
  members/{uid}                                   # cargo, entrada e convite usado
  categories/{categoryId}
  channels/{channelId}
    rtcSessions/{sessionId}                       # SDP e ICE para voz, câmera e compartilhamento
    messages/{messageId}                          # texto, mentions, data URLs compactas
      reactions/{uid_emoji}
    typing/{uid}                                   # presença transitória com expiração
    voiceParticipants/{uid}                        # roster da sala, heartbeat e estados de mídia
  bans/{uid}                                       # bloqueios de entrada por convite
  invites/{code}                                  # convites antigos; links existentes continuam válidos
invites/{code}                                     # novos links, com validade e limite de usos

dmConversations/{uidMenor}~{uidMaior}              # conversa direta e unreadCounts
  messages/{messageId}                            # texto, resposta, anexos e cartões de convite
RTDB /status/{uid}                                # online/offline + lastChanged
```

`firestore.indexes.json` inclui índices compostos para pedidos recebidos/enviados, a lista de DMs e os convites da comunidade. As Rules restringem perfil, pedidos, amizades, bloqueios e DMs; consulte `docs/social-data-model.md`.

## Configurar e rodar localmente

O `.env.example` contém apenas identificadores do app Web; a `apiKey` Firebase é pública e **não** substitui Security Rules. Nunca coloque service-account JSON, chave privada ou token no front-end.

```bash
cd /home/joao/workspace/vorelio
cp .env.example .env
# Preencha os valores do seu app Web no .env
npm install --include=dev
npm run dev
```

Abra `http://localhost:5173`. Se `.env` estiver incompleto, a tela orienta conectar o Firebase e mantém a autenticação desabilitada. Habilite Email/Password e Google em **Firebase Console → Authentication → Sign-in method** e adicione `omestre1321.github.io` (e `localhost` para desenvolvimento local) em **Authorized domains**.

## Regras Firebase

Rules incluídas:

- `firestore.rules` — perfis/IDs públicos, amizades, bloqueios, DMs, roster de voz por membro/canal, membership/cargos, convites, mensagens, menções, reações, typing e signaling WebRTC (SDP/ICE).
- `database.rules.json` — status próprio em `/status/{uid}`. A presença de salas migrou para Firestore com heartbeat; o caminho antigo RTDB não é mais usado pelo cliente.

O Firebase Storage foi removido do `firebase.json` e o site não faz chamadas ao Storage. As Rules e os índices do Firestore/RTDB **precisam ser aplicados ao projeto** para habilitar servidores, amigos, DMs, voz, vídeo e compartilhamento. Para as estruturas sociais, use também `firebase deploy --only firestore:rules,firestore:indexes` conforme `docs/social-data-model.md`. Para voz, o domínio deve estar em HTTPS (GitHub Pages já oferece isso), o navegador precisa permitir microfone/tela e as novas Rules devem estar publicadas. Para implantá-las com Firebase CLI autorizado:

```bash
npx firebase login
npx firebase use --add
npx firebase deploy --only firestore,database
```

Não exclua dados existentes. Se o projeto ainda não tiver Firestore, crie-o primeiro em modo Native e escolha a região considerando localização/residência de dados; essa decisão é difícil de alterar. O Realtime Database já deve estar criado para a presença.

## GitHub Pages

O repositório inclui `.github/workflows/pages.yml`; o deploy de Vite ocorre por GitHub Actions. Configure **Settings → Pages → Build and deployment → GitHub Actions**. Vite determina automaticamente a base `/vorelio/` a partir do nome do repositório.

Os valores públicos Firebase ficam nas **Actions Variables** (não precisam ser Secrets). O workflow também publica `404.html` como fallback para abrir links diretos de convite no Pages:

- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`
- `VITE_FIREBASE_DATABASE_URL`
- `VITE_FIREBASE_APPCHECK_SITE_KEY` (opcional, para App Check)
- `VITE_RTC_TURN_URLS`, `VITE_RTC_TURN_USERNAME`, `VITE_RTC_TURN_CREDENTIAL` (opcionais; credenciais TURN no cliente ficam visíveis no bundle, use credenciais temporárias/restritas)

Ao atualizar variáveis, execute novamente o workflow **Build and deploy Vorelio to GitHub Pages**. O `.env` local e `.firebaserc` estão ignorados pelo Git.

## Identidade visual

O guia de estilo, paleta, tipografia, tokens e componentes base estão em `docs/design-system.md`. A interface oferece tema escuro e claro; a preferência fica salva neste navegador.

## Verificações e etapas seguintes

`npm test` e `npm run typecheck` passaram nesta etapa. O build Vite local parou durante a geração dos chunks antes de produzir o bundle; o workflow de GitHub Actions deverá confirmar o build após o push. A autenticação depende de habilitar Email/Password e Google e os domínios autorizados; as operações sociais dependem de Rules e índices publicados corretamente.

A sinalização do WebRTC fica nos documentos `rtcSessions`; o áudio e o vídeo trafegam P2P e não são armazenados no Firebase. O limite de cinco participantes evita sobrecarregar uma malha P2P pequena. Para ampliar salas e melhorar redes restritivas, configure TURN ou migre a mídia para um SFU como LiveKit.
