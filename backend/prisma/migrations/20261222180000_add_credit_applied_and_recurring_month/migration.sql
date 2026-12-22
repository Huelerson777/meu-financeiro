-- Parte de cada parcela que foi abatida por crédito/estorno no pagamento da fatura.
ALTER TABLE "installments" ADD COLUMN "credit_applied" DECIMAL(14,2) NOT NULL DEFAULT 0;

-- Mês a que o lançamento de uma conta fixa pertence, independente da data do pagamento.
ALTER TABLE "transactions" ADD COLUMN "recurring_month" TEXT;

-- O que o app gerou nasceu no próprio mês da conta. O que veio do banco pode ter sido
-- importado depois do pagamento, então vale o mês mais antigo entre os dois.
UPDATE "transactions"
SET "recurring_month" = CASE
  WHEN "external_id" IS NULL THEN to_char("created_at", 'YYYY-MM')
  ELSE LEAST(to_char("created_at", 'YYYY-MM'), to_char("date", 'YYYY-MM'))
END
WHERE "recurring_bill_id" IS NOT NULL;
