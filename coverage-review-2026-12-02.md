# Vérification de couverture RGAA — 2 décembre 2026

## Suivi du 2 décembre 2026 — liaison des preuves

Ce document conserve le constat initial sur la révision `09ad413` ; les écarts
ci-dessous ne doivent pas être lus comme l’état du patch suivant. Le lot
[suivi dans l’issue #57](https://github.com/MartinChrrr/RGAAudit/issues/57)
raccorde les preuves candidates des annexes et les observations de parcours à
la décision humaine et aux exports. Son périmètre, ses validations et ses
limites sont consignés dans la
[revue du lot](docs/reviews/evidence-linkage-2026-12-02.md).

Les constats relatifs aux compteurs de couverture, aux collectes absentes et
aux protocoles partiels restent hors de ce lot. Ce suivi ne revendique pas
une automatisation complète des 106 critères.

## Conclusion

Le backlog est entièrement rangé en Done, mais RGAAudit n’exécute pas une
vérification complète des 106 critères. Le registre est exhaustif ; les
fonctionnalités mélangent règles, inventaires candidats et procédures humaines.
Des preuves collectées ne sont pas encore reliées à la revue ou à ses décisions.

La priorité recommandée est de terminer cette intégration, puis de compléter
les collectes absentes et les protocoles partiels. Cette revue décrit les
écarts ; elle ne corrige pas le code et ne modifie aucun statut GitHub.

## Périmètre et preuves

- Révision locale examinée : `09ad413c43280009f5334d6f169e099cbd96f6b4`.
- [Project 5](https://github.com/users/MartinChrrr/projects/5/views/1) consulté :
  Todo 0, Ready 0, In Progress 0, Done 55, filtre vide.
- API publique GitHub relue : issues #1 à #56 fermées ; 31 US rattachées aux
  six EPICs. Les 55 cartes ne correspondent pas à 55 critères.
- Registre : [rgaa-4.1.json](packages/core/mapping/rgaa-4.1.json), 106 IDs uniques.
- Comparaison des mécanismes dans le mapper, les collecteurs, les parcours,
  les contrats de rapport, l’API de décision et l’interface de revue.
- Suite existante exécutée : **408 tests réussis** — CLI 5, core 238,
  serveur 80, interface 85. Les premiers échecs `listen EPERM` venaient de la
  sandbox ; la relance autorisée hors sandbox passe.
- Quatre fixtures rejouées avec leurs vrais collecteurs, puis passées à
  `buildReportFromSession` ; un parcours réel à deux étapes rejoué sur
  `e2e/fixtures/test-sites/journey.html`.
- Pour les quatre fixtures de liaison, les résultats axe sont volontairement
  vides afin d’isoler les preuves du collecteur. Le parcours à deux étapes
  utilise aussi l’analyse réelle du moteur ; aucun site externe n’a été audité.
- Ce n’est pas une revue manuelle utilisateur complète ni l’exécution
  exhaustive des tests officiels sur les 106 critères.

Référence contrôlée : [critères et tests officiels RGAA 4.1.2](https://accessibilite.numerique.gouv.fr/methode/criteres-et-tests/).
Les attentes de 3.3 concernent le contraste des composants/graphiques ; 4.10
concerne le contrôle des sons automatiques ; 10.12 le changement des espacements ;
10.14 les contenus additionnels issus des styles CSS.

## Chiffres actuels et interprétation

| Mesure dans l’application | Total | Interprétation |
|---|---:|---|
| Critères référencés | 106 | Registre complet et décisions humaines possibles |
| `implementationLot === 0` | 33 | Compteur « intégrés », encore fondé sur les lots historiques |
| `coverage !== manual_shell` | 26 | Compteur « signal machine », pas un nombre de validations complètes |
| `full` | 5 | 2.1, 6.2, 8.1, 8.3 et 8.5 ; qualification déclarée par le mapping |
| `partial` | 21 | Signaux partiels ; plusieurs stratégies restent `MANUAL_ONLY` |
| `manual_shell` | 80 | Comprend de nombreuses collectes effectivement développées |
| Critères avec au moins une règle axe ou un flag déclaré | 66 | Le badge par critère utilise cette autre formule |
| Critères comptés comme nécessitant une revue humaine | 101 | Calcul `coverage !== full`, pas nombre d’audits réellement revus |

Les compteurs 33/26/80 ne mesurent donc pas à eux seuls tout ce qui a été livré.
Inversement, la présence d’un inventaire, d’un titre de critère ou d’un test de
rendu ne suffit pas à considérer le critère entièrement vérifié.

L’inventaire technique des 106 entrées se répartit ainsi, sans double comptage :

| Canal | Nombre | Ce qui existe |
|---|---:|---|
| R | 26 | Règles, flags ou heuristiques des entrées déclarées full/partial |
| C | 40 | Flags et observations de critères conservés en revue humaine |
| A | 20 | Inventaires candidats spécialisés dans les annexes |
| J | 17 | Observations de parcours explicitement étiquetées par critère |
| K | 1 | Transitions de focus enregistrées sans étiquette 12.8 |
| M | 2 | Revue humaine ; pas de collecteur ou scénario dédié trouvé (3.3, 10.14) |

Cette classification décrit les chemins présents dans le code. **Ce n’est ni
un taux de conformité ni un décompte de 103 critères entièrement testés.**
Les canaux A/J peuvent ne fournir qu’un indice très partiel, voire une entrée
d’inventaire nécessitant entièrement l’expertise humaine.

## Écarts confirmés

### F1 — Preuves des annexes absentes de la revue principale — priorité haute

Le collecteur conserve des preuves structurées dans `ImageData.evidence`,
`FrameData.titleEvidence`, `MediaData.evidence` et
`SpecializedContentData.documentEvidence`. Le mapper ne les fusionne pas dans
les éléments du critère : il utilise essentiellement `dataCollectorFlags`.
L’espace de revue considère alors la preuve comme manquante.

Reproductions locales :

| Fixture | Critère | Collecte | Revue générée |
|---|---|---|---|
| images/us-51-images-candidates.html | 1.4 | 3 images ; preuve CAPTCHA observée | elements [], evidence [], proofStatus missing |
| frames/with-title.html | 2.2 | 1 cadre ; titleEvidence produit par le collecteur | elements [], evidence [], proofStatus missing |
| media/us-49-media-with-tracks.html | 4.3 | 1 vidéo ; piste captions observée | elements [], evidence [], proofStatus missing |
| documents/us-52-documents-candidates.html | 13.3 | 2 documents ; MIME/taille/download déclarés | elements [], evidence [], proofStatus missing |

Pour ces quatre reproductions, les badges sont également
`planned, not_tested`, malgré la collecte existante.

Le même mécanisme concerne les 20 critères du canal A ; la reproduction
détaillée a porté sur les quatre représentants ci-dessus, pas sur chaque cas
possible des vingt critères.

Sources : [extractElements](packages/core/mapping/mapper.ts#L406),
[construction de la revue](packages/server/services/report.service.ts#L714),
[getProofStatus](packages/server/services/report.service.ts#L828).

Stories concernées, notamment : #49, #51, #52, #54 et #55, dont les critères
d’acceptation demandent des preuves accessibles dans la revue et le rapport.

### F2 — Observation de parcours visible mais sans décision rattachable — priorité haute

Les observations de contexte et de clavier portent leurs propres
`criterionIds`. L’interface de décision et son API ne s’appuient que sur les
critères rattachés à `step.evidence`.

Reproduction sur journey.html :

1. Clic sur #next : le contexte détecte notamment 7.5.
2. La preuve DOM du bouton ne porte que 8.7 et 11.9 dans cette exécution.
3. Aucun éditeur de décision 7.5 n’est généré pour cette observation.
4. L’API vérifie la présence de 7.5 dans la preuve choisie ; ce cas échoue à
   la validation avec HTTP 400 selon le contrat actuel.

Une décision générale reste possible dans la revue d’un critère. C’est la
décision directement attachée à cette observation de parcours qui manque.

Sources : [buildContextObservation](packages/core/journey/journey.ts#L764),
[mapCriteriaForEvidence](packages/core/journey/journey.ts#L1014),
[éditeurs de décision](packages/web/src/pages/JourneyRun.tsx#L474),
[validation de l’API](packages/server/routes/journey.routes.ts#L128).
Stories : #33 et #46 à #48, ainsi que les observations des autres parcours.

### F3 — Statuts d’intégration et compteurs incohérents — priorité haute

- Le compteur des critères intégrés et le badge `planned` dépendent toujours
  de `implementationLot === 0`.
- 73 critères restent donc « planifiés », y compris des critères dotés
  maintenant de collecteurs dédiés (exemples reproduits : 1.4, 2.2, 4.3, 13.3).
- Le total « signal machine » compte 26 entrées full/partial, alors que le badge
  par critère regarde l’existence d’une règle ou d’un flag, soit 66 entrées.

Il faut définir explicitement les capacités livrées (règle, preuve, protocole,
revue humaine) et calculer les indicateurs à partir de ces capacités. Passer
arbitrairement toutes les entrées en full masquerait leurs limites.

Sources : [summarizeCoverage](packages/core/mapping/mapper.ts#L129),
[badges](packages/core/domain/review.ts#L83),
[badge par critère](packages/server/services/report.service.ts#L726).
Stories existantes de référence : #29 et #30.

### F4 — Deux critères sans collecte dédiée — compléments à planifier

- **3.3** : aucune règle ou collecte dédiée au contraste non textuel des
  composants et graphiques. Le registre précise correctement que
  `color-contrast-enhanced` concerne le contraste renforcé du texte.
  Un reliquat dans l’extracteur serveur associe pourtant encore cette règle
  à 3.3 ; il n’apporte pas de couverture effective au mapper actuel.
- **10.14** : une consigne de test manuel existe, mais aucun scénario dédié
  ne compare les apparitions CSS au survol, au focus et à l’activation.
  Les actions disponibles du moteur sont navigate, click, fill, press, wait ;
  aucun rejeu hover dédié n’a été trouvé.

Ces critères sont présents et décidables humainement dans le registre. Ce sont
les collectes et l’assistance spécialisée à la vérification qui manquent.
10.14 figure déjà dans le périmètre de #36 ; une story de complément devra
expliciter l’écart plutôt que dupliquer cette story.

Sources : [registre](packages/core/mapping/rgaa-4.1.json),
[extracteur contraste](packages/server/services/report.service.ts#L850),
[probes de présentation](packages/core/analyzer/data-collector.ts#L2344),
[documentation US-27](docs/features/us-27-presentation.md).

### F5 — Ordre de tabulation 12.8 : observations sans liaison au critère

La transition #next → #name est effectivement observée par une étape press Tab.
Dans la reproduction, `keyboard.criterionIds` est vide ; le code ne produit
jamais explicitement l’identifiant 12.8. Les critères ajoutés concernent les
blocages (7.3, 12.9) et la visibilité du focus (10.7).

Le périmètre validé par le client reste les actions press du parcours, sans
tabulation exhaustive de toute la page. Le travail restant consiste à relier
les transitions configurées à 12.8 et à leur décision humaine, avec un test
d’intégration qui porte réellement sur cette liaison.

Sources : [buildKeyboardObservation](packages/core/journey/journey.ts#L893),
[US-28](docs/features/us-28-keyboard-animation-cryptic.md).
Story #37.

### F6 — Protocoles encore très partiels à documenter et compléter

- **4.10** : un changement de signal sonore peut orienter un parcours vers le
  critère. L’inventaire média l’exclut explicitement de ses preuves dédiées.
  Le relevé n’établit ni la durée du son ni l’existence d’un contrôle de volume
  indépendant ; les sons déjà présents avant/après peuvent échapper à la
  différence de contexte. Une collecte dédiée doit compléter cette base.
- **10.12** : le signal axe `avoid-inline-spacing` est disponible. Aucune
  sonde ne redéfinit tous les espacements puis ne compare la perte de contenu
  ou de fonctionnalité ; la vérification complète reste manuelle.
- **10.4** : la sonde CSS zoom 200 % est documentée et disponible. Elle ne
  remplace pas un protocole de zoom texte navigateur.
- **13.3 / 13.4** : les documents sont recensés via leurs déclarations DOM,
  sans téléchargement, analyse locale du fichier ni comparaison sémantique
  entre versions. Cette limite est clairement documentée et demande une
  vérification humaine ou un lot ultérieur ; ce n’est pas un échec caché du
  collecteur.

Sources : [parcours](packages/core/journey/journey.ts#L764),
[médias](packages/core/analyzer/data-collector.ts#L439),
[documents](docs/features/us-52-documents.md),
[présentation](docs/features/us-27-presentation.md).
Stories de référence : #12, #19, #36, #52.

## Ordre de travail recommandé

Cet ordre est une recommandation issue des constats, pas une nouvelle décision
produit ni des cartes créées dans GitHub.

1. Relier les preuves annexes et les observations de parcours aux critères et
   à la décision humaine (F1/F2) : valeur transverse sur les fonctions déjà livrées.
2. Aligner les capacités, les badges et les compteurs (F3) : visibilité fiable de
   l’avancement et des limites, sans annoncer de conformité.
3. Terminer la liaison de tabulation 12.8 (F5), puis les protocoles
   présentation/espacement et CSS au survol/focus (F4/F6).
4. Ajouter l’assistance au contraste non textuel 3.3 (F4), en cadrant les états
   et les vérifications visuelles humaines.
5. Compléter les sons automatiques et, si souhaité, l’analyse documentaire
   accompagnée (F6), conformément à la priorité historique plus basse des médias.

Pour fermer un prochain lot, ajouter des vérifications qui traversent la chaîne
collecte → revue → décision → rapport. Les 408 tests actuels restent utiles,
mais leur succès n’exerce pas toutes ces liaisons.

## Matrice des 106 critères

Les canaux sont définis dans le tableau précédent. La colonne issue indique un
point d’entrée principal dans le backlog existant, parfois une US générale ;
elle ne constitue pas un certificat d’acceptation de cette issue. Les niveaux
full/partial/manual_shell et les lots sont ceux du registre, conservés tels quels
pour rendre les incohérences visibles.

| Critère | Couverture déclarée | Lot | Canal | Issue de référence | Limite / action |
|---|---|---:|---|---|---|
| 1.1 | Partielle déclarée | 0 | R | #8 | Signal partiel ou périmètre déclaré ; revue selon contexte |
| 1.2 | Partielle déclarée | 0 | R | #8 | Signal partiel ou périmètre déclaré ; revue selon contexte |
| 1.3 | Revue humaine | 2 | C | #41 | Badge Planifié (F3) |
| 1.4 | Revue humaine | 5 | A | #51 | Liaison revue à compléter (F1) |
| 1.5 | Revue humaine | 5 | A | #51 | Liaison revue à compléter (F1) |
| 1.6 | Revue humaine | 5 | A | #51 | Liaison revue à compléter (F1) |
| 1.7 | Revue humaine | 5 | A | #51 | Liaison revue à compléter (F1) |
| 1.8 | Revue humaine | 5 | A | #51 | Liaison revue à compléter (F1) |
| 1.9 | Partielle déclarée | 0 | R | #10 | Signal partiel ou périmètre déclaré ; revue selon contexte |
| 2.1 | Complète déclarée | 0 | R | #9 | Signal partiel ou périmètre déclaré ; revue selon contexte |
| 2.2 | Revue humaine | 2 | A | #54 | Liaison revue à compléter (F1) |
| 3.1 | Revue humaine | 4 | C | #39 | Badge Planifié (F3) |
| 3.2 | Partielle déclarée | 0 | R | #9 | Signal partiel ou périmètre déclaré ; revue selon contexte |
| 3.3 | Revue humaine | 0 | M | #7 | Collecte dédiée absente (F4) |
| 4.1 | Revue humaine | 5 | A | #49 | Liaison revue à compléter (F1) |
| 4.2 | Revue humaine | 5 | A | #49 | Liaison revue à compléter (F1) |
| 4.3 | Revue humaine | 5 | A | #49 | Liaison revue à compléter (F1) |
| 4.4 | Revue humaine | 5 | A | #49 | Liaison revue à compléter (F1) |
| 4.5 | Revue humaine | 5 | A | #49 | Liaison revue à compléter (F1) |
| 4.6 | Revue humaine | 5 | A | #49 | Liaison revue à compléter (F1) |
| 4.7 | Revue humaine | 3 | A | #50 | Liaison revue à compléter (F1) |
| 4.8 | Revue humaine | 5 | A | #55 | Liaison revue à compléter (F1) |
| 4.9 | Revue humaine | 5 | A | #55 | Liaison revue à compléter (F1) |
| 4.10 | Revue humaine | 2 | J | #19 | Décision depuis observation à compléter (F2); sonde partielle (F6) |
| 4.11 | Revue humaine | 4 | A | #50 | Liaison revue à compléter (F1) |
| 4.12 | Revue humaine | 4 | A | #50 | Liaison revue à compléter (F1) |
| 4.13 | Revue humaine | 4 | A | #50 | Liaison revue à compléter (F1) |
| 5.1 | Revue humaine | 2 | C | #42 | Badge Planifié (F3) |
| 5.2 | Revue humaine | 2 | C | #42 | Badge Planifié (F3) |
| 5.3 | Revue humaine | 2 | C | #42 | Badge Planifié (F3) |
| 5.4 | Partielle déclarée | 0 | R | #12 | Signal partiel ou périmètre déclaré ; revue selon contexte |
| 5.5 | Revue humaine | 2 | C | #42 | Badge Planifié (F3) |
| 5.6 | Partielle déclarée | 0 | R | #12 | Signal partiel ou périmètre déclaré ; revue selon contexte |
| 5.7 | Revue humaine | 2 | C | #42 | Badge Planifié (F3) |
| 5.8 | Revue humaine | 0 | C | #34 | Signal partiel ou périmètre déclaré ; revue selon contexte |
| 6.1 | Partielle déclarée | 0 | R | #9 | Signal partiel ou périmètre déclaré ; revue selon contexte |
| 6.2 | Complète déclarée | 0 | R | #9 | Signal partiel ou périmètre déclaré ; revue selon contexte |
| 7.1 | Partielle déclarée | 0 | R | #9 | Signal partiel ou périmètre déclaré ; revue selon contexte |
| 7.2 | Revue humaine | 4 | J | #48 | Décision depuis observation à compléter (F2) |
| 7.3 | Revue humaine | 4 | J | #48 | Décision depuis observation à compléter (F2) |
| 7.4 | Revue humaine | 3 | J | #46 | Décision depuis observation à compléter (F2) |
| 7.5 | Revue humaine | 3 | J | #46 | Décision depuis observation à compléter (F2) |
| 8.1 | Complète déclarée | 0 | R | #10 | Signal partiel ou périmètre déclaré ; revue selon contexte |
| 8.2 | Revue humaine | 0 | C | #34 | Signal partiel ou périmètre déclaré ; revue selon contexte |
| 8.3 | Complète déclarée | 0 | R | #11 | Signal partiel ou périmètre déclaré ; revue selon contexte |
| 8.4 | Partielle déclarée | 0 | R | #11 | Signal partiel ou périmètre déclaré ; revue selon contexte |
| 8.5 | Complète déclarée | 0 | R | #9 | Signal partiel ou périmètre déclaré ; revue selon contexte |
| 8.6 | Partielle déclarée | 0 | R | #9 | Signal partiel ou périmètre déclaré ; revue selon contexte |
| 8.7 | Revue humaine | 2 | C | #35 | Badge Planifié (F3) |
| 8.8 | Partielle déclarée | 0 | R | #11 | Signal partiel ou périmètre déclaré ; revue selon contexte |
| 8.9 | Partielle déclarée | 0 | R | #9 | Signal partiel ou périmètre déclaré ; revue selon contexte |
| 8.10 | Revue humaine | 2 | C | #35 | Badge Planifié (F3) |
| 9.1 | Partielle déclarée | 0 | R | #9 | Signal partiel ou périmètre déclaré ; revue selon contexte |
| 9.2 | Revue humaine | 2 | C | #35 | Badge Planifié (F3) |
| 9.3 | Partielle déclarée | 0 | R | #12 | Signal partiel ou périmètre déclaré ; revue selon contexte |
| 9.4 | Revue humaine | 2 | C | #35 | Badge Planifié (F3) |
| 10.1 | Revue humaine | 0 | C | #34 | Signal partiel ou périmètre déclaré ; revue selon contexte |
| 10.2 | Revue humaine | 2 | C | #36 | Badge Planifié (F3) |
| 10.3 | Revue humaine | 2 | C | #36 | Badge Planifié (F3) |
| 10.4 | Revue humaine | 2 | C | #36 | Badge Planifié (F3) |
| 10.5 | Revue humaine | 0 | C | #34 | Signal partiel ou périmètre déclaré ; revue selon contexte |
| 10.6 | Partielle déclarée | 0 | R | #12 | Signal partiel ou périmètre déclaré ; revue selon contexte |
| 10.7 | Revue humaine | 2 | C | #43 | Badge Planifié (F3) |
| 10.8 | Revue humaine | 2 | C | #36 | Badge Planifié (F3) |
| 10.9 | Revue humaine | 4 | C | #39 | Badge Planifié (F3) |
| 10.10 | Revue humaine | 4 | C | #39 | Badge Planifié (F3) |
| 10.11 | Revue humaine | 2 | C | #36 | Badge Planifié (F3) |
| 10.12 | Partielle déclarée | 0 | R | #12 | Sonde complète espacement absente (F6) |
| 10.13 | Revue humaine | 3 | J | #46 | Décision depuis observation à compléter (F2) |
| 10.14 | Revue humaine | 2 | M | #36 | Scénario CSS dédié absent (F4) |
| 11.1 | Partielle déclarée | 0 | R | #12 | Signal partiel ou périmètre déclaré ; revue selon contexte |
| 11.2 | Revue humaine | 2 | C | #44 | Badge Planifié (F3) |
| 11.3 | Revue humaine | 3 | C | #45 | Badge Planifié (F3) |
| 11.4 | Revue humaine | 2 | C | #44 | Badge Planifié (F3) |
| 11.5 | Revue humaine | 2 | C | #44 | Badge Planifié (F3) |
| 11.6 | Revue humaine | 0 | C | #34 | Signal partiel ou périmètre déclaré ; revue selon contexte |
| 11.7 | Revue humaine | 2 | C | #44 | Badge Planifié (F3) |
| 11.8 | Revue humaine | 2 | C | #44 | Badge Planifié (F3) |
| 11.9 | Revue humaine | 2 | C | #44 | Badge Planifié (F3) |
| 11.10 | Revue humaine | 3 | C | #45 | Badge Planifié (F3) |
| 11.11 | Revue humaine | 3 | C | #45 | Badge Planifié (F3) |
| 11.12 | Revue humaine | 3 | C | #45 | Badge Planifié (F3) |
| 11.13 | Partielle déclarée | 0 | R | #12 | Signal partiel ou périmètre déclaré ; revue selon contexte |
| 12.1 | Revue humaine | 3 | C | #38 | Badge Planifié (F3) |
| 12.2 | Revue humaine | 3 | C | #38 | Badge Planifié (F3) |
| 12.3 | Revue humaine | 3 | C | #38 | Badge Planifié (F3) |
| 12.4 | Revue humaine | 3 | C | #38 | Badge Planifié (F3) |
| 12.5 | Revue humaine | 3 | C | #38 | Badge Planifié (F3) |
| 12.6 | Revue humaine | 0 | C | #53 | Signal partiel ou périmètre déclaré ; revue selon contexte |
| 12.7 | Partielle déclarée | 0 | R | #12 | Signal partiel ou périmètre déclaré ; revue selon contexte |
| 12.8 | Revue humaine | 2 | K | #37 | Lien explicite 12.8 absent (F5) |
| 12.9 | Revue humaine | 4 | J | #40 | Décision depuis observation à compléter (F2) |
| 12.10 | Partielle déclarée | 0 | R | #12 | Signal partiel ou périmètre déclaré ; revue selon contexte |
| 12.11 | Revue humaine | 3 | J | #47 | Décision depuis observation à compléter (F2) |
| 13.1 | Revue humaine | 3 | J | #47 | Décision depuis observation à compléter (F2) |
| 13.2 | Revue humaine | 3 | J | #47 | Décision depuis observation à compléter (F2) |
| 13.3 | Revue humaine | 5 | A | #52 | Liaison revue à compléter (F1) |
| 13.4 | Revue humaine | 5 | A | #52 | Liaison revue à compléter (F1) |
| 13.5 | Revue humaine | 2 | J | #37 | Décision depuis observation à compléter (F2) |
| 13.6 | Revue humaine | 3 | J | #47 | Décision depuis observation à compléter (F2) |
| 13.7 | Revue humaine | 4 | J | #40 | Décision depuis observation à compléter (F2) |
| 13.8 | Revue humaine | 2 | J | #37 | Décision depuis observation à compléter (F2) |
| 13.9 | Partielle déclarée | 0 | R | #12 | Signal partiel ou périmètre déclaré ; revue selon contexte |
| 13.10 | Revue humaine | 4 | J | #40 | Décision depuis observation à compléter (F2) |
| 13.11 | Revue humaine | 4 | J | #40 | Décision depuis observation à compléter (F2) |
| 13.12 | Revue humaine | 4 | J | #40 | Décision depuis observation à compléter (F2) |
