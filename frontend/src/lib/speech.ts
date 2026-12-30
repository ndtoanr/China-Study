/**
 * Phát âm tiếng Trung miễn phí bằng Web Speech API (zh-CN) có sẵn trên iPhone Safari & Chrome.
 * Không tốn API key, không giới hạn số lần nghe!
 */
export function speakChinese(text: string, rate = 0.85): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.cancel();
    const clean = text.replace(/\s+/g, " ").trim();
    if (!clean) return;
    const utter = new SpeechSynthesisUtterance(clean);
    utter.lang = "zh-CN";
    utter.rate = Math.min(1.4, Math.max(0.5, rate));

    const voices = window.speechSynthesis.getVoices();
    const zhVoice =
      voices.find((v) => v.lang.toLowerCase() === "zh-cn") ||
      voices.find((v) => v.lang.toLowerCase().startsWith("zh"));
    if (zhVoice) utter.voice = zhVoice;

    window.speechSynthesis.speak(utter);
  } catch {
    // Ignore autoplay errors on locked iOS tabs
  }
}

export function stopSpeaking(): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }
}
