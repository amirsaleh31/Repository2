import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';
import type {
  DictationItem,
  GenerateRequestPayload,
  QuizQuestion,
  VocabWord,
} from './src/types';

dotenv.config();

const app = express();
app.use(express.json({ limit: '25mb' }));

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const FAST_MODEL = 'gemini-3.5-flash-lite';
const DEEP_MODEL = 'gemini-4-hydrogen';

function buildMultimodalInput(
  promptText: string,
  pageImages?: Array<{ mimeType: string; dataBase64: string }>
) {
  if (!pageImages || pageImages.length === 0) {
    return promptText;
  }
  const parts: Array<
    | { type: 'image'; mime_type: string; data: string }
    | { type: 'text'; text: string }
  > = [];
  for (const img of pageImages.slice(0, 8)) {
    const cleanBase64 = img.dataBase64.includes(',')
      ? img.dataBase64.split(',')[1]
      : img.dataBase64;
    if (cleanBase64) {
      parts.push({
        type: 'image',
        mime_type: img.mimeType || 'image/jpeg',
        data: cleanBase64,
      });
    }
  }
  parts.push({ type: 'text', text: promptText });
  return parts;
}

function safeParseJson<T>(rawText: string | undefined, fallback: T): T {
  if (!rawText) return fallback;
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1)) as T;
      } catch {
        // try array slice
      }
    }
    const firstBracket = cleaned.indexOf('[');
    const lastBracket = cleaned.lastIndexOf(']');
    if (firstBracket !== -1 && lastBracket > firstBracket) {
      try {
        return JSON.parse(cleaned.slice(firstBracket, lastBracket + 1)) as T;
      } catch {
        // fall through
      }
    }
    return fallback;
  }
}

function normalizeQuestion(
  q: Partial<QuizQuestion>,
  index: number,
  defaultPoints: number
): QuizQuestion {
  const validTypes = new Set([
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
  ]);
  const validDiffs = new Set(['easy', 'medium', 'hard']);
  const type = (
    q.type && validTypes.has(q.type) ? q.type : 'mcq'
  ) as QuizQuestion['type'];
  const difficulty = (
    q.difficulty && validDiffs.has(q.difficulty) ? q.difficulty : 'medium'
  ) as QuizQuestion['difficulty'];

  let options = Array.isArray(q.options)
    ? q.options.map((o) => String(o).trim()).filter(Boolean)
    : undefined;

  const isChoiceType = [
    'mcq',
    'vocabulary_context',
    'definition',
    'synonym_antonym',
    'preposition_collocation',
    'true_false',
  ].includes(type);

  if (type === 'true_false' && (!options || options.length < 2)) {
    options = ['صواب (True)', 'خطأ (False)'];
  } else if (isChoiceType && options && options.length > 0 && options.length < 2) {
    options = undefined;
  }

  let correctAnswer = String(q.correctAnswer ?? '').trim();
  if (options && options.length > 0 && !options.includes(correctAnswer)) {
    // Try matching letter A/B/C/D or index
    const letterIdx = ['A', 'B', 'C', 'D', 'أ', 'ب', 'ج', 'د'].indexOf(
      correctAnswer.toUpperCase()
    );
    if (letterIdx >= 0) {
      const normalizedIdx = letterIdx % 4;
      if (options[normalizedIdx]) {
        correctAnswer = options[normalizedIdx];
      }
    }
    if (!options.includes(correctAnswer)) {
      correctAnswer = options[0];
    }
  }

  return {
    id: q.id || `q_${Date.now()}_${index}`,
    type,
    difficulty,
    topic: String(q.topic || 'عام').trim(),
    stem: String(q.stem || '').trim(),
    options,
    correctAnswer: correctAnswer || 'انظر نموذج الإجابة',
    explanation: String(q.explanation || 'تطبيق مباشر على القاعدة أو المفردات.').trim(),
    points:
      typeof q.points === 'number' && q.points > 0 ? q.points : defaultPoints,
    isTrap: Boolean(q.isTrap),
    linesCount:
      typeof q.linesCount === 'number' && q.linesCount > 0
        ? q.linesCount
        : type.startsWith('translation') || type === 'essay'
          ? 2
          : type === 'writing_prompt'
            ? 5
            : undefined,
  };
}

function normalizeDictation(
  d: Partial<DictationItem>,
  index: number,
  defaultPoints: number
): DictationItem {
  return {
    id: d.id || `dic_${Date.now()}_${index}`,
    prompt: String(d.prompt || '').trim(),
    expectedAnswer: String(d.expectedAnswer || '').trim(),
    points:
      typeof d.points === 'number' && d.points > 0 ? d.points : defaultPoints,
  };
}

function computeTargetCounts(payload: GenerateRequestPayload) {
  const difficultySum =
    (payload.easyCount || 0) +
    (payload.mediumCount || 0) +
    (payload.hardCount || 0);
  const typeSum = (payload.mcqCount || 0) + (payload.translationCount || 0);

  let totalQuestions = Math.max(typeSum, difficultySum);
  if (payload.mode === 'vocab_drill' && totalQuestions === 0 && payload.dictationCount === 0) {
    totalQuestions = 10;
  }
  if (totalQuestions === 0 && !payload.quickPrompt && (payload.dictationCount || 0) === 0) {
    totalQuestions = 10;
  }
  // If user put a quickPrompt without touching numbers, ensure at least 8 questions unless prompt says otherwise
  if (payload.quickPrompt && totalQuestions === 0 && (payload.dictationCount || 0) === 0) {
    totalQuestions = 10;
  }

  return {
    totalQuestions,
    dictationCount: payload.dictationCount || 0,
    mcqCount: payload.mcqCount || 0,
    translationCount: payload.translationCount || 0,
  };
}

function buildGenerationSchema() {
  return {
    type: 'object',
    properties: {
      title: { type: 'string', description: 'Concise exam or quiz title.' },
      topicSummary: { type: 'string', description: 'Short 1-line topic summary.' },
      questions: {
        type: 'array',
        description: 'Array of generated assessment questions. MUST NOT be empty when questions are requested.',
        items: {
          type: 'object',
          properties: {
            type: {
              type: 'string',
              description:
                'One of: mcq, vocabulary_context, definition, synonym_antonym, preposition_collocation, error_correction, fill_blank, true_false, translation_ar_en, translation_en_ar, essay, writing_prompt',
            },
            difficulty: {
              type: 'string',
              description: 'One of: easy, medium, hard',
            },
            topic: { type: 'string', description: 'Short grammar or vocabulary sub-topic.' },
            stem: { type: 'string', description: 'The complete question text.' },
            options: {
              type: 'array',
              items: { type: 'string' },
              description: '4 options for MCQ/choice questions, 2 for true_false, empty array for open-ended.',
            },
            correctAnswer: {
              type: 'string',
              description: 'Exact matching option text for choice questions, or model answer for open-ended.',
            },
            explanation: {
              type: 'string',
              description: 'Brief justification/explanation in Arabic (or target language).',
            },
            isTrap: {
              type: 'boolean',
              description: 'True if this item tests a common exam trap or tricky distractor.',
            },
          },
          required: ['type', 'difficulty', 'topic', 'stem', 'correctAnswer', 'explanation'],
        },
      },
      dictationWords: {
        type: 'array',
        description: 'Vocabulary dictation table items.',
        items: {
          type: 'object',
          properties: {
            prompt: { type: 'string', description: 'Word shown to student (Arabic or English per direction).' },
            expectedAnswer: { type: 'string', description: 'Expected translation student writes.' },
          },
          required: ['prompt', 'expectedAnswer'],
        },
      },
    },
    required: ['title', 'topicSummary', 'questions', 'dictationWords'],
  };
}

function buildGenerationPrompt(payload: GenerateRequestPayload) {
  const { totalQuestions, dictationCount, mcqCount, translationCount } =
    computeTargetCounts(payload);

  const modeLabels: Record<string, string> = {
    full_exam: 'امتحان شامل متكامل',
    quick_quiz: 'كويز تسميع سريع للحصة',
    homework: 'ورقة واجب منزلي',
    vocab_drill: 'تدريب كلمات ومفردات مكثف',
    remediation: 'ورقة علاجية مركزة لنقاط الضعف',
  };

  const langRule =
    payload.outputLanguage === 'arabic'
      ? 'جميع الأسئلة والشروح باللغة العربية الفصحى التعليمية الواضحة.'
      : payload.outputLanguage === 'english'
        ? 'Write all question stems, options, and model answers in natural academic English (keep brief Arabic explanations only if helpful for Arabic learners).'
        : 'ثنائي اللغة (مناسب لمناهج اللغة الإنجليزية للمعلمين العرب: الأسئلة الإنجليزية بالإنجليزية الدقيقة، مع الترجمة أو التوضيح بالعربية عند الحاجة).';

  const vocabListStr =
    payload.selectedVocab && payload.selectedVocab.length > 0
      ? payload.selectedVocab
          .filter((v) => v.selected)
          .slice(0, 40)
          .map((v) => `${v.word} = ${v.meaningAr}`)
          .join(' | ')
      : '';

  const trimmedSource = (payload.sourceText || '').slice(0, 26000);

  return `أنت خبير تربوي ومصمم اختبارات محترف للمعلمين والسناتر التعليمية.
المطلوب إنشاء: ${modeLabels[payload.mode] || payload.mode}

${payload.quickPrompt ? `⚡ أمر المعلم المباشر (له الأولوية القصوى في العدد والمحتوى):
"${payload.quickPrompt}"
إذا ذكر أمر المعلم أعداداً محددة (مثل 10 كلمات تسميع أو 10 اختياري أو جملتين ترجمة)، التزم بها حرفياً بالكامل دون نقصان!` : ''}

المواصفات والأعداد المطلوبة:
- الموضوع / الوحدة: ${payload.topicOrUnit || 'وفقاً للمحتوى المرفق أو الأمر المباشر'}
- لغة الإخراج: ${langRule}
- عدد كلمات التسميع في جدول المفردات (dictationWords): ${dictationCount} كلمة (اتجاه التسميع: ${
    payload.dictationDirection === 'ar_to_en'
      ? 'يعرض المعنى بالعربية في prompt ويكتب الطالب الكلمة بالإنجليزية في expectedAnswer'
      : 'تعرض الكلمة بالإنجليزية في prompt ويكتب الطالب المعنى بالعربية في expectedAnswer'
  }).
- إجمالي عدد الأسئلة المطلوب في مصفوفة questions: ${totalQuestions} سؤالاً بالضبط (منها على الأقل ${mcqCount} اختيار من متعدد، و${translationCount} ترجمة مقالية إذا طُلبت).
- أنواع الأسئلة المطلوبة: ${
    payload.questionTypes.length > 0 ? payload.questionTypes.join(', ') : 'mcq, translation_ar_en'
  }
- توزيع الصعوبة التقريبي: سهل (${payload.easyCount})، متوسط (${payload.mediumCount})، صعب (${payload.hardCount}).
- أسئلة الفخاخ والتفكير النقدي: ${
    payload.includeTraps
      ? 'مفعّل — ضمّن أسئلة تحتوي على مشتتات ذكية وفخاخ امتحانية شائعة وميزها بـ isTrap: true.'
      : 'عادي بدون فخاخ معقدة.'
  }
${
  payload.weaknessTopics && payload.weaknessTopics.length > 0
    ? `- نقاط ضعف الطلاب المستهدفة للعلاج: ${payload.weaknessTopics.join('، ')}`
    : ''
}
${vocabListStr ? `- المفردات المعتمدة للوحدة: ${vocabListStr}` : ''}
${trimmedSource ? `\nالنص المستخرج من الكتاب/الدرس:\n"""\n${trimmedSource}\n"""` : ''}

قواعد صارمة لضمان جودة الإخراج:
1. يجب أن تحتوي مصفوفة questions على أسئلة حقيقية كاملة ومكتملة الصياغة، ولا تتركها فارغة أبداً طالما طُلبت أسئلة.
2. لأسئلة الاختيار من متعدد (mcq / vocabulary_context / definition / synonym_antonym / preposition_collocation)، ضع 4 خيارات واضحة في options واجعل correctAnswer مطابقاً نصياً لأحد الخيارات الأربعة.
3. لأسئلة الترجمة (translation_ar_en / translation_en_ar)، ضع جملة واضحة في stem، واترك options مصفوفة فارغة []، وضع الترجمة النموذجية في correctAnswer.
4. لأسئلة التسميع، ضعها في dictationWords فقط وليس داخل questions حتى لا تتكرر.
5. لا تضع أرقاماً في بداية stem (مثل 1. أو Q1:).`;
}

async function callGeminiGeneration(
  payload: GenerateRequestPayload,
  onProgress?: (chars: number, estItems: number) => void
) {
  const model = payload.deepThinking ? DEEP_MODEL : FAST_MODEL;
  const promptText = buildGenerationPrompt(payload);
  const input = buildMultimodalInput(promptText, payload.pageImages);
  const schema = buildGenerationSchema();

  const baseParams = {
    model,
    input,
    system_instruction:
      'أنت مساعد معلم عربي خبير. أعد كائن JSON صالحاً ومكتملاً يطابق المخطط بدقة تامة. لا تقم باختصار عدد الأسئلة المطلوبة أبداً.',
    response_format: {
      type: 'text' as const,
      mime_type: 'application/json',
      schema,
    },
    generation_config: payload.deepThinking
      ? { thinking_level: 'low' as const, max_output_tokens: 16384 }
      : { max_output_tokens: 16384 },
    store: false,
  };

  let rawText = '';

  if (onProgress) {
    try {
      const stream = await ai.interactions.create({
        ...baseParams,
        stream: true,
      });
      for await (const event of stream) {
        if (
          event.event_type === 'step.delta' &&
          event.delta &&
          event.delta.type === 'text' &&
          event.delta.text
        ) {
          rawText += event.delta.text;
          const stemMatches = (rawText.match(/"stem"\s*:/g) || []).length;
          const promptMatches = (rawText.match(/"prompt"\s*:/g) || []).length;
          onProgress(rawText.length, stemMatches + promptMatches);
        }
      }
    } catch {
      // Fallback to non-streaming call if streaming fails
      const res = await ai.interactions.create({
        ...baseParams,
        stream: false,
      });
      rawText = res.output_text || '';
    }
  } else {
    const res = await ai.interactions.create({
      ...baseParams,
      stream: false,
    });
    rawText = res.output_text || '';
  }

  let parsed = safeParseJson<{
    title?: string;
    topicSummary?: string;
    questions?: Partial<QuizQuestion>[];
    dictationWords?: Partial<DictationItem>[];
  }>(rawText, {});

  const targets = computeTargetCounts(payload);
  let questions = (Array.isArray(parsed.questions) ? parsed.questions : [])
    .filter((q) => q && String(q.stem || '').trim().length > 0)
    .map((q, idx) => normalizeQuestion(q, idx, payload.pointsPerQuestion || 1));

  let dictationWords = (
    Array.isArray(parsed.dictationWords) ? parsed.dictationWords : []
  )
    .filter((d) => d && String(d.prompt || '').trim().length > 0)
    .map((d, idx) =>
      normalizeDictation(d, idx, payload.pointsPerDictation || 1)
    );

  // Automatic server-side guarantee: if questions came back empty or truncated, top-up immediately!
  const missingQuestions = Math.max(0, targets.totalQuestions - questions.length);
  const missingDictation = Math.max(
    0,
    targets.dictationCount - dictationWords.length
  );

  if (
    (targets.totalQuestions > 0 && questions.length === 0) ||
    missingQuestions >= 2 ||
    (targets.dictationCount > 0 && dictationWords.length === 0)
  ) {
    const recoveryPrompt = `أكمل الأجزاء الناقصة فقط لهذا التقييم التعليمي حول: ${
      payload.quickPrompt || payload.topicOrUnit || parsed.title || 'الدرس المحدد'
    }.
لغة الإخراج: ${payload.outputLanguage}.
${
  missingQuestions > 0
    ? `مطلوب توليد ${missingQuestions} سؤالاً جديداً (غير مكررة) في questions من أنواع: ${payload.questionTypes.join(', ') || 'mcq, translation_ar_en'}.`
    : 'لا حاجة لأسئلة إضافية.'
}
${
  missingDictation > 0
    ? `مطلوب توليد ${missingDictation} كلمة تسميع جديدة في dictationWords (${payload.dictationDirection === 'ar_to_en' ? 'عربي -> إنجليزي' : 'إنجليزي -> عربي'}).`
    : 'لا حاجة لكلمات تسميع إضافية.'
}
${payload.sourceText ? `السياق:\n${payload.sourceText.slice(0, 8000)}` : ''}`;

    const recoveryRes = await ai.interactions.create({
      model: FAST_MODEL,
      input: recoveryPrompt,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema,
      },
      generation_config: { max_output_tokens: 8192 },
      store: false,
    });

    const extra = safeParseJson<{
      questions?: Partial<QuizQuestion>[];
      dictationWords?: Partial<DictationItem>[];
    }>(recoveryRes.output_text, {});

    if (Array.isArray(extra.questions)) {
      const normalizedExtra = extra.questions
        .filter((q) => q && String(q.stem || '').trim().length > 0)
        .map((q, idx) =>
          normalizeQuestion(
            q,
            questions.length + idx,
            payload.pointsPerQuestion || 1
          )
        );
      questions = [...questions, ...normalizedExtra].slice(
        0,
        Math.max(targets.totalQuestions, questions.length + normalizedExtra.length)
      );
    }
    if (Array.isArray(extra.dictationWords)) {
      const normalizedDic = extra.dictationWords
        .filter((d) => d && String(d.prompt || '').trim().length > 0)
        .map((d, idx) =>
          normalizeDictation(
            d,
            dictationWords.length + idx,
            payload.pointsPerDictation || 1
          )
        );
      dictationWords = [...dictationWords, ...normalizedDic].slice(
        0,
        Math.max(targets.dictationCount, dictationWords.length + normalizedDic.length)
      );
    }
  }

  return {
    title:
      String(parsed.title || '').trim() ||
      payload.topicOrUnit ||
      'تقييم دراسي',
    topicSummary:
      String(parsed.topicSummary || '').trim() ||
      payload.topicOrUnit ||
      'تم التوليد بالذكاء الاصطناعي',
    questions,
    dictationWords,
  };
}

// 1. Extract vocabulary from textbook text or scanned pages
app.post('/api/extract-vocab', async (req, res) => {
  try {
    const { sourceText, pageImages, topicOrUnit, count = 20 } = req.body as {
      sourceText?: string;
      pageImages?: Array<{ mimeType: string; dataBase64: string }>;
      topicOrUnit?: string;
      count?: number;
    };

    const prompt = `استخرج أهم ${count} كلمة ومفردة أساسية متكررة ومهمة للطلاب من المحتوى التالي مع معناها العربي الدقيق ونوع الكلمة ومثال قصير.
${topicOrUnit ? `الموضوع/الوحدة المستهدفة: ${topicOrUnit}` : ''}
${sourceText ? `النص:\n${sourceText.slice(0, 24000)}` : ''}`;

    const schema = {
      type: 'object',
      properties: {
        words: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              word: { type: 'string' },
              meaningAr: { type: 'string' },
              partOfSpeech: { type: 'string' },
              example: { type: 'string' },
            },
            required: ['word', 'meaningAr'],
          },
        },
      },
      required: ['words'],
    };

    const interaction = await ai.interactions.create({
      model: FAST_MODEL,
      input: buildMultimodalInput(prompt, pageImages),
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema,
      },
      generation_config: { max_output_tokens: 4096 },
      store: false,
    });

    const parsed = safeParseJson<{ words?: Partial<VocabWord>[] }>(
      interaction.output_text,
      { words: [] }
    );
    const words: VocabWord[] = (parsed.words || [])
      .filter((w) => w.word && w.meaningAr)
      .map((w, idx) => ({
        id: `voc_${Date.now()}_${idx}`,
        word: String(w.word).trim(),
        meaningAr: String(w.meaningAr).trim(),
        partOfSpeech: w.partOfSpeech ? String(w.partOfSpeech).trim() : '',
        example: w.example ? String(w.example).trim() : '',
        selected: true,
      }));

    res.json({ words });
  } catch (err) {
    console.error('extract-vocab error:', err);
    res.status(500).json({
      error:
        err instanceof Error
          ? err.message
          : 'تعذر استخراج المفردات. تأكد من إعداد مفتاح Gemini API.',
    });
  }
});

// 2. Streaming Assessment Generation (SSE)
app.post('/api/generate-stream', async (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const sendEvent = (event: string, data: unknown) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  try {
    const payload = req.body as GenerateRequestPayload;
    sendEvent('progress', { stage: 'started', count: 0 });

    const result = await buildGenerationResultWithProgress(payload, (chars, estItems) => {
      sendEvent('progress', { stage: 'streaming', chars, count: estItems });
    });

    sendEvent('done', result);
    res.end();
  } catch (err) {
    console.error('generate-stream error:', err);
    sendEvent('error', {
      message:
        err instanceof Error
          ? err.message
          : 'حدث خطأ أثناء توليد الاختبار. يرجى المحاولة مرة أخرى.',
    });
    res.end();
  }
});

async function buildGenerationResultWithProgress(
  payload: GenerateRequestPayload,
  onProgress: (chars: number, estItems: number) => void
) {
  return callGeminiGeneration(payload, onProgress);
}

// 3. Direct Non-Streaming JSON Generation Fallback
app.post('/api/generate', async (req, res) => {
  try {
    const payload = req.body as GenerateRequestPayload;
    const result = await callGeminiGeneration(payload);
    res.json(result);
  } catch (err) {
    console.error('generate error:', err);
    res.status(500).json({
      error:
        err instanceof Error
          ? err.message
          : 'حدث خطأ أثناء توليد الاختبار.',
    });
  }
});

// 4. Regenerate Single Question ("تغيير هذا السؤال")
app.post('/api/regenerate-question', async (req, res) => {
  try {
    const { currentQuestion, topicSummary, outputLanguage, sourceText } =
      req.body as {
        currentQuestion: QuizQuestion;
        topicSummary?: string;
        outputLanguage?: string;
        sourceText?: string;
      };

    const prompt = `استبدل هذا السؤال بسؤال جديد مختلف تماماً وبنفس النوع (${currentQuestion.type}) ونفس مستوى الصعوبة (${currentQuestion.difficulty}) وفي نفس الموضوع (${currentQuestion.topic || topicSummary || 'نفس الدرس'}).
السؤال القديم المطلوب تغييره: "${currentQuestion.stem}"
لغة الإخراج: ${outputLanguage || 'bilingual'}.
${sourceText ? `سياق الدرس:\n${sourceText.slice(0, 6000)}` : ''}`;

    const schema = {
      type: 'object',
      properties: {
        type: { type: 'string' },
        difficulty: { type: 'string' },
        topic: { type: 'string' },
        stem: { type: 'string' },
        options: { type: 'array', items: { type: 'string' } },
        correctAnswer: { type: 'string' },
        explanation: { type: 'string' },
        isTrap: { type: 'boolean' },
      },
      required: ['type', 'difficulty', 'topic', 'stem', 'correctAnswer', 'explanation'],
    };

    const interaction = await ai.interactions.create({
      model: FAST_MODEL,
      input: prompt,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema,
      },
      generation_config: { max_output_tokens: 2048 },
      store: false,
    });

    const parsed = safeParseJson<Partial<QuizQuestion>>(
      interaction.output_text,
      {}
    );
    const updated = normalizeQuestion(
      {
        ...parsed,
        type: currentQuestion.type,
        difficulty: currentQuestion.difficulty,
        points: currentQuestion.points,
      },
      0,
      currentQuestion.points
    );

    res.json({ question: updated });
  } catch (err) {
    console.error('regenerate-question error:', err);
    res.status(500).json({
      error:
        err instanceof Error ? err.message : 'تعذر تغيير السؤال حالياً.',
    });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(3000, '0.0.0.0', () => {
    console.log('Smart Teacher Assistant server running on port 3000');
  });
}

startServer();
