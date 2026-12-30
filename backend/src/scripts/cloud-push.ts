import "dotenv/config";
import { isCloudConfigured, pushTablesToSupabase, uploadMediaToSupabase } from "../cloud-sync.js";
import { initDatabase } from "../db.js";

initDatabase();

if (!isCloudConfigured()) {
  console.error(
    "❌ Chưa có SUPABASE_URL và SUPABASE_SERVICE_ROLE_KEY trong backend/.env!"
  );
  process.exit(1);
}

const levelArg = process.argv[2]?.toUpperCase();
console.log(
  levelArg
    ? `🚀 Bắt đầu đẩy dữ liệu & MP3/PDF cấp độ ${levelArg} lên Supabase...`
    : "🚀 Bắt đầu đẩy toàn bộ bài học, từ vựng & MP3/PDF lên Supabase..."
);

const mediaRes = await uploadMediaToSupabase(levelArg);
await pushTablesToSupabase();

console.log("==================================================");
console.log(`☁️  Kho lưu trữ: ${mediaRes.provider}`);
console.log(`✅ Đã upload ${mediaRes.uploaded} file mới (bỏ qua ${mediaRes.skipped} file).`);
console.log("✅ Đã đồng bộ xong toàn bộ bài học & từ vựng lên Supabase!");
console.log("👉 Giờ dù TẮT MÁY TÍNH, iPhone vẫn học & nghe MP3 24/7!");
