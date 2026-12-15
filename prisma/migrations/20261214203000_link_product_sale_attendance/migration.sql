ALTER TABLE "ProductSale" ADD COLUMN "attendanceId" TEXT REFERENCES "Attendance"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "ProductSale_attendanceId_idx" ON "ProductSale"("attendanceId");
