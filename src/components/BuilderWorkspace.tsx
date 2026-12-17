import React, { useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  FileText,
  Image as ImageIcon,
  Loader2,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  Zap,
} from 'lucide-react';
import type {
  ExamMode,
  ExtractedSourcePageImage,
  OutputLanguage,
  QuestionType,
  TeacherBranding,
  VocabWord,
} from '../types';
import { MODE_LABELS, QUESTION_TYPE_LABELS } from '../utils/examHelpers';
import {
  compressImageFile,
  extractPdfRange,
  inspectPdfPageCount,
} from '../utils/pdfExtractor';

export interface BuilderConfig {
  quickPrompt: string;
  mode: ExamMode;
  topicOrUnit: string;
  sourceText: string;
  pageImages: ExtractedSourcePageImage[];
  outputLanguage: OutputLanguage;
  dictationCount: number;
  dictationDirection: 'ar_to_en' | 'en_to_ar';
  mcqCount: number;
  translationCount: number;
  questionTypes: QuestionType[];
  easyCount: number;
  mediumCount: number;
  hardCount: number;
  includeTraps: boolean;
  pointsPerDictation: number;
  pointsPerQuestion: number;
  weaknessTopics: string[];
  deepThinking: boolean;
}

interface BuilderWorkspaceProps {
  config: BuilderConfig;
  setConfig: React.Dispatch<React.SetStateAction<BuilderConfig>>;
  branding: TeacherBranding;
  setBranding: React.Dispatch<React.SetStateAction<TeacherBranding>>;
  vocabWords: VocabWord[];
  setVocabWords: React.Dispatch<React.SetStateAction<VocabWord[]>>;
  pendingPdfFile: File | null;
  setPendingPdfFile: React.Dispatch<React.SetStateAction<File | null>>;
  pdfTotalPages: number;
  setPdfTotalPages: React.Dispatch<React.SetStateAction<number>>;
  fromPage: number;
  setFromPage: React.Dispatch<React.SetStateAction<number>>;
  toPage: number;
  setToPage: React.Dispatch<React.SetStateAction<number>>;
  isGenerating: boolean;
  elapsedSeconds: number;
  streamStatusText: string;
  onGenerate: (overrideConfig?: Partial<BuilderConfig>) => void;
  onCreateManual?: () => void;
  onError: (msg: string) => void;
}

const QUICK_PRESETS = [
  {
    label: 'كويز حصة إنجليزي (10 تسميع + 10 اختياري + 2 ترجمة)',
    prompt:
      'اعملي كويز تسميع سريع: 10 كلمات تسميع و10 أسئلة اختيار من متعدد و2 جملة ترجمة على المضارع التام والماضي البسيط',
    mode: 'quick_quiz' as ExamMode,
    dictationCount: 10,
    mcqCount: 10,
    translationCount: 2,
    easyCount: 4,
    mediumCount: 5,
    hardCount: 3,
    outputLanguage: 'bilingual' as OutputLanguage,
    questionTypes: ['mcq', 'vocabulary_context', 'translation_ar_en'] as QuestionType[],
  },
  {
    label: 'امتحان وحدة شامل (15 سؤال متنوع + فخاخ)',
    prompt:
      'امتحان شامل على الوحدة مع التركيز على المفردات والقواعد وحروف الجر وأسئلة الفخاخ الشائعة',
    mode: 'full_exam' as ExamMode,
    dictationCount: 0,
    mcqCount: 12,
    translationCount: 3,
    easyCount: 5,
    mediumCount: 6,
    hardCount: 4,
    outputLanguage: 'bilingual' as OutputLanguage,
    questionTypes: [
      'mcq',
      'vocabulary_context',
      'error_correction',
      'preposition_collocation',
      'translation_ar_en',
    ] as QuestionType[],
  },
  {
    label: 'تدريب كلمات ومفردات مكثف (15 كلمة + 10 سياق)',
    prompt: 'تدريب كلمات ومفردات الوحدة مع المترادفات والمضادات وحروف الجر',
    mode: 'vocab_drill' as ExamMode,
    dictationCount: 15,
    mcqCount: 10,
    translationCount: 0,
    easyCount: 4,
    mediumCount: 4,
    hardCount: 2,
    outputLanguage: 'bilingual' as OutputLanguage,
    questionTypes: [
      'vocabulary_context',
      'synonym_antonym',
      'definition',
      'preposition_collocation',
    ] as QuestionType[],
  },
  {
    label: 'ورقة واجب منزلي (8 اختياري + تصحيح خطأ + فقرة)',
    prompt: 'ورقة واجب منزلي متنوعة للتطبيق على الدرس مع فقرة كتابية قصيرة',
    mode: 'homework' as ExamMode,
    dictationCount: 6,
    mcqCount: 8,
    translationCount: 2,
    easyCount: 4,
    mediumCount: 4,
    hardCount: 2,
    outputLanguage: 'bilingual' as OutputLanguage,
    questionTypes: ['mcq', 'error_correction', 'fill_blank', 'writing_prompt'] as QuestionType[],
  },
];

const ALL_QUESTION_TYPES: QuestionType[] = [
  'mcq',
  'vocabulary_context',
  'definition',
  'synonym_antonym',
  'preposition_collocation',
  'error_correction',
  'fill_blank',
  'true_false',
  'translation_ar_en',
  'translation_en_ar',
  'essay',
  'writing_prompt',
];

export default function BuilderWorkspace({
  config,
  setConfig,
  branding,
  setBranding,
  vocabWords,
  setVocabWords,
  pendingPdfFile,
  setPendingPdfFile,
  pdfTotalPages,
  setPdfTotalPages,
  fromPage,
  setFromPage,
  toPage,
  setToPage,
  isGenerating,
  elapsedSeconds,
  streamStatusText,
  onGenerate,
  onCreateManual,
  onError,
}: BuilderWorkspaceProps) {
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const txtInputRef = useRef<HTMLInputElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);

  const [isExtractingPdf, setIsExtractingPdf] = useState(false);
  const [pdfProgress, setPdfProgress] = useState('');
  const [isExtractingVocab, setIsExtractingVocab] = useState(false);
  const [newWordInput, setNewWordInput] = useState('');
  const [newMeaningInput, setNewMeaningInput] = useState('');
  const [showBrandingPanel, setShowBrandingPanel] = useState(false);

  const totalDifficultyQuestions =
    (config.easyCount || 0) + (config.mediumCount || 0) + (config.hardCount || 0);
  const totalSectionQuestions =
    (config.mcqCount || 0) + (config.translationCount || 0);
  const effectiveQuestionsCount = Math.max(
    totalSectionQuestions,
    totalDifficultyQuestions
  );
  const estimatedScore =
    (config.dictationCount || 0) * (config.pointsPerDictation || 1) +
    effectiveQuestionsCount * (config.pointsPerQuestion || 1);

  const handlePdfSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsExtractingPdf(true);
    setPdfProgress('جاري فحص عدد صفحات الكتاب...');
    try {
      const total = await inspectPdfPageCount(file);
      setPendingPdfFile(file);
      setPdfTotalPages(total);
      setFromPage(1);
      setToPage(Math.min(total, 5));
      setPdfProgress(`تم تحميل الكتاب (${total} صفحة). حدد نطاق الصفحات واضغط استخراج.`);
    } catch (err) {
      onError(
        err instanceof Error ? err.message : 'تعذر قراءة ملف PDF. تأكد من سلامة الملف.'
      );
      setPdfProgress('');
    } finally {
      setIsExtractingPdf(false);
    }
  };

  const handleExtractPdfRange = async () => {
    if (!pendingPdfFile) return;
    setIsExtractingPdf(true);
    setPdfProgress('جاري استخراج الصفحات المحددة بسلاسة...');
    try {
      const result = await extractPdfRange(
        pendingPdfFile,
        fromPage,
        toPage,
        (cur, tot) => {
          setPdfProgress(`جاري قراءة صفحة ${cur} من ${tot} في النطاق المحدد...`);
        }
      );
      setConfig((prev) => ({
        ...prev,
        sourceText: result.extractedText || prev.sourceText,
        pageImages: result.usedOcrImages ? result.pageImages : prev.pageImages,
      }));
      if (result.usedOcrImages) {
        setPdfProgress(
          `تم تجهيز ${result.pageImages.length} صفحة مصورة (OCR بالذكاء الاصطناعي) من صفحات ${fromPage}-${toPage}.`
        );
      } else {
        setPdfProgress(
          `تم استخراج ${result.extractedText.length.toLocaleString('ar-EG')} حرف من الصفحات ${fromPage}-${toPage} بنجاح.`
        );
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : 'فشل استخراج نطاق الصفحات.');
      setPdfProgress('');
    } finally {
      setIsExtractingPdf(false);
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, 6);
    if (files.length === 0) return;
    try {
      const compressed = await Promise.all(files.map(compressImageFile));
      setConfig((prev) => ({
        ...prev,
        pageImages: [...prev.pageImages, ...compressed].slice(0, 8),
      }));
    } catch (err) {
      onError(err instanceof Error ? err.message : 'تعذر معالجة الصور المرفوعة.');
    }
  };

  const handleTxtUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setConfig((prev) => ({
      ...prev,
      sourceText: text.slice(0, 40000),
    }));
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setBranding((prev) => ({
        ...prev,
        logoDataUrl: String(reader.result || ''),
      }));
    };
    reader.readAsDataURL(file);
  };

  const handleExtractVocab = async () => {
    if (!config.sourceText.trim() && config.pageImages.length === 0 && !config.topicOrUnit.trim()) {
      onError('أدخل نص الدرس أو ارفع صفحات من الكتاب أو اكتب عنوان الوحدة أولاً لاستخراج الكلمات.');
      return;
    }
    setIsExtractingVocab(true);
    try {
      const res = await fetch('/api/extract-vocab', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceText: config.sourceText,
          pageImages: config.pageImages,
          topicOrUnit: config.topicOrUnit || config.quickPrompt,
          count: 20,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'تعذر استخراج الكلمات');
      setVocabWords(data.words || []);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'حدث خطأ أثناء استخراج المفردات.');
    } finally {
      setIsExtractingVocab(false);
    }
  };

  const toggleQuestionType = (qt: QuestionType) => {
    setConfig((prev) => {
      const exists = prev.questionTypes.includes(qt);
      const next = exists
        ? prev.questionTypes.filter((t) => t !== qt)
        : [...prev.questionTypes, qt];
      return {
        ...prev,
        questionTypes: next.length > 0 ? next : ['mcq'],
      };
    });
  };

  const applyPreset = (preset: (typeof QUICK_PRESETS)[number]) => {
    const nextPatch: Partial<BuilderConfig> = {
      quickPrompt: preset.prompt,
      mode: preset.mode,
      dictationCount: preset.dictationCount,
      mcqCount: preset.mcqCount,
      translationCount: preset.translationCount,
      easyCount: preset.easyCount,
      mediumCount: preset.mediumCount,
      hardCount: preset.hardCount,
      outputLanguage: preset.outputLanguage,
      questionTypes: preset.questionTypes,
    };
    setConfig((prev) => ({ ...prev, ...nextPatch }));
    onGenerate(nextPatch);
  };

  const addManualWord = () => {
    if (!newWordInput.trim() || !newMeaningInput.trim()) return;
    setVocabWords((prev) => [
      {
        id: `voc_manual_${Date.now()}`,
        word: newWordInput.trim(),
        meaningAr: newMeaningInput.trim(),
        selected: true,
      },
      ...prev,
    ]);
    setNewWordInput('');
    setNewMeaningInput('');
  };

  return (
    <div className="space-y-6">
      {/* Quick Command Bar */}
      <section className="rounded-2xl border border-teal-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div className="flex items-center gap-2.5">
            <Zap className="w-5 h-5 text-teal-700 shrink-0" />
            <h2 className="text-xl font-bold text-slate-900">
              أمر سريع — نفّذ ما تطلبه في ثوانٍ
            </h2>
          </div>
          <div className="flex items-center gap-3 text-sm text-slate-600">
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={config.deepThinking}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, deepThinking: e.target.checked }))
                }
                className="w-4 h-4 accent-teal-700 rounded"
              />
              <span>تحليل أعمق (يأخذ وقتاً أطول قليلاً)</span>
            </label>
          </div>
        </div>

        <div className="flex flex-col md:flex-row gap-3">
          <input
            type="text"
            value={config.quickPrompt}
            onChange={(e) =>
              setConfig((prev) => ({ ...prev, quickPrompt: e.target.value }))
            }
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !isGenerating) {
                onGenerate();
              }
            }}
            placeholder="مثال: اعملي كويز 10 كلمات تسميع و10 اختياري وجملتين ترجمة على Unit 4..."
            className="flex-1 rounded-xl border border-slate-300 bg-slate-50/60 px-4 py-3 text-base text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none"
          />
          <button
            type="button"
            disabled={isGenerating}
            onClick={() => onGenerate()}
            className="inline-flex items-center justify-center gap-2.5 rounded-xl bg-teal-700 px-6 py-3 text-base font-bold text-white hover:bg-teal-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isGenerating ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                <span className="tabular-nums">
                  جاري التوليد ({elapsedSeconds.toFixed(1)} ث)
                </span>
              </>
            ) : (
              <>
                <Sparkles className="w-5 h-5" />
                <span>توليد فوري الآن</span>
              </>
            )}
          </button>
        </div>

        {isGenerating && (
          <div className="mt-3 flex items-center justify-between text-sm text-teal-800 bg-teal-50 border border-teal-200 rounded-xl px-4 py-2.5">
            <span>{streamStatusText || 'جاري كتابة الأسئلة والمفردات...'}</span>
            <span className="font-mono-num font-semibold">
              {elapsedSeconds.toFixed(1)} ثانية
            </span>
          </div>
        )}

        <div className="mt-4 flex flex-wrap gap-2">
          {QUICK_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              disabled={isGenerating}
              onClick={() => applyPreset(preset)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm font-medium text-slate-700 hover:border-teal-500 hover:bg-teal-50 hover:text-teal-900 transition-colors cursor-pointer"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </section>

      {/* Mode Selector */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <h3 className="text-lg font-bold text-slate-900 mb-3">1. نوع الورقة التعليمية</h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          {(Object.keys(MODE_LABELS) as ExamMode[]).map((modeKey) => {
            const active = config.mode === modeKey;
            return (
              <button
                key={modeKey}
                type="button"
                onClick={() => setConfig((prev) => ({ ...prev, mode: modeKey }))}
                className={`rounded-xl border px-3.5 py-3 text-base font-semibold transition-colors text-center cursor-pointer ${
                  active
                    ? 'border-teal-700 bg-teal-700 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {MODE_LABELS[modeKey]}
              </button>
            );
          })}
        </div>

        {config.weaknessTopics.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <div>
              <span className="font-bold">نقاط ضعف مستهدفة للعلاج: </span>
              <span>{config.weaknessTopics.join(' · ')}</span>
            </div>
            <button
              type="button"
              onClick={() => setConfig((prev) => ({ ...prev, weaknessTopics: [] }))}
              className="text-amber-800 underline hover:text-amber-950 cursor-pointer"
            >
              مسح
            </button>
          </div>
        )}
      </section>

      {/* Two-Column Main Configuration */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Right Column (RTL): Textbook Source & Vocab Extractor */}
        <div className="lg:col-span-5 space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-teal-700" />
                <h3 className="text-lg font-bold text-slate-900">
                  2. مصدر الدرس والكتب الكبيرة (500+ صفحة)
                </h3>
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                عنوان الوحدة أو موضوع الدرس المستهدف
              </label>
              <input
                type="text"
                value={config.topicOrUnit}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, topicOrUnit: e.target.value }))
                }
                placeholder="مثال: Unit 3 — The Future of Technology / قواعد الماضي التام"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            </div>

            {/* File Upload Buttons */}
            <div className="grid grid-cols-3 gap-2.5">
              <input
                ref={pdfInputRef}
                type="file"
                accept="application/pdf"
                onChange={handlePdfSelect}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => pdfInputRef.current?.click()}
                className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-semibold text-slate-700 hover:border-teal-500 hover:bg-teal-50 cursor-pointer"
              >
                <Upload className="w-4 h-4 text-teal-700" />
                <span>رفع PDF كبير</span>
              </button>

              <input
                ref={imageInputRef}
                type="file"
                accept="image/*"
                multiple
                onChange={handleImageUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => imageInputRef.current?.click()}
                className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-semibold text-slate-700 hover:border-teal-500 hover:bg-teal-50 cursor-pointer"
              >
                <ImageIcon className="w-4 h-4 text-teal-700" />
                <span>صور صفحات</span>
              </button>

              <input
                ref={txtInputRef}
                type="file"
                accept=".txt,.md"
                onChange={handleTxtUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => txtInputRef.current?.click()}
                className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-semibold text-slate-700 hover:border-teal-500 hover:bg-teal-50 cursor-pointer"
              >
                <FileText className="w-4 h-4 text-teal-700" />
                <span>ملف TXT</span>
              </button>
            </div>

            {/* PDF Page Range Controls */}
            {pendingPdfFile && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                <div className="flex items-center justify-between text-sm text-slate-700">
                  <span className="font-bold truncate max-w-[210px]">
                    {pendingPdfFile.name}
                  </span>
                  <span className="tabular-nums text-slate-600">
                    إجمالي الكتاب: {pdfTotalPages} صفحة
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-slate-600 mb-1">
                      من صفحة
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={pdfTotalPages || 9999}
                      value={fromPage}
                      onChange={(e) => setFromPage(Math.max(1, Number(e.target.value) || 1))}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-600 mb-1">
                      إلى صفحة
                    </label>
                    <input
                      type="number"
                      min={fromPage}
                      max={pdfTotalPages || 9999}
                      value={toPage}
                      onChange={(e) =>
                        setToPage(Math.max(fromPage, Number(e.target.value) || fromPage))
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base tabular-nums"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isExtractingPdf}
                  onClick={handleExtractPdfRange}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
                >
                  {isExtractingPdf ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Check className="w-4 h-4" />
                  )}
                  <span>استخراج النطاق المحدد الآن</span>
                </button>
              </div>
            )}

            {pdfProgress && (
              <p className="text-sm text-teal-800 bg-teal-50 border border-teal-200 rounded-lg px-3 py-2">
                {pdfProgress}
              </p>
            )}

            {/* Uploaded Image Previews */}
            {config.pageImages.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-sm text-slate-600">
                  <span>الصفحات المصورة المرفقة ({config.pageImages.length})</span>
                  <button
                    type="button"
                    onClick={() => setConfig((prev) => ({ ...prev, pageImages: [] }))}
                    className="text-rose-700 hover:underline cursor-pointer"
                  >
                    حذف الكل
                  </button>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {config.pageImages.map((img, i) => (
                    <div
                      key={i}
                      className="relative rounded-lg border border-slate-200 overflow-hidden aspect-[3/4] bg-slate-100"
                    >
                      <img
                        src={img.dataBase64}
                        alt={`صفحة ${img.pageNumber || i + 1}`}
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setConfig((prev) => ({
                            ...prev,
                            pageImages: prev.pageImages.filter((_, idx) => idx !== i),
                          }))
                        }
                        className="absolute top-1 left-1 rounded bg-slate-900/75 p-1 text-white hover:bg-rose-700 cursor-pointer"
                        title="حذف الصورة"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-sm font-semibold text-slate-700">
                  أو الصق نص الدرس مباشرة
                </label>
                {config.sourceText && (
                  <button
                    type="button"
                    onClick={() => setConfig((prev) => ({ ...prev, sourceText: '' }))}
                    className="text-sm text-slate-500 hover:text-rose-700 cursor-pointer"
                  >
                    مسح النص
                  </button>
                )}
              </div>
              <textarea
                rows={4}
                value={config.sourceText}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, sourceText: e.target.value }))
                }
                placeholder="الصق هنا فقرة من الكتاب أو الكلمات أو القاعدة..."
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            </div>
          </section>

          {/* Vocabulary Extractor */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-lg font-bold text-slate-900">
                بنك مفردات الدرس ({vocabWords.filter((v) => v.selected).length}/
                {vocabWords.length})
              </h3>
              <button
                type="button"
                disabled={isExtractingVocab}
                onClick={handleExtractVocab}
                className="inline-flex items-center gap-1.5 rounded-lg border border-teal-600 bg-teal-50 px-3.5 py-2 text-sm font-bold text-teal-800 hover:bg-teal-100 disabled:opacity-60 cursor-pointer"
              >
                {isExtractingVocab ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <RefreshCw className="w-4 h-4" />
                )}
                <span>استخراج الكلمات</span>
              </button>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={newWordInput}
                onChange={(e) => setNewWordInput(e.target.value)}
                placeholder="الكلمة بالإنجليزية"
                className="w-1/2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-latin"
                dir="ltr"
              />
              <input
                type="text"
                value={newMeaningInput}
                onChange={(e) => setNewMeaningInput(e.target.value)}
                placeholder="المعنى بالعربية"
                className="w-1/2 rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <button
                type="button"
                onClick={addManualWord}
                className="rounded-lg bg-slate-900 px-3 py-2 text-white hover:bg-slate-800 cursor-pointer shrink-0"
                title="إضافة كلمة"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            {vocabWords.length === 0 ? (
              <p className="text-sm text-slate-500 py-3 text-center">
                اضغط «استخراج الكلمات» لسحب أهم مفردات الوحدة تلقائياً قبل التوليد، أو اترك التوليد ينشئ الكلمات مباشرة.
              </p>
            ) : (
              <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl">
                {vocabWords.map((v) => (
                  <div
                    key={v.id}
                    className="flex items-center gap-2.5 px-3 py-2 text-sm bg-white hover:bg-slate-50"
                  >
                    <input
                      type="checkbox"
                      checked={v.selected}
                      onChange={() =>
                        setVocabWords((prev) =>
                          prev.map((item) =>
                            item.id === v.id
                              ? { ...item, selected: !item.selected }
                              : item
                          )
                        )
                      }
                      className="w-4 h-4 accent-teal-700 shrink-0"
                    />
                    <input
                      type="text"
                      value={v.word}
                      onChange={(e) =>
                        setVocabWords((prev) =>
                          prev.map((item) =>
                            item.id === v.id ? { ...item, word: e.target.value } : item
                          )
                        )
                      }
                      dir="ltr"
                      className="w-1/2 bg-transparent font-latin font-semibold text-slate-900 focus:outline-none focus:underline"
                    />
                    <input
                      type="text"
                      value={v.meaningAr}
                      onChange={(e) =>
                        setVocabWords((prev) =>
                          prev.map((item) =>
                            item.id === v.id
                              ? { ...item, meaningAr: e.target.value }
                              : item
                          )
                        )
                      }
                      className="w-1/2 bg-transparent text-slate-700 focus:outline-none focus:underline"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setVocabWords((prev) => prev.filter((item) => item.id !== v.id))
                      }
                      className="text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Left Column (RTL): Quiz Counts, Question Types, Difficulty & Teacher Branding */}
        <div className="lg:col-span-7 space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-5 h-5 text-teal-700" />
                <h3 className="text-lg font-bold text-slate-900">
                  3. مخصص كويز الحصة والكمية والدرجات
                </h3>
              </div>
              <div className="text-sm font-semibold text-slate-700 tabular-nums">
                الإجمالي: {config.dictationCount} تسميع + {effectiveQuestionsCount} سؤال · الدرجة الكلية:{' '}
                <span className="text-teal-700 font-bold">{estimatedScore}</span>
              </div>
            </div>

            {/* Core Counts Row */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <label className="block text-sm font-bold text-slate-800 mb-1.5">
                  عدد كلمات التسميع (جدول)
                </label>
                <input
                  type="number"
                  min={0}
                  max={40}
                  value={config.dictationCount}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      dictationCount: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-lg font-bold tabular-nums text-slate-900"
                />
                <select
                  value={config.dictationDirection}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      dictationDirection: e.target.value as 'ar_to_en' | 'en_to_ar',
                    }))
                  }
                  className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-700"
                >
                  <option value="ar_to_en">عربي ← يكتب الطالب إنجليزي</option>
                  <option value="en_to_ar">إنجليزي ← يكتب الطالب عربي</option>
                </select>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <label className="block text-sm font-bold text-slate-800 mb-1.5">
                  عدد الاختيار من متعدد (MCQ)
                </label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={config.mcqCount}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      mcqCount: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-lg font-bold tabular-nums text-slate-900"
                />
                <p className="mt-2 text-xs text-slate-500">
                  يشمل المفردات والقواعد والاختياري
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <label className="block text-sm font-bold text-slate-800 mb-1.5">
                  عدد جمل الترجمة المقالية
                </label>
                <input
                  type="number"
                  min={0}
                  max={20}
                  value={config.translationCount}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      translationCount: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-lg font-bold tabular-nums text-slate-900"
                />
                <p className="mt-2 text-xs text-slate-500">
                  بسطور كتابة جاهزة للطالب
                </p>
              </div>
            </div>

            {/* Difficulty Breakdown & Points */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div>
                <label className="block text-sm font-semibold text-emerald-800 mb-1">
                  أسئلة سهلة
                </label>
                <input
                  type="number"
                  min={0}
                  max={40}
                  value={config.easyCount}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      easyCount: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-base font-bold tabular-nums"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-amber-800 mb-1">
                  أسئلة متوسطة
                </label>
                <input
                  type="number"
                  min={0}
                  max={40}
                  value={config.mediumCount}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      mediumCount: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-base font-bold tabular-nums"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-rose-800 mb-1">
                  أسئلة صعبة
                </label>
                <input
                  type="number"
                  min={0}
                  max={40}
                  value={config.hardCount}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      hardCount: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-base font-bold tabular-nums"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  درجة الكلمة
                </label>
                <input
                  type="number"
                  min={0.5}
                  step={0.5}
                  max={10}
                  value={config.pointsPerDictation}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      pointsPerDictation: Math.max(0.5, Number(e.target.value) || 1),
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-base font-bold tabular-nums"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  درجة السؤال
                </label>
                <input
                  type="number"
                  min={0.5}
                  step={0.5}
                  max={20}
                  value={config.pointsPerQuestion}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      pointsPerQuestion: Math.max(0.5, Number(e.target.value) || 1),
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-base font-bold tabular-nums"
                />
              </div>
            </div>

            {/* Question Types Multi-Select */}
            <div>
              <label className="block text-sm font-bold text-slate-800 mb-2">
                أنواع الأسئلة المطلوبة (اختر واحداً أو أكثر)
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {ALL_QUESTION_TYPES.map((qt) => {
                  const checked = config.questionTypes.includes(qt);
                  return (
                    <label
                      key={qt}
                      className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm cursor-pointer transition-colors ${
                        checked
                          ? 'border-teal-600 bg-teal-50 text-teal-950 font-semibold'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleQuestionType(qt)}
                        className="w-4 h-4 accent-teal-700 shrink-0"
                      />
                      <span className="truncate">{QUESTION_TYPE_LABELS[qt]}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Traps & Output Language */}
            <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-100">
              <label className="flex items-center gap-2.5 text-base font-semibold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.includeTraps}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, includeTraps: e.target.checked }))
                  }
                  className="w-4 h-4 accent-teal-700"
                />
                <span>أسئلة فخاخ شائعة وتفكير نقدي</span>
              </label>

              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-slate-700">لغة الورقة:</span>
                <select
                  value={config.outputLanguage}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      outputLanguage: e.target.value as OutputLanguage,
                    }))
                  }
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900"
                >
                  <option value="bilingual">ثنائي اللغة (إنجليزي + عربي)</option>
                  <option value="english">إنجليزي بالكامل</option>
                  <option value="arabic">عربي بالكامل</option>
                </select>
              </div>
            </div>
          </section>

          {/* Teacher Branding & Watermark */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  4. ترويسة المعلم والعلامة المائية
                </h3>
                <p className="text-sm text-slate-500 mt-0.5">
                  {branding.teacherName} · {branding.schoolOrCenter} · {branding.groupName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowBrandingPanel((v) => !v)}
                className="rounded-lg border border-slate-300 bg-slate-50 px-4 py-2 text-sm font-bold text-slate-800 hover:bg-slate-100 cursor-pointer"
              >
                {showBrandingPanel ? 'إخفاء البيانات' : 'تعديل الترويسة والشعار'}
              </button>
            </div>

            {showBrandingPanel && (
              <div className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">
                    اسم المعلم
                  </label>
                  <input
                    type="text"
                    value={branding.teacherName}
                    onChange={(e) =>
                      setBranding((prev) => ({ ...prev, teacherName: e.target.value }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-base"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">
                    اسم المدرسة أو السنتر
                  </label>
                  <input
                    type="text"
                    value={branding.schoolOrCenter}
                    onChange={(e) =>
                      setBranding((prev) => ({ ...prev, schoolOrCenter: e.target.value }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-base"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">
                    المجموعة / الشعبة
                  </label>
                  <input
                    type="text"
                    value={branding.groupName}
                    onChange={(e) =>
                      setBranding((prev) => ({ ...prev, groupName: e.target.value }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-base"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">
                    عنوان الاختبار
                  </label>
                  <input
                    type="text"
                    value={branding.examTitle}
                    onChange={(e) =>
                      setBranding((prev) => ({ ...prev, examTitle: e.target.value }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-base"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">
                    رقم التواصل / ملاحظة أسفل الترويسة
                  </label>
                  <input
                    type="text"
                    value={branding.phoneNote}
                    onChange={(e) =>
                      setBranding((prev) => ({ ...prev, phoneNote: e.target.value }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-base"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1">
                      التاريخ
                    </label>
                    <input
                      type="text"
                      value={branding.dateStr}
                      onChange={(e) =>
                        setBranding((prev) => ({ ...prev, dateStr: e.target.value }))
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-base"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1">
                      الزمن
                    </label>
                    <input
                      type="text"
                      value={branding.durationStr}
                      onChange={(e) =>
                        setBranding((prev) => ({ ...prev, durationStr: e.target.value }))
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-base"
                    />
                  </div>
                </div>

                <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-4 pt-2">
                  <div className="flex items-center gap-3">
                    <label className="flex items-center gap-2 text-sm font-semibold text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={branding.showWatermark}
                        onChange={(e) =>
                          setBranding((prev) => ({
                            ...prev,
                            showWatermark: e.target.checked,
                          }))
                        }
                        className="w-4 h-4 accent-teal-700"
                      />
                      <span>علامة مائية مائلة:</span>
                    </label>
                    <input
                      type="text"
                      value={branding.watermarkText}
                      onChange={(e) =>
                        setBranding((prev) => ({
                          ...prev,
                          watermarkText: e.target.value,
                        }))
                      }
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      ref={logoInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleLogoUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => logoInputRef.current?.click()}
                      className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      {branding.logoDataUrl ? 'تغيير الشعار' : 'رفع شعار المعلم/السنتر'}
                    </button>
                    {branding.logoDataUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setBranding((prev) => ({ ...prev, logoDataUrl: '' }))
                        }
                        className="text-sm text-rose-700 hover:underline cursor-pointer"
                      >
                        حذف الشعار
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Primary Generate Action Button + Manual Sheet Option */}
          <div className="flex flex-wrap items-center justify-end gap-3">
            {onCreateManual && (
              <button
                type="button"
                disabled={isGenerating}
                onClick={onCreateManual}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl border border-slate-300 bg-white px-6 py-4 text-base font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-60 transition-colors cursor-pointer"
              >
                <Plus className="w-5 h-5 text-teal-700" />
                <span>إعداد ورقة وإضافة أسئلة يدوياً</span>
              </button>
            )}
            <button
              type="button"
              disabled={isGenerating}
              onClick={() => onGenerate()}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-3 rounded-2xl bg-teal-700 px-8 py-4 text-lg font-bold text-white hover:bg-teal-800 disabled:opacity-60 transition-colors cursor-pointer"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="w-6 h-6 animate-spin" />
                  <span className="tabular-nums">
                    جاري الإعداد ({elapsedSeconds.toFixed(1)} ث)...
                  </span>
                </>
              ) : (
                <>
                  <Sparkles className="w-6 h-6" />
                  <span>إنشاء الورقة والانتقال لاستوديو الطباعة</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
