type PaymentMethod = 'cash' | 'transfer';
type SaleItem = { productId: string; quantity: number };

export type CounterAttendance = {
  clientName: string;
  serviceIds: string[];
  paymentMethod: PaymentMethod;
  status: 'performed' | 'cancelled' | 'absent';
  amountCents?: number;
};

export function newCounterRequest(input: {
  attendance: CounterAttendance;
  productPaymentMethod: PaymentMethod;
  productItems: SaleItem[];
}) {
  if (input.attendance.serviceIds.length === 0) {
    return {
      url: '/api/v1/product-sales' as const,
      body: {
        clientName: input.attendance.clientName,
        paymentMethod: input.productPaymentMethod,
        items: input.productItems
      }
    };
  }
  if (input.productItems.length > 0) {
    return {
      url: '/api/v1/attendances' as const,
      body: {
        ...input.attendance,
        productSale: { paymentMethod: input.productPaymentMethod, items: input.productItems }
      }
    };
  }
  return { url: '/api/v1/attendances' as const, body: input.attendance };
}
