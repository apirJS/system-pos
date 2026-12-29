import React, { useRef, useState } from 'react';
import { compressImage } from '../../lib/imageCompressor';
import { type PaymentMethod } from '../../types';

type OfflineVerificationMode = 'sender' | 'photo';

const MAX_SENDER_NAME_LENGTH = 100;

export function usePaymentProof({ paymentMethod, isOnline }: { paymentMethod: PaymentMethod; isOnline: boolean }) {
  const [offlineVerificationMode, setOfflineVerificationMode] = useState<OfflineVerificationMode>('sender');
  const [senderName, setSenderName] = useState('');

  // Image upload compression
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isCompressing, setIsCompressing] = useState(false);
  const [proofError, setProofError] = useState('');
  const [compressedImageMeta, setCompressedImageMeta] = useState<{
    originalSizeKB: number;
    sizeKB: number;
    base64: string;
  } | null>(null);

  const requiresOfflineVerification = paymentMethod !== 'Cash' && (!isOnline || isCompressing || compressedImageMeta !== null);
  const sender = senderName.trim();
  const senderError = sender ? ([...sender].length > MAX_SENDER_NAME_LENGTH ? `Nama pengirim maksimal ${MAX_SENDER_NAME_LENGTH} karakter.` : '')
    : 'Nama pengirim wajib diisi untuk verifikasi offline.';

  const isOfflineVerificationSatisfied = !requiresOfflineVerification ||
    (offlineVerificationMode === 'sender' ? !senderError : compressedImageMeta !== null);

  const triggerFileSelect = () => fileInputRef.current?.click();

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];

    e.target.value = '';
    if (!file || isCompressing) return;
    setCompressedImageMeta(null);
    setProofError('');
    if (!file.size || (file.type && !file.type.startsWith('image/'))) {
      setProofError('Pilih foto bukti pembayaran dalam format gambar yang dapat dibuka.');

      return;
    }

    setIsCompressing(true);
    try {
      const result = await compressImage(file);

      setCompressedImageMeta({
        originalSizeKB: result.originalSizeKB,
        sizeKB: result.sizeKB,
        base64: result.base64,
      });
    } catch (err) {
      console.error('Compression failed:', err);
      setProofError('Foto bukti pembayaran tidak dapat diproses. Pilih foto lain.');
    } finally {
      setIsCompressing(false);
    }
  };

  const resetPaymentProof = () => {
    setOfflineVerificationMode('sender');
    setSenderName('');
    setCompressedImageMeta(null);
    setProofError('');
  };

  return {
    fileInputRef, handleFileChange, triggerFileSelect, offlineVerificationMode, setOfflineVerificationMode,
    senderName, setSenderName, sender, senderError, compressedImageMeta, isCompressing, proofError, requiresOfflineVerification,
    isOfflineVerificationSatisfied, resetPaymentProof
  };
}
