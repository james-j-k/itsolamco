-- CreateTable
CREATE TABLE "MoreLessDay" (
    "id" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "no" INTEGER NOT NULL,
    "rounds" JSONB NOT NULL,

    CONSTRAINT "MoreLessDay_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "MoreLessDay_date_key" ON "MoreLessDay"("date");

-- CreateIndex
CREATE UNIQUE INDEX "MoreLessDay_no_key" ON "MoreLessDay"("no");

