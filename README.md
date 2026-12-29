# Checklist das crianças (app web com avisos)

App instalável (PWA) onde cada criança marca as tarefas do dia e recebe avisos no aparelho.
Os responsáveis veem o painel de evolução, a mesada do mês e editam atividades, dias e horários.

## Partes
- `supabase/migrations/20261229000000_init.sql`: tabelas, regras de acesso (RLS) e funções de entrada.
- `supabase/functions/send-reminders`: envia os avisos (web push). Publicar com verify_jwt = false.
- `supabase/migrations/20261229000100_cron.sql`: roda a função a cada 5 minutos (depois de publicar a função).
- `docs/`: o app (publicado pelo GitHub Pages a partir da pasta /docs) (abrir `index.html` por um endereço https). `config.js` leva o endereço do projeto e a chave pública anon.

## Colocar no ar
1. Rodar a migração `init` no projeto Supabase.
2. Publicar a função `send-reminders` (verify_jwt = false) e rodar a migração `cron`.
3. No painel do Supabase: Authentication > Sign In / Providers > ligar "Allow anonymous sign-ins" (aparelhos das crianças).
4. Authentication > URL Configuration: pôr o endereço do app em Site URL e em Redirect URLs (link de entrada dos responsáveis).
5. Pôr a chave pública anon em `docs/config.js` e publicar a pasta `docs/` (GitHub Pages: Settings > Pages > branch main, pasta /docs).

## Uso
- Responsável: "Sou responsável" > e-mail > link > "Criar a família" (nomes das crianças). O código da família fica em Ajustes.
- Criança: abrir o endereço no aparelho dela; no iPhone/iPad, Compartilhar > Adicionar à Tela de Início e abrir pelo ícone (iOS 16.4+).
  "Sou criança" > código da família > tocar no nome > "Ativar avisos".
- Avisos: horário por parte do dia em Ajustes. Só chegam se ainda houver tarefa sem marcar naquela parte do dia.
