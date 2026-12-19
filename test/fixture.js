export const good = () => ({
  titles: Array.from({ length: 5 }, (_, i) => `Title ${i + 1}`),
  description: 'Barish ki raat, ek purani yaad.\n\nYeh gaana un sab ke liye jo door hain.',
  hashtags: Array.from({ length: 15 }, (_, i) => `#tag${i}`),
});
