import { showToast } from '../core/utils.js';

function getCardTexts() {
  return document.documentElement.lang === 'en' ? {
    shareTitle: 'SG Mobile Fix Setia Alam - Business Card',
    shareText: 'SG Mobile Fix Setia Alam business card. Best phone repair in Setia Alam.',
    copied: '✅ Card link copied!', saved: '✅ Card download started!',
    error: '❌ Unable to access the card. Please try again.'
  } : {
    shareTitle: 'SG Mobile Fix Setia Alam - Kad Perniagaan',
    shareText: 'Kad perniagaan SG Mobile Fix Setia Alam. Servis telefon terbaik di Setia Alam.',
    copied: '✅ Pautan kad disalin!', saved: '✅ Muat turun kad dimulakan!',
    error: '❌ Tidak dapat mengakses kad. Sila cuba lagi.'
  };
}
function cardUrl() {
  const image = document.getElementById('business-card-img');
  if (!image?.src) throw new Error('Card not found');
  return image.src;
}
async function cardFile(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Image request failed');
  const blob = await response.blob();
  const extension = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[blob.type];
  if (!extension) throw new Error('Invalid image');
  return new File([blob], `sg-mobile-fix-business-card.${extension}`, { type: blob.type });
}
export async function shareCard() {
  const t = getCardTexts();
  try {
    const url = cardUrl();
    if (navigator.share) {
      let file;
      try { file = await cardFile(url); } catch { /* Share the image URL if file fetching is unavailable. */ }
      if (file && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ title: t.shareTitle, text: t.shareText, files: [file] });
      } else {
        await navigator.share({ title: t.shareTitle, text: t.shareText, url });
      }
    } else if (navigator.clipboard) {
      await navigator.clipboard.writeText(`${t.shareTitle}\n${t.shareText}\n${url}`);
      showToast(t.copied);
    } else { showToast(t.error); }
  } catch (error) {
    if (error.name !== 'AbortError') showToast(t.error);
  }
}
export async function saveCard() {
  const t = getCardTexts();
  try {
    const file = await cardFile(cardUrl());
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = file.name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    showToast(t.saved);
  } catch { showToast(t.error); }
}
