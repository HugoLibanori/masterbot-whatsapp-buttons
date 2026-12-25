<h1 align="center">M@ste® Bot - Automatizando Grupos de WhatsApp!</h1>

<p align="center">
  O Masterbot é uma solução completa para gerenciamento de grupos de WhatsApp, com sistema de figurinhas, downloads, utilidades e um painel de administração robusto.
</p>

---

## ✅ Requisitos do Sistema

- **Node.js**: v20.x ou superior (LTS recomendado).
- **MySQL**: v8.0+ para banco de dados.
- **FFmpeg**: Necessário para conversão de áudio e vídeo (stickers).
- **Git**: Para clonagem e versionamento.
- **PM2**: Recomendado para rodar em produção (VPS).

---

## 🧩 Instalação Passo a Passo

### 1. Clonar o Repositório
```bash
git clone https://github.com/HugoLibanori/masterbot-whatsapp-buttons.git
cd masterbot-whatsapp-buttons
```

### 2. Instalar Dependências
Na raiz do repositório, instale as dependências de cada aplicação.

```bash
npm --prefix backend ci
npm --prefix frontend install
```

### 3. Configurar o Ambiente (.env)
O bot usa dois arquivos `.env`. Use os modelos fornecidos:

**Backend (`backend/.env`):**
```bash
cp backend/.env.example backend/.env
# Edite com seus dados de MySQL e chaves de API
```

**Frontend (`frontend/.env`):**
```bash
cp frontend/.env.example frontend/.env
# Edite com as URLs do seu servidor
```

### 4. Preparar o Banco de Dados
Certifique-se de que o MySQL está rodando e o banco de dados definido no `.env` foi criado. Depois, rode as migrações:
```bash
cd backend
npx sequelize db:migrate
```

### 5. Sistema de Licença (Importante para Venda)
Para o bot funcionar, ele precisa de uma licença ativa.
- A sessão definida em `OWNER_SESSION_NAME` no `.env` tem acesso livre.
- Para gerar licenças para clientes:
```bash
cd backend
npm run license:gen nome_da_sessao
```
*Copie a chave gerada e insira no campo `validation_key` da tabela `bot_licenses` do cliente.*

---

## 🚀 Executando o Bot

### Modo Desenvolvimento
```bash
# Backend
cd backend && npm run build && npm run dev

# Frontend
cd frontend && npm run dev
```

### Modo Produção (VPS)
```bash
# Na raiz do repositório
npm --prefix backend run build
npm --prefix frontend run build

# Iniciar com PM2 (Recomendado)
pm2 start ecosystem.config.js
```

---

## Testar as mensagens interativas

Na raiz do repositório, execute `npm --prefix backend test`. O comando compila o backend e testa as mensagens com o Baileys 7.3.0, usando um socket simulado. Os testes não enviam mensagens pelo WhatsApp.

## 📚 Principais Comandos

### Menu e atendimento

Use o prefixo configurado no seu bot no lugar de `!`.

- `!menu` abre a lista de categorias. A categoria de grupo aparece somente em grupos.
- `!menu texto` mostra os mesmos atalhos por escrito. Para abrir uma categoria diretamente, use o número ou o nome, como `!menu 3` ou `!menu downloads`.
- `!planos` ou `!vantagens` mostra os planos e os botões de atendimento.
- `!pix` exibe a chave e o botão de cópia. No privado, o Baileys adapta o formato ao dispositivo.
- `!contato` mostra o responsável pelo bot. Em grupos, `!dono` continua identificando o dono do grupo.

Se o envio de uma lista ou de botões falhar, o bot tenta enviar o conteúdo em texto. Se a mensagem chegar mas a lista não abrir, use `!menu texto`.

### Teste do cartão Pix no privado do dono

Envie `!payment` (sem imagem) e depois `!payment imagem` (ou `!payment image`, com o banner). Abra a mesma conversa no celular e na Web. Em cada teste, confira se aparece o cartão Pix com o recebedor e se a chave coincide com a de `!pix`. Não faça pagamento.

As duas variantes usam `payment_info` com a chave Pix real do bot e um pedido sem valor definido (`ORDER_WITHOUT_AMOUNT`). A mensagem de diagnóstico é enviada à parte, pois o retorno da Baileys não confirma a exibição do cartão. Se apenas o diagnóstico aparecer, anote em qual dispositivo e com qual variante isso ocorreu. O comando público `!pix` continua usando `cta_copy`.

### 🖼️ Figurinhas
- `!s` - Imagem/Vídeo para figurinha.
- `!ssf` - Figurinha sem fundo (Remove.bg).
- `!tps` - Texto para figurinha.

### 📥 Downloads
- `!play` - Baixar música (YouTube).
- `!yt` - Baixar vídeo (YouTube).
- `!ig` - Baixar do Instagram.

### 👨‍👩‍👧‍👦 Gestão de Grupos
- `!alink` - Ativar/Desativar anti-link.
- `!listanegra` - Gestão de usuários banidos.
- `!mt` - Marcar todos os membros.

### 👑 Administração do Bot (Apenas Dono)
- `!nomebot` - Altera nome do bot.
- `!infobot` - Status completo do sistema.
- `!bcgrupos` - Broadcast para todos os grupos.

---

## 🛠️ Tecnologias Utilizadas
- **Baileys**: Conexão estável com o protocolo WhatsApp.
- **Next.js**: Painel web moderno e rápido.
- **Sequelize**: ORM para manipulação de banco de dados MySQL.
- **Sharp/FFmpeg**: Processamento de mídias e stickers.

---

## 🙏 Agradecimentos e Créditos
- [Baileys](https://github.com/WhiskeySockets/Baileys) - Biblioteca core.
- **Comunidade Masterbot** - Pelo feedback e melhorias constantes.

---
<p align="center">Dúvidas? Consulte o arquivo <code>GUIA_VPS_INSTALL.md</code> para mais detalhes sobre VPS.</p>
