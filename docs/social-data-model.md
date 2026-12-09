# Amigos e mensagens diretas

## Perfil e identificador público

- `users/{uid}.publicId`: identificador público imutável de 8 caracteres, gerado com `ABCDEFGHJKMNPQRSTUVWXYZ23456789` (sem `0/O/1/I/L`).
- `userIds/{publicId}`: reserva permanente `{ uid, createdAt }`; só o proprietário pode criar o mapeamento e nenhum cliente pode alterá-lo ou apagá-lo.
- `ensureProfile` reserva o identificador e cria/migra o perfil na mesma transação. Perfis antigos recebem o ID no próximo login. A troca de ID não é permitida.

## Amizades e bloqueios

```text
friendRequests/{fromUid}~{toUid}                 # pedido direcional, status pending
users/{uid}/friends/{friendUid}                  # duas arestas criadas na aceitação
users/{uid}/blocked/{blockedUid}                 # bloqueio controlado pelo proprietário
```

A aceitação grava as duas arestas e remove o pedido na mesma transação. Pedidos duplicados e entre amigos são recusados; Rules também verificam os dois sentidos de bloqueio. Bloquear remove amizade e pedidos pendentes; a operação encerra a conversa direta correspondente.

## Conversas diretas

```text
dmConversations/{uidMenor}~{uidMaior}
  members: [uidMenor, uidMaior]
  lastMessage, lastMessageAt, lastSenderId
  unreadCounts: { [uidMenor]: number, [uidMaior]: number }
  messages/{messageId}
    authorId, content, createdAt, updatedAt?, replyToId?, attachments[]
```

Só amigos recíprocos podem abrir uma conversa. A ordem dos UIDs e o ID determinístico evitam duplicatas. Cada mensagem incrementa atomicamente o contador do destinatário; ao abrir a conversa, o próprio usuário zera apenas o seu contador. A leitura deixa o indicador **Visto** para a última mensagem do remetente. Consultas e listeners são limitados a 50 conversas/mensagens; respostas podem apontar para uma mensagem existente da mesma conversa.

Bloqueios impedem leitura e escrita dos documentos da conversa. A conversa principal é removida ao bloquear; mensagens antigas ficam inacessíveis sem o documento pai. Anexos seguem `prepareAttachment`: imagens WebP, PDF e texto compactados, máximo de dois por mensagem, guardados no Firestore. Não há uso de Firebase Storage.

## Presença em sala de voz

```text
servers/{serverId}/channels/{channelId}/voiceParticipants/{uid}
  uid, displayName, sessionId, muted, deafened, speaking
  videoEnabled, sharingScreen, joinedAt, lastSeen, updatedAt
```

O documento é criado antes da negociação WebRTC; a roster não depende de peers conectados. Cada cliente envia heartbeat a cada 20 s e a interface ignora presenças com mais de 60 s sem `lastSeen`. Sair apaga o próprio documento. As Firestore Rules limitam leitura a membros que podem ver o canal e escrita ao proprietário do UID. O perfil/avatar atual é carregado pelo UID, sem copiar a foto para o roster.

## Implantação necessária

Publique Rules e índices antes de fazer login com a nova versão, para que a migração transacional do perfil possa ser autorizada:

```bash
firebase deploy --only firestore:rules,firestore:indexes
```

Os índices compostos de pedidos recebidos/enviados e conversas diretas estão em `firestore.indexes.json`. O código local não comprova implantação nem funcionamento no projeto remoto; valide com duas contas autenticadas depois de aplicar as Rules/índices.
