-- CreateTable
CREATE TABLE "EmojiDay" (
    "id" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "no" INTEGER NOT NULL,

    CONSTRAINT "EmojiDay_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmojiPrompt" (
    "id" TEXT NOT NULL,
    "dayId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "emoji" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "words" INTEGER NOT NULL,
    "note" TEXT,
    "answers" JSONB NOT NULL,

    CONSTRAINT "EmojiPrompt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "EmojiDay_date_key" ON "EmojiDay"("date");

-- CreateIndex
CREATE UNIQUE INDEX "EmojiDay_no_key" ON "EmojiDay"("no");

-- CreateIndex
CREATE UNIQUE INDEX "EmojiPrompt_dayId_position_key" ON "EmojiPrompt"("dayId", "position");

-- AddForeignKey
ALTER TABLE "EmojiPrompt" ADD CONSTRAINT "EmojiPrompt_dayId_fkey" FOREIGN KEY ("dayId") REFERENCES "EmojiDay"("id") ON DELETE CASCADE ON UPDATE CASCADE;

