import React, { useState } from 'react';
import { CUSTOMER_NAME_MAX_LENGTH, normalizeLocalPhone } from '../../lib/customerValidation';
import { errorMessage } from '../../lib/errorMessage';
import { type ReceiptData } from '../../lib/posSales';
import { Customer } from '../../types';
import { openSecureDB, safeAddToQueue } from '../../utils/storageEngine';

const MEANINGLESS_INPUTS = ['', '.', '-', 'test', 'xxx', 'asdf', '0', '00', 'n/a'];

interface PostCheckoutCustomerOptions {
  customers: Customer[];
  grandTotal: number;
  tipAmount: number;
  isOnline: boolean;
  lastTransactionId: string | null;
  setReceipt: React.Dispatch<React.SetStateAction<ReceiptData | null>>;
  onComplete: () => void;
}

export function usePostCheckoutCustomer({ customers, grandTotal, tipAmount, isOnline, lastTransactionId, setReceipt, onComplete }: PostCheckoutCustomerOptions) {
  const [isCustomerCaptureOpen, setIsCustomerCaptureOpen] = useState(false);
  const [captureName, setCaptureName] = useState('');
  const [captureWA, setCaptureWA] = useState('');
  const [captureError, setCaptureError] = useState('');
  const captureNameValue = captureName.trim();
  const capturePhoneValue = normalizeLocalPhone(captureWA);
  const captureNameLength = [...captureNameValue].length;
  const captureNameError = captureNameValue && (captureNameLength < 2 ||
    captureNameLength > CUSTOMER_NAME_MAX_LENGTH || MEANINGLESS_INPUTS.includes(captureNameValue.toLowerCase()))
    ? `Masukkan nama pelanggan yang valid (2–${CUSTOMER_NAME_MAX_LENGTH} karakter).`
    : '';
  const capturePhoneError = captureWA.trim() && !capturePhoneValue
    ? 'Nomor WhatsApp harus diawali 08 dan berisi 10–14 digit.'
    : '';

  const handleSkipCapture = () => {
    setIsCustomerCaptureOpen(false);
    onComplete();
  };

  const handleSaveCapture = async () => {
    setCaptureError('');
    if (captureNameError || capturePhoneError) return;
    const waVal = capturePhoneValue;

    if (!captureNameValue && !waVal) {
      handleSkipCapture();

      return;
    }

    try {
      let finalCustId: string | null = null;
      let finalCustName: string = '';
      let finalCustPhone: string | null = null;

      if (waVal) {
        const matched = customers.find((c) => c.phone.replace(/\D/g, '') === waVal);

        if (matched) {
          finalCustId = matched.id;
          finalCustName = matched.name;
          finalCustPhone = matched.phone;
        }
      }

      if (!finalCustId) {
        finalCustId = crypto.randomUUID();
        finalCustPhone = waVal || null;
        finalCustName = captureNameValue || 'WhatsApp Customer';
        const isPartial = !waVal;

        const newCustomer: Customer = {
          id: finalCustId,
          name: finalCustName,
          phone: finalCustPhone || '',
          totalVisits: 1,
          totalOmset: grandTotal - tipAmount,
          tier: 'Silver' as const,
          customer_type: isPartial ? 'PARTIAL' : 'STANDARD'
        };

        const db = await openSecureDB();
        const cacheTx = db.transaction('LOCAL_CUSTOMER_CACHE', 'readwrite');

        await cacheTx.objectStore('LOCAL_CUSTOMER_CACHE').put(newCustomer);
        await cacheTx.done;

        await safeAddToQueue({ type: 'CREATE_CUSTOMER', payload: newCustomer });
        window.dispatchEvent(new CustomEvent('customer-created'));
      }

      if (lastTransactionId) {
        await safeAddToQueue({
          type: 'ATTACH_TRANSACTION_CUSTOMER', payload: {
            id: lastTransactionId, customer_id: finalCustId, customer_name: finalCustName, customer_phone: finalCustPhone,
          }
        });

        if (typeof sessionStorage !== 'undefined') {
          const debugTxStr = sessionStorage.getItem('fsrms_last_tx_debug');

          if (debugTxStr) {
            const debugTx = JSON.parse(debugTxStr);

            if (debugTx.id === lastTransactionId) {
              debugTx.customer_id = finalCustId;
              debugTx.customer_name = finalCustName;
              debugTx.customer_phone = finalCustPhone;
              sessionStorage.setItem('fsrms_last_tx_debug', JSON.stringify(debugTx));
            }
          }
        }
      }

      setReceipt(previous => previous ? { ...previous, customer_name: finalCustName, customer_phone: finalCustPhone } : previous);
      setIsCustomerCaptureOpen(false);
      onComplete();

      if (isOnline) {
        window.dispatchEvent(new CustomEvent('global-sync-complete'));
      }
    } catch (err) {
      setCaptureError(errorMessage(err, 'Terjadi kesalahan saat menyimpan data pelanggan.'));
    }
  };

  const openCapture = () => {
    setCaptureName('');
    setCaptureWA('');
    setCaptureError('');
    setIsCustomerCaptureOpen(true);
  };

  return {
    openCapture, isCustomerCaptureOpen, captureName, setCaptureName, captureWA, setCaptureWA,
    captureError, captureNameError, capturePhoneError, handleSkipCapture, handleSaveCapture
  };
}
