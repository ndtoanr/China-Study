# HánLộ (汉路) — App Tự Học Tiếng Trung HSK 1–4 (Tách Frontend & Backend · 100% Miễn Phí)

Dự án đã được tách gọn làm **2 phần độc lập** để bạn dễ kiểm soát mã nguồn, **tự đẩy tài liệu** và **toàn quyền kiểm soát cơ sở dữ liệu SQLite**:

```text
d:\App Học Tiếng Trung\
├── frontend/                # Next.js 16 PWA (giao diện iPhone & Desktop)
│   ├── src/app/
│   │   ├── page.tsx         # Hôm nay (Streak, 4 nhiệm vụ ngày)
│   │   ├── roadmap/         # Lộ trình HSK 1-4
│   │   ├── lesson/[id]/     # Chi tiết bài học 4 tab (Giáo khoa, Từ vựng, Bài tập, Tập viết)
│   │   ├── library/         # Kho HSK: Upload trực tiếp lên backend, giải nén ZIP, cắt PDF AI
│   │   ├── review/          # Flashcard SRS (SM-2), Nghe đoán nghĩa, Tập viết 米字格
│   │   ├── database/        # Trang QUẢN TRỊ DATABASE trực quan (xem/sửa/xóa/SQL/tải .db)
│   │   └── settings/        # Cấu hình URL Backend, Gemini API Key, cài iPhone
│   └── public/              # PWA icons & Service Worker
│
├── backend/                 # Express 5 + TypeScript + SQLite (Node 24 node:sqlite)
│   ├── data/
│   │   └── hanlo.db         # File cơ sở dữ liệu SQLite THẬT (tự tạo khi chạy lần đầu)
│   ├── uploads/             # Kho tài liệu THẬT trên ổ cứng của bạn
│   │   ├── HSK1/            # PDF, ZIP, MP3 đã giải nén
│   │   ├── HSK2/
│   │   ├── HSK3/
│   │   └── HSK4/
│   ├── supabase/schema.sql  # Schema Postgres sẵn sàng nếu sau này muốn đưa lên Supabase Free
│   └── src/
│       ├── server.ts        # REST API cổng 4000 + stream MP3 (HTTP Range cho iPhone)
│       ├── db.ts            # Schema SQLite + tự seed bài mẫu HSK1 (Bài 1-3)
│       └── routes/
│           ├── lessons.ts   # CRUD bài học, tiến độ 4 tab, điểm bài tập
│           ├── vocab.ts     # CRUD từ vựng & thuật toán SM-2 SRS
│           ├── documents.ts # Upload file (500MB), giải nén ZIP trên ổ cứng, quét thư mục
│           ├── ai.ts        # Cắt PDF & gọi Gemini 2.5 Flash Free lưu thẳng vào SQLite
│           ├── admin.ts     # Xem bảng, sửa/xóa bản ghi, chạy SQL trực tiếp, tải hanlo.db
│           └── stats.ts     # Thống kê streak & thẻ cần ôn
│
└── package.json             # Chạy tiện từ thư mục gốc
```

---

## 1. Cách chạy cả Backend và Frontend

Mở **2 cửa sổ terminal** tại `d:\App Học Tiếng Trung`:

**Terminal 1 — Chạy Backend (cổng 4000):**
```bash
npm run dev:backend
```
- Tự khởi tạo database thật tại `backend/data/hanlo.db` kèm dữ liệu mẫu HSK1 (Bài 1–3).
- Stream file MP3/PDF tại `http://localhost:4000/uploads/...`.

**Terminal 2 — Chạy Frontend (cổng 3000):**
```bash
npm run dev:frontend
```
- Mở trình duyệt: `http://localhost:3000`.

---

## 2. Cách tự đẩy tài liệu HSK1–HSK4 lên học

Bạn có **2 cách cực tiện**:
- **Cách 1 (Qua giao diện web)**: Vào tab **Kho HSK** → chọn cấp độ (`HSK1`–`HSK4`) → tải lên `Sách giáo khoa.pdf`, `Sách bài tập.pdf`, `tập viết.pdf`, `MP3 giáo trình.zip`, `MP3 bài tập.zip` (hỗ trợ tối đa **500 MB/file**).
  - File **ZIP MP3**: bấm nút **Giải nén ZIP** → backend tự giải nén ra `backend/uploads/HSK1/` và tự gắn vào đúng bài học.
  - File **PDF lớn**: bấm nút **Tách bài** → nhập khoảng trang của 1 bài → backend tự cắt trang nhỏ bằng `pdf-lib`, gửi cho **Gemini 2.5 Flash Free** và **lưu thẳng bài học + từ vựng + bài tập vào `hanlo.db`**.
- **Cách 2 (Chép trực tiếp bằng Windows Explorer)**: Copy thẳng file từ máy bạn vào `backend/uploads/HSK1/` (hoặc `HSK2`, `HSK3`, `HSK4`) → vào tab **Kho HSK** bấm **Quét thư mục uploads/** là app tự nhận hết!

---

## 3. Cách kiểm soát Cơ sở dữ liệu (100% toàn quyền)

- **Ngay trong app**: Vào tab **Database** (`/database`) để:
  - Xem số dòng từng bảng (`lessons`, `vocabulary`, `documents`, `study_logs`, `settings`) và dung lượng file `hanlo.db` / thư mục `uploads/`.
  - **Sửa / Xóa** trực tiếp từng bản ghi.
  - Chạy **câu lệnh SQL trực tiếp** (`SELECT`, `UPDATE`, `DELETE`...).
  - Bấm **Tải file hanlo.db** hoặc **Xuất JSON** để sao lưu bất cứ lúc nào.
- **Bằng phần mềm ngoài**: Mở thẳng file `backend/data/hanlo.db` bằng **DB Browser for SQLite**, **DBeaver** hoặc extension **SQLite Viewer** trong VS Code.

---

## 4. Cấu hình Gemini API miễn phí

1. Lấy key miễn phí (không cần thẻ) tại [Google AI Studio](https://aistudio.google.com/apikey).
2. Sao chép `backend/.env.example` thành `backend/.env` rồi điền:
   ```env
   GEMINI_API_KEY=AIzaSy...
   ```
   *(Hoặc dán nhanh trong tab **Cài đặt** trên trình duyệt.)*

---

## 5. Dùng trên iPhone (0đ)

1. **Khi ở cùng mạng Wi-Fi với PC**: chạy `npm run dev:backend` và `npm run dev:frontend` → trên iPhone mở `http://<IP-máy-tính>:3000` → vào **Cài đặt** đặt `Backend URL` thành `http://<IP-máy-tính>:4000` → bấm **Chia sẻ → Thêm vào Màn hình chính**.
2. **Khi muốn dùng từ xa (4G/mọi nơi, vẫn 0đ)**: Deploy `frontend/` miễn phí lên **Vercel Hobby** và mở cổng backend từ máy tính bằng **Cloudflare Tunnel (`cloudflared tunnel --url http://localhost:4000`)** miễn phí, rồi điền URL `https://....trycloudflare.com` vào `NEXT_PUBLIC_API_URL` (hoặc ô Backend URL trong Cài đặt).
3. Nếu sau này muốn tách DB lên cloud chạy 24/7 không cần bật máy tính, file SQL Postgres đã sẵn sàng tại [`backend/supabase/schema.sql`](./backend/supabase/schema.sql).
