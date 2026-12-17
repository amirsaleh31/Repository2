import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  RotateCcw,
  Sparkles,
  XCircle,
} from 'lucide-react';
import type { GeneratedAssessment, WeaknessLog } from '../types';
import { calculateTotalPoints, QUESTION_TYPE_LABELS } from '../utils/examHelpers';

interface InteractiveQuizProps {
  assessment: GeneratedAssessment | null;
  onLogWeakness: (log: WeaknessLog) => void;
  onGenerateRemediation: (weakTopics: string[]) => void;
  onGoToBuilder: () => void;
}

function normalizeText(val: string): string {
  return val
    .trim()
    .toLowerCase()
    .replace(/[.,!?;:"'،؟]/g, '')
    .replace(/\s+/g, ' ');
}

export default function InteractiveQuiz({
  assessment,
  onLogWeakness,
  onGenerateRemediation,
  onGoToBuilder,
}: InteractiveQuizProps) {
  const [studentName, setStudentName] = useState('');
  const [dictationAnswers, setDictationAnswers] = useState<Record<string, string>>({});
  const [questionAnswers, setQuestionAnswers] = useState<Record<string, string>>({});
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [loggedDone, setLoggedDone] = useState(false);

  if (!assessment) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center space-y-4">
        <h2 className="text-2xl font-bold text-slate-900">
          لا يوجد اختبار متاح للتشغيل التفاعلي
        </h2>
        <p className="text-base text-slate-600">
          أنشئ كويزاً أو امتحاناً أولاً ثم شغّله هنا للتصحيح التلقائي الفوري.
        </p>
        <button
          type="button"
          onClick={onGoToBuilder}
          className="rounded-xl bg-teal-700 px-6 py-3 text-base font-bold text-white hover:bg-teal-800 cursor-pointer"
        >
          الذهاب إلى منشئ الاختبارات
        </button>
      </div>
    );
  }

  const totalPoints = calculateTotalPoints(assessment);

  const checkDictationCorrect = (id: string, expected: string) => {
    const userAns = normalizeText(dictationAnswers[id] || '');
    const exp = normalizeText(expected);
    return userAns.length > 0 && userAns === exp;
  };

  const checkQuestionCorrect = (id: string, correctAnswer: string) => {
    const userAns = normalizeText(questionAnswers[id] || '');
    const exp = normalizeText(correctAnswer);
    return userAns.length > 0 && userAns === exp;
  };

  const earnedDictationPoints = assessment.dictationWords.reduce(
    (sum, d) =>
      sum + (checkDictationCorrect(d.id, d.expectedAnswer) ? d.points || 1 : 0),
    0
  );

  const earnedQuestionPoints = assessment.questions.reduce(
    (sum, q) =>
      sum + (checkQuestionCorrect(q.id, q.correctAnswer) ? q.points || 1 : 0),
    0
  );

  const totalEarned = earnedDictationPoints + earnedQuestionPoints;

  const missedTopics = Array.from(
    new Set(
      assessment.questions
        .filter((q) => !checkQuestionCorrect(q.id, q.correctAnswer))
        .map((q) => q.topic || QUESTION_TYPE_LABELS[q.type])
        .filter(Boolean)
    )
  );

  const missedSummaries = assessment.questions
    .filter((q) => !checkQuestionCorrect(q.id, q.correctAnswer))
    .map((q) => q.stem.slice(0, 80));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitted(true);
    setLoggedDone(false);
  };

  const handleReset = () => {
    setDictationAnswers({});
    setQuestionAnswers({});
    setIsSubmitted(false);
    setLoggedDone(false);
  };

  const handleSaveWeakness = () => {
    const finalTopics =
      missedTopics.length > 0
        ? missedTopics
        : earnedDictationPoints <
            assessment.dictationWords.reduce((s, w) => s + (w.points || 1), 0)
          ? ['تسميع المفردات والهجاء']
          : [];

    onLogWeakness({
      id: `weak_${Date.now()}`,
      createdAt: new Date().toISOString(),
      studentOrGroup:
        studentName.trim() || assessment.branding.groupName || 'طالب تجريبي',
      assessmentTitle: assessment.branding.examTitle || assessment.title,
      score: totalEarned,
      maxScore: totalPoints,
      missedTopics: finalTopics,
      missedQuestionSummaries: missedSummaries,
    });
    setLoggedDone(true);
  };

  return (
    <form onSubmit={handleSubmit} className="max-w-4xl mx-auto space-y-6">
      {/* Header & Student Info */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">
              {assessment.branding.examTitle || assessment.title}
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              {assessment.branding.teacherName} · {assessment.topicSummary} · الدرجة الكلية:{' '}
              <span className="font-bold tabular-nums">{totalPoints}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>إعادة المحاولة</span>
          </button>
        </div>

        <div>
          <label className="block text-sm font-semibold text-slate-700 mb-1.5">
            اسم الطالب أو المجموعة (لتسجيل النتيجة)
          </label>
          <input
            type="text"
            value={studentName}
            onChange={(e) => setStudentName(e.target.value)}
            placeholder="مثال: أحمد محمد — مجموعة السبت والاتنين"
            className="w-full sm:w-96 rounded-xl border border-slate-300 px-3.5 py-2.5 text-base"
          />
        </div>
      </section>

      {/* Score Summary Banner after Submit */}
      {isSubmitted && (
        <section className="rounded-2xl border border-teal-300 bg-teal-50 p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <ClipboardCheck className="w-8 h-8 text-teal-800 shrink-0" />
              <div>
                <h3 className="text-xl font-extrabold text-teal-950 tabular-nums">
                  النتيجة: {totalEarned} من {totalPoints} (
                  {totalPoints > 0 ? Math.round((totalEarned / totalPoints) * 100) : 0}%)
                </h3>
                <p className="text-sm text-teal-900">
                  {missedTopics.length > 0
                    ? `نقاط تحتاج مراجعة: ${missedTopics.join(' · ')}`
                    : 'أداء ممتاز! جميع الأسئلة مُجابة بدقة.'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={loggedDone}
                onClick={handleSaveWeakness}
                className="rounded-xl border border-teal-700 bg-white px-4 py-2.5 text-sm font-bold text-teal-900 hover:bg-teal-100 disabled:opacity-60 cursor-pointer"
              >
                {loggedDone ? 'تم تسجيل النتيجة في المتتبع' : 'حفظ في متتبع نقاط الضعف'}
              </button>
              {missedTopics.length > 0 && (
                <button
                  type="button"
                  onClick={() => onGenerateRemediation(missedTopics)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-teal-800 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>توليد ورقة علاجية لنقاط الضعف</span>
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Dictation Interactive Table */}
      {assessment.dictationWords.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
          <h3 className="text-xl font-bold text-slate-900">
            أولاً: تسميع الكلمات ({assessment.dictationWords.length})
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {assessment.dictationWords.map((d, idx) => {
              const correct = checkDictationCorrect(d.id, d.expectedAnswer);
              return (
                <div
                  key={d.id}
                  className={`rounded-xl border p-3.5 space-y-2 ${
                    isSubmitted
                      ? correct
                        ? 'border-emerald-300 bg-emerald-50/50'
                        : 'border-rose-300 bg-rose-50/50'
                      : 'border-slate-200 bg-slate-50/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">
                      {idx + 1}. {d.prompt}
                    </span>
                    {isSubmitted && (
                      <span
                        className={`inline-flex items-center gap-1 text-xs font-bold ${
                          correct ? 'text-emerald-800' : 'text-rose-800'
                        }`}
                      >
                        {correct ? (
                          <>
                            <CheckCircle2 className="w-4 h-4" /> صحيح
                          </>
                        ) : (
                          <>
                            <XCircle className="w-4 h-4" /> خطأ
                          </>
                        )}
                      </span>
                    )}
                  </div>
                  <input
                    type="text"
                    disabled={isSubmitted}
                    value={dictationAnswers[d.id] || ''}
                    onChange={(e) =>
                      setDictationAnswers((prev) => ({
                        ...prev,
                        [d.id]: e.target.value,
                      }))
                    }
                    dir={assessment.dictationDirection === 'ar_to_en' ? 'ltr' : 'rtl'}
                    placeholder="اكتب الإجابة هنا..."
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base font-latin focus:border-teal-600 focus:outline-none"
                  />
                  {isSubmitted && !correct && (
                    <div className="text-sm font-semibold text-teal-900">
                      الإجابة الصحيحة:{' '}
                      <span className="font-latin font-bold" dir="ltr">
                        {d.expectedAnswer}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Questions Interactive List */}
      {assessment.questions.length > 0 && (
        <section className="space-y-4">
          {assessment.questions.map((q, idx) => {
            const hasChoices = q.options && q.options.length >= 2;
            const correct = checkQuestionCorrect(q.id, q.correctAnswer);
            const isLatinStem = /^[A-Za-z0-9"'(]/.test(q.stem.trim());

            return (
              <div
                key={q.id}
                className={`rounded-2xl border bg-white p-5 space-y-3 ${
                  isSubmitted
                    ? correct
                      ? 'border-emerald-300'
                      : 'border-rose-300'
                    : 'border-slate-200'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 flex-1">
                    <span className="font-mono-num font-bold text-slate-600 pt-0.5">
                      {idx + 1})
                    </span>
                    <p
                      dir={isLatinStem ? 'ltr' : 'rtl'}
                      className={`text-lg font-bold text-slate-900 leading-relaxed flex-1 ${
                        isLatinStem ? 'font-latin text-left' : ''
                      }`}
                    >
                      {q.stem}
                    </p>
                  </div>
                  <span className="text-sm font-semibold text-slate-500 tabular-nums shrink-0">
                    {q.points} درجة
                  </span>
                </div>

                {hasChoices && q.options ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                    {q.options.map((opt, oi) => {
                      const selected = questionAnswers[q.id] === opt;
                      const isRightOpt =
                        normalizeText(opt) === normalizeText(q.correctAnswer);
                      let style =
                        'border-slate-200 bg-slate-50/70 text-slate-800 hover:bg-slate-100';
                      if (!isSubmitted && selected) {
                        style = 'border-teal-700 bg-teal-50 text-teal-950 font-bold';
                      } else if (isSubmitted && isRightOpt) {
                        style =
                          'border-emerald-500 bg-emerald-50 text-emerald-950 font-bold';
                      } else if (isSubmitted && selected && !isRightOpt) {
                        style = 'border-rose-500 bg-rose-50 text-rose-950 font-bold';
                      }

                      return (
                        <button
                          key={oi}
                          type="button"
                          disabled={isSubmitted}
                          onClick={() =>
                            setQuestionAnswers((prev) => ({
                              ...prev,
                              [q.id]: opt,
                            }))
                          }
                          dir={/^[A-Za-z0-9]/.test(opt) ? 'ltr' : 'rtl'}
                          className={`rounded-xl border px-4 py-3 text-base text-start transition-colors cursor-pointer ${style}`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <textarea
                    rows={2}
                    disabled={isSubmitted}
                    value={questionAnswers[q.id] || ''}
                    onChange={(e) =>
                      setQuestionAnswers((prev) => ({
                        ...prev,
                        [q.id]: e.target.value,
                      }))
                    }
                    placeholder="اكتب إجابتك هنا..."
                    className="w-full rounded-xl border border-slate-300 bg-slate-50/50 p-3 text-base focus:border-teal-600 focus:bg-white focus:outline-none"
                  />
                )}

                {isSubmitted && (
                  <div
                    className={`rounded-xl border px-4 py-3 text-sm space-y-1 ${
                      correct
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                        : 'border-rose-200 bg-rose-50 text-rose-950'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-bold">
                      {correct ? (
                        <>
                          <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                          <span>إجابة صحيحة</span>
                        </>
                      ) : (
                        <>
                          <AlertCircle className="w-4 h-4 text-rose-700" />
                          <span>الإجابة النموذجية: {q.correctAnswer}</span>
                        </>
                      )}
                    </div>
                    {q.explanation && <p className="text-slate-700">{q.explanation}</p>}
                  </div>
                )}
              </div>
            );
          })}
        </section>
      )}

      {!isSubmitted && (
        <div className="flex justify-end">
          <button
            type="submit"
            className="rounded-2xl bg-teal-700 px-8 py-4 text-lg font-bold text-white hover:bg-teal-800 cursor-pointer"
          >
            تصحيح الاختبار وعرض النتيجة
          </button>
        </div>
      )}
    </form>
  );
}
