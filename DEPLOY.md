# Deploy — Lia (Soft Line Sistemas · Enterprise ERP)

## 1. Docker (Produção)
1. Configure o arquivo `.env.local` em `tidelli-app/` com `MASTER_KEY` forte (32+ bytes aleatórios).
2. Suba o serviço:
   ```bash
   docker compose up -d --build
   ```
3. Os dados persistentes (`control.db` e índices semânticos em `data/schemas/`) ficam no volume Docker `lia_data`.

## 2. Acesso seguro ao SQL Server On-Premise
Nunca exponha a porta `1433` / `6973` do SQL Server diretamente na internet. Use uma das opções:
- **Cloudflare Tunnel (`cloudflared`)** apontando do servidor do cliente para um túnel privado autenticado.
- **VPN Site-to-Site / WireGuard / Tailscale** entre o servidor da Lia e a rede do cliente.
- Em qualquer cenário, execute `sql/setup_readonly_user.sql` no SQL Server do cliente para criar o usuário `lia_leitura` (somente leitura + `DENY` em tabelas sensíveis).

## 3. IA Local (Ollama) dentro do Docker
Quando o Ollama roda no host Windows/Linux, configure `ai_base_url` como:
`http://host.docker.internal:11434/v1`

## 4. Testes de Regressão e CI
- Local: `npm run test:regression` (com o servidor ativo em `http://localhost:3100`).
- CI: `.github/workflows/ci.yml` executa `npm ci` e `npx tsc --noEmit` a cada push/PR.
