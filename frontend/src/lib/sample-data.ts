import type { AppStateData, Lesson, VocabItem } from "./types";

const nowIso = new Date().toISOString();

function makeVocab(
  id: string,
  lessonId: string,
  level: VocabItem["level"],
  hanzi: string,
  pinyin: string,
  meaningVi: string,
  pos: string,
  exampleHanzi: string,
  examplePinyin: string,
  exampleVi: string
): VocabItem {
  return {
    id,
    lessonId,
    level,
    hanzi,
    pinyin,
    meaningVi,
    pos,
    exampleHanzi,
    examplePinyin,
    exampleVi,
    srsEase: 2.5,
    srsInterval: 0,
    srsReps: 0,
    nextReviewAt: nowIso,
    status: "new",
  };
}

export const SAMPLE_LESSONS: Lesson[] = [
  {
    id: "hsk1-lesson-1",
    level: "HSK1",
    lessonNumber: 1,
    title: "Xin chào",
    chineseTitle: "你好",
    summary:
      "Học cách chào hỏi cơ bản, dùng kính ngữ 您 (ngài) và câu xin lỗi – không có gì trong giao tiếp hằng ngày.",
    sourcePages: "Trang 18–25 (mẫu)",
    dialogue: [
      { speaker: "A", hanzi: "你好！", pinyin: "Nǐ hǎo!", vi: "Xin chào!" },
      { speaker: "B", hanzi: "你好！", pinyin: "Nǐ hǎo!", vi: "Xin chào!" },
      { speaker: "A", hanzi: "您好！", pinyin: "Nín hǎo!", vi: "Chào ngài / chào thầy cô ạ!" },
      { speaker: "B", hanzi: "你们好！", pinyin: "Nǐmen hǎo!", vi: "Chào các bạn!" },
      { speaker: "A", hanzi: "对不起！", pinyin: "Duìbuqǐ!", vi: "Xin lỗi!" },
      { speaker: "B", hanzi: "没关系！", pinyin: "Méi guānxi!", vi: "Không có gì đâu!" },
    ],
    grammar: [
      {
        pattern: "Biến điệu của hai thanh 3 (3 + 3 → 2 + 3)",
        title: "Cách đọc tự nhiên cụm 你好",
        explanation:
          "Khi hai chữ đều mang thanh 3 đứng liền nhau, chữ đầu đọc thành thanh 2. Vì vậy 你好 viết là nǐ hǎo nhưng đọc nghe giống ní hǎo.",
        examples: [
          { hanzi: "你好", pinyin: "nǐ hǎo → ní hǎo", vi: "Xin chào" },
          { hanzi: "很好", pinyin: "hěn hǎo → hén hǎo", vi: "Rất tốt" },
        ],
      },
      {
        pattern: "你 / 您 / 你们",
        title: "Phân biệt đại từ ngôi thứ 2",
        explanation:
          "你 dùng cho bạn bè/người ngang vai; 您 là kính ngữ cho người lớn tuổi, thầy cô, cấp trên; 你们 là số nhiều (các bạn).",
        examples: [
          { hanzi: "老师，您好！", pinyin: "Lǎoshī, nín hǎo!", vi: "Em chào cô/thầy ạ!" },
        ],
      },
    ],
    exercises: [
      {
        id: "h1l1-q1",
        type: "choice",
        question: "Khi gặp thầy cô giáo lần đầu, bạn nên nói câu nào lịch sự nhất?",
        options: ["你好！", "您好！", "对不起！", "没关系！"],
        correctIndex: 1,
        explanation: "您 (nín) là kính ngữ của 你, dùng khi chào người lớn tuổi hoặc thầy cô.",
      },
      {
        id: "h1l1-q2",
        type: "listening",
        question: "Người kia nói “对不起！”, bạn đáp lại thế nào cho tự nhiên?",
        chinesePrompt: "对不起！",
        pinyinPrompt: "Duìbuqǐ!",
        options: ["没关系！", "谢谢！", "再见！", "你们好！"],
        correctIndex: 0,
        explanation: "对不起 (xin lỗi) luôn đi kèm câu đáp lịch sự 没关系 (không sao đâu).",
      },
      {
        id: "h1l1-q3",
        type: "true_false",
        question: "Khi đọc 你好, thanh điệu thực tế phát âm giống ní hǎo (thanh 2 + thanh 3).",
        options: ["Đúng", "Sai"],
        correctIndex: 0,
        explanation: "Đúng! Quy tắc biến điệu thanh 3: khi 2 thanh 3 đứng cạnh nhau, âm đầu chuyển thành thanh 2.",
      },
    ],
    progress: { textbook: false, audio: false, workbook: false, writing: false },
    createdAt: nowIso,
    updatedAt: nowIso,
  },
  {
    id: "hsk1-lesson-2",
    level: "HSK1",
    lessonNumber: 2,
    title: "Cảm ơn bạn",
    chineseTitle: "谢谢你",
    summary:
      "Luyện mẫu câu cảm ơn, đáp lời lịch sự và tạm biệt trong hội thoại ngắn HSK 1.",
    sourcePages: "Trang 26–33 (mẫu)",
    dialogue: [
      { speaker: "A", hanzi: "谢谢！", pinyin: "Xièxie!", vi: "Cảm ơn!" },
      { speaker: "B", hanzi: "不谢！", pinyin: "Bú xiè!", vi: "Không có gì!" },
      { speaker: "A", hanzi: "谢谢你！", pinyin: "Xièxie nǐ!", vi: "Cảm ơn bạn!" },
      { speaker: "B", hanzi: "不客气！", pinyin: "Bú kèqi!", vi: "Đừng khách sáo!" },
      { speaker: "A", hanzi: "再见！", pinyin: "Zàijiàn!", vi: "Tạm biệt!" },
      { speaker: "B", hanzi: "再见！", pinyin: "Zàijiàn!", vi: "Tạm biệt!" },
    ],
    grammar: [
      {
        pattern: "Biến điệu của 不 (bù → bú)",
        title: "Đọc 不 trước âm thanh 4",
        explanation:
          "Chữ 不 bình thường đọc thanh 4 (bù), nhưng khi đứng trước chữ mang thanh 4 khác thì chuyển thành thanh 2 (bú).",
        examples: [
          { hanzi: "不客气", pinyin: "bú kèqi", vi: "Đừng khách sáo" },
          { hanzi: "不谢", pinyin: "bú xiè", vi: "Không có chi" },
        ],
      },
    ],
    exercises: [
      {
        id: "h1l2-q1",
        type: "choice",
        question: "Câu nào có nghĩa là “Đừng khách sáo”?",
        options: ["没关系", "不客气", "对不起", "再见"],
        correctIndex: 1,
        explanation: "不客气 (bú kèqi) dùng để đáp lại khi ai đó cảm ơn bạn.",
      },
      {
        id: "h1l2-q2",
        type: "listening",
        question: "Chọn cách đọc đúng của cụm 不客气:",
        chinesePrompt: "不客气",
        options: ["bù kè qì", "bú kèqi", "bǔ kèqi", "bū kèqi"],
        correctIndex: 1,
        explanation: "Vì 客 (kè) mang thanh 4 nên 不 biến điệu thành bú (thanh 2).",
      },
    ],
    progress: { textbook: false, audio: false, workbook: false, writing: false },
    createdAt: nowIso,
    updatedAt: nowIso,
  },
  {
    id: "hsk1-lesson-3",
    level: "HSK1",
    lessonNumber: 3,
    title: "Bạn tên là gì?",
    chineseTitle: "你叫什么名字",
    summary:
      "Hỏi tên, giới thiệu bản thân và câu hỏi xác nhận với trợ từ 吗 — nền tảng cực quan trọng của HSK 1.",
    sourcePages: "Trang 34–41 (mẫu)",
    dialogue: [
      {
        speaker: "A",
        hanzi: "你叫什么名字？",
        pinyin: "Nǐ jiào shénme míngzi?",
        vi: "Bạn tên là gì?",
      },
      {
        speaker: "B",
        hanzi: "我叫李月。",
        pinyin: "Wǒ jiào Lǐ Yuè.",
        vi: "Tôi tên là Lý Nguyệt.",
      },
      {
        speaker: "A",
        hanzi: "你是老师吗？",
        pinyin: "Nǐ shì lǎoshī ma?",
        vi: "Bạn là giáo viên phải không?",
      },
      {
        speaker: "B",
        hanzi: "我不是老师，我是学生。",
        pinyin: "Wǒ bú shì lǎoshī, wǒ shì xuésheng.",
        vi: "Tôi không phải giáo viên, tôi là học sinh.",
      },
      {
        speaker: "A",
        hanzi: "你是中国人吗？",
        pinyin: "Nǐ shì Zhōngguórén ma?",
        vi: "Bạn là người Trung Quốc phải không?",
      },
      {
        speaker: "B",
        hanzi: "我不是中国人，我是越南人。",
        pinyin: "Wǒ bú shì Zhōngguórén, wǒ shì Yuènánrén.",
        vi: "Tôi không phải người Trung Quốc, tôi là người Việt Nam.",
      },
    ],
    grammar: [
      {
        pattern: "Chủ ngữ + 叫 + Tên",
        title: "Hỏi và giới thiệu tên với 叫",
        explanation: "Từ nghi vấn 什么 (gì/nào) đặt đúng vị trí câu trả lời, không đảo lên đầu câu như tiếng Anh.",
        examples: [
          { hanzi: "你叫什么名字？", pinyin: "Nǐ jiào shénme míngzi?", vi: "Bạn tên là gì?" },
          { hanzi: "我叫大卫。", pinyin: "Wǒ jiào Dàwèi.", vi: "Tôi tên là David." },
        ],
      },
      {
        pattern: "A 是 B / A 不是 B / A 是 B 吗？",
        title: "Câu chữ 是 và câu hỏi Có/Không với 吗",
        explanation: "Thêm 吗 vào cuối câu trần thuật là thành câu hỏi có/không. Phủ định đặt 不 trước 是.",
        examples: [
          { hanzi: "我是学生。", pinyin: "Wǒ shì xuésheng.", vi: "Tôi là học sinh." },
          { hanzi: "我不是老师。", pinyin: "Wǒ bú shì lǎoshī.", vi: "Tôi không phải giáo viên." },
        ],
      },
    ],
    exercises: [
      {
        id: "h1l3-q1",
        type: "choice",
        question: "Chọn từ đúng để điền vào chỗ trống: 我____越南人。",
        options: ["叫", "是", "什么", "吗"],
        correctIndex: 1,
        explanation: "Dùng 是 (là) để giới thiệu quốc tịch/nghề nghiệp: 我是越南人.",
      },
      {
        id: "h1l3-q2",
        type: "reading",
        question: "Dịch câu “你是学生吗？” sang tiếng Việt:",
        chinesePrompt: "你是学生吗？",
        options: [
          "Bạn tên là gì?",
          "Bạn là giáo viên phải không?",
          "Bạn là học sinh phải không?",
          "Tôi là học sinh.",
        ],
        correctIndex: 2,
        explanation: "学生 = học sinh, 吗 = trợ từ hỏi có/không.",
      },
    ],
    progress: { textbook: false, audio: false, workbook: false, writing: false },
    createdAt: nowIso,
    updatedAt: nowIso,
  },
];

export const SAMPLE_VOCAB: VocabItem[] = [
  // Lesson 1
  makeVocab("v-1-1", "hsk1-lesson-1", "HSK1", "你", "nǐ", "bạn, cậu", "đại từ", "你好！", "Nǐ hǎo!", "Xin chào bạn!"),
  makeVocab("v-1-2", "hsk1-lesson-1", "HSK1", "好", "hǎo", "tốt, khỏe", "tính từ", "老师好！", "Lǎoshī hǎo!", "Chào thầy/cô!"),
  makeVocab("v-1-3", "hsk1-lesson-1", "HSK1", "您", "nín", "ngài, ông/bà (kính ngữ)", "đại từ", "您好！", "Nín hǎo!", "Chào ngài ạ!"),
  makeVocab("v-1-4", "hsk1-lesson-1", "HSK1", "你们", "nǐmen", "các bạn", "đại từ", "你们好！", "Nǐmen hǎo!", "Chào các bạn!"),
  makeVocab("v-1-5", "hsk1-lesson-1", "HSK1", "对不起", "duìbuqǐ", "xin lỗi", "động từ", "对不起，老师。", "Duìbuqǐ, lǎoshī.", "Em xin lỗi cô ạ."),
  makeVocab("v-1-6", "hsk1-lesson-1", "HSK1", "没关系", "méi guānxi", "không sao đâu, không có gì", "cụm từ", "没关系！", "Méi guānxi!", "Không có gì đâu!"),
  // Lesson 2
  makeVocab("v-2-1", "hsk1-lesson-2", "HSK1", "谢谢", "xièxie", "cảm ơn", "động từ", "谢谢你！", "Xièxie nǐ!", "Cảm ơn bạn!"),
  makeVocab("v-2-2", "hsk1-lesson-2", "HSK1", "不", "bù", "không", "phó từ", "不谢。", "Bú xiè.", "Không có gì."),
  makeVocab("v-2-3", "hsk1-lesson-2", "HSK1", "不客气", "bú kèqi", "đừng khách sáo", "cụm từ", "不客气！", "Bú kèqi!", "Đừng khách sáo nhé!"),
  makeVocab("v-2-4", "hsk1-lesson-2", "HSK1", "再见", "zàijiàn", "tạm biệt", "động từ", "老师，再见！", "Lǎoshī, zàijiàn!", "Em chào cô về ạ!"),
  // Lesson 3
  makeVocab("v-3-1", "hsk1-lesson-3", "HSK1", "叫", "jiào", "gọi là, tên là", "động từ", "我叫李月。", "Wǒ jiào Lǐ Yuè.", "Tôi tên là Lý Nguyệt."),
  makeVocab("v-3-2", "hsk1-lesson-3", "HSK1", "什么", "shénme", "cái gì, gì", "đại từ", "你叫什么名字？", "Nǐ jiào shénme míngzi?", "Bạn tên là gì?"),
  makeVocab("v-3-3", "hsk1-lesson-3", "HSK1", "名字", "míngzi", "tên", "danh từ", "我的名字很好听。", "Wǒ de míngzi hěn hǎotīng.", "Tên tôi rất hay."),
  makeVocab("v-3-4", "hsk1-lesson-3", "HSK1", "我", "wǒ", "tôi, mình", "đại từ", "我是越南人。", "Wǒ shì Yuènánrén.", "Tôi là người Việt Nam."),
  makeVocab("v-3-5", "hsk1-lesson-3", "HSK1", "是", "shì", "là", "động từ", "你是老师吗？", "Nǐ shì lǎoshī ma?", "Bạn là giáo viên phải không?"),
  makeVocab("v-3-6", "hsk1-lesson-3", "HSK1", "老师", "lǎoshī", "giáo viên, thầy/cô", "danh từ", "她不是老师。", "Tā bú shì lǎoshī.", "Cô ấy không phải giáo viên."),
  makeVocab("v-3-7", "hsk1-lesson-3", "HSK1", "学生", "xuésheng", "học sinh, sinh viên", "danh từ", "我是学生。", "Wǒ shì xuésheng.", "Tôi là sinh viên."),
  makeVocab("v-3-8", "hsk1-lesson-3", "HSK1", "人", "rén", "người", "danh từ", "中国人", "Zhōngguórén", "Người Trung Quốc"),
];

export const DEFAULT_APP_STATE: AppStateData = {
  lessons: SAMPLE_LESSONS,
  vocab: SAMPLE_VOCAB,
  documents: [],
  studyLogs: [],
  settings: {
    dailyNewWords: 15,
    speechRate: 0.85,
    showPinyinByDefault: true,
    showViByDefault: true,
    geminiModel: "gemini-3.5-flash",
    activeLevel: "HSK1",
  },
};
