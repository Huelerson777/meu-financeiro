# PouPay · Produto e voz

O que é o PouPay, para quem ele existe e como ele fala. Complementa o
[DESIGN.md](DESIGN.md) (visual) e vale para qualquer texto que aparece para a
pessoa: telas, botões, avisos, e-mails, WhatsApp.

---

## 1. O que é

Controle financeiro pessoal para quem quer **saber quanto sobra antes de
gastar** (é a frase da tela de entrada). Contas, cartões, contas fixas,
investimentos e metas num lugar só, com o mês contado em frases em vez de
planilha.

Promessas que toda tela deve sustentar:

1. **Clareza do mês.** Em poucos segundos a pessoa sabe quanto entrou, quanto
   saiu, o que ainda vence e quanto sobra.
2. **Nada esquecido.** O que está atrasado ou vence logo aparece fixo em
   "Para fazer agora", com o botão para pagar ou receber ali mesmo.
3. **Lançar sem atrito.** Valor grande, poucos campos, atalhos (lançamento
   por frase com IA, WhatsApp, importação de extrato, Open Finance).
4. **Calma.** O app não grita: sem alarmes vermelhos à toa, sem números
   gigantes, sem jargão.

## 2. Para quem

Pessoa física no Brasil, que usa conta digital e cartão de crédito, paga
contas fixas todo mês e parcela compras. Não é especialista em finanças e
abre o app no celular, muitas vezes com pressa. Lê "fatura", "parcela",
"Pix" com naturalidade; não lê "DRE", "accrual" ou "fluxo de caixa
projetado" sem explicação.

## 3. Vocabulário

Use sempre o mesmo nome para a mesma coisa.

| Termo | Significa | Não use |
|---|---|---|
| **Início** | a tela principal | Dashboard, Home, Painel |
| **Lançamento** | qualquer entrada, saída ou transferência registrada | transação (só no nome do menu "Transações"), registro, movimento |
| **Entrada / Saída** | sentido do dinheiro | receita/despesa em botões (ok em relatórios) |
| **Conta** | onde o dinheiro está (banco, carteira, reserva) | carteira digital, wallet |
| **Conta fixa / Recorrente** | o que se repete todo mês (aluguel, internet) | assinatura, débito automático |
| **Fatura** | o que o cartão cobra num mês; aparece como "Julho/26" | extrato do cartão |
| **Em aberto** | ainda não pago ou não recebido | pendente (só como selo curto) |
| **Para fazer agora** | atrasadas e que vencem nos próximos 7 dias | alertas, notificações |
| **Sobra do mês** | entradas − saídas do mês | lucro, resultado líquido |
| **Disponível nas contas** | saldo do dia a dia no fim do mês, sem investimentos | saldo geral, patrimônio |
| **Livre para gastar** | o que dá para gastar depois do que ainda vence | orçamento disponível |
| **Meta** | objetivo de guardar dinheiro (viagem, reserva) | objetivo, cofrinho |

"Sobra do mês", "Disponível nas contas" e "Livre para gastar" são números
diferentes de propósito; não troque um pelo outro.

## 4. Voz

**Como um amigo organizado:** direto, tranquilo, do lado da pessoa. Fala
"você", usa português do dia a dia e nunca culpa quem está lendo.

### Regras

1. **Frases curtas, uma ideia por frase.** Use ponto, não travessão (—).
2. **Sem emoji** em texto de interface (✅ ⚠️ 🎉). Ícones do lucide fazem esse
   papel quando necessário.
3. **Sem exclamação**, a não ser em parabéns de verdade (meta concluída).
4. **Verbo de ação nos botões:** "Lançar", "Pagar fatura", "Salvar
   alterações", "Criar meta". Nada de "OK", "Enviar" genérico ou "Clique
   aqui".
5. **Números dentro da frase** e no formato brasileiro: "Você já juntou
   R$ 3.150 dos R$ 9.000". Datas como "venceu há 5 dias", "dia 10",
   "Julho/26".
6. **Diga o próximo passo** em estados vazios: "Nenhum cartão cadastrado.
   Cadastre seu primeiro cartão para controlar limites e parcelas."
7. **Carregando não é texto.** Use skeleton; se precisar de frase, seja
   específico: "Buscando seus lançamentos…".
8. "pra" é aceito em textos de apoio; em títulos e botões, "para".

### Erros

Todo erro diz **o que houve e o que fazer**, sem código técnico. Use
`notifyError(err, '<ação>')`: a ação completa "Não deu para ___".

| Situação | Texto |
|---|---|
| Sem internet | Sem conexão com o servidor. Confira sua internet e tente de novo. |
| Servidor falhou | Não deu para salvar o cartão agora. O problema foi do nosso lado; tente de novo em instantes. |
| Muitas tentativas | Muitas tentativas seguidas. Espere um minuto e tente de novo. |
| Campo inválido | Algum campo ficou inválido. Confira os dados e tente de novo. |
| Regra de negócio | A mensagem específica do backend, em português ("Credenciais inválidas"). |

Nunca: "Erro crítico", "Erro no servidor", "Request failed with status code
500", "Ocorreu um erro inesperado".

### Confirmações

Pergunta direta com o nome do item e a consequência, botão "Confirmar":
"Excluir TODAS as parcelas de "Notebook"? Essa ação não pode ser desfeita."

## 5. Exemplos

| Evite | Prefira |
|---|---|
| ⚠️ Valor acima do limite disponível! | Esse valor passa do limite disponível do cartão. |
| Erro ao salvar meta. | Não deu para salvar a meta. Tente de novo. |
| Carregando... | (skeleton) |
| Saldo Geral do Dashboard | Saldo mostrado no Início |
| Imagem muito grande — o limite é 5MB. | Imagem muito grande. O limite é 5MB. |
| Nenhum pagamento sem categoria. 🎉 | Nenhum pagamento sem categoria neste mês. |
