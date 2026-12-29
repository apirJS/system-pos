import {
  Plus
} from 'lucide-react';
import { useState } from 'react';
import CustomerEditor from '../components/customers/CustomerEditor';
import CustomerStats from '../components/customers/CustomerStats';
import CustomerTable from '../components/customers/CustomerTable';
import { Customer } from '../types';

interface CustomerDBViewProps {
  customers: Customer[];
  onAddCustomer: (customer: Customer) => void;
  onEditCustomer: (customer: Customer) => void;
  onDeleteCustomer?: (customerId: string) => void;
  userRole?: string;
}

export default function CustomerDBView({ customers, onAddCustomer, onEditCustomer, onDeleteCustomer, userRole }: CustomerDBViewProps) {
  const [editor, setEditor] = useState<{ customerId?: string } | null>(null);
  // RBAC logic to determine edit/registration privileges based on allowlist
  const canEditCustomer = userRole === 'Owner/Manager' || userRole === 'Kasir/Front Desk';

  const editingCustomer = editor?.customerId ? customers.find(customer => customer.id === editor.customerId) : undefined;
  const openNewCustomerDrawer = () => setEditor({});
  const openEditCustomerDrawer = (customer: Customer) => setEditor({ customerId: customer.id });

  return (
    <div className="space-y-6 font-sans" id="customer-db-view">
      {/* Utility Toolbar */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-surface rounded-2xl p-5 shadow-premium-sm border border-border-subtle">
        <div>
          <h2 className="text-lg font-bold text-on-surface tracking-tight">Customer Database &amp; Loyalty</h2>
          <p className="text-[11px] text-muted font-medium mt-0.5">Manage client relationships, track visits, and monitor membership rewards.</p>
        </div>
        <div className="flex gap-3 w-full sm:w-auto justify-end">
          {canEditCustomer ? (
            <button
              onClick={openNewCustomerDrawer}
              className="bg-secondary text-on-solid hover:bg-primary hover:shadow-premium-md transition-all font-bold px-4 py-2 rounded-xl flex items-center gap-1.5 shadow-premium-sm text-xs cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Register New Client
            </button>
          ) : (
            <div className="bg-neutral-surface text-muted-light border border-neutral-border px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 select-none opacity-60">
              <Plus className="w-4 h-4 line-through" />
              Pendaftaran pelanggan dibatasi untuk akun barber
            </div>
          )}
        </div>
      </div>

      <CustomerStats customers={customers} />

      <CustomerTable customers={customers} canEditCustomer={canEditCustomer} openEditCustomerDrawer={openEditCustomerDrawer}
        onDeleteCustomer={onDeleteCustomer} />

      {editor && <CustomerEditor key={editor.customerId ?? 'new'} editingCustomer={editingCustomer} customers={customers}
        canEditCustomer={canEditCustomer} onAddCustomer={onAddCustomer} onEditCustomer={onEditCustomer} onClose={() => setEditor(null)} />}
    </div>
  );
}
