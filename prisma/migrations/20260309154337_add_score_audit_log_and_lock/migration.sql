-- AlterTable
ALTER TABLE "CheckRecord" ADD COLUMN "lockedAt" DATETIME;
ALTER TABLE "CheckRecord" ADD COLUMN "lockedById" TEXT;
ALTER TABLE "CheckRecord" ADD COLUMN "lockedByName" TEXT;

-- CreateTable
CREATE TABLE "ScoreAuditLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "checkRecordId" TEXT NOT NULL,
    "classId" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "checkItemId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "previousPassed" BOOLEAN,
    "previousSeverity" TEXT,
    "previousOptionValue" TEXT,
    "newPassed" BOOLEAN,
    "newSeverity" TEXT,
    "newOptionValue" TEXT,
    "operatorId" TEXT NOT NULL,
    "operatorName" TEXT NOT NULL,
    "operatorRole" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ScoreAuditLog_checkRecordId_fkey" FOREIGN KEY ("checkRecordId") REFERENCES "CheckRecord" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'CLASS_TEACHER',
    "canScore" BOOLEAN NOT NULL DEFAULT false,
    "classId" TEXT,
    "managedGrade" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "User_classId_fkey" FOREIGN KEY ("classId") REFERENCES "Class" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_User" ("classId", "createdAt", "id", "managedGrade", "name", "password", "role", "updatedAt", "username") SELECT "classId", "createdAt", "id", "managedGrade", "name", "password", "role", "updatedAt", "username" FROM "User";
DROP TABLE "User";
ALTER TABLE "new_User" RENAME TO "User";
CREATE UNIQUE INDEX "User_username_key" ON "User"("username");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "ScoreAuditLog_checkRecordId_idx" ON "ScoreAuditLog"("checkRecordId");

-- CreateIndex
CREATE INDEX "ScoreAuditLog_classId_date_idx" ON "ScoreAuditLog"("classId", "date");

