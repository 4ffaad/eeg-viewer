# Bring in a new EEG/VEEG dataset

Use this checklist to scope support for one named dataset. “Accept any VEEG”
is not a testable model requirement: reader support, waveform display, and
valid model analysis are separate capabilities.

## Current reader limits

| Source files | Current parser boundary | Model implications |
| --- | --- | --- |
| Continuous EDF in `.edf` files | Requires a uniform 256 Hz rate, matching sample counts, continuous timelines, supported physical dimensions, and electrode labels that map unambiguously to the configured montage. EDF+D gaps are rejected. | Inputs must be convertible to the reviewed 18-channel bipolar model contract. EDF sources at other or mixed rates are rejected; no general EDF resampler is configured. |
| Nicolet `.data` plus same-stem `.head` | Read through MNE; requires 256 Hz, valid unambiguous channel labels, and bounded signal size. | Must provide the electrodes needed to derive the reviewed montage. |
| Legacy Nicolet `.e` | The project has a dedicated parser for the supplied legacy format, including segment timing. It accepts the reviewed 256 Hz form or its documented 500 Hz source path with 500-to-256 Hz resampling. | The required electrodes must be uniquely identified. Gaps remain represented in the timeline. This parser has been checked against supplied recordings, not an official Nicolet specification. |
| Other containers or vendor formats | Not supported by the current EEG reader. | A new parser and format-specific validation are needed before analysis. |

Even an accepted file can fail the model contract. The local H5 research profile
expects float32 windows shaped `(N, 1024, 18)`, at 256 Hz, with four-second
windows every two seconds. The hosted Render demo uses a labeled development
stub and does not run this H5 model.

## Dataset-owner handoff

Fill this out using technical details only. Do not put names, dates of birth,
medical record numbers, source filenames, or patient files in GitHub, chat, the
public demo, or a pull request.

| Question | Dataset-owner answer |
| --- | --- |
| Dataset name and version | |
| Organization and contact for technical questions | |
| Permission to parse, evaluate, and retain research outputs | |
| Recorder/vendor and acquisition software versions | |
| File extensions and archive/folder layout | |
| Signal rates, including per-channel or mixed-rate behavior | |
| Channel labels, reference, montage, physical units, and missing-channel patterns | |
| Known acquisition gaps, clock changes, or discontinuous EDF+ records | |
| Annotation format and who produced/adjudicated the labels | |
| Exact target task and label definitions | |
| Video formats, frame rates, and synchronization clocks, if video is in scope | |
| Approved secure environment for representative examples and evaluation | |

The owner should provide representative files only through an approved secure
research environment. Include edge cases such as alternate recorder versions,
missing channels, non-default units, and acquisition gaps. Keep patient-level
identity mapping inside the institution; use opaque IDs for split and evaluation
manifests.

## Work required before analysis

1. **Confirm rights and task.** Define the prediction target, event timing, and
   intended population with the dataset owner. Reader support alone does not
   establish permission or seizure-detection validity.
2. **Inventory and parse.** Record header-derived technical metadata without
   exposing patient identifiers. Extend the parser for observed file variants,
   and test units, channel mapping, timestamps, gaps, malformed files, and
   resource limits on approved examples.
3. **Check model compatibility.** Confirm the exact model's training
   preprocessing, montage, rates, window labels, and score meaning. If they do
   not match this dataset, add a separately reviewed model profile; do not
   silently rename, invent, interpolate, or resample channels to make the shape
   fit.
4. **Evaluate at patient level.** Keep patients disjoint across development,
   calibration, and held-out evaluation. Have qualified domain experts review
   sensitivity, specificity, false alerts per recording-hour, event timing,
   calibration, uncertainty, and relevant subgroups.
5. **Ship a versioned profile.** Pin and hash the artifact, preprocessing,
   channel mapping, label definition, and evaluation report. Make unsupported
   inputs return “not analyzed.” Keep the profile research-only until its
   intended use has been independently reviewed.
6. **Deploy only in an approved environment.** Prove access controls, durable
   encrypted storage, key recovery, deletion, monitoring, and incident handling
   before processing any restricted data. The free hosted demo is synthetic-only.

## First practical step

Ask one dataset owner to complete the handoff table and identify one approved
representative recording. Then run a compatibility audit against the current
reader and model contract before changing the UI or enabling inference. Keep
that file in the approved environment; a technical summary is enough to plan
the parser work.
