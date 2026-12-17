import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookmarkCheck,
  Check,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  Printer,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import type {
  DifficultyLevel,
  GeneratedAssessment,
  PrintFontSize,
  PrintTemplate,
  QuestionType,
  QuizQuestion,
} from '../types';
import {
  calculateTotalPoints,
  createAssessmentModelVariant,
  DIFFICULTY_LABELS,
  formatAssessmentAsPlainText,
  QUESTION_TYPE_LABELS,
} from '../utils/examHelpers';

interface PrintStudioProps {
  assessment: GeneratedAssessment | null;
  onUpdateAssessment: (updated: GeneratedAssessment) => void;
  onSaveToHistory: (assessment: GeneratedAssessment) => void;
  onGoToBuilder: () => void;
  onGoToInteractive: () => void;
  onCreateBlankAssessment?: () => void;
  sourceText: string;
  onError: (msg: string) => void;
}

const FONT_SIZE_CLASSES: Record<
  PrintFontSize,
  { body: string; title: string; stem: string; opt: string }
> = {
  md: {
    body: 'text-sm',
    title: 'text-lg',
    stem: 'text-base',
    opt: 'text-sm',
  },
  lg: {
    body: 'text-base',
    title: 'text-xl',
    stem: 'text-lg',
    opt: 'text-base',
  },
  xl: {
    body: 'text-lg',
    title: 'text-2xl',
    stem: 'text-xl',
    opt: 'text-lg',
  },
};

const CHOICE_LETTERS = ['A', 'B', 'C', 'D'];

const CHOICE_QUESTION_TYPES = new Set<QuestionType>([
  'mcq',
  'vocabulary_context',
  'definition',
  'synonym_antonym',
  'preposition_collocation',
]);

function createEmptyQuestionDraft(): QuizQuestion {
  return {
    id: `q_manual_${Date.now()}`,
    type: 'mcq',
    difficulty: 'medium',
    topic: 'عام',
    stem: '',
    options: ['', '', '', ''],
    correctAnswer: '',
    explanation: '',
    points: 1,
    isTrap: false,
    linesCount: 2,
  };
}

interface QuestionEditorCardProps {
  initial: QuizQuestion;
  submitLabel: string;
  onSave: (q: QuizQuestion) => void;
  onCancel: () => void;
}

function QuestionEditorCard({
  initial,
  submitLabel,
  onSave,
  onCancel,
}: QuestionEditorCardProps) {
  const [draft, setDraft] = useState<QuizQuestion>(() => ({
    ...initial,
    options:
      CHOICE_QUESTION_TYPES.has(initial.type)
        ? initial.options && initial.options.length >= 2
          ? [...initial.options]
          : ['', '', '', '']
        : initial.type === 'true_false'
          ? ['صواب (True)', 'خطأ (False)']
          : [],
  }));

  const isChoice = CHOICE_QUESTION_TYPES.has(draft.type);
  const isTrueFalse = draft.type === 'true_false';

  const handleTypeChange = (nextType: QuestionType) => {
    setDraft((prev) => {
      if (CHOICE_QUESTION_TYPES.has(nextType)) {
        const opts =
          prev.options && prev.options.length >= 2
            ? prev.options
            : ['', '', '', ''];
        return {
          ...prev,
          type: nextType,
          options: opts,
          correctAnswer: opts.includes(prev.correctAnswer)
            ? prev.correctAnswer
            : opts[0] || '',
        };
      }
      if (nextType === 'true_false') {
        const tfOpts = ['صواب (True)', 'خطأ (False)'];
        return {
          ...prev,
          type: nextType,
          options: tfOpts,
          correctAnswer: tfOpts.includes(prev.correctAnswer)
            ? prev.correctAnswer
            : tfOpts[0],
        };
      }
      return {
        ...prev,
        type: nextType,
        options: [],
        linesCount: prev.linesCount || (nextType === 'writing_prompt' ? 5 : 2),
      };
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.stem.trim()) return;

    let cleanOptions: string[] | undefined = undefined;
    let cleanCorrect = draft.correctAnswer.trim();

    if (isChoice) {
      cleanOptions = (draft.options || [])
        .map((o) => o.trim())
        .filter(Boolean);
      if (cleanOptions.length > 0 && !cleanOptions.includes(cleanCorrect)) {
        cleanCorrect = cleanOptions[0];
      }
    } else if (isTrueFalse) {
      cleanOptions = ['صواب (True)', 'خطأ (False)'];
      if (!cleanOptions.includes(cleanCorrect)) {
        cleanCorrect = cleanOptions[0];
      }
    }

    onSave({
      ...draft,
      stem: draft.stem.trim(),
      topic: draft.topic.trim() || 'عام',
      options: cleanOptions,
      correctAnswer: cleanCorrect || 'انظر نموذج الإجابة',
      explanation: draft.explanation.trim(),
      points: Math.max(0.5, Number(draft.points) || 1),
      linesCount:
        !isChoice && !isTrueFalse
          ? Math.max(1, Number(draft.linesCount) || 2)
          : undefined,
    });
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="no-print rounded-xl border-2 border-teal-600 bg-teal-50/40 p-4 sm:p-5 space-y-4"
    >
      <div className="flex items-center justify-between gap-2">
        <h4 className="font-display font-bold text-lg text-teal-950">
          {submitLabel}
        </h4>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg p-1 text-slate-500 hover:bg-slate-200 hover:text-slate-900 cursor-pointer"
          aria-label="إغلاق"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">
            نوع السؤال
          </label>
          <select
            value={draft.type}
            onChange={(e) => handleTypeChange(e.target.value as QuestionType)}
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm font-semibold"
          >
            {(Object.keys(QUESTION_TYPE_LABELS) as QuestionType[]).map((qt) => (
              <option key={qt} value={qt}>
                {QUESTION_TYPE_LABELS[qt]}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">
            مستوى الصعوبة
          </label>
          <select
            value={draft.difficulty}
            onChange={(e) =>
              setDraft((prev) => ({
                ...prev,
                difficulty: e.target.value as DifficultyLevel,
              }))
            }
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm font-semibold"
          >
            <option value="easy">سهل</option>
            <option value="medium">متوسط</option>
            <option value="hard">صعب</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">
            الموضوع / القاعدة
          </label>
          <input
            type="text"
            value={draft.topic}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, topic: e.target.value }))
            }
            placeholder="مثال: المضارع التام"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">
            الدرجة
          </label>
          <input
            type="number"
            min={0.5}
            step={0.5}
            value={draft.points}
            onChange={(e) =>
              setDraft((prev) => ({
                ...prev,
                points: Math.max(0.5, Number(e.target.value) || 1),
              }))
            }
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-bold tabular-nums"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-bold text-slate-700 mb-1">
          نص السؤال
        </label>
        <textarea
          rows={2}
          required
          value={draft.stem}
          onChange={(e) =>
            setDraft((prev) => ({ ...prev, stem: e.target.value }))
          }
          placeholder="اكتب نص السؤال هنا..."
          className="w-full rounded-lg border border-slate-300 bg-white p-3 text-base font-semibold text-slate-900 focus:border-teal-600 focus:outline-none"
        />
      </div>

      {isChoice && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-slate-700">
              الاختيارات (حدد الدائرة بجانب الإجابة الصحيحة)
            </label>
            {(draft.options?.length || 0) < 5 && (
              <button
                type="button"
                onClick={() =>
                  setDraft((prev) => ({
                    ...prev,
                    options: [...(prev.options || []), ''],
                  }))
                }
                className="text-xs font-bold text-teal-800 hover:underline cursor-pointer"
              >
                + إضافة خيار
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {(draft.options || []).map((opt, idx) => {
              const isSelected =
                opt.trim() !== '' && draft.correctAnswer === opt;
              return (
                <div
                  key={idx}
                  className={`flex items-center gap-2 rounded-lg border px-3 py-2 bg-white ${
                    isSelected ? 'border-teal-600 ring-1 ring-teal-500' : 'border-slate-300'
                  }`}
                >
                  <input
                    type="radio"
                    name={`correct_${draft.id}`}
                    checked={isSelected}
                    onChange={() =>
                      setDraft((prev) => ({
                        ...prev,
                        correctAnswer: opt,
                      }))
                    }
                    className="w-4 h-4 accent-teal-700 shrink-0 cursor-pointer"
                    title="تحديد كإجابة صحيحة"
                  />
                  <span className="font-mono-num font-bold text-xs text-slate-500 shrink-0">
                    {CHOICE_LETTERS[idx] || idx + 1}.
                  </span>
                  <input
                    type="text"
                    value={opt}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDraft((prev) => {
                        const nextOpts = [...(prev.options || [])];
                        const oldVal = nextOpts[idx];
                        nextOpts[idx] = val;
                        return {
                          ...prev,
                          options: nextOpts,
                          correctAnswer:
                            prev.correctAnswer === oldVal
                              ? val
                              : prev.correctAnswer,
                        };
                      });
                    }}
                    placeholder={`الاختيار ${idx + 1}`}
                    className="flex-1 text-sm text-slate-900 focus:outline-none"
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}

      {isTrueFalse && (
        <div className="flex items-center gap-4">
          <span className="text-xs font-bold text-slate-700">الإجابة الصحيحة:</span>
          {['صواب (True)', 'خطأ (False)'].map((tf) => (
            <label key={tf} className="flex items-center gap-1.5 text-sm font-semibold cursor-pointer">
              <input
                type="radio"
                name={`tf_${draft.id}`}
                checked={draft.correctAnswer === tf}
                onChange={() =>
                  setDraft((prev) => ({ ...prev, correctAnswer: tf }))
                }
                className="w-4 h-4 accent-teal-700"
              />
              <span>{tf}</span>
            </label>
          ))}
        </div>
      )}

      {!isChoice && !isTrueFalse && (
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div className="sm:col-span-3">
            <label className="block text-xs font-bold text-slate-700 mb-1">
              الإجابة النموذجية
            </label>
            <input
              type="text"
              value={draft.correctAnswer}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, correctAnswer: e.target.value }))
              }
              placeholder="اكتب الإجابة الصحيحة أو الترجمة النموذجية..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              سطور الكتابة في الطباعة
            </label>
            <input
              type="number"
              min={1}
              max={12}
              value={draft.linesCount || 2}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  linesCount: Math.max(1, Number(e.target.value) || 2),
                }))
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums"
            />
          </div>
        </div>
      )}

      <div>
        <label className="block text-xs font-bold text-slate-700 mb-1">
          التفسير / التعليل في نموذج الإجابة (اختياري)
        </label>
        <input
          type="text"
          value={draft.explanation}
          onChange={(e) =>
            setDraft((prev) => ({ ...prev, explanation: e.target.value }))
          }
          placeholder="سبب اختيار الإجابة الصحيحة..."
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        />
      </div>

      <div className="flex items-center justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          إلغاء
        </button>
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-5 py-2 text-sm font-bold text-white hover:bg-teal-800 cursor-pointer"
        >
          <Check className="w-4 h-4" />
          <span>حفظ السؤال</span>
        </button>
      </div>
    </form>
  );
}

export default function PrintStudio({
  assessment,
  onUpdateAssessment,
  onSaveToHistory,
  onGoToBuilder,
  onGoToInteractive,
  onCreateBlankAssessment,
  sourceText,
  onError,
}: PrintStudioProps) {
  const [template, setTemplate] = useState<PrintTemplate>('formal_a4');
  const [fontSize, setFontSize] = useState<PrintFontSize>('lg');
  const [activeModel, setActiveModel] = useState<'أ' | 'ب' | 'ج' | 'all'>('أ');
  const [showAnswerKey, setShowAnswerKey] = useState(true);
  const [showBubbleSheet, setShowBubbleSheet] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null);
  const [isAddingQuestion, setIsAddingQuestion] = useState(false);
  const [isAddingDictation, setIsAddingDictation] = useState(false);
  const [newDicPrompt, setNewDicPrompt] = useState('');
  const [newDicExpected, setNewDicExpected] = useState('');
  const [regeneratingId, setRegeneratingId] = useState<string | null>(null);
  const [copiedText, setCopiedText] = useState(false);
  const [savedToast, setSavedToast] = useState(false);

  if (!assessment) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center space-y-4">
        <h2 className="text-2xl font-bold text-slate-900">
          لا توجد ورقة اختبار مفتوحة حالياً
        </h2>
        <p className="text-base text-slate-600 max-w-xl mx-auto">
          أنشئ كويزاً جديداً بالذكاء الاصطناعي من «منشئ الاختبارات»، أو ابدأ ورقة فارغة وأضف الأسئلة يدوياً بنفسك.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onGoToBuilder}
            className="rounded-xl bg-teal-700 px-6 py-3 text-base font-bold text-white hover:bg-teal-800 cursor-pointer"
          >
            الذهاب إلى منشئ الاختبارات
          </button>
          {onCreateBlankAssessment && (
            <button
              type="button"
              onClick={() => {
                onCreateBlankAssessment();
                setIsAddingQuestion(true);
              }}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-6 py-3 text-base font-bold text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              <Plus className="w-5 h-5 text-teal-700" />
              <span>إنشاء ورقة وإضافة أسئلة يدوياً</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  const totalPoints = calculateTotalPoints(assessment);
  const fontClasses = FONT_SIZE_CLASSES[fontSize];
  const modelsToRender: Array<'أ' | 'ب' | 'ج'> =
    activeModel === 'all' ? ['أ', 'ب', 'ج'] : [activeModel];

  const handlePrint = () => {
    window.print();
  };

  const handleCopyText = async () => {
    const variant = createAssessmentModelVariant(
      assessment,
      activeModel === 'all' ? 'أ' : activeModel
    );
    const plain = formatAssessmentAsPlainText(
      variant,
      showAnswerKey,
      activeModel === 'all' ? 'أ' : activeModel
    );
    await navigator.clipboard.writeText(plain);
    setCopiedText(true);
    setTimeout(() => setCopiedText(false), 2200);
  };

  const handleSave = () => {
    onSaveToHistory({ ...assessment, totalPoints });
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 2200);
  };

  const handleRegenerateQuestion = async (q: QuizQuestion) => {
    setRegeneratingId(q.id);
    try {
      const res = await fetch('/api/regenerate-question', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentQuestion: q,
          topicSummary: assessment.topicSummary,
          outputLanguage: assessment.outputLanguage,
          sourceText,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'تعذر تغيير السؤال');
      const nextQuestions = assessment.questions.map((item) =>
        item.id === q.id ? { ...data.question, id: q.id } : item
      );
      onUpdateAssessment({
        ...assessment,
        questions: nextQuestions,
      });
    } catch (err) {
      onError(err instanceof Error ? err.message : 'تعذر تغيير السؤال');
    } finally {
      setRegeneratingId(null);
    }
  };

  const moveQuestion = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= assessment.questions.length) return;
    const copy = [...assessment.questions];
    [copy[index], copy[target]] = [copy[target], copy[index]];
    onUpdateAssessment({ ...assessment, questions: copy });
  };

  const deleteQuestion = (id: string) => {
    onUpdateAssessment({
      ...assessment,
      questions: assessment.questions.filter((q) => q.id !== id),
    });
  };

  const updateQuestionField = (
    id: string,
    patch: Partial<QuizQuestion>
  ) => {
    onUpdateAssessment({
      ...assessment,
      questions: assessment.questions.map((q) =>
        q.id === id ? { ...q, ...patch } : q
      ),
    });
  };

  const handleSaveEditedQuestion = (updatedQ: QuizQuestion) => {
    onUpdateAssessment({
      ...assessment,
      questions: assessment.questions.map((q) =>
        q.id === updatedQ.id ? updatedQ : q
      ),
    });
    setEditingQuestionId(null);
  };

  const handleAddManualQuestion = (newQ: QuizQuestion) => {
    onUpdateAssessment({
      ...assessment,
      questions: [...assessment.questions, newQ],
    });
    setIsAddingQuestion(false);
  };

  const updateDictationField = (
    id: string,
    field: 'prompt' | 'expectedAnswer' | 'points',
    value: string | number
  ) => {
    onUpdateAssessment({
      ...assessment,
      dictationWords: assessment.dictationWords.map((d) =>
        d.id === id ? { ...d, [field]: value } : d
      ),
    });
  };

  const handleAddManualDictation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDicPrompt.trim() || !newDicExpected.trim()) return;
    onUpdateAssessment({
      ...assessment,
      dictationWords: [
        ...assessment.dictationWords,
        {
          id: `dic_manual_${Date.now()}`,
          prompt: newDicPrompt.trim(),
          expectedAnswer: newDicExpected.trim(),
          points: 1,
        },
      ],
    });
    setNewDicPrompt('');
    setNewDicExpected('');
    setIsAddingDictation(false);
  };

  const deleteDictationItem = (id: string) => {
    onUpdateAssessment({
      ...assessment,
      dictationWords: assessment.dictationWords.filter((d) => d.id !== id),
    });
  };

  const renderPaper = (modelLabel: 'أ' | 'ب' | 'ج', isSubsequentModel: boolean) => {
    const variant = createAssessmentModelVariant(assessment, modelLabel);
    const { branding } = variant;
    const isCompact = template === 'compact_a5';
    const isTwoCol = template === 'economy_two_col';
    const mcqItems = variant.questions.filter(
      (q) => q.options && q.options.length >= 2
    );

    return (
      <div
        key={modelLabel}
        className={`relative bg-white border border-slate-300 rounded-xl shadow-sm mx-auto print-sheet overflow-hidden ${
          isCompact ? 'max-w-[720px] p-5 sm:p-6' : 'max-w-[920px] p-6 sm:p-8'
        } ${isSubsequentModel ? 'mt-8 print-break-before' : ''}`}
      >
        {/* Optional Diagonal Watermark inside Printable Sheet */}
        {branding.showWatermark && branding.watermarkText && (
          <div
            aria-hidden="true"
            className="pointer-events-none select-none absolute inset-0 flex items-center justify-center overflow-hidden z-0"
          >
            <div className="-rotate-30 text-slate-900/[0.045] font-display font-extrabold text-5xl sm:text-6xl whitespace-nowrap">
              {branding.watermarkText}
            </div>
          </div>
        )}

        <div className="relative z-10 space-y-5">
          {/* Paper Header */}
          {isCompact ? (
            <header className="border-b-2 border-slate-900 pb-3 space-y-2.5">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  {branding.logoDataUrl && (
                    <img
                      src={branding.logoDataUrl}
                      alt="شعار المعلم"
                      className="w-11 h-11 object-contain rounded"
                    />
                  )}
                  <div>
                    <div className="font-display font-bold text-lg text-slate-900">
                      {branding.teacherName}
                      {branding.schoolOrCenter ? ` — ${branding.schoolOrCenter}` : ''}
                    </div>
                    <div className="text-sm text-slate-600">
                      {branding.examTitle || variant.title} · نموذج ({modelLabel})
                    </div>
                  </div>
                </div>
                <div className="text-left text-sm text-slate-700 tabular-nums">
                  <div>التاريخ: {branding.dateStr}</div>
                  <div>الزمن: {branding.durationStr}</div>
                </div>
              </div>

              {/* Single-line Student Header for A5 / Quick Quiz */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-300 bg-slate-50/70 px-3 py-2 text-sm font-semibold text-slate-800">
                <span>الاسم: ........................................</span>
                <span>المجموعة: {branding.groupName || '................'}</span>
                <span className="tabular-nums">الدرجة: ...... / {totalPoints}</span>
              </div>
            </header>
          ) : (
            <header className="border-2 border-slate-900 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-base font-bold text-slate-900">
                    {branding.schoolOrCenter || 'المؤسسة التعليمية'}
                  </div>
                  <div className="text-lg font-extrabold text-teal-800">
                    {branding.teacherName}
                  </div>
                  {branding.phoneNote && (
                    <div className="text-xs text-slate-600">{branding.phoneNote}</div>
                  )}
                </div>

                <div className="text-center space-y-1">
                  <h1 className={`font-display font-extrabold text-slate-950 ${fontClasses.title}`}>
                    {branding.examTitle || variant.title}
                  </h1>
                  <div className="text-sm font-bold text-slate-700">
                    نموذج ({modelLabel}) · {variant.topicSummary}
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="text-left text-sm text-slate-700 space-y-0.5 tabular-nums">
                    <div>التاريخ: {branding.dateStr}</div>
                    <div>الزمن: {branding.durationStr}</div>
                    <div className="font-bold text-slate-900">
                      الدرجة الكلية: {totalPoints}
                    </div>
                  </div>
                  {branding.logoDataUrl && (
                    <img
                      src={branding.logoDataUrl}
                      alt="شعار"
                      className="w-14 h-14 object-contain rounded"
                    />
                  )}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 border-t border-slate-300 pt-2.5 text-sm font-semibold text-slate-800">
                <div>اسم الطالب: .................................</div>
                <div>المجموعة: {branding.groupName || '..................'}</div>
                <div className="text-left tabular-nums">الدرجة المستحقة: ....... / {totalPoints}</div>
              </div>
            </header>
          )}

          {/* Section 1: Vocabulary Dictation Table */}
          {(variant.dictationWords.length > 0 || (activeModel === 'أ' && isAddingDictation)) && (
            <section className="print-avoid-break space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-300 pb-1.5">
                <h2 className={`font-display font-bold text-slate-900 ${fontClasses.title}`}>
                  أولاً: تسميع المفردات ({variant.dictationWords.length} كلمات)
                </h2>
                <div className="flex items-center gap-3">
                  {activeModel === 'أ' && (
                    <button
                      type="button"
                      onClick={() => setIsAddingDictation((v) => !v)}
                      className="no-print inline-flex items-center gap-1 rounded-md border border-teal-600 bg-teal-50 px-2.5 py-1 text-xs font-bold text-teal-900 hover:bg-teal-100 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>إضافة كلمة</span>
                    </button>
                  )}
                  <span className="text-sm font-semibold text-slate-600 tabular-nums">
                    ({variant.dictationWords.reduce((s, w) => s + (w.points || 1), 0)} درجة)
                  </span>
                </div>
              </div>

              {activeModel === 'أ' && isAddingDictation && (
                <form
                  onSubmit={handleAddManualDictation}
                  className="no-print flex flex-wrap items-center gap-2 rounded-xl border border-teal-500 bg-teal-50/40 p-3"
                >
                  <input
                    type="text"
                    required
                    value={newDicPrompt}
                    onChange={(e) => setNewDicPrompt(e.target.value)}
                    placeholder="الكلمة الظاهرة للطالب (عربي أو إنجليزي)"
                    className="flex-1 min-w-[180px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                  />
                  <input
                    type="text"
                    required
                    value={newDicExpected}
                    onChange={(e) => setNewDicExpected(e.target.value)}
                    placeholder="الإجابة المطلوبة"
                    className="flex-1 min-w-[180px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-latin"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-teal-700 px-4 py-1.5 text-sm font-bold text-white hover:bg-teal-800 cursor-pointer"
                  >
                    إضافة
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsAddingDictation(false)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-bold text-slate-700 cursor-pointer"
                  >
                    إلغاء
                  </button>
                </form>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {variant.dictationWords.map((item, idx) => (
                  <div
                    key={item.id}
                    className={`flex items-center justify-between gap-3 rounded-lg border border-slate-300 px-3 py-2 ${fontClasses.body}`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono-num font-bold text-slate-500 shrink-0">
                        {idx + 1}.
                      </span>
                      {isEditMode && activeModel === 'أ' ? (
                        <input
                          type="text"
                          value={item.prompt}
                          onChange={(e) =>
                            updateDictationField(item.id, 'prompt', e.target.value)
                          }
                          className="border-b border-teal-500 bg-teal-50/40 px-1 font-semibold text-slate-900 focus:outline-none w-36"
                        />
                      ) : (
                        <span className="font-semibold text-slate-900">
                          {item.prompt}
                        </span>
                      )}
                    </div>

                    <div className="flex-1 text-left border-b border-dashed border-slate-400 min-h-[24px] px-1 font-latin">
                      {isEditMode && activeModel === 'أ' ? (
                        <input
                          type="text"
                          value={item.expectedAnswer}
                          onChange={(e) =>
                            updateDictationField(
                              item.id,
                              'expectedAnswer',
                              e.target.value
                            )
                          }
                          dir="ltr"
                          className="w-full text-left bg-teal-50/40 px-1 text-slate-700 focus:outline-none"
                        />
                      ) : (
                        <span className="text-transparent select-none">...</span>
                      )}
                    </div>

                    {isEditMode && activeModel === 'أ' && (
                      <button
                        type="button"
                        onClick={() => deleteDictationItem(item.id)}
                        className="no-print text-rose-600 hover:text-rose-800 p-0.5 cursor-pointer shrink-0"
                        title="حذف الكلمة"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Section 2: Questions */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-300 pb-1.5">
              <h2 className={`font-display font-bold text-slate-900 ${fontClasses.title}`}>
                {variant.dictationWords.length > 0 ? 'ثانياً: الأسئلة' : 'الأسئلة'} (
                {variant.questions.length} سؤالاً)
              </h2>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    if (activeModel !== 'أ') setActiveModel('أ');
                    setIsAddingQuestion(true);
                  }}
                  className="no-print inline-flex items-center gap-1 rounded-md border border-teal-700 bg-teal-700 px-3 py-1 text-xs font-bold text-white hover:bg-teal-800 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>إضافة سؤال يدوي</span>
                </button>
                {variant.dictationWords.length === 0 && activeModel === 'أ' && !isAddingDictation && (
                  <button
                    type="button"
                    onClick={() => setIsAddingDictation(true)}
                    className="no-print inline-flex items-center gap-1 rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>إضافة كلمة تسميع</span>
                  </button>
                )}
                <span className="text-sm font-semibold text-slate-600 tabular-nums">
                  ({variant.questions.reduce((s, q) => s + (q.points || 1), 0)} درجة)
                </span>
              </div>
            </div>

            {/* Manual Add Question Card */}
            {activeModel === 'أ' && isAddingQuestion && (
              <QuestionEditorCard
                initial={createEmptyQuestionDraft()}
                submitLabel="إضافة سؤال جديد للورقة"
                onSave={handleAddManualQuestion}
                onCancel={() => setIsAddingQuestion(false)}
              />
            )}

            {variant.questions.length > 0 ? (
              <div className={isTwoCol ? 'print-two-col columns-1 md:columns-2 gap-6 space-y-4' : 'space-y-4'}>
                {variant.questions.map((q, idx) => {
                  const isLatinStem = /^[A-Za-z0-9"'(]/.test(q.stem.trim());
                  const hasChoices = q.options && q.options.length >= 2;
                  const originalIdx = assessment.questions.findIndex(
                    (orig) => orig.id === q.id
                  );

                  if (activeModel === 'أ' && editingQuestionId === q.id) {
                    return (
                      <QuestionEditorCard
                        key={q.id}
                        initial={q}
                        submitLabel={`تعديل السؤال رقم (${idx + 1})`}
                        onSave={handleSaveEditedQuestion}
                        onCancel={() => setEditingQuestionId(null)}
                      />
                    );
                  }

                  return (
                    <div
                      key={q.id}
                      className="print-avoid-break rounded-lg border border-slate-200/90 p-3.5 bg-white"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2.5 flex-1">
                          <span className="font-mono-num font-bold text-slate-700 pt-0.5 shrink-0">
                            {idx + 1})
                          </span>
                          <div className="flex-1 space-y-2">
                            {isEditMode && activeModel === 'أ' ? (
                              <textarea
                                rows={2}
                                value={q.stem}
                                onChange={(e) =>
                                  updateQuestionField(q.id, { stem: e.target.value })
                                }
                                dir={isLatinStem ? 'ltr' : 'rtl'}
                                className={`w-full rounded border border-teal-500 bg-teal-50/30 p-2 font-semibold text-slate-900 ${fontClasses.stem}`}
                              />
                            ) : (
                              <p
                                dir={isLatinStem ? 'ltr' : 'rtl'}
                                className={`font-semibold text-slate-900 leading-relaxed ${
                                  isLatinStem ? 'font-latin text-left' : ''
                                } ${fontClasses.stem}`}
                              >
                                {q.stem}
                              </p>
                            )}

                            {/* Options */}
                            {hasChoices && q.options && (
                              <div
                                dir={
                                  /^[A-Za-z0-9]/.test(q.options[0] || '')
                                    ? 'ltr'
                                    : 'rtl'
                                }
                                className={`grid ${
                                  isTwoCol ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-2 sm:grid-cols-4'
                                } gap-2 pt-1`}
                              >
                                {q.options.map((opt, oi) => (
                                  <div
                                    key={oi}
                                    className={`flex items-center gap-1.5 ${fontClasses.opt} text-slate-800`}
                                  >
                                    <span className="font-mono-num font-bold text-slate-600">
                                      {CHOICE_LETTERS[oi] || oi + 1}.
                                    </span>
                                    {isEditMode && activeModel === 'أ' ? (
                                      <input
                                        type="text"
                                        value={opt}
                                        onChange={(e) => {
                                          const nextOpts = [...(q.options || [])];
                                          const oldVal = nextOpts[oi];
                                          nextOpts[oi] = e.target.value;
                                          updateQuestionField(q.id, {
                                            options: nextOpts,
                                            correctAnswer:
                                              q.correctAnswer === oldVal
                                                ? e.target.value
                                                : q.correctAnswer,
                                          });
                                        }}
                                        className="w-full border-b border-teal-400 bg-teal-50/30 px-1"
                                      />
                                    ) : (
                                      <span>{opt}</span>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}

                            {/* Ruled Writing Lines for Open-Ended / Translation / Essay */}
                            {!hasChoices && (
                              <div className="space-y-4 pt-3">
                                {Array.from({ length: q.linesCount || 2 }).map((_, li) => (
                                  <div
                                    key={li}
                                    className="border-b border-dashed border-slate-400 h-5"
                                  />
                                ))}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-col items-end gap-1 shrink-0">
                          <span className="text-xs font-semibold text-slate-500 tabular-nums">
                            [{q.points} د]
                          </span>
                          {isEditMode && activeModel === 'أ' && (
                            <span className="text-[11px] text-slate-500">
                              {QUESTION_TYPE_LABELS[q.type]} · {DIFFICULTY_LABELS[q.difficulty]}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Inline Actions Bar (No Print) */}
                      <div className="no-print mt-3 pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                        <span>
                          {QUESTION_TYPE_LABELS[q.type]} · {DIFFICULTY_LABELS[q.difficulty]}
                          {q.isTrap ? ' · سؤال فخ' : ''}
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              if (activeModel !== 'أ') setActiveModel('أ');
                              setEditingQuestionId(q.id);
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-teal-300 bg-teal-50 px-2.5 py-1 font-bold text-teal-900 hover:bg-teal-100 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>تعديل السؤال</span>
                          </button>

                          {activeModel === 'أ' && (
                            <>
                              <button
                                type="button"
                                disabled={regeneratingId === q.id}
                                onClick={() => handleRegenerateQuestion(q)}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 font-semibold text-slate-700 hover:border-teal-500 hover:text-teal-800 cursor-pointer"
                              >
                                {regeneratingId === q.id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <RefreshCw className="w-3.5 h-3.5" />
                                )}
                                <span>تغيير بالذكاء الاصطناعي</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => moveQuestion(originalIdx, -1)}
                                disabled={originalIdx <= 0}
                                className="rounded-md border border-slate-200 p-1 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                                title="تحريك لأعلى"
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => moveQuestion(originalIdx, 1)}
                                disabled={originalIdx >= assessment.questions.length - 1}
                                className="rounded-md border border-slate-200 p-1 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                                title="تحريك لأسفل"
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteQuestion(q.id)}
                                className="rounded-md border border-slate-200 p-1 text-rose-600 hover:bg-rose-50 cursor-pointer"
                                title="حذف السؤال"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              !isAddingQuestion &&
              variant.dictationWords.length === 0 && (
                <div className="no-print rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center space-y-3">
                  <p className="text-base text-slate-700">
                    الورقة فارغة حالياً. اضغط «إضافة سؤال يدوي» لإضافة أول سؤال بنفسك أو ارجع لمنشئ الاختبارات.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      if (activeModel !== 'أ') setActiveModel('أ');
                      setIsAddingQuestion(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-teal-800 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>إضافة أول سؤال يدوياً</span>
                  </button>
                </div>
              )
            )}
          </section>

          {/* Optional Printable Bubble Sheet */}
          {showBubbleSheet && mcqItems.length > 0 && (
            <section className="print-avoid-break border-t-2 border-slate-800 pt-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-base text-slate-900">
                  ورقة التظليل السريع (Bubble Sheet) — نموذج ({modelLabel})
                </h3>
                <span className="text-xs text-slate-600">
                  ظلل الدائرة الصحيحة بالكامل بالقلم الجاف
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {mcqItems.map((q, idx) => (
                  <div
                    key={q.id}
                    className="flex items-center justify-between rounded border border-slate-300 px-2.5 py-1.5 text-sm"
                  >
                    <span className="font-mono-num font-bold text-slate-700">
                      {idx + 1}.
                    </span>
                    <div className="flex items-center gap-2" dir="ltr">
                      {CHOICE_LETTERS.slice(0, q.options?.length || 4).map((l) => (
                        <span
                          key={l}
                          className="inline-flex items-center justify-center w-6 h-6 rounded-full border border-slate-500 text-xs font-mono-num font-bold text-slate-700"
                        >
                          {l}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Toggleable / Separate Answer Key & Explanations */}
          {showAnswerKey && (
            <section className="print-break-before border-t-2 border-teal-700 pt-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-extrabold text-xl text-teal-900">
                  نموذج الإجابة والتفسير — نموذج ({modelLabel})
                </h2>
                <span className="text-sm font-semibold text-slate-600">
                  {branding.teacherName}
                </span>
              </div>

              {variant.dictationWords.length > 0 && (
                <div className="space-y-2">
                  <h4 className="font-bold text-base text-slate-800">
                    إجابات التسميع:
                  </h4>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-sm">
                    {variant.dictationWords.map((d, i) => (
                      <div
                        key={d.id}
                        className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5 flex items-center justify-between gap-2"
                      >
                        <span className="font-semibold text-slate-700">
                          {i + 1}. {d.prompt}
                        </span>
                        <span className="font-latin font-bold text-teal-800" dir="ltr">
                          {d.expectedAnswer}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {variant.questions.length > 0 && (
                <div className="space-y-2">
                  <h4 className="font-bold text-base text-slate-800">
                    إجابات الأسئلة والتعليل:
                  </h4>
                  <div className="space-y-2">
                    {variant.questions.map((q, idx) => {
                      const optIndex = q.options
                        ? q.options.indexOf(q.correctAnswer)
                        : -1;
                      const letter =
                        optIndex >= 0 ? CHOICE_LETTERS[optIndex] : '';

                      return (
                        <div
                          key={q.id}
                          className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm space-y-1"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-slate-900">
                              س{idx + 1}:{' '}
                              {letter ? (
                                <span className="text-teal-800 font-latin">
                                  ({letter}) {q.correctAnswer}
                                </span>
                              ) : (
                                <span className="text-teal-800">{q.correctAnswer}</span>
                              )}
                            </span>
                            {isEditMode && activeModel === 'أ' && (
                              <input
                                type="text"
                                value={q.correctAnswer}
                                onChange={(e) =>
                                  updateQuestionField(q.id, {
                                    correctAnswer: e.target.value,
                                  })
                                }
                                className="rounded border border-teal-400 bg-white px-2 py-0.5 text-xs"
                              />
                            )}
                          </div>
                          {q.explanation && (
                            <p className="text-slate-600">{q.explanation}</p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Studio Toolbar (Hidden when Printing) */}
      <div className="no-print rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ['compact_a5', 'ورقة كويز مدمجة (نصف صفحة / A5)'],
                ['formal_a4', 'تصميم رسمي فاخر (A4)'],
                ['economy_two_col', 'تصميم موفر للورق والحبر (عمودين)'],
              ] as Array<[PrintTemplate, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTemplate(key)}
                className={`rounded-lg border px-3.5 py-2 text-sm font-bold transition-colors cursor-pointer ${
                  template === key
                    ? 'border-teal-700 bg-teal-700 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (activeModel !== 'أ') setActiveModel('أ');
                setIsAddingQuestion(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-teal-700 bg-teal-50 px-3.5 py-2 text-sm font-bold text-teal-900 hover:bg-teal-100 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة سؤال يدوي</span>
            </button>
            <button
              type="button"
              onClick={onGoToInteractive}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-bold text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              تشغيل كاختبار تفاعلي
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-bold text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              {savedToast ? (
                <Check className="w-4 h-4 text-emerald-700" />
              ) : (
                <BookmarkCheck className="w-4 h-4 text-teal-700" />
              )}
              <span>{savedToast ? 'تم الحفظ' : 'حفظ في الأرشيف'}</span>
            </button>
            <button
              type="button"
              onClick={handleCopyText}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-bold text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              {copiedText ? (
                <Check className="w-4 h-4 text-emerald-700" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
              <span>{copiedText ? 'تم النسخ' : 'نسخ النص'}</span>
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-5 py-2 text-sm font-bold text-white hover:bg-teal-800 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>طباعة / PDF</span>
            </button>
          </div>
        </div>

        {/* Second Toolbar Row: Multi-Model, Font Size, Answer Key, Bubble Sheet, Inline Edit */}
        <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-bold text-slate-700">النماذج:</span>
            {(['أ', 'ب', 'ج', 'all'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setActiveModel(m)}
                className={`rounded-lg border px-3 py-1.5 text-sm font-bold cursor-pointer ${
                  activeModel === m
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {m === 'all' ? 'الثلاثة معاً (أ+ب+ج)' : `نموذج ${m}`}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-bold text-slate-700">حجم الخط:</span>
            {(
              [
                ['md', 'متوسط'],
                ['lg', 'كبير'],
                ['xl', 'كبير جداً'],
              ] as Array<[PrintFontSize, string]>
            ).map(([sz, label]) => (
              <button
                key={sz}
                type="button"
                onClick={() => setFontSize(sz)}
                className={`rounded-lg border px-3 py-1.5 text-sm font-bold cursor-pointer ${
                  fontSize === sz
                    ? 'border-teal-700 bg-teal-50 text-teal-900'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowAnswerKey((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-bold cursor-pointer ${
                showAnswerKey
                  ? 'border-teal-700 bg-teal-50 text-teal-900'
                  : 'border-slate-200 bg-white text-slate-700'
              }`}
            >
              {showAnswerKey ? (
                <Eye className="w-4 h-4" />
              ) : (
                <EyeOff className="w-4 h-4" />
              )}
              <span>نموذج الإجابة</span>
            </button>

            <button
              type="button"
              onClick={() => setShowBubbleSheet((v) => !v)}
              className={`rounded-lg border px-3 py-1.5 text-sm font-bold cursor-pointer ${
                showBubbleSheet
                  ? 'border-teal-700 bg-teal-50 text-teal-900'
                  : 'border-slate-200 bg-white text-slate-700'
              }`}
            >
              ورقة البابل شيت
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveModel('أ');
                setIsEditMode((v) => !v);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-bold cursor-pointer ${
                isEditMode
                  ? 'border-amber-600 bg-amber-50 text-amber-900'
                  : 'border-slate-200 bg-white text-slate-700'
              }`}
            >
              <Edit3 className="w-4 h-4" />
              <span>{isEditMode ? 'إنهاء التحرير السريع' : 'تحرير سريع للكل'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Printable Sheets */}
      <div>
        {modelsToRender.map((m, idx) => renderPaper(m, idx > 0))}
      </div>
    </div>
  );
}
