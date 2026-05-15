-- B2B (юр.лицо) + CDEK Cash-on-Delivery.
-- Расширяем Order доп. полями. Все nullable, кроме isLegalEntity (default false).

ALTER TABLE "Order"
  ADD COLUMN "isLegalEntity"   BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "legalName"       TEXT,
  ADD COLUMN "legalInn"        TEXT,
  ADD COLUMN "legalKpp"        TEXT,
  ADD COLUMN "legalAddress"    TEXT,
  ADD COLUMN "legalBankName"   TEXT,
  ADD COLUMN "legalBankAccount" TEXT,
  ADD COLUMN "legalBankBik"    TEXT,
  ADD COLUMN "codAmount"       INTEGER;
