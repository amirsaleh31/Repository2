import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CopyPlus,
  FolderOpen,
  History,
  Play,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { GeneratedAssessment, WeaknessLog } from '../types';
import { calculateTotalPoints, MODE_LABELS } from '../utils/examHelpers';

interface WeaknessAndHistoryProps {
  weaknessLogs: WeaknessLog[];
  onAddWeaknessLog: (log: WeaknessLog) => void;
  onDeleteWeaknessLog: (id: string) => void;
  onGenerateRemediation: (topics: string[]) => void;
  savedAssessments: GeneratedAssessment[];
  onOpenAssessment: (assessment: GeneratedAssessment) => void;
  onDuplicateAssessment: (assessment: GeneratedAssessment) => void;
  onRunInteractive: (assessment: GeneratedAssessment) => void;
  onDeleteAssessment: (id: string) => void;
}

export default function WeaknessAndHistory({
  weaknessLogs,
  onAddWeaknessLog,
  onDeleteWeaknessLog,
  onGenerateRemediation,
  savedAssessments,
  onOpenAssessment,
  onDuplicateAssessment,
  onRunInteractive,
  onDeleteAssessment,
}: WeaknessAndHistoryProps) {
  const [studentOrGroup, setStudentOrGroup] = useState('');
  const [assessmentTitle, setAssessmentTitle] = useState('');
  const [score, setScore] = useState(7);
  const [maxScore, setMaxScore] = useState(10);
  const [topicsInput, setTopicsInput] = useState('');
  const [groupFilter, setGroupFilter] = useState<string>('all');

  const topWeakTopics = useMemo(() => {
    const counts = new Map<string, number>();
    for (const log of weaknessLogs) {
      for (const topic of log.missedTopics) {
        const clean = topic.trim();
        if (clean) {
          counts.set(clean, (counts.get(clean) || 0) + 1);
        }
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8);
  }, [weaknessLogs]);

  const groups = useMemo(() => {
    const set = new Set<string>();
    savedAssessments.forEach((a) => {
      if (a.branding.groupName?.trim()) {
        set.add(a.branding.groupName.trim());
      }
    });
    return Array.from(set);
  }, [savedAssessments]);

  const filteredAssessments = useMemo(() => {
    if (groupFilter === 'all') return savedAssessments;
    return savedAssessments.filter(
      (a) => (a.branding.groupName || '').trim() === groupFilter
    );
  }, [savedAssessments, groupFilter]);

  const handleManualLogSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const topics = topicsInput
      .split(/[,،\n]/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!studentOrGroup.trim() || topics.length === 0) return;

    onAddWeaknessLog({
      id: `weak_${Date.now()}`,
      createdAt: new Date().toISOString(),
      studentOrGroup: studentOrGroup.trim(),
      assessmentTitle: assessmentTitle.trim() || 'تقييم حصة',
      score,
      maxScore: Math.max(1, maxScore),
      missedTopics: topics,
      missedQuestionSummaries: [],
    });

    setStudentOrGroup('');
    setAssessmentTitle('');
    setTopicsInput('');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Weakness Tracker Section */}
      <section className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-amber-600" />
            <h2 className="text-xl font-bold text-slate-900">
              متتبع نقاط ضعف الطلاب
            </h2>
          </div>
          {topWeakTopics.length > 0 && (
            <button
              type="button"
              onClick={() =>
                onGenerateRemediation(topWeakTopics.slice(0, 4).map(([t]) => t))
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-sm font-bold text-white hover:bg-teal-800 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>ورقة علاجية فورية</span>
            </button>
          )}
        </div>

        {/* Top Weak Topics Summary */}
        {topWeakTopics.length > 0 ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 space-y-2.5">
            <h3 className="text-sm font-bold text-amber-950">
              أكثر نقاط الضعف تكراراً:
            </h3>
            <div className="space-y-1.5">
              {topWeakTopics.map(([topic, count]) => (
                <div
                  key={topic}
                  className="flex items-center justify-between text-sm text-slate-800 border-b border-amber-200/60 pb-1 last:border-none"
                >
                  <span className="font-semibold">{topic}</span>
                  <div className="flex items-center gap-3">
                    <span className="font-mono-num text-xs font-bold text-amber-900">
                      {count} مرات
                    </span>
                    <button
                      type="button"
                      onClick={() => onGenerateRemediation([topic])}
                      className="text-xs font-bold text-teal-800 hover:underline cursor-pointer"
                    >
                      علاج هذا الموضوع
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <p className="text-sm text-slate-500">
            سجّل درجات الطلاب أو نقاط الخطأ من هنا (أو من الاختبار التفاعلي) لإبراز أكثر الموضوعات احتياجاً للعلاج.
          </p>
        )}

        {/* Log Student Score / Missed Topic Form */}
        <form
          onSubmit={handleManualLogSubmit}
          className="space-y-3 pt-3 border-t border-slate-100"
        >
          <h3 className="text-base font-bold text-slate-900">
            تسجيل نتيجة أو نقطة ضعف جديدة
          </h3>
          <input
            type="text"
            value={studentOrGroup}
            onChange={(e) => setStudentOrGroup(e.target.value)}
            placeholder="اسم الطالب أو المجموعة (مثال: مجموعة السبت)"
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-base"
          />
          <input
            type="text"
            value={assessmentTitle}
            onChange={(e) => setAssessmentTitle(e.target.value)}
            placeholder="عنوان الاختبار أو الوحدة"
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-base"
          />
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                الدرجة المحققة
              </label>
              <input
                type="number"
                value={score}
                onChange={(e) => setScore(Number(e.target.value) || 0)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-base tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                من إجمالي
              </label>
              <input
                type="number"
                min={1}
                value={maxScore}
                onChange={(e) => setMaxScore(Math.max(1, Number(e.target.value) || 1))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-base tabular-nums"
              />
            </div>
          </div>
          <input
            type="text"
            value={topicsInput}
            onChange={(e) => setTopicsInput(e.target.value)}
            placeholder="نقاط الضعف (افصل بفاصلة: المضارع التام، حروف الجر، الترجمة)"
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-base"
          />
          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-base font-bold text-white hover:bg-slate-800 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>تسجيل في المتتبع</span>
          </button>
        </form>

        {/* Recent Logs */}
        {weaknessLogs.length > 0 && (
          <div className="space-y-2 pt-3 border-t border-slate-100 max-h-72 overflow-y-auto">
            {weaknessLogs.map((log) => (
              <div
                key={log.id}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-sm flex items-start justify-between gap-2"
              >
                <div className="space-y-0.5">
                  <div className="font-bold text-slate-900">
                    {log.studentOrGroup} ·{' '}
                    <span className="tabular-nums text-teal-800">
                      {log.score}/{log.maxScore}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500">
                    {log.assessmentTitle} ·{' '}
                    {new Date(log.createdAt).toLocaleDateString('ar-EG')}
                  </div>
                  <div className="text-xs font-semibold text-amber-900">
                    نقاط الضعف: {log.missedTopics.join(' · ')}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteWeaknessLog(log.id)}
                  className="text-slate-400 hover:text-rose-600 p-1 cursor-pointer"
                  title="حذف السجل"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Saved History Section */}
      <section className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <History className="w-5 h-5 text-teal-700" />
            <h2 className="text-xl font-bold text-slate-900">
              الأرشيف المحفوظ ({savedAssessments.length})
            </h2>
          </div>

          {groups.length > 0 && (
            <select
              value={groupFilter}
              onChange={(e) => setGroupFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold"
            >
              <option value="all">كل المجموعات</option>
              {groups.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          )}
        </div>

        {filteredAssessments.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-slate-500">
            لا توجد اختبارات محفوظة في الأرشيف بعد. يتم حفظ الاختبارات تلقائياً أو عند الضغط على «حفظ في الأرشيف» من استوديو الطباعة.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredAssessments.map((item) => {
              const pts = calculateTotalPoints(item);
              return (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-200 p-4 hover:border-teal-400 transition-colors space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="text-lg font-bold text-slate-900">
                        {item.branding.examTitle || item.title}
                      </h3>
                      <p className="text-sm text-slate-600 mt-0.5 tabular-nums">
                        {MODE_LABELS[item.mode]} · {item.branding.groupName || 'عام'} ·{' '}
                        {item.branding.dateStr} · {item.dictationWords.length} تسميع ·{' '}
                        {item.questions.length} سؤال · {pts} درجة
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenAssessment(item)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-sm font-bold text-white hover:bg-teal-800 cursor-pointer"
                    >
                      <FolderOpen className="w-4 h-4" />
                      <span>فتح في استوديو الطباعة</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onRunInteractive(item)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-bold text-slate-800 hover:bg-slate-50 cursor-pointer"
                    >
                      <Play className="w-4 h-4 text-teal-700" />
                      <span>اختبار تفاعلي</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDuplicateAssessment(item)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-bold text-slate-800 hover:bg-slate-50 cursor-pointer"
                    >
                      <CopyPlus className="w-4 h-4" />
                      <span>نسخ وتكرار</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteAssessment(item.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-sm font-bold text-rose-700 hover:bg-rose-50 cursor-pointer mr-auto"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>حذف</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
