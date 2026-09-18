-- A empresa que emite o recibo: nome, cidade e logo.
--
-- Uma linha só, com id fixo: o sistema atende uma empresa. Se um dia atender
-- mais de uma, isto vira lista e a mudança fica visível.
--
-- Vazia até alguém cadastrar pela tela — e, sem ela, não há recibo a emitir:
-- um recibo sem o nome de quem paga é um papel que a pessoa assina sem saber
-- de quem recebeu.

-- CreateTable
CREATE TABLE "Company" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "logo" BYTEA,
    "logoType" TEXT,

    CONSTRAINT "Company_pkey" PRIMARY KEY ("id")
);
