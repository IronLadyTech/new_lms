/**
 * Lesson media, kept on the server.
 *
 * These URLs used to sit in the client catalogue, which every visitor's browser
 * downloads — so a learner who had paid nothing could read them out of the
 * bundle and watch paid content. Unlisted YouTube links are not a control:
 * unlisted only keeps a video out of search, and anyone holding the link can
 * watch with no account at all.
 *
 * Nothing here ever reaches a client that has not been checked. The callable in
 * index.js is the only way out, and it asks paidContentDecision first.
 *
 * Adding a lesson: put it here, not in mbwService.js or bm100 task data. If a
 * URL appears in src/ again it is public, whatever the UI shows.
 */

const { paidContentDecision } = require('./accessTiers');

/**
 * taskId → { program, requiresPaid, url }
 *
 * `requiresPaid` is per lesson rather than per section, because a free taster
 * inside a paid phase is a normal thing to want and the section gate cannot
 * express it.
 */
const LESSON_ASSETS = {
  // MBW — "27 Principles Video", Pre-Preparation. Same recording for every
  // cohort, so it stays here rather than being uploaded per batch.
  'mbw-principles': {
    program: 'mbw',
    requiresPaid: false,
    url: 'https://www.youtube.com/watch?v=uo9xA5xiRWY',
  },
};

/*
 * LEP, Week 2 — the 27 Principles and 5 Rituals sessions.
 *
 * The 27 Principles recording is the one MBW already serves, referenced rather
 * than copied so the two programmes can never drift onto different links.
 * Week 2 is a paid LEP phase, so both are paid lessons here; the MBW entry keeps
 * its own setting.
 */
LESSON_ASSETS['lep-day3-27-principles'] = {
  program: 'lep',
  requiresPaid: true,
  url: LESSON_ASSETS['mbw-principles'].url,
};
LESSON_ASSETS['lep-day3-5-rituals'] = {
  program: 'lep',
  requiresPaid: true,
  url: 'https://d3jv3ztk062m9h.cloudfront.net/videos/LEP%205%20Rituals/output/Practicing%20the%205%20Daily%20Rituals%20of%20Iron%20Lady.m3u8',
};

/*
 * LEP, Week 2 — the other session recordings that are the whole lesson (watch
 * at least 10 minutes, or most of a shorter film, to open the next one). Same
 * links the mobile app plays. Week 2 is paid, as above.
 */
LESSON_ASSETS['lep-day3-brand-roadmap'] = {
  program: 'lep',
  requiresPaid: true,
  url: 'https://iron-lady.s3.ap-south-1.amazonaws.com/videos/Building+and+using+the+Differentiated+Brand+_+0.5%25+League+Roadmap.mp4',
};
// Same 44-second clip the app plays for this lesson; her mentor list opens after it.
LESSON_ASSETS['lep-day3-mentors'] = {
  program: 'lep',
  requiresPaid: true,
  url: 'https://www.youtube.com/watch?v=9S6F0jrgHAs',
};
LESSON_ASSETS['lep-day3-max-value'] = {
  program: 'lep',
  requiresPaid: true,
  url: 'https://www.youtube.com/watch?v=t_9Ni7M_VaM',
};
LESSON_ASSETS['lep-resume-template-study'] = {
  program: 'lep',
  requiresPaid: true,
  url: 'https://www.youtube.com/watch?v=IHn-U2oatcE',
};
LESSON_ASSETS['lep-resume-bootcamp'] = {
  program: 'lep',
  requiresPaid: true,
  url: 'https://www.youtube.com/watch?v=RAfeXhk31l0',
};

/*
 * 100BM, Preparation — the same 27 Principles and 5 Rituals recordings, by
 * reference. Preparation is open to every 100BM learner (the section has no
 * payment gate), so these are free lessons here.
 */
LESSON_ASSETS['bm100-prep-27-principles'] = {
  program: '100bm',
  requiresPaid: false,
  url: LESSON_ASSETS['mbw-principles'].url,
};
LESSON_ASSETS['bm100-prep-5-rituals'] = {
  program: '100bm',
  requiresPaid: false,
  url: LESSON_ASSETS['lep-day3-5-rituals'].url,
};

/** Firestore collection holding per-batch overrides. Staff write, learners never read. */
const LESSON_MEDIA = 'lesson_media';

/** One document per lesson: `<program>__<taskId>`. */
function lessonMediaDocId(program, taskId) {
  return `${program}__${taskId}`;
}

/** Registered lesson ids, for diagnostics. Never the URLs. */
function knownAssetIds() {
  return Object.keys(LESSON_ASSETS);
}

/**
 * Resolve a lesson's media for a given learner.
 *
 * Returns a discriminated result rather than throwing, so the caller decides
 * the transport-level response and the learner gets a reason they can act on.
 */
/**
 * Which URL this learner should get for this lesson.
 *
 * Two or three videos per programme are the same for everyone and live in the
 * code map. The rest are recorded per batch and uploaded by the team, so the
 * same lesson id has a different video depending on which cohort the learner
 * is in. A batch entry always wins over the permanent one; without a batch
 * entry the permanent link is the fallback, which is what makes a half-filled
 * programme work rather than breaking every lesson that has not been uploaded
 * yet.
 *
 * `media` is the stored document for this lesson, or null when none exists.
 */
function pickUrl(asset, media, batchName) {
  const batch = String(batchName || '').trim();
  const byBatch = media?.byBatch || {};
  if (batch && byBatch[batch]) return { url: byBatch[batch], source: 'batch' };
  if (media?.defaultUrl) return { url: media.defaultUrl, source: 'default-stored' };
  if (asset?.url) return { url: asset.url, source: 'permanent' };
  return { url: null, source: null };
}

/**
 * Resolve a lesson's media for a given learner.
 *
 * Returns a discriminated result rather than throwing, so the caller decides
 * the transport-level response and the learner gets a reason they can act on.
 */
function resolveLessonAsset(profile, taskId, now = new Date(), media = null) {
  const id = String(taskId || '').trim();
  if (!id) return { ok: false, reason: 'missing-task-id' };

  const asset = LESSON_ASSETS[id] || null;
  const known = asset?.program || media?.program || null;
  const program = known || (media ? programForTaskId(id) : null);
  // Deliberately the same answer as an unentitled lookup would give for a real
  // lesson: probing ids should not reveal which ones exist.
  if (!program) return { ok: false, reason: 'not-found' };

  // A stored document may raise the requirement for a lesson the code map
  // treats as free, but must not lower one it treats as paid.
  const requiresPaid = Boolean(asset?.requiresPaid) || Boolean(media?.requiresPaid)
    // A batch recording that states no rule of its own is a paid session.
    || !known;

  if (requiresPaid) {
    const decision = paidContentDecision(profile, program, now);
    if (!decision.allowed) {
      return { ok: false, reason: decision.reason, program };
    }
  }

  const { url, source } = pickUrl(asset, media, profile?.batchName);
  if (!url) {
    // Entitled, but the team has not uploaded this batch's recording yet. A
    // distinct reason so the learner is told to wait rather than to pay.
    return { ok: false, reason: 'not-uploaded', program };
  }

  return { ok: true, url, program, gated: requiresPaid, source };
}

/**
 * The programme a task id belongs to. A session recording CX files on a batch
 * carries only a URL, and most sessions are not in the code map, so without
 * this the recording was saved but answered as "not found" for every learner.
 */
function programForTaskId(taskId) {
  const id = String(taskId || '');
  if (/^bm100-/.test(id)) return '100bm';
  if (/^mbw-/.test(id)) return 'mbw';
  if (/^lep-/.test(id)) return 'lep';
  return null;
}

module.exports = {
  LESSON_ASSETS,
  LESSON_MEDIA,
  lessonMediaDocId,
  knownAssetIds,
  pickUrl,
  programForTaskId,
  resolveLessonAsset,
};
