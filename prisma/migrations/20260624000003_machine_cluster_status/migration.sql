-- Add cluster/status flags to Machine for hierarchy filtering
ALTER TABLE "Machine" ADD COLUMN "isCluster" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Machine" ADD COLUMN "status" INTEGER NOT NULL DEFAULT 1;
