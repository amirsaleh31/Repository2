import type {
  GeneratedAssessment,
  TeacherBranding,
  WeaknessLog,
} from '../types';

const BRANDING_KEY = 'smart_teacher_branding_v2';
const ASSESSMENTS_KEY = 'smart_teacher_assessments_v2';
const WEAKNESS_KEY = 'smart_teacher_weakness_logs_v2';

export function getDefaultBranding(): TeacherBranding {
  const today = new Date().toLocaleDateString('ar-EG', {
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  });
  return {
    logoDataUrl: '',
    teacherName: 'مستر محمود بكري',
    schoolOrCenter: 'أكاديمية التفوق التعليمية',
    phoneNote: 'للتواصل والمتابعة: 01000000000',
    groupName: 'مجموعة السبت والاتنين',
    examTitle: 'تقييم الحصة — مراجعة الوحدة',
    dateStr: today,
    durationStr: '25 دقيقة',
    showWatermark: true,
    watermarkText: 'مستر محمود بكري',
  };
}

export function loadBranding(): TeacherBranding {
  const defaults = getDefaultBranding();
  try {
    const raw = localStorage.getItem(BRANDING_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<TeacherBranding>;
    return {
      ...defaults,
      ...parsed,
      teacherName: parsed.teacherName?.trim() || 'مستر محمود بكري',
      watermarkText: parsed.watermarkText?.trim() || 'مستر محمود بكري',
    };
  } catch {
    return defaults;
  }
}

export function saveBranding(branding: TeacherBranding): void {
  try {
    localStorage.setItem(BRANDING_KEY, JSON.stringify(branding));
  } catch {
    // ignore quota errors
  }
}

export function loadSavedAssessments(): GeneratedAssessment[] {
  try {
    const raw = localStorage.getItem(ASSESSMENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as GeneratedAssessment[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveAssessmentToHistory(
  assessment: GeneratedAssessment
): GeneratedAssessment[] {
  const list = loadSavedAssessments();
  const filtered = list.filter((item) => item.id !== assessment.id);
  const updated = [assessment, ...filtered].slice(0, 60);
  try {
    localStorage.setItem(ASSESSMENTS_KEY, JSON.stringify(updated));
  } catch {
    // ignore quota errors
  }
  return updated;
}

export function deleteAssessmentFromHistory(id: string): GeneratedAssessment[] {
  const updated = loadSavedAssessments().filter((item) => item.id !== id);
  try {
    localStorage.setItem(ASSESSMENTS_KEY, JSON.stringify(updated));
  } catch {
    // ignore
  }
  return updated;
}

export function loadWeaknessLogs(): WeaknessLog[] {
  try {
    const raw = localStorage.getItem(WEAKNESS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as WeaknessLog[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveWeaknessLog(log: WeaknessLog): WeaknessLog[] {
  const list = loadWeaknessLogs();
  const updated = [log, ...list].slice(0, 100);
  try {
    localStorage.setItem(WEAKNESS_KEY, JSON.stringify(updated));
  } catch {
    // ignore
  }
  return updated;
}

export function deleteWeaknessLog(id: string): WeaknessLog[] {
  const updated = loadWeaknessLogs().filter((item) => item.id !== id);
  try {
    localStorage.setItem(WEAKNESS_KEY, JSON.stringify(updated));
  } catch {
    // ignore
  }
  return updated;
}
