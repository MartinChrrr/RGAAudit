import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ReviewWorkspace, { type ReviewData } from '../components/ReviewWorkspace';

const review: ReviewData = {
  updatedAt: '2026-09-11T00:00:00.000Z',
  coverage: {
    total: 106,
    integrated: 27,
    machineSignal: 26,
    humanReview: 101,
    full: 5,
    partial: 21,
    manualShell: 80,
  },
  summary: {
    total: 1,
    reviewed: 0,
    compliant: 0,
    nonCompliant: 0,
    notApplicable: 0,
    notTested: 1,
  },
  pages: [{
    url: 'https://example.com/',
    criteria: [{
      rgaaId: '1.1',
      title: 'Chaque image porteuse d’information a-t-elle une alternative textuelle ?',
      theme: 'Images',
      coverage: 'partial',
      humanLevel: 'H2',
      implementationLot: 0,
      wcag: ['1.1.1'],
      machineStatus: 'needs_review',
      humanStatus: 'not_tested',
      comment: '',
      reviewedAt: null,
      violationsCount: 0,
      incompletesCount: 1,
      elements: [{ selector: 'img#logo', flags: [] }],
      manualChecks: [],
    }],
  }],
};

describe('ReviewWorkspace', () => {
  it('displays candidate proof, limits and checks, keeps the human decision and opens the indexed annex', async () => {
    const user = userEvent.setup();
    const onOpenAnnex = vi.fn();
    const candidateReview: ReviewData = {
      ...review,
      pages: [{ ...review.pages[0]!, criteria: [{
        ...review.pages[0]!.criteria[0]!, rgaaId: '1.4', coverage: 'manual_shell',
        humanStatus: 'not_tested', machineStatus: 'needs_review', proofStatus: 'linked',
        elements: [{ selector: 'img.shared', elementIndex: 0, flags: [] }, { selector: 'img.shared', elementIndex: 1, flags: [] }],
        evidence: [{
          kind: 'candidate', source: 'images', state: 'not_applicable', rule: 'collector-images',
          selector: 'img.shared', elementIndex: 1, target: ['img.shared'], html: '',
          description: 'Observation sans verdict', proof: ['Aucun indice CAPTCHA observé'],
          limits: ['L’applicabilité reste à vérifier'], humanChecks: ['Comparer les moyens d’accès'],
        }],
      }] }],
    };
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: true, json: async () => ({ review: candidateReview }) } as Response);
    render(<ReviewWorkspace sessionId="session-1" review={candidateReview} onOpenAnnex={onOpenAnnex} />);

    await user.click(screen.getByText(/observation candidate — décision humaine requise/));
    expect(screen.getByText('Aucun indice CAPTCHA observé')).toBeVisible();
    expect(screen.getByText('L’applicabilité reste à vérifier')).toBeVisible();
    expect(screen.getByText('Comparer les moyens d’accès')).toBeVisible();
    expect(screen.getByRole('combobox', { name: 'Décision humaine pour le critère 1.4' })).toHaveValue('not_tested');
    expect(screen.queryByText(/Preuve manquante/)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /examiner dans l’annexe images/i }));
    expect(onOpenAnnex).toHaveBeenCalledWith(expect.objectContaining({ criterionId: '1.4', selectors: ['img.shared', 'img.shared'], elementIndexes: [0, 1] }));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Décision humaine pour le critère 1.4' }), 'non_compliant');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(fetchMock).toHaveBeenCalledWith('/api/audit/session-1/decision', expect.objectContaining({ body: JSON.stringify({ pageUrl: 'https://example.com/', criterionId: '1.4', status: 'non_compliant', comment: '' }) }));
    fetchMock.mockRestore();
  });

  it('ouvre l’annexe pertinente avec la page et les éléments du critère', async () => {
    const onOpenAnnex = vi.fn();
    const user = userEvent.setup();
    render(
      <ReviewWorkspace
        sessionId="session-1"
        review={review}
        onOpenAnnex={onOpenAnnex}
      />,
    );

    expect(screen.getByTestId('criterion-signals-1.1')).toHaveTextContent('img#logo');

    await user.click(screen.getByRole('button', { name: /examiner dans l’annexe images/i }));

    expect(onOpenAnnex).toHaveBeenCalledWith({
      tab: 'images',
      pageUrl: 'https://example.com/',
      criterionId: '1.1',
      selectors: ['img#logo'],
      elementIndexes: [],
    });
  });

  it('annonce clairement les anomalies détectées par la machine', () => {
    const reviewWithViolation: ReviewData = {
      ...review,
      pages: [{
        ...review.pages[0],
        criteria: [{
          ...review.pages[0].criteria[0],
          rgaaId: '3.2',
          title: 'Le contraste du texte est-il suffisamment élevé ?',
          machineStatus: 'probable_issue',
          violationsCount: 1,
        }],
      }],
    };

    render(<ReviewWorkspace sessionId="session-1" review={reviewWithViolation} />);

    expect(screen.getByText('Anomalies détectées')).toBeInTheDocument();
  });

  it('affiche la preuve axe liée au critère', () => {
    render(
      <ReviewWorkspace
        sessionId="session-1"
        review={{
          ...review,
          pages: [{
            ...review.pages[0],
            criteria: [{
              ...review.pages[0].criteria[0],
              evidence: [{
                proofId: 'proof-1',
                resultId: 'result-1',
                pageUrl: 'https://example.com/',
                criterionId: '1.1',
                kind: 'violation',
                rule: 'image-alt',
                description: 'Images must have alternate text',
                selector: 'img#logo',
                target: ['img#logo'],
                html: '<img id="logo">',
                context: 'Parent HTML: <main>…</main>',
              }],
            }],
          }],
        }}
      />,
    );

    expect(screen.getByTestId('criterion-evidence-1.1')).toHaveTextContent('image-alt');
    expect(screen.getByTestId('criterion-evidence-1.1')).toHaveTextContent('Parent HTML:');
    expect(screen.getByTestId('criterion-evidence-1.1')).toHaveTextContent('proof-1');
    expect(screen.getByRole('link', { name: 'ouvrir la page auditée' })).toHaveAttribute('href', 'https://example.com/');
  });

  it('rend explicite l’absence de preuve automatique', () => {
    render(
      <ReviewWorkspace
        sessionId="session-1"
        review={{
          ...review,
          pages: [{
            ...review.pages[0],
            criteria: [{
              ...review.pages[0].criteria[0],
              proofStatus: 'missing',
              missingProofs: ['Aucune preuve rattachée'],
            }],
          }],
        }}
      />,
    );

    expect(screen.getByText(/Preuve manquante — revue manuelle requise/)).toBeInTheDocument();
    expect(screen.getByText(/Aucune preuve rattachée/)).toBeInTheDocument();
  });

  it('affiche la couverture partielle séparément du signal machine', () => {
    render(<ReviewWorkspace sessionId="session-1" review={review} />);

    expect(screen.getByText('Couverture partielle')).toBeInTheDocument();
    expect(screen.getByText('À vérifier')).toBeInTheDocument();
  });

  it('affiche les étapes de couverture sans les confondre avec le verdict humain', () => {
    render(
      <ReviewWorkspace
        sessionId="session-1"
        review={{
          ...review,
          pages: [{
            ...review.pages[0],
            criteria: [{
              ...review.pages[0].criteria[0],
              coverageStatuses: ['integrated', 'machine_signal', 'not_tested'],
            }],
          }],
        }}
      />,
    );

    expect(screen.getByText('Intégré')).toBeInTheDocument();
    expect(screen.getByText('Signal machine')).toBeInTheDocument();
    expect(screen.getByText('Non testé')).toBeInTheDocument();
    expect(screen.getByText('À vérifier')).toBeInTheDocument();
  });

  it('affiche l’historique quand une décision a été révisée', () => {
    render(
      <ReviewWorkspace
        sessionId="session-1"
        review={{
          ...review,
          decisionHistory: [{
            pageUrl: 'https://example.com/audit?token=secret-value',
            criterionId: '1.1',
            status: 'not_tested',
            comment: 'Première décision à vérifier',
            reviewedAt: null,
          }],
        }}
      />,
    );

    expect(screen.getByTestId('review-history')).toHaveTextContent('Historique des décisions (1)');
    expect(screen.getByTestId('review-history')).toHaveTextContent('Première décision à vérifier');
    expect(screen.getByTestId('review-history')).toHaveTextContent('https://example.com/audit [paramètres masqués]');
    expect(screen.getByTestId('review-history')).not.toHaveTextContent('secret-value');
  });

  it('masque aussi une URL invalide dans l’historique', () => {
    render(
      <ReviewWorkspace
        sessionId="session-1"
        review={{
          ...review,
          decisionHistory: [{
            pageUrl: 'not-a-url?secret-value',
            criterionId: '1.1',
            status: 'not_tested',
            comment: 'URL invalide',
            reviewedAt: null,
          }],
        }}
      />,
    );

    expect(screen.getByTestId('review-history')).toHaveTextContent('[URL masquée]');
    expect(screen.getByTestId('review-history')).not.toHaveTextContent('secret-value');
  });

  it('affiche le périmètre des 106 critères', () => {
    render(<ReviewWorkspace sessionId="session-1" review={review} />);

    expect(screen.getByTestId('review-coverage-summary')).toHaveTextContent('Critères intégrés');
    expect(screen.getByTestId('review-coverage-summary')).toHaveTextContent('106');
    expect(screen.getByTestId('review-coverage-summary')).toHaveTextContent('Revue humaine requise');
  });

  it('met la décision humaine au premier plan après validation', () => {
    render(
      <ReviewWorkspace
        sessionId="session-1"
        review={{
          ...review,
          pages: [{
            ...review.pages[0],
            criteria: [{
              ...review.pages[0].criteria[0],
              humanStatus: 'non_compliant',
              machineStatus: 'no_issue_detected',
            }],
          }],
        }}
      />,
    );

    expect(screen.getByText('Auditeur : Non conforme')).toBeInTheDocument();
    expect(screen.getByText('Signal automatique : Aucune anomalie détectée')).toBeInTheDocument();
  });

  it('enregistre une décision humaine et son commentaire depuis le résultat', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ review }),
    } as Response);

    render(<ReviewWorkspace sessionId="session-1" review={review} />);

    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Décision humaine pour le critère 1.1' }),
      'non_compliant',
    );
    await user.type(screen.getByLabelText('Commentaire ou preuve'), 'Alt à corriger sur le logo.');
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));

    expect(fetchMock).toHaveBeenCalledWith('/api/audit/session-1/decision', expect.objectContaining({
      method: 'PATCH',
      body: JSON.stringify({
        pageUrl: 'https://example.com/',
        criterionId: '1.1',
        status: 'non_compliant',
        comment: 'Alt à corriger sur le logo.',
      }),
    }));
    expect(await screen.findByRole('button', { name: 'Enregistré' })).toBeInTheDocument();

    fetchMock.mockRestore();
  });

  it('autorise une décision humaine sans commentaire', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ review }),
    } as Response);

    render(<ReviewWorkspace sessionId="session-1" review={review} />);

    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Décision humaine pour le critère 1.1' }),
      'compliant',
    );
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));

    expect(fetchMock).toHaveBeenCalledWith('/api/audit/session-1/decision', expect.objectContaining({
      method: 'PATCH',
      body: JSON.stringify({
        pageUrl: 'https://example.com/',
        criterionId: '1.1',
        status: 'compliant',
        comment: '',
      }),
    }));
    expect(await screen.findByRole('button', { name: 'Enregistré' })).toBeInTheDocument();

    fetchMock.mockRestore();
  });
});
