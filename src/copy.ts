export const uiCopy = {
  landing: {
    features: [
      { title: "Conversas com contexto", copy: "Canais e mensagens pensados para encontrar a conversa certa sem ruído.", status: "Disponível", tone: "success" },
      { title: "Voz que aproxima", copy: "Converse por voz com microfone e câmera opcional.", status: "Versão beta", tone: "success" },
      { title: "Tela em conjunto", copy: "Compartilhe a tela e acompanhe o momento em conjunto.", status: "Versão beta", tone: "success" },
      { title: "Comunidades próprias", copy: "Canais e convites para dar forma ao espaço do seu grupo.", status: "Disponível", tone: "success" },
      { title: "Papéis e cuidado", copy: "Permissões organizadas para manter cada conversa no lugar certo.", status: "Em evolução", tone: "accent" },
    ],
    questions: [
      { q: "O Vorelio funciona no navegador?", a: "Sim. O Vorelio é um site responsivo; você acessa suas comunidades pelo navegador, sem instalar um aplicativo." },
      { q: "Posso criar uma comunidade privada?", a: "Sim. Crie sua comunidade e convide pessoas por um link. Só quem você convidar poderá participar." },
      { q: "Posso conversar por voz e compartilhar a tela?", a: "Sim. Voz, câmera e compartilhamento de tela estão disponíveis em versão beta para salas de até cinco pessoas." },
      { q: "Que arquivos posso compartilhar?", a: "Você pode enviar imagens, PDFs e arquivos de texto pequenos nas conversas." },
    ],
  },
  authErrors: {
    "auth/invalid-email": "Confira o formato do e-mail.",
    "auth/email-already-in-use": "Este e-mail já tem uma conta. Entre com seu método de acesso.",
    "auth/weak-password": "Use uma senha com pelo menos 8 caracteres.",
    "auth/invalid-credential": "E-mail ou senha não conferem.",
    "auth/user-disabled": "Esta conta está temporariamente desativada.",
    "auth/too-many-requests": "Muitas tentativas. Aguarde um pouco antes de tentar novamente.",
    "auth/account-exists-with-different-credential": "Este e-mail já usa outra forma de acesso. Entre com a mesma opção.",
    "auth/popup-closed-by-user": "A janela do Google foi fechada antes de terminar.",
    "auth/popup-blocked": "Permita a janela do Google e tente novamente.",
    "auth/operation-not-allowed": "Este método de acesso está indisponível. Tente outra opção.",
    "auth/unauthorized-domain": "Não foi possível acessar por este endereço. Tente novamente mais tarde.",
    "auth/network-request-failed": "Não foi possível conectar. Verifique sua internet.",
    fallback: "Não foi possível concluir o acesso. Tente novamente.",
  },
  help: {
    title: "Ajuda",
    description: "Respostas rápidas para aproveitar melhor seu espaço.",
    topics: [
      {
        title: "Convites",
        text: "Crie um link, escolha por quanto tempo ele vale e quantas pessoas podem usá-lo. Links ativos podem ser copiados ou revogados.",
      },
      {
        title: "Amigos",
        text: "Compartilhe seu ID público para receber pedidos. Aceite ou recuse pedidos na aba Pendentes.",
      },
      {
        title: "Mensagens",
        text: "Use Enter para enviar e Shift + Enter para pular linha. Você também pode responder, editar e reagir às mensagens.",
      },
      {
        title: "Voz e tela",
        text: "Permita o acesso ao microfone ou à câmera quando solicitado. As salas comportam até cinco pessoas.",
      },
      {
        title: "Seu espaço",
        text: "Quem administra a comunidade organiza os canais e decide quem pode entrar. Você pode ajustar seu perfil a qualquer momento.",
      },
    ],
  },
  errors: {
    retry: "Não foi possível concluir agora. Tente novamente em instantes.",
    connection: "Verifique sua conexão e tente novamente.",
  },
} as const;

export function friendlyUiError(issue: unknown, fallback: string) {
  const code = typeof issue === "object" && issue !== null && "code" in issue
    ? String(issue.code)
    : "";
  if (code.includes("unavailable") || code.includes("deadline-exceeded") || code.includes("network-request-failed")) {
    return uiCopy.errors.connection;
  }
  if (code) return fallback;
  return issue instanceof Error ? issue.message : fallback;
}
