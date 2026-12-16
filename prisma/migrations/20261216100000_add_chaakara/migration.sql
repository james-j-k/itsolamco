-- CreateTable
CREATE TABLE "ChaakaraDay" (
    "id" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "no" INTEGER NOT NULL,

    CONSTRAINT "ChaakaraDay_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChaakaraPrompt" (
    "id" TEXT NOT NULL,
    "dayId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "text" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "hints" JSONB,

    CONSTRAINT "ChaakaraPrompt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChaakaraAnswer" (
    "id" TEXT NOT NULL,
    "promptId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "keys" TEXT[],
    "level" TEXT NOT NULL,
    "points" INTEGER NOT NULL,
    "note" TEXT,
    "picks" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ChaakaraAnswer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChaakaraKnown" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "keys" TEXT[],

    CONSTRAINT "ChaakaraKnown_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ChaakaraDay_date_key" ON "ChaakaraDay"("date");

-- CreateIndex
CREATE UNIQUE INDEX "ChaakaraDay_no_key" ON "ChaakaraDay"("no");

-- CreateIndex
CREATE UNIQUE INDEX "ChaakaraPrompt_dayId_position_key" ON "ChaakaraPrompt"("dayId", "position");

-- CreateIndex
CREATE INDEX "ChaakaraAnswer_promptId_idx" ON "ChaakaraAnswer"("promptId");

-- CreateIndex
CREATE UNIQUE INDEX "ChaakaraKnown_kind_label_key" ON "ChaakaraKnown"("kind", "label");

-- AddForeignKey
ALTER TABLE "ChaakaraPrompt" ADD CONSTRAINT "ChaakaraPrompt_dayId_fkey" FOREIGN KEY ("dayId") REFERENCES "ChaakaraDay"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChaakaraAnswer" ADD CONSTRAINT "ChaakaraAnswer_promptId_fkey" FOREIGN KEY ("promptId") REFERENCES "ChaakaraPrompt"("id") ON DELETE CASCADE ON UPDATE CASCADE;

