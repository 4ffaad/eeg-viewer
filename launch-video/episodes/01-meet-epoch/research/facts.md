# BRIEF
- Source: Epoch FYP repo (/Users/daffa/Dev/fyp), landing page copy (frontend/src/components/landing) and AGENTS.md.
- One claim: Epoch puts every flagged EEG window next to the signal and the camera clip it came from, so review starts where to look first.
- Role framing: the clinician/reviewer decides; Epoch scores windows and lines up evidence. Scores are a prompt to look, not a diagnosis.
- CTA: no comment keyword (FYP intro). End card: "Epoch — final year project, research prototype".
- Length: ~45 s, 9:16 (user request; longer than the 22-30 s default).
- Audience: general/technical mix.

# Facts (source: landing copy unless noted)
- Old way: paging through hours of trace by hand, then hunting for the matching video by timestamp.
- Intake: drop a patient folder; recordings, clips and an optional report become one case, encrypted on arrival.
- Formats: EDF or Nicolet, kept whole.
- Storage: AES-GCM encrypted, files outside the database; owner-only access (AGENTS.md).
- Viewer: whole recording on 18 channels, timing, gaps and annotations kept.
- Model input: 256 Hz, 18 bipolar channels, 4-second windows, 2-second stride (AGENTS.md).
- Scores: every four-second window gets a score. High scores are a prompt to look, not a diagnosis. No flag is not a clean result.
- Video: clips play on the EEG clock; where no camera was recording, the gap stays visible.
- Video detection: separate VSViG + Lightweight OpenPose pipeline (AGENTS.md).
- Deletion: deleting a case removes its files, results and report (AGENTS.md).
- All outputs research-only (AGENTS.md). Demo data synthetic.
