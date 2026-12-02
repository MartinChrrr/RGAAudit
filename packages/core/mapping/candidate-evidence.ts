import type { CollectedData } from '../analyzer/data-collector';

/** An inventory observation, never a machine or human conformance decision. */
export interface CandidateEvidence {
  source: 'images' | 'frames' | 'media' | 'specialized';
  selector: string;
  elementIndex: number;
  state: 'observed' | 'missing' | 'not_applicable' | 'to_review' | 'proof' | 'violation' | 'manual';
  proof: string[];
  limits: string[];
  humanChecks: string[];
  context?: string;
}

const MAX_CANDIDATES = 200;
const boundedLines = (lines: string[]) => lines.slice(0, 20).map((line) => line.slice(0, 2_000));

/** Read the explicit evidence of recent sessions; old sessions remain supported. */
export function extractCandidateEvidence(criterionId: string, data: CollectedData | null): CandidateEvidence[] {
  if (!data) return [];
  const candidates: CandidateEvidence[] = [];
  let truncated = false;
  const add = (candidate: CandidateEvidence) => {
    if (candidates.length >= MAX_CANDIDATES) { truncated = true; return; }
    const textTruncated = [candidate.proof, candidate.limits, candidate.humanChecks]
      .some((lines) => lines.length > 20 || lines.some((line) => line.length > 2_000))
      || (candidate.context?.length ?? 0) > 4_000;
    candidates.push({
      source: candidate.source,
      selector: candidate.selector,
      elementIndex: candidate.elementIndex,
      state: candidate.state,
      proof: boundedLines(candidate.proof),
      limits: textTruncated
        ? [...boundedLines(candidate.limits).slice(0, 19), 'Texte de preuve abrégé dans la revue ; consulter l’annexe pour le relevé collecté.']
        : boundedLines(candidate.limits),
      humanChecks: boundedLines(candidate.humanChecks),
      ...(candidate.context ? { context: candidate.context.slice(0, 4_000) } : {}),
    });
  };

  for (const [elementIndex, image] of (data.images ?? []).entries()) {
    const evidence = image.evidence?.find((item) => item.criterionId === criterionId);
    if (evidence) add({
      ...evidence, source: 'images', selector: image.selector, elementIndex,
      humanChecks: evidence.humanChecks ?? [],
      context: [image.altAttribute ? `Alternative déclarée : ${image.altAttribute}` : '', image.detailedDescription, image.surroundingText].filter(Boolean).join('\n'),
    });
  }
  for (const [index, frame] of (data.frames ?? []).entries()) {
    const evidence = frame.titleEvidence;
    if (evidence?.criterionId === criterionId) add({
      ...evidence, source: 'frames', selector: frame.selector, elementIndex: frame.elementIndex ?? index,
    });
  }
  for (const [elementIndex, media] of (data.media ?? []).entries()) {
    const evidence = media.evidence?.find((item) => item.criterionId === criterionId);
    if (evidence) add({
      ...evidence, source: 'media', selector: media.selector, elementIndex,
      humanChecks: evidence.humanChecks ?? [],
      context: [media.accessibleName, media.fallbackText, media.surroundingText].filter(Boolean).join('\n'),
    });
  }
  for (const [elementIndex, item] of (data.specializedContent ?? []).entries()) {
    if (item.kind === 'document' && item.criterionIds.includes(criterionId) && item.documentEvidence) add({
      ...item.documentEvidence, source: 'specialized', selector: item.selector, elementIndex, context: item.context,
    });
  }
  if (truncated && candidates.length > 0) {
    const last = candidates[candidates.length - 1]!;
    last.limits = [...last.limits.slice(0, 19), `Revue limitée à ${MAX_CANDIDATES} preuves candidates par critère ; consulter l’annexe pour les autres éléments.`];
  }
  return candidates;
}
