'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { apiErrorMessage, apiPost } from '@/lib/api';
import type { PurchaseOrder } from '@/lib/types';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Modal } from './ui/modal';

const zero = BigInt(0);
const centsPerUnit = BigInt(100);

function cents(value: string) {
  const match = /^(\d{1,13})(?:\.(\d{1,2}))?$/.exec(value || '0');
  return match ? BigInt(match[1]) * centsPerUnit + BigInt((match[2] ?? '').padEnd(2, '0')) : null;
}

function amount(centsValue: bigint) {
  const negative = centsValue < zero;
  const absolute = negative ? -centsValue : centsValue;
  const whole = String(absolute / centsPerUnit);
  const fraction = String(absolute % centsPerUnit).padStart(2, '0');
  return (negative ? '-' : '') + whole + '.' + fraction;
}

export function PurchaseInvoiceForm({
  order,
  onClose,
  onSaved,
}: {
  order: PurchaseOrder;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [number, setNumber] = useState('');
  const [date, setDate] = useState('');
  useEffect(() => {
    setDate((prev) => prev || new Date().toISOString().slice(0, 10));
  }, []);
  const [dueDate, setDueDate] = useState('');
  const [currency, setCurrency] = useState(order.currency);
  const [tax, setTax] = useState('');
  const [shipping, setShipping] = useState('');
  const [discount, setDiscount] = useState('');
  const [saving, setSaving] = useState(false);
  const [lines, setLines] = useState(() =>
    (order.order_items ?? []).map((item) => ({ item, quantity: '', price: '' })),
  );

  const entered = lines.filter((line) => line.quantity !== '' || line.price !== '');
  const subtotal = entered.reduce((sum, line) => {
    const quantity = Number(line.quantity);
    return Number.isSafeInteger(quantity) && quantity >= 0
      ? sum + BigInt(quantity) * (cents(line.price) ?? zero)
      : sum;
  }, zero);
  const total = subtotal + (cents(tax) ?? zero) + (cents(shipping) ?? zero) - (cents(discount) ?? zero);
  const changeLine = (id: string, field: 'quantity' | 'price', value: string) =>
    setLines((current) => current.map((line) => line.item.id === id ? { ...line, [field]: value } : line));

  const saveInvoice = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return;
    if (entered.length === 0 || entered.some(({ quantity, price }) =>
      !/^[1-9]\d{0,9}$/.test(quantity) || Number(quantity) > 2_147_483_647 || price === '' || cents(price) === null,
    )) {
      toast.error('Enter a whole quantity and unit price for each billed line.');
      return;
    }
    if ([tax, shipping, discount].some((value) => cents(value) === null) || total < zero) {
      toast.error('Enter valid charges and a discount that leaves a nonnegative total.');
      return;
    }
    setSaving(true);
    try {
      await apiPost('/private/payment/invoices', {
        po_id: order.id,
        invoice_number: number.trim(),
        invoice_date: date,
        due_date: dueDate || undefined,
        currency: currency.trim().toUpperCase(),
        subtotal: amount(subtotal),
        tax_amount: tax || '0',
        shipping_amount: shipping || '0',
        discount_amount: discount || '0',
        total_amount: amount(total),
        line_items: entered.map(({ item, quantity, price }) => ({
          order_item_id: item.id,
          quantity: Number(quantity),
          unit_price: price,
        })),
      });
      toast.success('Invoice saved as a draft. Mark it issued in Payments when ready.');
      onSaved();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Could not record the invoice'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal isOpen title={'Record invoice for ' + order.po_number} size="lg" onClose={() => { if (!saving) onClose(); }}>
      <form className="space-y-4" onSubmit={saveInvoice}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Input label="Supplier invoice number" value={number} onChange={(e) => setNumber(e.target.value)} required maxLength={100} />
          <Input label="Invoice currency" value={currency} onChange={(e) => setCurrency(e.target.value)} required pattern="[A-Za-z]{3}" maxLength={3} />
          <Input label="Invoice date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          <Input label="Due date" type="date" min={date} value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        </div>
        <fieldset className="space-y-3 rounded-md border border-border p-3">
          <legend className="px-1 text-sm font-semibold">Billed order lines</legend>
          <p className="text-sm text-text-muted">Copy the quantity and unit price from the supplier invoice. Leave unbilled lines empty.</p>
          {lines.map(({ item, quantity, price }) => (
            <div key={item.id} className="grid items-end gap-2 border-t border-border pt-3 sm:grid-cols-3">
              <div>
                <p className="text-sm font-medium">{item.component_name}</p>
                <p className="text-xs text-text-muted">{item.quantity} ordered at {order.currency} {item.unit_price}</p>
              </div>
              <Input label="Billed quantity" aria-label={'Billed quantity for ' + item.component_name}
                type="number" min={1} step={1} max={2147483647} value={quantity}
                onChange={(e) => changeLine(item.id, 'quantity', e.target.value)} />
              <Input label="Billed unit price" aria-label={'Billed unit price for ' + item.component_name}
                type="number" min={0} step="0.01" value={price}
                onChange={(e) => changeLine(item.id, 'price', e.target.value)} />
            </div>
          ))}
        </fieldset>
        <div className="grid gap-3 sm:grid-cols-3">
          <Input label="Tax" type="number" min="0" step="0.01" value={tax} onChange={(e) => setTax(e.target.value)} />
          <Input label="Shipping" type="number" min="0" step="0.01" value={shipping} onChange={(e) => setShipping(e.target.value)} />
          <Input label="Discount" type="number" min="0" step="0.01" value={discount} onChange={(e) => setDiscount(e.target.value)} />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-text-muted">Subtotal {amount(subtotal)} · <strong>Total {currency.toUpperCase()} {amount(total)}</strong></p>
          <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save invoice draft'}</Button>
        </div>
      </form>
    </Modal>
  );
}
