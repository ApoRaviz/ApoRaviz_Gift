# Design Direction

- Mobile-first, warm และ celebratory โดยแต่ละ occasion ใช้ semantic color tokens
- Birthday: playful pastel/confetti
- Anniversary: blush/rose/heart details
- Wedding: ivory/gold/floral details
- Tailwind เป็น styling system หลักเพียงตัวเดียว; component CSS ใช้เฉพาะ animation/keyframes ที่จำเป็น
- Preview ต้องเห็น watermark ชัดแต่ยังประเมิน layout ได้
- Recipient flow เริ่มจาก envelope แล้วเปิดความทรงจำทีละรูปพร้อม progress และ finale
- เคารพ `prefers-reduced-motion`, keyboard navigation และ visible focus
