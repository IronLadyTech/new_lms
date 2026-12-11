import { doc, getDoc } from 'firebase/firestore';
import { db } from '../firebase/config';
import { DEFAULT_QUIZZES, cleanQuiz } from '../data/lepQuizzes';

/*
 * Same source as the app (services/quizzes.js): the team edits quizzes in the
 * CMS (cms_practice/{quizId}); until they save one, the starting questions.
 */
export async function loadQuiz(quizId) {
  const fallback = DEFAULT_QUIZZES[quizId] || null;
  if (!db) return fallback;
  try {
    const snap = await getDoc(doc(db, 'cms_practice', quizId));
    if (snap.exists() && snap.data()?.published !== false) return cleanQuiz(snap.data(), fallback);
  } catch {
    /* offline or not saved yet: the starting questions */
  }
  return fallback;
}
