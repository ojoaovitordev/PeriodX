// Configuração pública do Supabase do app (projeto separado do da lista de espera).
// Preencher após criar o projeto "periodx-app": URL do projeto e chave pública
// (anon/publishable). A proteção real é o RLS no banco; nenhuma chave secreta
// (service_role) pode entrar aqui.
const PERIODX_SUPABASE = {
  url: "https://bwyftgpaxpfylvlknypm.supabase.co",
  chavePublica: "sb_publishable_anydFdER0L8KLhJXWd6AgQ_103uBMds",
  // Site Key pública do Cloudflare Turnstile (widget do domínio do app).
  // Vazia = sem widget, comportamento atual. A chave secreta fica só no
  // Supabase (Authentication → Bot and Abuse Protection), nunca aqui.
  turnstileSiteKey: "0x4AAAAAAHAJ3bOFzAhEM8KQ"
};
