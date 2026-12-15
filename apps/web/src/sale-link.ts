export function salesForAttendance<T extends { attendanceId?: string | null }>(attendanceId: string, sales: T[]) {
  return sales.filter((sale) => sale.attendanceId === attendanceId);
}

export function unlinkedSales<T extends { attendanceId?: string | null }>(attendanceIds: Iterable<string>, sales: T[]) {
  const known = new Set(attendanceIds);
  return sales.filter((sale) => !sale.attendanceId || !known.has(sale.attendanceId));
}
