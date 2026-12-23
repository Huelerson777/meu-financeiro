# PouPay · Sistema de design

Guia do visual do PouPay para quem cria ou muda telas (pessoas ou agentes de IA).
Ele descreve o que **já está no código**; quando os dois discordarem, o código
vale e este arquivo deve ser corrigido. Produto, público e voz estão em
[PRODUCT.md](PRODUCT.md).

Onde mora cada coisa:

| O quê | Arquivo |
|---|---|
| Cores (tokens), utilitários, movimento, modal | `frontend/app/globals.css` |
| Fontes, raios, animações do Tailwind | `frontend/tailwind.config.ts`, `frontend/app/layout.tsx` |
| Componentes base | `frontend/components/ui/` |
| Testes que protegem as regras visuais | `frontend/e2e/` (ex.: `mobile.spec.ts` barra texto < 12px) |

---

## 1. Princípios

1. **Papel e esmeralda.** Fundo neutro e quente, um único acento verde. Cor
   forte só para dinheiro entrando ou saindo e para alertas.
2. **A tela conta a situação numa frase.** O topo de cada tela é um
   `<Story>` com os números dentro da frase ("As próximas faturas somam
   R$ 480"), não um número gigante solto em cima de um rótulo.
3. **Discreto por padrão.** Nada de hero colorido, número enorme ou
   carrossel. Alertas (atrasadas, orçamento estourado) ficam fixos em
   "Para fazer agora", nunca rodando.
4. **Menos caixas.** Separe blocos com espaço, `.hairline` ou mudança de tom
   (`bg-foreground/[0.03]`) antes de desenhar mais uma borda.
5. **Celular primeiro.** Toda tela precisa funcionar a 375px: listas em vez
   de tabela, folha na base em vez de janela no centro, alvo de toque de 44px.
6. **Acessível sem esforço extra.** Os componentes base já trazem contraste,
   foco, rótulos e alvos; use-os em vez de recriar.

---

## 2. Cores

Sempre pelos tokens do Tailwind (`bg-card`, `text-muted-foreground`,
`text-primary`...). **Nunca** `gray-*`, `blue-*`, `#hex` ou `rgb()` fixos em
telas internas: eles quebram o tema escuro. Transparência sobre o token é
permitida (`bg-primary/10`, `text-foreground/60`).

Valores em HSL no `globals.css` (`:root` = claro, `.dark` = escuro). O
contraste é contra `background`; todos os textos passam de 4,5:1 (WCAG AA).

| Token | Uso | Claro | Contraste | Escuro | Contraste |
|---|---|---|---|---|---|
| `background` | fundo da página | `#f8f6f2` | | `#0c1311` | |
| `card` | superfícies (cards, modal, barra) | `#fdfdfb` | | `#121c19` | |
| `muted` | fundos discretos, skeleton | `#f1eee9` | | `#1a2321` | |
| `border` / `input` | linhas e campos | `#e6e2db` / `#e0dbd2` | | `#232f2c` / `#2c3a37` | |
| `foreground` | texto principal | `#16221f` | 15,1 | `#f4f1ec` | 16,7 |
| `muted-foreground` | texto de apoio, rótulos | `#596963` | 5,4 | `#96a6a1` | 7,4 |
| `primary` | acento, ação principal, links | `#10604a` | 6,9 | `#3ecc98` | 9,2 |
| `success` | dinheiro entrando, pago | `#1b744f` | 5,3 | `#41c889` | 8,8 |
| `danger` | dinheiro saindo em alerta, erro, excluir | `#be402d` | 4,9 | `#e26c5a` | 5,9 |
| `warning` | atenção: vence logo, fatura aberta | `#985406` | 5,4 | `#f4a734` | 9,4 |

Regras de significado:

- **Verde (`success`)** = entrou ou está em dia. **Vermelho (`danger`)** =
  atrasado, estourado ou destrutivo. **Âmbar (`warning`)** = pede atenção,
  ainda não é problema. Não use essas cores como decoração.
- Saída comum fica em `foreground`, não em vermelho: só fica vermelha quando
  é um alerta. Entrada fica em `success` com `+`.
- Selos e fundos de estado: `bg-<cor>/10 text-<cor>` (é o `Badge`). O âmbar
  sobre `bg-warning/10` mede 4,7:1; não clareie mais o `--warning`.
- Botão primário: `primary-foreground` sobre `primary` mede 7,1:1 (claro) e
  8,9:1 (escuro).

Ao criar uma cor nova, ela entra como token nos dois temas e passa em 4,5:1
contra `background` e `card`.

---

## 3. Tipografia

| Papel | Fonte | Onde |
|---|---|---|
| Títulos, frases do topo, números | **Bricolage Grotesque** (`font-display`) | `h1`, `Story`, `CardTitle`, `EmptyState` |
| Texto de interface | **Figtree** (`font-sans`, padrão do `body`) | todo o resto |
| Valores em dinheiro | `.font-num` (Bricolage + algarismos tabulares) | `<Money>`, colunas de valor |

Escala em uso:

| Elemento | Classe | Tamanho |
|---|---|---|
| Título da tela (`PageTitle3D`) | `font-display text-[1.7rem] sm:text-3xl font-bold` | 27 / 30px |
| Frase do topo (`Story`) | `font-display text-[1.35rem] sm:text-[1.7rem] font-semibold` | 22 / 27px |
| Título de card (`CardTitle`) | `font-display text-[0.95rem] font-semibold` | 15px |
| Texto padrão | `text-sm` | 14px |
| Apoio, legendas, selos | `text-xs` | **12px, o mínimo** |

- **Nada abaixo de 12px** (`text-[10px]`/`text-[11px]` estão proibidos fora da
  landing e de elementos decorativos com `aria-hidden`). O teste
  `e2e/mobile.spec.ts` falha se aparecer texto menor no Início.
- Campos de formulário ficam com 16px em telas de toque (regra global em
  `globals.css`) para o iPhone não dar zoom.
- Dinheiro: `formatCurrency` (com centavos) em listas e formulários;
  `formatCurrencyRound` (sem centavos) em frases e resumos. Sempre `font-num`.
- `h1`–`h3` usam `text-wrap: balance`; não force quebras com `<br>`.

---

## 4. Forma, espaço e profundidade

| Elemento | Raio |
|---|---|
| Cards, modais, superfícies grandes | `rounded-[1.75rem]` (28px) |
| Botões, chips, campos em pílula | `rounded-full` |
| Ícones em caixa, avatares de conta | `rounded-xl` (20px) |
| Selos | `rounded-md` |

- **Card** (`components/ui/card.tsx`): "vidro" `bg-card/90` (escuro: 86%) +
  `ring-1 ring-border/50`. Sem `backdrop-blur` e sem `transform` fixo: os dois
  prendem modais `position: fixed` dentro do card.
- Sombras: `.shadow-soft` (repouso) e `.shadow-lift` (flutuante: barra
  inferior, menus). Usam `--shadow-tint`, que muda com o tema.
- **Borda de luz**: todo `Card` tem um friso esmeralda que acompanha o mouse
  (`[data-tilt]::before`). Em superfície própria use `.tech-edge` (só o friso,
  sem inclinar) com o mesmo fundo do Card. A classe força `position: relative`.
- Fundo vivo, mas barato: `.canvas-glow` (gradiente), `.tech-grid` (malha fina,
  estática) e, a partir de 768px, a malha de dados em 3D
  (`ImmersiveBackground`). Ela **não segue a rolagem**: preso à página, o fundo
  balançava e a rolagem parecia travada. Lista ou formulário sobre ela **precisa de fundo**
  `bg-card/90`: sem isso os pontos passam por trás dos valores.
- Brilho: `.glow-line` só em traço de gráfico; `.live-dot` só no marcador de
  "agora". Texto não brilha.
- Espaço entre blocos de uma tela: `gap-6`/`mb-8`; dentro de card:
  `p-5` (celular) e `p-6` (`sm` em diante), já no `CardHeader`/`CardContent`.
  A área de conteúdo tem `px-4` no celular, `px-6` e `px-8` acima.

---

## 5. Componentes base (`components/ui/`)

Use estes antes de escrever markup novo.

| Componente | Para quê | Notas |
|---|---|---|
| `Button` | ações | variantes `default` (uma por área), `outline`, `soft`, `ghost`, `destructive`; tamanhos `sm`/`default`/`lg`/`icon`. Já tem `tap-target` e foco visível. |
| `Chip` | escolha única ou filtro em linha | `active` marca o escolhido. Lista longa: `scrollbar-none` + rolagem horizontal. |
| `Segmented` | alternar 2 a 4 visões | `role="radiogroup"`. |
| `Badge` | estado curto ("Em aberto", "Pendente") | `default`, `success`, `danger`, `warning`, `muted`. |
| `Modal` | todo diálogo | Ver abaixo. **Não crie overlays à mão.** |
| `Story` + `Dim` + `Money` | frase do topo | `Dim` apaga o texto de ligação; `Money` anima o número. |
| `EmptyState` | lista vazia | ícone + título + uma frase do que fazer + ação. |
| `ErrorState` | a busca falhou e não há nada para mostrar | nunca use o vazio nesse caso. `what` completa "Não deu para carregar …"; `compact` dentro de card. Se já havia dados na tela, mantenha e avise com `notifyError`. |
| `Skeleton`, `SkeletonRows`, `SkeletonBlock` | carregando | Formato do conteúdo real, com `label` para leitor de tela. Nunca "Carregando...". |
| `MonthSwitcher` | navegar meses | setas + mês clicável. |
| `Ring` | progresso (meta, orçamento) | `warnAt`/`dangerAt` mudam a cor. |
| `Input`, `Label` | campos | **Todo `<label>` tem `htmlFor` ligado ao `id` do campo.** |

### Modal (`components/ui/modal.tsx`)

- Renderiza em portal no `<body>`. No desktop fica centralizado; abaixo de
  640px vira **folha que sobe da base** (largura toda, cantos de cima
  arredondados).
- Esc e Tab valem só para o modal do topo; o foco entra no modal e volta
  para quem abriu. O nome vem do primeiro `h1`–`h3` (ou `label`).
- `<ModalCloseButton />` no canto; botões "Cancelar" usam
  `data-modal-close` para fechar com a animação de saída.
- Confirmações usam `confirmDialog()` (`utils/notify.ts`), que abre um
  `alertdialog` com foco em "Confirmar".

### Busca rápida (`components/layout/quick-command.tsx`)

Ctrl+K (⌘K no Mac) em qualquer tela. Entende um lançamento em uma frase
(`utils/quick-entry.ts`, sem ir ao servidor), leva a telas e faz ações. **Tela
nova entra na lista `items`**, com as palavras que a pessoa usaria em `words`.
O lançamento escrito ali vai ao formulário pela memória, nunca pela URL.

### Avisos

- Sucesso e erro aparecem em toast (`sonner`, topo central).
- Erros **sempre** por `notifyError(err, 'salvar o cartão')`
  (`utils/error-message.ts`): ele trata falta de internet, erro do servidor e
  validação, e mostra a mensagem do backend quando ela existe.

---

## 6. Movimento

Tokens em `globals.css` (`:root`), também no Tailwind como `ease-out-expo` e
`ease-in-quick`:

| Token | Valor | Para quê |
|---|---|---|
| `--ease-out` | `cubic-bezier(0.16, 1, 0.3, 1)` | entradas e mudanças de valor (desacelera no fim) |
| `--ease-in` | `cubic-bezier(0.4, 0, 1, 1)` | saídas (acelera para sumir) |
| `--dur-fast` | 150ms | saída de menu, toque |
| `--dur-base` | 220ms | entrada de menu, fundo do modal |
| `--dur-slow` | 320ms | modal, gaveta |

| Uso | Duração | Curva |
|---|---|---|
| Hover, cor, borda | 0,2s | `ease` (`.transition-theme`) |
| Toque em botão, chip, segmentado, aba | `active:scale-[0.97]` | |
| Entrada de tela (`.animate-page-in`) | 0,45s | `--ease-out` |
| Menu suspenso (`.popover`): abre / fecha | 0,22s / 0,15s | `--ease-out` / `--ease-in` |
| Gaveta do celular (`.drawer-panel`): abre / fecha | 0,32s / 0,2s | idem |
| Modal (desktop) / folha (celular): abre | 0,32s / 0,38s | `--ease-out` |
| Modal e folha: fecha | 0,18s | `--ease-in` |
| Barra de progresso mudando de valor | 0,5s | `ease-out-expo` |
| Linha do mês (`.river-reveal`) | 1,4s | `cubic-bezier(0.3, 0.7, 0.2, 1)` |

- **Saída mais curta que a entrada** (cerca de 2/3) e com `--ease-in`.
- **Tudo que abre também fecha com animação.** Para menus e gavetas, use
  `usePresence(open, exitMs)` (`hooks/use-presence.ts`): renderize enquanto
  `mounted`, passe `data-closing={closing || undefined}` e use as classes
  `.popover` ou `.drawer-panel`. `exitMs` igual à duração da saída no CSS.
- **Animação de entrada usa `animation-fill-mode: backwards`**, nunca `both`
  ou `forwards`: o `transform` final fica preso e passa a cortar modais
  `fixed` (bug real, corrigido no PR #65). Vale também para `animate-rise`.
- Animar `opacity`, `transform` e `clip-path`. Nunca `transition-all`:
  diga a propriedade (`transition-[transform,opacity]`). A única exceção é
  a largura das barras de progresso (`transition-[width]`), que são pequenas
  e isoladas.
- "Reduzir movimento" é a classe `html.reduce-motion` (preferência do app,
  que pode seguir o sistema). Escreva regras com ela, **não** com
  `@media (prefers-reduced-motion)`. Com ela ligada, toda animação dura
  ~0, sem atraso e sem repetir (o spinner é a exceção: gira devagar); modais
  só fazem fade e menus aparecem na hora. O teste `e2e/motion.spec.ts`
  garante isso.

---

## 7. Acessibilidade (o mínimo de toda tela)

- Contraste de texto ≥ 4,5:1 nos dois temas (os tokens já garantem).
- Texto ≥ 12px.
- Alvo de toque ≥ 44×44px no celular: `Button`, `Chip`, `Segmented` e
  `MonthSwitcher` já cumprem. Em botão de ícone próprio, adicione
  `tap-target` (área invisível, não muda o visual; não use em elemento
  `absolute`/`fixed`).
- Botão só com ícone tem `aria-label` ("Excluir Farmácia", "Fechar").
- Campo tem rótulo ligado (`htmlFor`/`id`) ou `aria-label`.
- Diálogos só pelo `Modal`. Carregamento com `role="status"` (os skeletons
  já trazem).
- Ações que só aparecem no hover usam `[@media(hover:hover)]:opacity-0`, para
  continuarem visíveis no toque, e `focus-within:opacity-100`.

---

## 8. Celular

- Navegação: barra inferior flutuante (`MobileTabBar`) com o "+" no centro.
  Abaixo de `lg` a barra lateral vira gaveta.
- Tabelas viram listas agrupadas (por dia, por cartão). Nada de rolagem
  horizontal para ler uma linha.
- O conteúdo não pode alargar a página (`overflow-x: hidden` no `html`);
  textos longos usam `truncate` ou `min-w-0`.
- Respeite `env(safe-area-inset-bottom)` em tudo que encosta na base.
- O fundo 3D (`ImmersiveBackground`) não existe abaixo de 768px: gasta bateria
  e dados. O objeto ao lado do título continua.
- O subtítulo da tela vai na prop `subtitle` do `PageTitle3D`, nunca em um `<p>`
  solto embaixo: é isso que impede o objeto de cobrir o texto. O teste
  `e2e/page-title.spec.ts` confere em 375px e 1440px; tela nova entra na lista.
- Acabamento 3D em `components/three/tech.tsx`: corpo em grafite e titânio,
  contorno e linhas de leitura em esmeralda (`TechMaterial`, `techify`), base
  holográfica (`HoloBase`). Ouro só em moeda e barra de ouro. A cor de cada
  peça dos modelos do Blender fica na tabela `finishes` (`models.tsx`), pelo
  nome do material no `.glb`.
- A cena ao lado do título deixa ~12px livres embaixo: no celular o subtítulo
  encosta nela.
- Vidro nos modelos é translúcido simples: transmissão não funciona sobre fundo
  transparente e sai branca.

- Texto preso a um ponto da cena: `SceneLabel` (`components/three/scene-label.tsx`),
  nunca o `Html` do drei, que dava erro de `removeChild` ao sair da tela.

### Cenas que reagem

- **Relevo por tela.** A malha do fundo muda de forma conforme o endereço
  (`SHAPES` em `immersive-bg.tsx`). Tela nova sem entrada na tabela usa as ondas.
- **Dinheiro se mexeu.** Lançamento confirmado pela API dispara moedas e uma onda
  no fundo (`utils/money-pulse.ts`): verde na entrada, coral na saída. O aviso
  sai do cliente da API; formulário nenhum precisa chamar nada. Endereço novo
  que mexe em dinheiro entra em `moneyPulseOf`.
- **Voo pelo ano** (`components/dashboard/year-flight.tsx`): tela cheia, sempre
  no escuro. Altura das torres = valor do mês, altura da estrada = acumulado no
  ano. Todo número aparece também em texto. Cena em tela cheia liga
  `useSceneStore.setCovered`, que para as cenas de trás.
- **Universo de gastos** (`components/dashboard/spending-universe.tsx`): cada
  categoria é um planeta, a área acompanha o valor e o anel coral é orçamento
  estourado. Mesmas regras do voo: tela cheia, sempre no escuro, tudo também em
  texto.
- **Cofres das metas** (`goal-vaults-scene.tsx`): uma cena só para todas as
  metas, porque o navegador limita quantas podem existir na página. É
  `aria-hidden`: os números e o botão "Guardar" estão nos cards.
- **Retrospectiva** (`components/summary/retrospective.tsx`): as mesmas
  partículas formam cada tela, e o texto diz tudo o que a forma mostra. Passa
  sozinha, mas pausa com o botão, a barra de espaço ou segurando o dedo; com
  animações pausadas, só anda quando a pessoa manda. A imagem para compartilhar
  sai sem valores em reais, a não ser que a pessoa marque.
- **Calendário em relevo** (`month-relief-scene.tsx`): a grade do mês com altura
  no lugar da cor. A visão "Grade" tem os mesmos dados e funciona por teclado.
- **Cenas dentro das telas** ficam em `ScenePanel` (`components/three/scene-panel.tsx`):
  `aria-hidden`, uma linha curta dizendo o que se vê e tudo repetido em texto ou
  botão na página. Uma cena por seção. Mouse, clique e suavização vêm de
  `components/three/rig.ts`; no celular mostram menos itens (`useNarrow`).
- **Carteira** (`card-wallet-scene.tsx`): cartões na cor e no nome cadastrados, o
  líquido é o limite usado e a superfície fica coral a partir de 90%. Nunca
  mostra número de cartão: não guardamos. O verso repete a fatura, o fechamento
  e o vencimento; a fatura em si continua a do modal, em ordem cronológica.
- **Ciclo da fatura** (`invoice-cycle-scene.tsx`): os dias acesos são os que ainda
  entram na fatura atual. As datas saem de `utils/card-cycle.ts`, com a mesma
  regra do servidor: mudou lá, muda aqui.
- **Reservatórios** (`liquid-tanks-scene.tsx`): em Contas o nível é a raiz do
  saldo (em proporção direta uma conta grande secaria as outras) e as gotas são
  as transferências do mês; em Orçamento o nível é o gasto e o que passa do
  limite transborda em coral.
- **Órbita das recorrentes** (`bills-orbit-scene.tsx`): ordem de vencimento, com as
  vencidas em aberto na frente e as já pagas contando só no mês seguinte
  (`utils/next-bills.ts`).
- **Cidade dos investimentos** (`investment-city-scene.tsx`): um prédio por ativo,
  ou por mês de aporte para quem não registra ativos. A cinta dourada é o valor
  investido; em coral, acima do prédio, o ativo vale menos do que custou.
- Cena em tela cheia usa `useFullScreenScene()` (para as de trás e trava a
  rolagem). Para abri-la de outra tela, `useSceneStore.want('flight')`.
- **Troca de tema** sempre por `revealTheme` (`utils/theme-reveal.ts`).

---

## 8.1 Carregamento

- Listas da API com `useList` (`hooks/use-list.ts`): voltar à tela mostra na
  hora o que já tinha carregado. Depois de salvar ou excluir, `useRefreshAll`.
- Gráfico (recharts) entra por `components/charts/lazy.tsx`, nunca importado
  direto na tela: pesa cerca de 100 kB e atrasaria os números.
- Salvou, avisou: `toast.success` curto ("Lançamento salvo.").
- Falta uma conta para concluir a ação? `QuickAccount` cria ali mesmo.

---

## 9. Checklist de tela nova

- [ ] Título com `PageTitle3D` e topo com `Story`, se houver números.
- [ ] Só tokens de cor; conferida nos temas claro e escuro.
- [ ] Carregamento com skeleton e vazio com `EmptyState` (e o topo não diz
      "cadastre o primeiro" enquanto carrega).
- [ ] Diálogos com `Modal`; erros com `notifyError`.
- [ ] Menus que abrem também fecham com animação (`usePresence`); nada de `transition-all`.
- [ ] Testada a 375px e a 1440px.
- [ ] Rótulos ligados, botões de ícone com nome, nada abaixo de 12px.
- [ ] Textos seguem a voz do [PRODUCT.md](PRODUCT.md).
- [ ] Se for um fluxo importante, um teste em `frontend/e2e/`.
