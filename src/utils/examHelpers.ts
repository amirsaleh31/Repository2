import type {
  ExamMode,
  GeneratedAssessment,
  QuestionType,
  QuizQuestion,
} from '../types';

export const MODE_LABELS: Record<ExamMode, string> = {
  quick_quiz: 'كويز تسميع سريع للحصة',
  full_exam: 'امتحان شامل',
  homework: 'ورقة واجب منزلي',
  vocab_drill: 'تدريب كلمات ومفردات',
  remediation: 'ورقة علاجية لنقاط الضعف',
};

export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  mcq: 'اختيار من متعدد (MCQ)',
  vocabulary_context: 'مفردات في سياق',
  definition: 'تعريفات لغوية',
  synonym_antonym: 'مرادفات ومضادات',
  preposition_collocation: 'حروف جر ومتلازمات',
  error_correction: 'تصحيح الخطأ',
  fill_blank: 'أكمل الفراغ',
  true_false: 'صح أم خطأ',
  translation_ar_en: 'ترجمة عربي ← إنجليزي',
  translation_en_ar: 'ترجمة إنجليزي ← عربي',
  essay: 'سؤال مقالي',
  writing_prompt: 'فقرة كتابية (Paragraph)',
};

export const DIFFICULTY_LABELS: Record<string, string> = {
  easy: 'سهل',
  medium: 'متوسط',
  hard: 'صعب',
};

function seededShuffle<T>(arr: T[], seed: number): T[] {
  const copy = [...arr];
  let s = seed;
  for (let i = copy.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) % 4294967296;
    const j = s % (i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function createAssessmentModelVariant(
  assessment: GeneratedAssessment,
  model: 'أ' | 'ب' | 'ج'
): GeneratedAssessment {
  if (model === 'أ') {
    return assessment;
  }

  const seedBase = model === 'ب' ? 7919 : 15485863;

  const shuffledDictation = seededShuffle(
    assessment.dictationWords,
    seedBase + 11
  );
  const shuffledQuestions: QuizQuestion[] = seededShuffle(
    assessment.questions,
    seedBase + 37
  ).map((q, idx) => {
    if (q.options && q.options.length > 2 && q.type !== 'true_false') {
      return {
        ...q,
        options: seededShuffle(q.options, seedBase + idx * 97),
      };
    }
    return q;
  });

  return {
    ...assessment,
    dictationWords: shuffledDictation,
    questions: shuffledQuestions,
  };
}

export function calculateTotalPoints(assessment: GeneratedAssessment): number {
  const dicSum = assessment.dictationWords.reduce(
    (sum, item) => sum + (item.points || 1),
    0
  );
  const qSum = assessment.questions.reduce(
    (sum, q) => sum + (q.points || 1),
    0
  );
  return dicSum + qSum;
}

export function formatAssessmentAsPlainText(
  assessment: GeneratedAssessment,
  includeAnswerKey: boolean,
  modelLabel?: 'أ' | 'ب' | 'ج'
): string {
  const lines: string[] = [];
  const { branding } = assessment;

  lines.push(
    `${branding.teacherName}${branding.schoolOrCenter ? ` — ${branding.schoolOrCenter}` : ''}`
  );
  lines.push(
    `${branding.examTitle || assessment.title}${modelLabel ? ` (نموذج ${modelLabel})` : ''}`
  );
  lines.push(
    `المجموعة: ${branding.groupName || '—'} | التاريخ: ${branding.dateStr || '—'} | الدرجة الكلية: ${calculateTotalPoints(assessment)}`
  );
  lines.push('='.repeat(45));

  if (assessment.dictationWords.length > 0) {
    lines.push('');
    lines.push('أولاً: جدول تسميع الكلمات:');
    assessment.dictationWords.forEach((w, i) => {
      lines.push(
        `${i + 1}. ${w.prompt} : .........................${includeAnswerKey ? ` (${w.expectedAnswer})` : ''}`
      );
    });
  }

  if (assessment.questions.length > 0) {
    lines.push('');
    lines.push('ثانياً: الأسئلة:');
    assessment.questions.forEach((q, i) => {
      lines.push('');
      lines.push(`${i + 1}) ${q.stem} [${q.points} درجة]`);
      if (q.options && q.options.length > 0) {
        const letters = ['A', 'B', 'C', 'D'];
        q.options.forEach((opt, oi) => {
          lines.push(`   ${letters[oi] || oi + 1}. ${opt}`);
        });
      }
      if (includeAnswerKey) {
        lines.push(`   ✓ الإجابة: ${q.correctAnswer}`);
        if (q.explanation) {
          lines.push(`   التفسير: ${q.explanation}`);
        }
      }
    });
  }

  return lines.join('\n');
}
