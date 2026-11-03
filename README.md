# EEG Viewer

**A full-stack research prototype for reviewing EEG recordings, model-flagged intervals, and associated video.**

Independently designed and developed by [Daffa Fariq](https://github.com/4ffaad) as a final-year project. This software is for research and demonstration only; model outputs do not diagnose seizures and are not a substitute for clinical judgement.

## What it does

| Workflow | Overview |
| --- | --- |
| **EEG review** | Displays EEG recordings and intervals flagged by the configured H5 model. |
| **EEG + video review** | Shows an uploaded video alongside EEG. It aligns clips only when supported metadata produces a unique match; unmatched clips remain viewable without claiming synchronization. |
| **Experimental video analysis** | Runs a separate pose-extraction and VSViG workflow on a standalone clip, with supported Grad-CAM output. Its results are independent of the EEG model. |

## How it is built

- **Frontend:** Next.js, React, and TypeScript
- **Backend:** Python and FastAPI
- **Data:** PostgreSQL plus encrypted local file storage
- **Runtime:** Docker Compose

The browser sends requests to the API; EEG and video processing run in separate backend workflows. Recordings are stored outside PostgreSQL, encrypted at rest, and returned only to the account that owns the case.

## Run the demo

### Requirements

- Git
- Docker Desktop
- Node.js 22 or newer
- Internet access for the first build and pinned video-model assets

### Workflow-only demo

```sh
git clone https://github.com/4ffaad/FYP-MDS01.git eeg-viewer
cd eeg-viewer
node scripts/demo.mjs --development-stub
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000) and create a local account. This mode is for exploring the workflow; its EEG scores are synthetic and it does not run the H5 model.

### Reviewed H5 model workflow

The default research profile is started with:

```sh
node scripts/demo.mjs
```

It requires the reviewed model and contract at `backend/model/best_seizure_model.h5` and `backend/model/model-contract.json`. These files are intentionally excluded from Git and must be obtained through an authorized project handover. The app checks them at startup and stops if they are missing or do not match the reviewed contract.

## Research and privacy limits

- This is a local research prototype, not a clinical product or institutional deployment.
- Model scores are research outputs, not diagnoses or treatment recommendations.
- Use synthetic or institutionally approved data only. Local services bind to `127.0.0.1`; do not expose them to a network.
- The current app supports owner-only access. Shared clinician roles and case sharing are not implemented.
- Encryption at rest and access checks do not replace a production security review.

## Project guides

- [Local setup and troubleshooting](docs/setup.md)
- [Architecture and security boundaries](docs/architecture.md)
- [EEG and synchronized video walkthrough](docs/inference-walkthrough.md)
- [Backend guide](docs/backend.md)
- [Frontend guide](docs/frontend.md)
- [Video analysis runbook](docs/video-detection.md)
- [Documentation index](docs/README.md)
