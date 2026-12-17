import { useEffect, useRef, useState } from 'react';
import { AlertCircle, X } from 'lucide-react';
import BuilderWorkspace, { type BuilderConfig } from './components/BuilderWorkspace';
import PrintStudio from './components/PrintStudio';
import InteractiveQuiz from './components/InteractiveQuiz';
import WeaknessAndHistory from './components/WeaknessAndHistory';
import type {
  GeneratedAssessment,
  GenerateRequestPayload,
  TeacherBranding,
  VocabWord,
  WeaknessLog,
} from './types';
import { calculateTotalPoints } from './utils/examHelpers';
import { extractPdfRange } from './utils/pdfExtractor';
import {
  deleteAssessmentFromHistory,
  deleteWeaknessLog,
  loadBranding,
  loadSavedAssessments,
  loadWeaknessLogs,
  saveAssessmentToHistory,
  saveBranding,
  saveWeaknessLog,
} from './utils/storage';

type ActiveTab = 'builder' | 'studio' | 'interactive' | 'tracker';

const INITIAL_CONFIG: BuilderConfig = {
  quickPrompt: '',
  mode: 'quick_quiz',
  topicOrUnit: '',
  sourceText: '',
  pageImages: [],
  outputLanguage: 'bilingual',
  dictationCount: 10,
  dictationDirection: 'ar_to_en',
  mcqCount: 10,
  translationCount: 2,
  questionTypes: ['mcq', 'vocabulary_context', 'translation_ar_en'],
  easyCount: 4,
  mediumCount: 5,
  hardCount: 3,
  includeTraps: true,
  pointsPerDictation: 1,
  pointsPerQuestion: 1,
  weaknessTopics: [],
  deepThinking: false,
};

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('builder');
  const [config, setConfig] = useState<BuilderConfig>(INITIAL_CONFIG);
  const [branding, setBranding] = useState<TeacherBranding>(() => loadBranding());
  const [vocabWords, setVocabWords] = useState<VocabWord[]>([]);

  const [pendingPdfFile, setPendingPdfFile] = useState<File | null>(null);
  const [pdfTotalPages, setPdfTotalPages] = useState(0);
  const [fromPage, setFromPage] = useState(1);
  const [toPage, setToPage] = useState(5);

  const [currentAssessment, setCurrentAssessment] =
    useState<GeneratedAssessment | null>(null);
  const [savedAssessments, setSavedAssessments] = useState<
    GeneratedAssessment[]
  >(() => loadSavedAssessments());
  const [weaknessLogs, setWeaknessLogs] = useState<WeaknessLog[]>(() =>
    loadWeaknessLogs()
  );

  const [isGenerating, setIsGenerating] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [streamStatusText, setStreamStatusText] = useState('');
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    saveBranding(branding);
  }, [branding]);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        window.clearInterval(timerRef.current);
      }
    };
  }, []);

  const startTimer = () => {
    setElapsedSeconds(0);
    const started = Date.now();
    if (timerRef.current) window.clearInterval(timerRef.current);
    timerRef.current = window.setInterval(() => {
      setElapsedSeconds((Date.now() - started) / 1000);
    }, 100);
  };

  const stopTimer = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const runGeneration = async (overrideConfig?: Partial<BuilderConfig>) => {
    const merged: BuilderConfig = { ...config, ...(overrideConfig || {}) };
    setErrorBanner(null);

    if (
      !merged.quickPrompt.trim() &&
      !merged.topicOrUnit.trim() &&
      !merged.sourceText.trim() &&
      merged.pageImages.length === 0 &&
      !pendingPdfFile &&
      merged.weaknessTopics.length === 0
    ) {
      setErrorBanner(
        'اكتب أمراً سريعاً أو موضوع الدرس، أو الصق نصاً أو ارفع ملف PDF / صوراً لبدء التوليد.'
      );
      return;
    }

    setIsGenerating(true);
    setStreamStatusText('جاري تحضير المحتوى والاتصال بالخادم...');
    startTimer();

    try {
      // Auto-extract PDF page range if user uploaded a PDF and clicked Generate directly
      let finalSourceText = merged.sourceText;
      let finalPageImages = merged.pageImages;

      if (
        pendingPdfFile &&
        !finalSourceText.trim() &&
        finalPageImages.length === 0
      ) {
        setStreamStatusText(
          `جاري استخراج صفحات الكتاب (${fromPage} إلى ${toPage})...`
        );
        const pdfRes = await extractPdfRange(pendingPdfFile, fromPage, toPage);
        finalSourceText = pdfRes.extractedText;
        if (pdfRes.usedOcrImages) {
          finalPageImages = pdfRes.pageImages;
        }
        setConfig((prev) => ({
          ...prev,
          sourceText: finalSourceText || prev.sourceText,
          pageImages: finalPageImages.length > 0 ? finalPageImages : prev.pageImages,
        }));
      }

      const payload: GenerateRequestPayload = {
        quickPrompt: merged.quickPrompt,
        mode: merged.mode,
        topicOrUnit: merged.topicOrUnit,
        sourceText: finalSourceText,
        pageImages: finalPageImages,
        outputLanguage: merged.outputLanguage,
        dictationCount: merged.dictationCount,
        dictationDirection: merged.dictationDirection,
        mcqCount: merged.mcqCount,
        translationCount: merged.translationCount,
        questionTypes: merged.questionTypes,
        easyCount: merged.easyCount,
        mediumCount: merged.mediumCount,
        hardCount: merged.hardCount,
        includeTraps: merged.includeTraps,
        pointsPerDictation: merged.pointsPerDictation,
        pointsPerQuestion: merged.pointsPerQuestion,
        selectedVocab: vocabWords.filter((v) => v.selected),
        weaknessTopics: merged.weaknessTopics,
        deepThinking: merged.deepThinking,
      };

      let generatedData: {
        title: string;
        topicSummary: string;
        questions: GeneratedAssessment['questions'];
        dictationWords: GeneratedAssessment['dictationWords'];
      } | null = null;

      // Primary path: SSE streaming with real-time progress
      try {
        const res = await fetch('/api/generate-stream', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

        if (!res.ok || !res.body) {
          throw new Error(`HTTP ${res.status}`);
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder('utf-8');
        let buffer = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const events = buffer.split('\n\n');
          buffer = events.pop() || '';

          for (const block of events) {
            const lines = block.split('\n');
            let evType = 'message';
            let dataStr = '';
            for (const line of lines) {
              if (line.startsWith('event:')) {
                evType = line.slice(6).trim();
              } else if (line.startsWith('data:')) {
                dataStr += line.slice(5).trim();
              }
            }
            if (!dataStr) continue;
            const parsed = JSON.parse(dataStr);

            if (evType === 'progress') {
              const cnt = parsed.count || 0;
              setStreamStatusText(
                cnt > 0
                  ? `جاري كتابة الأسئلة... تم تجهيز ${cnt} عنصر`
                  : 'جاري صياغة الأسئلة والمفردات...'
              );
            } else if (evType === 'done') {
              generatedData = parsed;
            } else if (evType === 'error') {
              throw new Error(parsed.message || 'فشل التوليد');
            }
          }
        }
      } catch (streamErr) {
        console.warn('Stream fallback triggered:', streamErr);
        setStreamStatusText('جاري إتمام التوليد عبر المسار المباشر...');
      }

      // Automatic non-streaming fallback if SSE did not yield complete data
      if (
        !generatedData ||
        (generatedData.questions.length === 0 &&
          generatedData.dictationWords.length === 0)
      ) {
        const fallbackRes = await fetch('/api/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const fallbackJson = await fallbackRes.json();
        if (!fallbackRes.ok) {
          throw new Error(fallbackJson.error || 'تعذر توليد الأسئلة.');
        }
        generatedData = fallbackJson;
      }

      if (
        !generatedData ||
        (generatedData.questions.length === 0 &&
          generatedData.dictationWords.length === 0)
      ) {
        throw new Error(
          'لم يرجع الذكاء الاصطناعي أسئلة كافية. تأكد من كتابة الموضوع أو رفع صفحات واضحة وأعد المحاولة.'
        );
      }

      const newAssessment: GeneratedAssessment = {
        id: `exam_${Date.now()}`,
        createdAt: new Date().toISOString(),
        mode: merged.mode,
        title: generatedData.title,
        topicSummary: generatedData.topicSummary,
        outputLanguage: merged.outputLanguage,
        dictationDirection: merged.dictationDirection,
        dictationWords: generatedData.dictationWords,
        questions: generatedData.questions,
        branding: {
          ...branding,
          examTitle: generatedData.title || branding.examTitle,
        },
        totalPoints: 0,
      };
      newAssessment.totalPoints = calculateTotalPoints(newAssessment);

      setCurrentAssessment(newAssessment);
      setSavedAssessments(saveAssessmentToHistory(newAssessment));
      setActiveTab('studio');
    } catch (err) {
      setErrorBanner(
        err instanceof Error
          ? err.message
          : 'حدث خطأ غير متوقع أثناء توليد الاختبار.'
      );
    } finally {
      stopTimer();
      setIsGenerating(false);
      setStreamStatusText('');
    }
  };

  const handleSaveAssessment = (assessment: GeneratedAssessment) => {
    setSavedAssessments(saveAssessmentToHistory(assessment));
  };

  const handleUpdateAssessment = (updated: GeneratedAssessment) => {
    const withPoints = {
      ...updated,
      totalPoints: calculateTotalPoints(updated),
    };
    setCurrentAssessment(withPoints);
    setSavedAssessments(saveAssessmentToHistory(withPoints));
  };

  const handleGenerateRemediation = (weakTopics: string[]) => {
    const patch: Partial<BuilderConfig> = {
      mode: 'remediation',
      weaknessTopics: weakTopics,
      quickPrompt: `ورقة علاجية مركزة لعلاج نقاط الضعف التالية: ${weakTopics.join('، ')}`,
      topicOrUnit: `ورقة علاجية: ${weakTopics.slice(0, 2).join(' و')}`,
      dictationCount: 6,
      mcqCount: 8,
      translationCount: 2,
      easyCount: 4,
      mediumCount: 4,
      hardCount: 2,
      questionTypes: ['mcq', 'error_correction', 'fill_blank', 'translation_ar_en'],
    };
    setConfig((prev) => ({ ...prev, ...patch }));
    setActiveTab('builder');
    runGeneration(patch);
  };

  const handleDuplicateAssessment = (item: GeneratedAssessment) => {
    const cloned: GeneratedAssessment = {
      ...item,
      id: `exam_${Date.now()}`,
      createdAt: new Date().toISOString(),
      title: `${item.title} (نسخة)`,
      branding: {
        ...item.branding,
        examTitle: `${item.branding.examTitle || item.title} (نسخة)`,
      },
    };
    setSavedAssessments(saveAssessmentToHistory(cloned));
    setCurrentAssessment(cloned);
    setActiveTab('studio');
  };

  const handleCreateBlankManualAssessment = () => {
    const manualSheet: GeneratedAssessment = {
      id: `exam_${Date.now()}`,
      createdAt: new Date().toISOString(),
      mode: config.mode,
      title: config.topicOrUnit.trim() || branding.examTitle || 'ورقة اختبار يدوية',
      topicSummary: config.topicOrUnit.trim() || 'إعداد يدوي بواسطة المعلم',
      outputLanguage: config.outputLanguage,
      dictationDirection: config.dictationDirection,
      dictationWords: [],
      questions: [],
      branding: {
        ...branding,
        examTitle:
          config.topicOrUnit.trim() || branding.examTitle || 'ورقة اختبار يدوية',
      },
      totalPoints: 0,
    };
    setCurrentAssessment(manualSheet);
    setSavedAssessments(saveAssessmentToHistory(manualSheet));
    setActiveTab('studio');
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F7F9] text-slate-900">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="no-print sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Title */}
          <button
            type="button"
            onClick={() => setActiveTab('builder')}
            className="font-display text-xl font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            مساعد المعلم الذكي
          </button>

          {/* Zone 2: 4 Clean Single-line Nav Links */}
          <nav className="hidden md:flex items-center gap-6 text-base font-semibold">
            {(
              [
                ['builder', 'منشئ الاختبارات'],
                ['studio', 'استوديو الطباعة'],
                ['interactive', 'الاختبار التفاعلي'],
                ['tracker', 'الضعف والأرشيف'],
              ] as Array<[ActiveTab, string]>
            ).map(([tabKey, label]) => (
              <button
                key={tabKey}
                type="button"
                onClick={() => setActiveTab(tabKey)}
                className={`py-5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === tabKey
                    ? 'border-teal-700 text-teal-800 font-bold'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="shrink-0">
            {activeTab === 'studio' && currentAssessment ? (
              <button
                type="button"
                onClick={() => window.print()}
                className="rounded-xl bg-teal-700 px-4 py-2 text-sm font-bold text-white hover:bg-teal-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                طباعة / تصدير PDF
              </button>
            ) : (
              <button
                type="button"
                disabled={isGenerating}
                onClick={() => {
                  if (activeTab !== 'builder') {
                    setActiveTab('builder');
                  } else {
                    runGeneration();
                  }
                }}
                className="rounded-xl bg-teal-700 px-4 py-2 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {activeTab === 'builder' ? 'إنشاء كويز الآن' : 'ورقة جديدة'}
              </button>
            )}
          </div>
        </div>

        {/* Mobile Tab Strip */}
        <div className="md:hidden border-t border-slate-100 px-3 py-2 flex items-center justify-between gap-1 overflow-x-auto">
          {(
            [
              ['builder', 'المنشئ'],
              ['studio', 'الطباعة'],
              ['interactive', 'التفاعلي'],
              ['tracker', 'الأرشيف'],
            ] as Array<[ActiveTab, string]>
          ).map(([tabKey, label]) => (
            <button
              key={tabKey}
              type="button"
              onClick={() => setActiveTab(tabKey)}
              className={`rounded-lg px-3 py-1.5 text-sm font-bold whitespace-nowrap shrink-0 ${
                activeTab === tabKey
                  ? 'bg-teal-700 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1380px] w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {errorBanner && (
          <div className="no-print mb-6 flex items-center justify-between gap-3 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-base text-rose-900">
            <div className="flex items-center gap-2.5">
              <AlertCircle className="w-5 h-5 text-rose-700 shrink-0" />
              <span>{errorBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorBanner(null)}
              className="text-rose-700 hover:text-rose-950 p-1 cursor-pointer"
              aria-label="إغلاق التنبيه"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        )}

        {activeTab === 'builder' && (
          <BuilderWorkspace
            config={config}
            setConfig={setConfig}
            branding={branding}
            setBranding={setBranding}
            vocabWords={vocabWords}
            setVocabWords={setVocabWords}
            pendingPdfFile={pendingPdfFile}
            setPendingPdfFile={setPendingPdfFile}
            pdfTotalPages={pdfTotalPages}
            setPdfTotalPages={setPdfTotalPages}
            fromPage={fromPage}
            setFromPage={setFromPage}
            toPage={toPage}
            setToPage={setToPage}
            isGenerating={isGenerating}
            elapsedSeconds={elapsedSeconds}
            streamStatusText={streamStatusText}
            onGenerate={runGeneration}
            onCreateManual={handleCreateBlankManualAssessment}
            onError={(msg) => setErrorBanner(msg)}
          />
        )}

        {activeTab === 'studio' && (
          <PrintStudio
            assessment={currentAssessment}
            onUpdateAssessment={handleUpdateAssessment}
            onSaveToHistory={handleSaveAssessment}
            onGoToBuilder={() => setActiveTab('builder')}
            onGoToInteractive={() => setActiveTab('interactive')}
            onCreateBlankAssessment={handleCreateBlankManualAssessment}
            sourceText={config.sourceText}
            onError={(msg) => setErrorBanner(msg)}
          />
        )}

        {activeTab === 'interactive' && (
          <InteractiveQuiz
            assessment={currentAssessment}
            onLogWeakness={(log) => setWeaknessLogs(saveWeaknessLog(log))}
            onGenerateRemediation={handleGenerateRemediation}
            onGoToBuilder={() => setActiveTab('builder')}
          />
        )}

        {activeTab === 'tracker' && (
          <WeaknessAndHistory
            weaknessLogs={weaknessLogs}
            onAddWeaknessLog={(log) => setWeaknessLogs(saveWeaknessLog(log))}
            onDeleteWeaknessLog={(id) =>
              setWeaknessLogs(deleteWeaknessLog(id))
            }
            onGenerateRemediation={handleGenerateRemediation}
            savedAssessments={savedAssessments}
            onOpenAssessment={(item) => {
              setCurrentAssessment(item);
              setActiveTab('studio');
            }}
            onDuplicateAssessment={handleDuplicateAssessment}
            onRunInteractive={(item) => {
              setCurrentAssessment(item);
              setActiveTab('interactive');
            }}
            onDeleteAssessment={(id) =>
              setSavedAssessments(deleteAssessmentFromHistory(id))
            }
          />
        )}
      </main>
    </div>
  );
}
