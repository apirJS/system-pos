import { RECEIPT_TARGET_BYTES } from './transactionReceipt';

export function compressImage(file: File): Promise<{ base64: string; sizeKB: number; originalSizeKB: number }> {
  return new Promise((resolve, reject) => {
    const originalSizeKB = Math.round(file.size / 1024);
    const reader = new FileReader();

    reader.readAsDataURL(file);

    reader.onload = (event) => {
      const img = new Image();

      img.src = event.target?.result as string;

      img.onload = () => {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');

        if (!ctx) {
          reject(new Error('Failed to get canvas context'));

          return;
        }

        try {
          const scale = Math.min(1, 800 / img.width, 600 / img.height);

          for (const reduction of [1, 0.75, 0.5]) {
            canvas.width = Math.max(1, Math.round(img.width * scale * reduction));
            canvas.height = Math.max(1, Math.round(img.height * scale * reduction));
            ctx.fillStyle = '#FFFFFF'; // JPEG needs an opaque background for transparent input.
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

            for (const quality of [0.85, 0.75, 0.65, 0.55, 0.45, 0.35]) {
              const base64 = canvas.toDataURL('image/jpeg', quality);

              if (!base64.startsWith('data:image/jpeg;base64,')) throw new Error('JPEG encoding failed');
              const dataLength = base64.length - 'data:image/jpeg;base64,'.length;
              const padding = base64.endsWith('==') ? 2 : Number(base64.endsWith('='));
              const size = dataLength * 3 / 4 - padding;

              if (size < RECEIPT_TARGET_BYTES) {
                resolve({ base64, sizeKB: Math.floor(size / 1024), originalSizeKB });

                return;
              }
            }
          }

          reject(new Error('Image exceeds the receipt compression limit'));
        } catch (error) {
          reject(error);
        }
      };

      img.onerror = (err) => reject(err);
    };

    reader.onerror = (err) => reject(err);
  });
}
