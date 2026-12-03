# AnyPPT

**The next slide doesn't exist. Yet.**

AnyPPT is a predictive, environment-aware presentation engine. It listens to an authorized live conversation, understands the presentation and its source materials, anticipates what the presenter may need next, and prepares a slide before the presenter advances.

AnyPPT 是面向现场表达的预测式演示引擎，而非另一个演讲前生成 PPT 的工具。它让演示适应人，而不是让人适应演示。

## Core experience

1. Import an existing deck and optional supporting material, or start with a blank presentation.
2. Start a live session with participant awareness and permission.
3. Speak naturally. AnyPPT continuously interprets speech and context, retrieves existing slides, and speculatively generates missing visual material.
4. Press Next. The selected ready slide appears immediately; the presenter remains in control.
5. During Q&A, prepare relevant evidence or clearly labelled live analysis, then return to the original presentation path.

## Design principles

- Zero-prompt interaction during the presentation.
- Predict before demand, not merely transcribe after speech.
- Reuse existing material before generating new content.
- Never automatically expose speculative content to the audience.
- Never invent research results, measurements or completed work.
- Web-native rendering, stable layout and graceful offline fallback.
- One application, one session state machine; reuse existing infrastructure.

## Specification

- [Product & UX](docs/01-product.md)
- [System architecture & live inference](docs/02-architecture.md)
- [Data, rendering & interfaces](docs/03-contracts.md)
- [Implementation & evaluation](docs/04-roadmap.md)
- [Research & reuse decisions](docs/05-research.md)

Status: **Design v0.1 / proposed implementation baseline**. No application code, performance results or provider validation yet.

Default target: a single presenter with a laptop, one audience display and an authorized room microphone. Classroom and defense use must comply with the relevant AI and recording rules.
