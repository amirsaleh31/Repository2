export type ExamMode =
  | 'full_exam'
  | 'quick_quiz'
  | 'homework'
  | 'vocab_drill'
  | 'remediation';

export type OutputLanguage = 'arabic' | 'english' | 'bilingual';

export type QuestionType =
  | 'mcq'
  | 'vocabulary_context'
  | 'definition'
  | 'synonym_antonym'
  | 'preposition_collocation'
  | 'error_correction'
  | 'fill_blank'
  | 'true_false'
  | 'translation_ar_en'
  | 'translation_en_ar'
  | 'essay'
  | 'writing_prompt';

export type DifficultyLevel = 'easy' | 'medium' | 'hard';

export interface VocabWord {
  id: string;
  word: string;
  meaningAr: string;
  partOfSpeech?: string;
  example?: string;
  selected: boolean;
}

export interface DictationItem {
  id: string;
  prompt: string;
  expectedAnswer: string;
  points: number;
}

export interface QuizQuestion {
  id: string;
  type: QuestionType;
  difficulty: DifficultyLevel;
  topic: string;
  stem: string;
  options?: string[];
  correctAnswer: string;
  explanation: string;
  points: number;
  isTrap?: boolean;
  linesCount?: number;
}

export interface TeacherBranding {
  logoDataUrl?: string;
  teacherName: string;
  schoolOrCenter: string;
  phoneNote: string;
  groupName: string;
  examTitle: string;
  dateStr: string;
  durationStr: string;
  showWatermark: boolean;
  watermarkText: string;
}

export type PrintTemplate = 'compact_a5' | 'formal_a4' | 'economy_two_col';
export type PrintFontSize = 'md' | 'lg' | 'xl';

export interface GeneratedAssessment {
  id: string;
  createdAt: string;
  mode: ExamMode;
  title: string;
  topicSummary: string;
  outputLanguage: OutputLanguage;
  dictationDirection: 'ar_to_en' | 'en_to_ar';
  dictationWords: DictationItem[];
  questions: QuizQuestion[];
  branding: TeacherBranding;
  totalPoints: number;
}

export interface WeaknessLog {
  id: string;
  createdAt: string;
  studentOrGroup: string;
  assessmentTitle: string;
  score: number;
  maxScore: number;
  missedTopics: string[];
  missedQuestionSummaries: string[];
}

export interface ExtractedSourcePageImage {
  pageNumber?: number;
  mimeType: string;
  dataBase64: string;
}

export interface GenerateRequestPayload {
  quickPrompt?: string;
  mode: ExamMode;
  topicOrUnit?: string;
  sourceText?: string;
  pageImages?: ExtractedSourcePageImage[];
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
  selectedVocab?: VocabWord[];
  weaknessTopics?: string[];
  deepThinking?: boolean;
}
