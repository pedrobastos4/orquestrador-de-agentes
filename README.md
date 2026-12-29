# Time de agentes

Você fala com um agente principal. Ele divide o pedido em tarefas, distribui para outros agentes de IA e confere o que cada um entrega. **Nenhuma tarefa começa e nenhum arquivo é salvo sem o seu clique.**

**[Abrir a demonstração](https://pedrobastos4.github.io/orquestrador-de-agentes/)** (roda no navegador, com respostas prontas e sem IA)

![Central: o orquestrador no centro, ligado por fios aos oito agentes](imagens/central.png)

*In English ([live demo](https://pedrobastos4.github.io/orquestrador-de-agentes/)): a local multi-agent orchestrator with a human in the loop. You talk (or type) to a lead agent, which plans tasks, delegates them to specialist agents and reviews their work. Nothing runs and nothing is written to disk until you approve it. Agents run on your own Claude Code login; without the local server, the page falls back to a scripted demo.*

## Como funciona

1. Você pede algo, falando ou digitando: "criar um site para a minha loja".
2. O orquestrador propõe as tarefas e escolhe o agente de cada uma.
3. Você lê, muda se quiser, e libera.
4. Os agentes trabalham, até três ao mesmo tempo, respeitando a ordem entre as tarefas.
5. O orquestrador confere cada entrega. Se achar um problema, devolve uma vez para o agente corrigir.
6. Você vê o resultado, com prévia das páginas, e decide: aprovar, pedir mudança ou recusar.

O que você aprova é salvo na pasta `entregas/`.

![Tela de tarefas com uma página pronta esperando aprovação](imagens/tarefas.png)

## Uso de cada IA

![Tela de uso com plano, porcentagem usada e hora de renovar de cada IA](imagens/uso.png)

A tela **Uso** mostra o plano de cada conta, quanto já foi usado e quando renova. Os números são lidos das próprias contas, nunca estimados:

| IA | De onde vem | O que mostra |
| --- | --- | --- |
| Claude | Claude Code | Plano, janela de 5 horas, semana e renovação |
| ChatGPT | Codex (`codex app-server`) | Plano, janelas do plano e renovação |
| DeepSeek | API oficial, com a sua chave em `DEEPSEEK_API_KEY` | Saldo, porque é pago pelo uso |

Se o limite do Claude acabar no meio, as tarefas voltam para a fila e continuam sozinhas quando ele renovar, com o programa aberto. As imagens desta página são da demonstração, com números de exemplo.

## Como rodar

Você precisa do [Python](https://www.python.org/) 3.9 ou mais novo e do [Claude Code](https://claude.com/claude-code), com a sua conta:

```
python servidor.py
```

Na primeira vez, clique em **Entrar no Claude**. Para ver também o uso do ChatGPT, instale o Codex e clique em **Entrar no ChatGPT**, na tela Uso. O login acontece no site de cada IA, e a senha nunca passa por este programa.

No Windows, também dá para abrir o `iniciar.bat` com dois cliques. A página abre em `http://localhost:8777`.

Cada tarefa faz pelo menos duas chamadas de IA, uma do agente e uma da conferência, e elas contam no uso da sua conta do Claude.

**Só para olhar:** abra a [demonstração](https://pedrobastos4.github.io/orquestrador-de-agentes/) ou o arquivo `index.html`. Sem o servidor, a página vira uma demonstração com respostas prontas, sem IA.

## O time

| Agente | Modelo | O que faz |
| --- | --- | --- |
| Orquestrador | Claude Fable 5.2 | Conversa, divide o trabalho e confere |
| Planejador | Claude Opus 5.6 | Define etapas e estrutura |
| Pesquisador | GPT-6.3 Astra, hoje Sonnet 5.6 | Procura na internet |
| Redator | Claude Opus 5.5 | Escreve os textos |
| Revisor | Claude Sonnet 5.6 | Aponta erros |
| Designer | GPT-6.1 Terra, hoje Sonnet 5.6 | Cores e artes em SVG |
| Front-end | GPT-6.2 Sol, hoje Opus 5.6 | Monta páginas |
| Back-end | DeepSeek V4 Pro, hoje Sonnet 5.6 | Lógica e dados |
| Testador | Claude Haiku 5.5 | Procura defeitos |

**Só o Claude está ligado de verdade.** ChatGPT e DeepSeek aparecem na demonstração, e no uso real os agentes deles trabalham com o modelo reserva da tabela. Dá para trocar o modelo de cada agente e criar agentes novos pela tela, ou editar o `time.js`.

## Segurança

- **Agentes sem mãos:** eles não têm acesso a arquivos nem a comandos do computador. Só devolvem texto, e o Pesquisador também busca na internet.
- **Aprovação no servidor:** as regras ficam no `servidor.py`, não na tela. Por voz ou texto também não dá para aprovar.
- **Arquivos controlados:** só nomes simples e tipos conhecidos (como `html`, `css` e `md`), sempre dentro de `entregas/`. O programa nunca executa o que foi salvo.
- **Só neste computador:** o servidor atende apenas o endereço local e recusa pedidos vindos de outros sites.
- **Contas:** o programa guarda só plano, porcentagem e horários. E-mail e chave não vão para a tela nem para o disco.
- **Prévia isolada:** a página criada por um agente roda sem acesso ao programa.

## Arquivos

| Arquivo | O que tem |
| --- | --- |
| `servidor.py` | Orquestrador, agentes, aprovações e gravação |
| `uso.py` | Leitura do plano e do uso de cada conta |
| `time.js` | Agentes e modelos |
| `app.js` | Central, tela de tarefas e painéis |
| `uso.js` | Tela de uso |
| `voz.js` | Voz, microfone e holograma |
| `demo.js`, `exemplos.js` | Modo demonstração |
| `estilo.css` | Visual e versão para celular |

Sem framework e sem dependências: Python puro no servidor, HTML, CSS e JavaScript na tela.

A voz é a do navegador, sempre a mais natural em português: no Edge é a Antônio, no Chrome é a do Google. As vozes naturais e o microfone podem usar os serviços online do navegador.

## Próximos passos

- [ ] Fazer o ChatGPT e o DeepSeek trabalharem de verdade (hoje só o uso deles é lido)
- [ ] Reabrir projetos antigos pela tela

---

Claude, ChatGPT, DeepSeek e OpenCode são nomes dos seus respectivos donos. Este projeto não tem ligação com eles.
